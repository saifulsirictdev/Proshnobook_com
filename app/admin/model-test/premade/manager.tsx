"use client";
import { useState } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";

type Row = {
  id: string;
  category: string;
  subject: string;
  variant: string;
  title: string;
  minutes: number;
  totalMarks: number;
  source: string;
  createdAt: Date | string;
};

function formatDateTime(d: Date | string) {
  return new Date(d).toLocaleString("bn-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PremadeModelManager({ initial }: { initial: Row[] }) {
  const [rows, setRows] = useState(initial);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  async function remove(id: string) {
    if (!window.confirm("এই প্রস্তুত মডেলটি পুল থেকে সরাবেন?")) return;
    setBusy(id);
    setMessage("");
    try {
      const res = await fetch(`/api/admin/premade-models/${id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const result = await res.json();
      if (!res.ok) throw Error(result.error || "মেয়াদ হয়নি।");
      setRows((old) => old.filter((r) => r.id !== id));
      setMessage("মডেল মেয়াদ করা হয়েছে।");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "মেয়াদে সমস্যা।");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-4">
      {message && (
        <p
          role="status"
          className={`rounded-xl p-3 text-sm ${
            message.includes("সমস্যা") || message.includes("হয়নি")
              ? "bg-red-50 text-red-800"
              : "bg-emerald-50 text-emerald-800"
          }`}
        >
          {message}
        </p>
      )}

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
          এখনো পুলে কোনো প্রস্তুত মডেল নেই।
          <div className="mt-3">
            <Link
              href="/admin/model-test/premade-import"
              className="text-sm font-semibold text-royal hover:underline"
            >
              JSON import থেকে শুরু করুন →
            </Link>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">মডেল</th>
                <th className="px-4 py-3 font-semibold">শ্রেণি</th>
                <th className="px-4 py-3 font-semibold">বিষয়</th>
                <th className="px-4 py-3 font-semibold">ধরন</th>
                <th className="px-4 py-3 font-semibold">নম্বর</th>
                <th className="px-4 py-3 font-semibold">সময়</th>
                <th className="px-4 py-3 font-semibold">তারিখ</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{r.title}</td>
                  <td className="px-4 py-3 text-slate-600">{r.category}</td>
                  <td className="px-4 py-3 text-slate-600">{r.subject}</td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                      {r.variant}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{r.totalMarks}</td>
                  <td className="px-4 py-3 text-slate-600">{r.minutes} মিনিট</td>
                  <td className="px-4 py-3 text-slate-500">
                    {formatDateTime(r.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={busy === r.id}
                      onClick={() => remove(r.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 size={14} />
                      {busy === r.id ? "মেয়াদ হচ্ছে…" : "মেয়াদ"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
