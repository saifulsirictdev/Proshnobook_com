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
    (!/wordprocessingml|msword/i.test(file.type) && !/\\.docx?$/i.test(file.name))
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

  return sanitizeDocxHtml(html);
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
        if (!/^data:image\\/(png|jpe?g|gif|webp|bmp);base64,[a-z0-9+/=]+$/i.test(attr.value)) {
          node.removeAttribute(attr.name);
        }
      } else if (["width", "height", "colspan", "rowspan"].includes(name)) {
        if (!/^\\d{1,4}(px|%)?$/.test(attr.value)) node.removeAttribute(attr.name);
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
              /url\\s*\\(|expression\\s*\\(|javascript:|@import/i.test(value)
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

