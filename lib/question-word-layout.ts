/** Fixed-page, editable Word layout from final paper DOM. Browser-only renderer;
 * no bank data, print settings or original DOM nodes are modified. */
import JSZip from "jszip";
import { officeXml } from "./question-office-export";
export type WordLayoutText = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  font: string;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
};
export type WordLayoutPage = {
  width: number;
  height: number;
  background: string;
  text: WordLayoutText[];
  margins?: { top: number; right: number; bottom: number; left: number };
};
export type WordLayoutFont = { name: string; data: Uint8Array };
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const office =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const relationships = (s: string) =>
  `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${s}</Relationships>`;
const rel = (id: string, type: string, target: string) =>
  `<Relationship Id="${id}" Type="${office}${type}" Target="${officeXml(target)}"/>`;
const twip = (px: number) => Math.round(px * 15),
  pt = (px: number) => (px * 0.75).toFixed(3);
export const wordFontKey = "{00112233-4455-6677-8899-AABBCCDDEEFF}";
export function obfuscateWordFont(font: Uint8Array) {
  if (font.length < 32) throw Error("Word ফন্টের তথ্য অসম্পূর্ণ।");
  const result = font.slice(),
    hex = wordFontKey.replace(/[{}-]/g, "");
  const key = Array.from({ length: 16 }, (_, i) =>
    parseInt(hex.slice(i * 2, i * 2 + 2), 16),
  ).reverse();
  for (let i = 0; i < 32; i++) result[i] ^= key[i % 16];
  return result;
}
export async function packageWordLayout(
  title: string,
  pages: WordLayoutPage[],
  fonts: WordLayoutFont[] = [],
) {
  if (!pages.length || pages.length > 100)
    throw Error("Word-এর জন্য ১–১০০টি পৃষ্ঠা প্রয়োজন।");
  const zip = new JSZip();
  let rels = "",
    bytes = 0;
  const section = (p: WordLayoutPage) =>
    `<w:sectPr><w:type w:val="nextPage"/><w:pgSz w:w="${twip(p.width)}" w:h="${twip(p.height)}"${p.width > p.height ? ' w:orient="landscape"' : ""}/><w:pgMar w:top="${twip(p.margins?.top ?? 0)}" w:right="${twip(p.margins?.right ?? 0)}" w:bottom="${twip(p.margins?.bottom ?? 0)}" w:left="${twip(p.margins?.left ?? 0)}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
  const body = pages
    .map((page, i) => {
      if (
        !Number.isFinite(page.width) ||
        !Number.isFinite(page.height) ||
        page.width < 100 ||
        page.height < 100 ||
        page.width > 2400 ||
        page.height > 3000 ||
        page.text.length > 12000
      )
        throw Error("Word পৃষ্ঠার মাপ বা লেখার পরিমাণ সঠিক নয়।");
      if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(page.background))
        throw Error("Word পৃষ্ঠার ছবি সঠিক নয়।");
      if (
        page.margins &&
        (!Object.values(page.margins).every(
          (v) => Number.isFinite(v) && v >= 0,
        ) ||
          page.margins.left + page.margins.right >= page.width ||
          page.margins.top + page.margins.bottom >= page.height)
      )
        throw Error("Word পৃষ্ঠার মার্জিন সঠিক নয়।");
      const image = page.background.slice(page.background.indexOf(",") + 1);
      bytes += image.length;
      if (bytes > 100_000_000)
        throw Error("Word ফাইল বড় হচ্ছে। কম প্রশ্ন নিয়ে ভাগ করে ডাউনলোড করুন।");
      zip.file(`word/media/page${i + 1}.png`, image, { base64: true });
      rels += rel(`page${i + 1}`, "image", `media/page${i + 1}.png`);
      // Background contains figures, formulae, table cells/borders, divider and watermark,
      // but NOT ordinary text. Normal text is editable in positioned Word text boxes.
      const imageRun = `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="0" behindDoc="1" locked="1" layoutInCell="0" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${Math.round(page.width * 9525)}" cy="${Math.round(page.height * 9525)}"/><wp:wrapNone/><wp:docPr id="${i + 1}" name="পৃষ্ঠা ${i + 1}-এর চিত্র ও সারণি"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="পৃষ্ঠা ${i + 1}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="page${i + 1}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.round(page.width * 9525)}" cy="${Math.round(page.height * 9525)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
      const text = page.text
        .map((t, j) => {
          if (
            ![t.x, t.y, t.width, t.height, t.fontSize].every(Number.isFinite) ||
            t.x < 0 ||
            t.y < 0 ||
            t.x > page.width ||
            t.y > page.height ||
            t.width < 0 ||
            t.height < 0 ||
            t.fontSize <= 0 ||
            t.fontSize > 250 ||
            t.text.length > 20000
          )
            throw Error("Word লেখার অবস্থান সঠিক নয়।");
          const color = /^[0-9a-fA-F]{6}$/.test(t.color) ? t.color : "000000";
          return `<w:r><w:pict><v:rect id="page${i + 1}_text${j + 1}" style="position:absolute;margin-left:${pt(t.x)}pt;margin-top:${pt(t.y)}pt;width:${pt(Math.max(2, Math.min(page.width - t.x, t.width + 5)))}pt;height:${pt(Math.max(t.height * 1.6, t.fontSize * 1.8))}pt;z-index:1;mso-position-horizontal-relative:page;mso-position-vertical-relative:page;mso-wrap-style:none" filled="f" stroked="f" o:allowincell="f"><v:textbox inset="0,0,0,0" style="mso-fit-shape-to-text:f"><w:txbxContent><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${twip(t.height)}" w:lineRule="exact"/><w:jc w:val="left"/><w:widowControl w:val="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="${officeXml(t.font)}" w:hAnsi="${officeXml(t.font)}" w:cs="${officeXml(t.font)}" w:eastAsia="${officeXml(t.font)}"/><w:sz w:val="${Math.round(t.fontSize * 1.5)}"/><w:szCs w:val="${Math.round(t.fontSize * 1.5)}"/><w:color w:val="${color}"/>${t.bold ? "<w:b/><w:bCs/>" : ""}${t.italic ? "<w:i/><w:iCs/>" : ""}${t.underline ? '<w:u w:val="single"/>' : ""}${t.strike ? "<w:strike/>" : ""}<w:lang w:val="bn-BD" w:bidi="bn-BD"/></w:rPr><w:t xml:space="preserve">${officeXml(t.text)}</w:t></w:r></w:p></w:txbxContent></v:textbox><w10:wrap type="none"/></v:rect></w:pict></w:r>`;
        })
        .join("");
      return `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="1" w:lineRule="exact"/>${i < pages.length - 1 ? section(page) : ""}</w:pPr>${imageRun}${text}</w:p>`;
    })
    .join("");
  const fontEntries = fonts
    .map((font, i) => {
      zip.file(`word/fonts/font${i + 1}.odttf`, obfuscateWordFont(font.data));
      return `<w:font w:name="${officeXml(font.name)}"><w:family w:val="roman"/><w:pitch w:val="variable"/><w:embedRegular r:id="font${i + 1}" w:fontKey="${wordFontKey}" w:subsetted="0"/></w:font>`;
    })
    .join("");
  zip.file(
    "word/fontTable.xml",
    `${xml}<w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${office.slice(0, -1)}">${fontEntries}</w:fonts>`,
  );
  zip.file(
    "word/_rels/fontTable.xml.rels",
    relationships(
      fonts
        .map((_, i) => rel(`font${i + 1}`, "font", `fonts/font${i + 1}.odttf`))
        .join(""),
    ),
  );
  zip.file(
    "word/settings.xml",
    `${xml}<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:embedTrueTypeFonts/><w:autoHyphenation w:val="0"/><w:compat><w:compatSetting xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
  );
  zip.file(
    "word/document.xml",
    `${xml}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${office.slice(0, -1)}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w10="urn:schemas-microsoft-com:office:word"><w:body>${body}${section(pages[pages.length - 1])}</w:body></w:document>`,
  );
  zip.file(
    "word/_rels/document.xml.rels",
    relationships(
      rels +
        rel("fontTable", "fontTable", "fontTable.xml") +
        rel("settings", "settings", "settings.xml"),
    ),
  );
  zip.file(
    "_rels/.rels",
    relationships(
      rel("document", "officeDocument", "word/document.xml") +
        '<Relationship Id="core" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>',
    ),
  );
  zip.file(
    "docProps/core.xml",
    `${xml}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${officeXml(title)}</dc:title></cp:coreProperties>`,
  );
  zip.file(
    "[Content_Types].xml",
    `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
  );
  return zip.generateAsync({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    compression: "DEFLATE",
  });
}
const skip =
  "[data-noprint],button,input,textarea,select,script,style,.sr-only,.paper-measure";
