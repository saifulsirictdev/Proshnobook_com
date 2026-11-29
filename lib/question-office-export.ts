/** Browser-only OOXML packages, using the existing JSZip dependency. No external service,
 * remote template, macros, embedded scripts or placeholder downloads. */
import JSZip from "jszip";
export const officeXml = (v: string) =>
  v
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const relns = "http://schemas.openxmlformats.org/package/2006/relationships";
const office =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const rels = (v: string) =>
  `${xml}<Relationships xmlns="${relns}">${v}</Relationships>`;
const rel = (id: string, type: string, target: string) =>
  `<Relationship Id="${id}" Type="${office}${type}" Target="${officeXml(target)}"/>`;
const emptyTree =
  '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const pns =
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const core = (title: string) =>
  `${xml}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${officeXml(title)}</dc:title><dc:creator>প্রশ্নবুক.কম</dc:creator></cp:coreProperties>`;
const rootRels = (file: string) =>
  rels(
    rel("rId1", "officeDocument", file) +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>',
  );
const contentTypes = (files: { part: string; type: string }[]) =>
  `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${files.map((f) => `<Override PartName="/${f.part}" ContentType="${f.type}"/>`).join("")}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
function pngData(data: string) {
  if (
    !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data) ||
    data.length > 12_000_000
  )
    throw Error("স্লাইড/ছবির তথ্য সঠিক নয় বা আকার বেশি।");
  return data.slice(data.indexOf(",") + 1);
}
export function officeFilename(title: string, ext: "docx" | "pptx") {
  return (
    (title
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
      .trim()
      .slice(0, 100) || "প্রশ্নবুক") +
    "." +
    ext
  );
}
export function saveOfficeBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export async function packagePresentation(
  title: string,
  ratio: "16:9" | "16:10" | "4:3",
  images: { png: string; description: string }[],
) {
  if (!images.length || images.length > 250)
    throw Error("১–২৫০টি স্লাইড প্রয়োজন।");
  const zip = new JSZip(),
    w = 12192000,
    h = ratio === "4:3" ? 9144000 : ratio === "16:10" ? 7620000 : 6858000;
  const type = "application/vnd.openxmlformats-officedocument.presentationml.";
  const types = [
    { part: "ppt/presentation.xml", type: type + "presentation.main+xml" },
    {
      part: "ppt/slideMasters/slideMaster1.xml",
      type: type + "slideMaster+xml",
    },
    {
      part: "ppt/slideLayouts/slideLayout1.xml",
      type: type + "slideLayout+xml",
    },
    {
      part: "ppt/theme/theme1.xml",
      type: "application/vnd.openxmlformats-officedocument.theme+xml",
    },
  ];
  zip.file("_rels/.rels", rootRels("ppt/presentation.xml"));
  zip.file("docProps/core.xml", core(title));
  zip.file(
    "ppt/presentation.xml",
    `${xml}<p:presentation ${pns}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${images.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${w}" cy="${h}" type="custom"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
  );
  zip.file(
    "ppt/_rels/presentation.xml.rels",
    rels(
      rel("rId1", "slideMaster", "slideMasters/slideMaster1.xml") +
        images
          .map((_, i) =>
            rel(`rId${i + 2}`, "slide", `slides/slide${i + 1}.xml`),
          )
          .join(""),
    ),
  );
  zip.file(
    "ppt/slideMasters/slideMaster1.xml",
    `${xml}<p:sldMaster ${pns}><p:cSld>${emptyTree}</p:spTree></p:cSld><p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
  );
  zip.file(
    "ppt/slideMasters/_rels/slideMaster1.xml.rels",
    rels(
      rel("rId1", "slideLayout", "../slideLayouts/slideLayout1.xml") +
        rel("rId2", "theme", "../theme/theme1.xml"),
    ),
  );
  zip.file(
    "ppt/slideLayouts/slideLayout1.xml",
    `${xml}<p:sldLayout ${pns} type="blank" preserve="1"><p:cSld name="Blank">${emptyTree}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
  );
  zip.file(
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
    rels(rel("rId1", "slideMaster", "../slideMasters/slideMaster1.xml")),
  );
  zip.file(
    "ppt/theme/theme1.xml",
    `${xml}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Proshnobook"><a:themeElements><a:clrScheme name="Proshnobook"><a:dk1><a:srgbClr val="183247"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="25485B"/></a:dk2><a:lt2><a:srgbClr val="F5F7FB"/></a:lt2>${["1D786F", "6940AE", "E3C46A", "2982A3", "B55C36", "8B2850"].map((c, i) => `<a:accent${i + 1}><a:srgbClr val="${c}"/></a:accent${i + 1}>`).join("")}<a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Kalpurush"><a:majorFont><a:latin typeface="Kalpurush"/><a:ea typeface=""/><a:cs typeface="Kalpurush"/></a:majorFont><a:minorFont><a:latin typeface="Kalpurush"/><a:ea typeface=""/><a:cs typeface="Kalpurush"/></a:minorFont></a:fontScheme><a:fmtScheme name="Standard"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst>${[6350, 12700, 19050].map((v) => `<a:ln w="${v}"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>`).join("")}</a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`,
  );
  let total = 0;
  images.forEach((image, i) => {
    const n = i + 1,
      data = pngData(image.png);
    total += data.length;
    if (total > 100_000_000)
      throw Error(
        "প্রেজেন্টেশন বড় হয়ে গেছে। কম প্রশ্ন নিয়ে ভাগ করে ডাউনলোড করুন।",
      );
    types.push({ part: `ppt/slides/slide${n}.xml`, type: type + "slide+xml" });
    zip.file(`ppt/media/image${n}.png`, data, { base64: true });
    zip.file(
      `ppt/slides/_rels/slide${n}.xml.rels`,
      rels(
        rel("rId1", "slideLayout", "../slideLayouts/slideLayout1.xml") +
          rel("rId2", "image", `../media/image${n}.png`),
      ),
    );
    zip.file(
      `ppt/slides/slide${n}.xml`,
      `${xml}<p:sld ${pns}><p:cSld>${emptyTree}<p:pic><p:nvPicPr><p:cNvPr id="2" name="Slide ${n}" descr="${officeXml(image.description.slice(0, 1000))}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`,
    );
  });
  zip.file("[Content_Types].xml", contentTypes(types));
  return zip.generateAsync({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}

export type WordRun =
  | { text: string; bold?: boolean; italic?: boolean }
  | { image: string; width: number; height: number };
export async function packageWord(title: string, paragraphs: WordRun[][]) {
  const zip = new JSZip();
  let id = 0,
    total = 0,
    relationships = "";
  const body = paragraphs
    .map(
      (paragraph) =>
        `<w:p><w:pPr><w:spacing w:after="100"/></w:pPr>${paragraph
          .map((run) => {
            if ("text" in run)
              return `<w:r><w:rPr><w:rFonts w:ascii="Kalpurush" w:hAnsi="Kalpurush" w:cs="Kalpurush"/><w:sz w:val="28"/><w:szCs w:val="28"/>${run.bold ? "<w:b/>" : ""}${run.italic ? "<w:i/>" : ""}</w:rPr>${run.text
                .split("\n")
                .map((t) => `<w:t xml:space="preserve">${officeXml(t)}</w:t>`)
                .join("<w:br/>")}</w:r>`;
            const data = pngData(run.image);
            total += data.length;
            if (total > 80_000_000)
              throw Error("Word ফাইলে ছবি বেশি। প্রশ্ন কমিয়ে ভাগ করুন।");
            const n = ++id,
              w = Math.round(Math.max(1, Math.min(624, run.width)) * 9525),
              h = Math.round(
                (Math.max(1, run.height) * w) / Math.max(1, run.width),
              );
            zip.file(`word/media/image${n}.png`, data, { base64: true });
            relationships += rel(`rId${n}`, "image", `media/image${n}.png`);
            return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${w}" cy="${h}"/><wp:docPr id="${n}" name="চিত্র ${n}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="চিত্র ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
          })
          .join("")}</w:p>`,
    )
    .join("");
  zip.file("_rels/.rels", rootRels("word/document.xml"));
  zip.file("docProps/core.xml", core(title));
  zip.file(
    "word/document.xml",
    `${xml}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr></w:body></w:document>`,
  );
  zip.file("word/_rels/document.xml.rels", rels(relationships));
  zip.file(
    "[Content_Types].xml",
    contentTypes([
      {
        part: "word/document.xml",
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
      },
    ]),
  );
  return zip.generateAsync({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    compression: "DEFLATE",
  });
}

/** Use the actual final paper DOM (edits/order/header/diagrams), never bank rows.
 * Word text remains editable; equations/tables/figures are images to retain rendering. */
export async function wordFromPaper(
  root: HTMLElement,
  title: string,
  onProgress: (text: string) => void,
) {
  const { toPng } = await import("html-to-image");
  await document.fonts.ready;
  const paragraphs: WordRun[][] = [];
  let line: WordRun[] = [],
    count = 0;
  const flush = () => {
    if (line.length) {
      paragraphs.push(line);
      line = [];
    }
  };
  async function walk(node: Node): Promise<void> {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.textContent) line.push({ text: node.textContent });
      return;
    }
    if (!(node instanceof HTMLElement) && !(node instanceof SVGElement)) return;
    if (
      node.matches(
        "[data-noprint],button,input,textarea,select,script,style,.sr-only,.paper-measure",
      )
    )
      return;
    if (getComputedStyle(node).display === "none") return;
    if (node.matches(".katex,table,svg,img")) {
      if (++count > 1000)
        throw Error("ছবি/সূত্রের সংখ্যা বেশি। কম প্রশ্ন নিয়ে Word তৈরি করুন।");
      onProgress(`Word-এর চিত্র/সূত্র প্রস্তুত হচ্ছে: ${count}`);
      if (node instanceof HTMLImageElement) {
        await node.decode();
        if (!node.naturalWidth) throw Error("একটি চিত্র লোড হয়নি।");
      }
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0)
        throw Error("Word-এর একটি সূত্র/চিত্র মাপা যায়নি।");
      // offset dimensions are independent of the builder's display zoom.
      const width =
        node instanceof HTMLElement
          ? node.offsetWidth || rect.width
          : rect.width;
      const height =
        node instanceof HTMLElement
          ? node.offsetHeight || rect.height
          : rect.height;
      const image = await toPng(node as HTMLElement, {
        width: Math.max(1, Math.ceil(width)),
        height: Math.max(1, Math.ceil(height)),
        style: { display: "inline-block", transform: "none", margin: "0" },
        pixelRatio: 2,
        backgroundColor: "#ffffff",
        cacheBust: false,
      });
      line.push({ image, width, height });
      return;
    }
    if (node.tagName === "BR") {
      line.push({ text: "\n" });
      return;
    }
    const block =
      /^(DIV|P|H[1-6]|SECTION|ARTICLE|LI|HEADER|FOOTER|UL|OL)$/.test(
        node.tagName,
      );
    if (block) flush();
    const start = line.length;
    for (const child of Array.from(node.childNodes)) await walk(child);
    const style = getComputedStyle(node);
    for (let i = start; i < line.length; i++) {
      const run = line[i];
      if ("text" in run) {
        if (Number(style.fontWeight) >= 600) run.bold = true;
        if (style.fontStyle === "italic") run.italic = true;
      }
    }
    if (block) flush();
  }
  const sheets = Array.from(root.querySelectorAll<HTMLElement>(".paper-sheet"));
  if (!sheets.length) throw Error("প্রশ্নপত্র এখনও প্রস্তুত হয়নি।");
  for (const sheet of sheets) await walk(sheet);
  flush();
  if (!paragraphs.length) throw Error("ডাউনলোডের জন্য লেখা পাওয়া যায়নি।");
  return packageWord(title, paragraphs);
}
