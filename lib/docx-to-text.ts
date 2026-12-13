// docx ফাইল থেকে প্লেইন টেক্সট আনার হেল্পার — setup page ফিচারে ব্যবহার।
// শুধু টেক্সট প্রয়োজন (প্রশ্ন পার্স করতে), তাই mammoth.extractRawText ব্যবহার করি।
// ব্রাউজার-side রান (client component থেকে ডাকা), তাই mammoth browser entry দিয়ে ডিনামিক import।

export async function docxFileToText(file: File): Promise<string> {
  if (
    !file.type ||
    !/wordprocessingml|msword/i.test(file.type) &&
    !/\.docx?$/i.test(file.name)
  ) {
    throw Error("এটি Word (.docx) ফাইল নয়। .docx ফাইল আপলোড করুন।");
  }
  const mammoth: any = await import("mammoth/mammoth.browser");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  const text = (result?.value ?? "").replace(/\r\n/g, "\n");
  if (!text.trim())
    throw Error("docx-এ টেক্সট পাওয়া গেল না। ফাইল পরীক্ষা করে আবার চেষ্টা করুন।");
  return text;
}

// DOCX-এর কাঠামোসহ HTML তৈরি করি — টেবিল, ছবি ও সাধারণ inline formatting
// রেখে। মূল File অবজেক্ট অপরিবর্তিত থাকে; প্রশ্ন পার্সিং পরে editor-এর text থেকে হয়।
export async function docxFileToHtml(file: File): Promise<string> {
  if (
    !file.type ||
    (!/wordprocessingml|msword/i.test(file.type) && !/\.docx?$/i.test(file.name))
  ) {
    throw Error("এটি Word (.docx) ফাইল নয়। .docx ফাইল আপলোড করুন।");
  }

  const mammoth: any = await import("mammoth/mammoth.browser");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml(
    { arrayBuffer },
    {
      convertImage: mammoth.images.imgElement(async (image: any) => {
        const base64 = await image.read("base64");
        return { src: `data:${image.contentType};base64,${base64}` };
      }),
    },
  );

  const html = String(result?.value ?? "");
  if (!html.trim()) {
    throw Error("DOCX-এ প্রদর্শনের মতো কনটেন্ট পাওয়া যায়নি।");
  }

  const sanitized = sanitizeDocxHtml(html);
  return await restoreDocxTableFormatting(arrayBuffer, sanitized);
}