const raster = "table,.katex,svg,.paper-watermark";
function fontName(font: string) {
  const first = font.split(",")[0].replace(/["']/g, "").trim();
  return first === "QmPaperKalpurush" ? "Kalpurush" : first;
}
function rgbHex(color: string) {
  const values = color.match(/[\d.]+/g);
  return values?.length
    ? values
        .slice(0, 3)
        .map((n) => Math.round(Number(n)).toString(16).padStart(2, "0"))
        .join("")
    : "000000";
}
/** Extract editable text at its measured visual line coordinates, not DOM flow order.
 * Both independently paginated columns and absolute mixed-section lanes are preserved. */
export function measureWordText(sheet: HTMLElement): WordLayoutText[] {
  const base = sheet.getBoundingClientRect(),
    scale = base.width / sheet.offsetWidth,
    result: WordLayoutText[] = [];
  let count = 0;
  const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
  const segmenter = new Intl.Segmenter("bn", { granularity: "grapheme" });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (
      !parent ||
      parent.closest(skip) ||
      parent.closest(raster) ||
      !node.textContent?.trim()
    )
      continue;
    const style = getComputedStyle(parent);
    if (style.display === "none" || style.visibility === "hidden") continue;
    let decoration = "";
    for (
      let ancestor: HTMLElement | null = parent;
      ancestor;
      ancestor = ancestor.parentElement
    ) {
      decoration += " " + getComputedStyle(ancestor).textDecorationLine;
      if (ancestor === sheet) break;
    }
    const text = node.textContent;
    count += text.length;
    if (count > 400000)
      throw Error("Word-এর লেখা বেশি হয়েছে। কম প্রশ্ন নিয়ে ভাগ করুন।");
    let group: {
      text: string;
      left: number;
      top: number;
      right: number;
      bottom: number;
    } | null = null;
    const flush = () => {
      if (!group?.text.trim()) {
        group = null;
        return;
      }
      const x = Math.max(0, (group.left - base.left) / scale),
        y = Math.max(0, (group.top - base.top) / scale);
      result.push({
        text: group.text,
        x,
        y,
        width: (group.right - group.left) / scale,
        height: (group.bottom - group.top) / scale,
        font: fontName(style.fontFamily),
        fontSize: parseFloat(style.fontSize),
        color: rgbHex(style.color),
        bold: Number(style.fontWeight) >= 600,
        italic: style.fontStyle === "italic",
        underline: decoration.includes("underline"),
        strike: decoration.includes("line-through"),
      });
      group = null;
    };
    for (const segment of segmenter.segment(text)) {
      const range = document.createRange();
      range.setStart(node, segment.index);
      range.setEnd(node, segment.index + segment.segment.length);
      const rect = range.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      if (
        group &&
        (Math.abs(rect.top - group.top) > 2 * scale ||
          rect.left < group.left - scale)
      )
        flush();
      if (!group)
        group = {
          text: segment.segment,
          left: rect.left,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
        };
      else {
        group.text += segment.segment;
        group.right = Math.max(group.right, rect.right);
        group.bottom = Math.max(group.bottom, rect.bottom);
      }
    }
    flush();
  }
  return result;
}
export async function wordLayoutFromPaper(
  root: HTMLElement,
  title: string,
  onProgress: (text: string) => void,
) {
  const { toPng } = await import("html-to-image");
  await document.fonts.ready;
  const sheets = Array.from(root.querySelectorAll<HTMLElement>(".paper-sheet"));
  if (!sheets.length || sheets.length > 100)
    throw Error("প্রশ্নপত্র প্রস্তুত হয়নি বা ১০০ পৃষ্ঠার বেশি।");
  const pages: WordLayoutPage[] = [];
  for (let i = 0; i < sheets.length; i++) {
    const sheet = sheets[i];
    onProgress(
      `Word-এর পৃষ্ঠা ${i + 1}/${sheets.length}: বিন্যাস প্রস্তুত হচ্ছে…`,
    );
    await Promise.all(
      Array.from(sheet.querySelectorAll("img")).map((img) => img.decode()),
    );
    const clone = sheet.cloneNode(true) as HTMLElement;
    // Copy computed styles before detaching from the preview's ancestor/zoom context.
    const source = [sheet, ...sheet.querySelectorAll<HTMLElement>("*")],
      targets = [clone, ...clone.querySelectorAll<HTMLElement>("*")];
    source.forEach((node, n) => {
      const computed = getComputedStyle(node),
        target = targets[n];
      target.style.cssText = Array.from(computed)
        .map((p) => `${p}:${computed.getPropertyValue(p)};`)
        .join("");
    });
    clone.querySelectorAll(skip).forEach((el) => el.remove());
    const width = sheet.offsetWidth,
      height = sheet.offsetHeight;
    Object.assign(clone.style, {
      width: `${width}px`,
      height: `${height}px`,
      minHeight: `${height}px`,
      margin: "0",
      position: "relative",
      left: "0",
      top: "0",
      zoom: "1",
      transform: "none",
      boxShadow: "none",
    });
    const host = document.createElement("div");
    host.setAttribute("aria-hidden", "true");
    host.style.cssText = `position:fixed;left:-20000px;top:0;width:${width}px;pointer-events:none;z-index:-1`;
    host.append(clone);
    document.body.append(host);
    try {
      clone
        .querySelectorAll<HTMLElement>(".default-header-print-only")
        .forEach((el) => {
          el.style.display = "block";
          el.style.visibility = "visible";
        });
      await document.fonts.ready;
      const text = measureWordText(clone);
      // Ordinary underline/strike travels with editable text, not twice in the background.
      [clone, ...clone.querySelectorAll<HTMLElement>("*")].forEach((el) => {
        if (!el.closest(raster)) el.style.textDecoration = "none";
      });
      const tw = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT),
        texts: Node[] = [];
      for (let node = tw.nextNode(); node; node = tw.nextNode())
        if (
          node.textContent &&
          node.parentElement &&
          !node.parentElement.closest(raster)
        )
          texts.push(node);
      for (const node of texts) {
        const hidden = document.createElement("span");
        hidden.style.cssText =
          "color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important";
        node.parentNode!.replaceChild(hidden, node);
        hidden.append(node);
      }
      const background = await toPng(clone, {
        width,
        height,
        pixelRatio: 1.5,
        backgroundColor: "#ffffff",
        cacheBust: false,
      });
      const computed = getComputedStyle(sheet);
      const margins = {
        top: parseFloat(computed.paddingTop) || 0,
        right: parseFloat(computed.paddingRight) || 0,
        bottom: parseFloat(computed.paddingBottom) || 0,
        left: parseFloat(computed.paddingLeft) || 0,
      };
      pages.push({ width, height, background, text, margins });
    } finally {
      host.remove();
    }
  }
  const fonts: WordLayoutFont[] = [];
  for (const [name, url] of [
    ["Kalpurush", "/fonts/Kalpurush-Word.ttf"],
    ["Tinos", "/fonts/Tinos-Regular.ttf"],
    ["Hind Siliguri", "/fonts/HindSiliguri-Regular.ttf"],
  ] as const) {
    if (!pages.some((p) => p.text.some((t) => t.font === name))) continue;
    const response = await fetch(url);
    if (!response.ok)
      throw Error(`Word-এর ${name} ফন্ট লোড হয়নি। আবার চেষ্টা করুন।`);
    const data = new Uint8Array(await response.arrayBuffer());
    if (data.length < 32 || data.length > 3000000)
      throw Error("Word ফন্টের তথ্য সঠিক নয়।");
    fonts.push({ name, data });
  }
  return packageWordLayout(title, pages, fonts);
}
