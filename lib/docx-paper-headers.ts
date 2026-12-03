import {
  listPaperHeaders,
  savePaperHeader,
  type SavedHeader,
} from "@/app/actions/paper-headers";
import { paperHeaderSchema } from "@/lib/paper-header";

// docx এডিটর (লগইন ছাড়াও খোলে) থেকে HeaderManager চালানোর repository।
// ১) লগইন থাকলে অ্যাকাউন্টের DB হেডার — মূল builder-এর সিস্টেমের সঙ্গে
// একই তালিকা, একই হেডার দুই জায়গায় দেখা যায়; ২) লগইন না থাকলে বা DB
// না পৌঁছালে localStorage ফলব্যাক — এডিটর তখনও পুরো কাজ করে, শুধু
// হেডারগুলো এই ব্রাউজারেই থাকে।
const LOCAL_KEY = "qb:headers:local";

function readLocal(): SavedHeader[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((row) => {
      if (!row || typeof row.id !== "string") return [];
      const p = paperHeaderSchema.safeParse(row.header);
      return p.success ? [{ id: row.id, header: p.data }] : [];
    });
  } catch {
    return [];
  }
}

function writeLocal(items: SavedHeader[]) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(items));
  } catch {
    /* storage বন্ধ/ভরা থাকলে সেভটি হারাবে — তালিকা তখন খালি দেখাবে */
  }
}

function newLocalId() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  );
}

async function listLocal() {
  return { ok: true as const, items: readLocal() };
}

async function saveLocal(raw: unknown, id?: string) {
  const parsed = paperHeaderSchema.safeParse(raw);
  if (!parsed.success || !parsed.data.name.trim())
    return {
      ok: false as const,
      error: "হেডারের নাম দিন (সর্বোচ্চ ১২০ অক্ষর)।",
    };
  if (id && !/^[a-zA-Z0-9-]{1,100}$/.test(id))
    return { ok: false as const, error: "অবৈধ হেডার।" };
  const items = readLocal();
  const key = id || newLocalId();
  if (id && !items.some((t) => t.id === id))
    return {
      ok: false as const,
      error: "হেডারটি পাওয়া যায়নি। তালিকা রিফ্রেশ করুন।",
    };
  const header = { ...parsed.data, enabled: true, templateId: key };
  writeLocal([...items.filter((t) => t.id !== key), { id: key, header }]);
  return { ok: true as const, item: { id: key, header } };
}

export const docxHeaderRepository: {
  list: typeof listPaperHeaders;
  save: typeof savePaperHeader;
} = {
  async list() {
    try {
      const r = await listPaperHeaders();
      if (r.ok) return r;
    } catch {
      /* লগইন নেই / DB পৌঁছাচ্ছে না — local ফলব্যাক */
    }
    return listLocal();
  },
  async save(raw, id) {
    try {
      const r = await savePaperHeader(raw, id);
      if (r.ok) return r;
    } catch {
      /* লগইন নেই / DB পৌঁছাচ্ছে না — local ফলব্যাক */
    }
    return saveLocal(raw, id);
  },
};