async function restoreDocxTableFormatting(arrayBuffer: ArrayBuffer, html: string): Promise<string> {
  try {
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(arrayBuffer);
    const documentXml = await zip.file("word/document.xml")?.async("text");
    if (!documentXml) return html;

    const xml = new DOMParser().parseFromString(documentXml, "application/xml");
    if (xml.querySelector("parsererror")) return html;
    const wordNs = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    const sourceTables = Array.from(xml.getElementsByTagNameNS(wordNs, "tbl"));
    if (!sourceTables.length) return html;

    const output = new DOMParser().parseFromString(html, "text/html");
    const outputTables = Array.from(output.body.querySelectorAll("table"));
    sourceTables.forEach((sourceTable, tableIndex) => {
      const targetTable = outputTables[tableIndex];
      if (!targetTable) return;
      const tblPr = Array.from(sourceTable.children).find((node) => node.localName === "tblPr");
      const tableBorders = tblPr
        ? Array.from(tblPr.getElementsByTagNameNS(wordNs, "tblBorders"))[0]
        : undefined;
      const tableBorderMap = readWordBorders(tableBorders, wordNs);

      const sourceRows = Array.from(sourceTable.children).filter((node) => node.localName === "tr");
      const targetRows = Array.from(targetTable.rows);
      sourceRows.forEach((sourceRow, rowIndex) => {
        const targetRow = targetRows[rowIndex];
        if (!targetRow) return;
        const sourceCells = Array.from(sourceRow.children).filter((node) => node.localName === "tc");
        Array.from(targetRow.cells).forEach((targetCell, cellIndex) => {
          const sourceCell = sourceCells[cellIndex];
          if (!sourceCell) return;
          const tcPr = Array.from(sourceCell.children).find((node) => node.localName === "tcPr");
          const cellBorders = tcPr
            ? Array.from(tcPr.getElementsByTagNameNS(wordNs, "tcBorders"))[0]
            : undefined;
          const cellBorderMap = readWordBorders(cellBorders, wordNs);
          const edges = ["top", "right", "bottom", "left"] as const;
          for (const edge of edges) {
            const innerBorder =
              edge === "top" && rowIndex > 0 ? tableBorderMap.insideH :
              edge === "bottom" && rowIndex < sourceRows.length - 1 ? tableBorderMap.insideH :
              edge === "left" && cellIndex > 0 ? tableBorderMap.insideV :
              edge === "right" && cellIndex < sourceCells.length - 1 ? tableBorderMap.insideV :
              undefined;
            const border = cellBorderMap[edge] ?? tableBorderMap[edge] ?? innerBorder;
            if (border) targetCell.style.setProperty(`border-${edge}`, border);
          }

          const cellWidth = tcPr
            ? Array.from(tcPr.getElementsByTagNameNS(wordNs, "tcW"))[0]
            : undefined;
          if (cellWidth) {
            const width = cellWidth.getAttributeNS(wordNs, "w") ?? cellWidth.getAttribute("w");
            const type = cellWidth.getAttributeNS(wordNs, "type") ?? cellWidth.getAttribute("type");
            const numericWidth = Number(width);
            if (Number.isFinite(numericWidth) && numericWidth > 0) {
              if (type === "pct") targetCell.style.width = `${numericWidth / 50}%`;
              else if (type === "dxa") targetCell.style.width = `${numericWidth / 20}pt`;
            }
          }
        });
      });

      const tblWidth = tblPr
        ? Array.from(tblPr.getElementsByTagNameNS(wordNs, "tblW"))[0]
        : undefined;
      if (tblWidth) {
        const width = tblWidth.getAttributeNS(wordNs, "w") ?? tblWidth.getAttribute("w");
        const type = tblWidth.getAttributeNS(wordNs, "type") ?? tblWidth.getAttribute("type");
        const numericWidth = Number(width);
        if (Number.isFinite(numericWidth) && numericWidth > 0) {
          if (type === "pct") targetTable.style.width = `${numericWidth / 50}%`;
          else if (type === "dxa") targetTable.style.width = `${numericWidth / 20}pt`;
        }
      }
    });
    return output.body.innerHTML;
  } catch {
    // Formatting recovery is best-effort; never block the user's DOCX upload.
    return html;
  }
}

function readWordBorders(
  borderContainer: Element | undefined,
  wordNs: string,
): Partial<Record<"top" | "right" | "bottom" | "left" | "insideH" | "insideV", string>> {
  const result: Partial<Record<"top" | "right" | "bottom" | "left" | "insideH" | "insideV", string>> = {};
  if (!borderContainer) return result;
  const edgeNames = {
    top: ["top"],
    right: ["right", "end"],
    bottom: ["bottom"],
    left: ["left", "start"],
    insideH: ["insideH"],
    insideV: ["insideV"],
  } as const;
  for (const [edge, names] of Object.entries(edgeNames) as Array<[keyof typeof edgeNames, readonly string[]]>) {
    const node = names
      .map((name) => Array.from(borderContainer.getElementsByTagNameNS(wordNs, name))[0])
      .find(Boolean);
    if (!node) continue;
    const value = node.getAttributeNS(wordNs, "val") ?? node.getAttribute("val") ?? "single";
    if (value === "nil" || value === "none") {
      result[edge] = "none";
      continue;
    }
    const size = Number(node.getAttributeNS(wordNs, "sz") ?? node.getAttribute("sz") ?? 4) / 8;
    const color = node.getAttributeNS(wordNs, "color") ?? node.getAttribute("color") ?? "000000";
    result[edge] = `${Math.max(0.25, size)}pt solid #${/^[0-9a-f]{6}$/i.test(color) ? color : "000000"}`;
  }
  return result;
}

