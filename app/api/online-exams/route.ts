import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { bankSameOrigin } from "@/lib/question-bank-origin";
import {
  changeTeacherExam,
  createTeacherExam,
  guestExamRead,
  guestExamWrite,
  newGuestToken,
  reserveOnlineJoin,
  teacherCatalog,
  teacherExamDetail,
  teacherExamList,
  teacherExamPublishQuote,
} from "@/lib/online-exam-store";
import { OnlineExamError, codeSchema } from "@/lib/online-exam";
import { ZodError } from "zod";
import { WalletError } from "@/lib/wallet";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow",
};
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers });
async function teacher() {
  const u = (await auth())?.user;
  if (!u?.id || !["TEACHER", "ADMIN"].includes(u.role ?? ""))
    throw new OnlineExamError("শিক্ষক অ্যাকাউন্টে লগইন করুন।");
  return u.id;
}
function fail(error: unknown) {
  if (error instanceof ZodError)
    return json({ error: "দেওয়া তথ্য ও নির্ধারিত সীমা যাচাই করুন।" }, 400);
  // Never serialize database, authentication, SQL or infrastructure exceptions.
  const message = error instanceof Error ? error.message : "";
  return json(
    {
      error:
        error instanceof OnlineExamError || error instanceof WalletError
          ? message
          : "অনুরোধটি সম্পন্ন করা যায়নি। রিফ্রেশ করে অবস্থা যাচাই করুন, তারপর আবার চেষ্টা করুন।",
    },
    400,
  );
}
export async function GET(req: NextRequest) {
  try {
    const p = req.nextUrl.searchParams,
      mode = p.get("mode"),
      code = p.get("code") ?? "";
    if (mode === "guest") {
      codeSchema.parse(code);
      // Establish a resumable secret before the first mutating join request.
      const cookie = req.cookies.get(`oe_access_${code}`)?.value,
        previous = cookie && /^[a-f0-9]{64}$/.test(cookie) ? cookie : undefined,
        token = previous ?? newGuestToken();
      const response = json(await guestExamRead(code, token));
      if (!previous)
        response.cookies.set(`oe_access_${code}`, token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: 60 * 60 * 24 * 30,
        });
      return response;
    }
    const owner = await teacher();
    if (mode === "catalog") return json({ catalog: await teacherCatalog() });
    if (code) return json(await teacherExamDetail(owner, code));
    return json({ exams: await teacherExamList(owner) });
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: NextRequest) {
  try {
    if (!bankSameOrigin(req))
      return json({ error: "একই সাইট থেকে অনুরোধ করুন।" }, 403);
    if (Number(req.headers.get("content-length") ?? 0) > 32_000)
      return json({ error: "অনুরোধটি অতিরিক্ত বড়।" }, 413);
    const text = await req.text();
    if (text.length > 32_000)
      return json({ error: "অনুরোধটি অতিরিক্ত বড়।" }, 413);
    const raw = JSON.parse(text);
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      return json({ error: "অনুরোধটি সঠিক নয়।" }, 400);
    if (raw.mode === "guest") {
      const code = codeSchema.parse(raw.code),
        cookie = req.cookies.get(`oe_access_${code}`)?.value,
        previous = cookie && /^[a-f0-9]{64}$/.test(cookie) ? cookie : undefined;
      if (raw.action === "join") {
        // Vercel overwrites x-real-ip. The platform/WAF must also enforce abuse limits.
        const ip = req.headers.get("x-real-ip") ?? "unknown";
        if (!(await reserveOnlineJoin(ip)))
          return json(
            {
              error:
                "অল্প সময়ে অনেকবার যোগ দেওয়ার চেষ্টা হয়েছে। পরে চেষ্টা করুন।",
            },
            429,
          );
      }
      const token = previous ?? newGuestToken();
      const result = await guestExamWrite(code, token, raw),
        response = json(result);
      if (raw.action === "join")
        response.cookies.set(`oe_access_${code}`, token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: 60 * 60 * 24 * 30,
        });
      return response;
    }
    const owner = await teacher();
    if (raw.action === "create")
      return json({ exam: await createTeacherExam(owner, raw.setup) });
    const code = codeSchema.parse(raw.code);
    if (raw.action === "publish-quote")
      return json(await teacherExamPublishQuote(owner, code, raw.version));
    return json(await changeTeacherExam(owner, code, raw));
  } catch (e) {
    return fail(e);
  }
}