// DOCX-এর HTML তৃতীয় পক্ষের ফাইল থেকে আসে, তাই editor-এ বসানোর আগে
// অনুমোদিত Word content tag/attribute/style ছাড়া সব সরিয়ে দিই।
function sanitizeDocxHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const allowedTags = new Set([
    "P", "BR", "H1", "H2", "H3", "H4", "H5", "H6",
    "STRONG", "B", "EM", "I", "U", "S", "DEL", "SUB", "SUP",
    "UL", "OL", "LI", "TABLE", "THEAD", "TBODY", "TFOOT",
    "TR", "TD", "TH", "CAPTION", "COLGROUP", "COL",
    "BLOCKQUOTE", "A", "IMG", "DIV", "SPAN",
  ]);
  const allowedAttributes = new Set([
    "href", "src", "alt", "title", "width", "height",
    "colspan", "rowspan", "scope", "style", "dir",
  ]);
  const allowedStyles = new Set([
    "font-family", "font-size", "font-weight", "font-style",
    "color", "background-color", "text-align", "text-indent",
    "text-decoration", "vertical-align", "line-height",
    "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
    "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
    "border", "border-top", "border-right", "border-bottom", "border-left",
    "border-collapse", "border-spacing", "width", "height",
    "max-width", "min-width", "white-space",
  ]);

  for (const node of Array.from(doc.body.querySelectorAll("*"))) {
    if (!allowedTags.has(node.tagName)) {
      node.replaceWith(...Array.from(node.childNodes));
      continue;
    }

    for (const attr of Array.from(node.attributes)) {
      const name = attr.name.toLowerCase();
      if (!allowedAttributes.has(name)) {
        node.removeAttribute(attr.name);
        continue;
      }

      if (name === "href") {
        try {
          const url = new URL(attr.value, window.location.origin);
          if (!["http:", "https:", "mailto:"].includes(url.protocol)) {
            node.removeAttribute(attr.name);
          }
        } catch {
          node.removeAttribute(attr.name);
        }
      } else if (name === "src") {
        if (!/^data:image\/(png|jpe?g|gif|webp|bmp);base64,[a-z0-9+/=]+$/i.test(attr.value)) {
          node.removeAttribute(attr.name);
        }
      } else if (["width", "height", "colspan", "rowspan"].includes(name)) {
        if (!/^\d{1,4}(px|%)?$/.test(attr.value)) node.removeAttribute(attr.name);
      } else if (name === "dir" && !["ltr", "rtl", "auto"].includes(attr.value)) {
        node.removeAttribute(attr.name);
      } else if (name === "style") {
        const safe = attr.value
          .split(";")
          .map((part) => part.trim())
          .filter(Boolean)
          .map((declaration) => {
            const colon = declaration.indexOf(":");
            if (colon < 1) return "";
            const property = declaration.slice(0, colon).trim().toLowerCase();
            const value = declaration.slice(colon + 1).trim();
            if (
              !allowedStyles.has(property) ||
              !value ||
              /url\s*\(|expression\s*\(|javascript:|@import/i.test(value)
            ) return "";
            return `${property}: ${value}`;
          })
          .filter(Boolean)
          .join("; ");
        if (safe) node.setAttribute("style", safe);
        else node.removeAttribute("style");
      }
    }

    if (node.tagName === "IMG") {
      if (!node.getAttribute("src")) node.remove();
      else {
        node.setAttribute("loading", "lazy");
        node.setAttribute("alt", node.getAttribute("alt") || "ডকুমেন্টের ছবি");
      }
    }
  }

  return doc.body.innerHTML;
}

