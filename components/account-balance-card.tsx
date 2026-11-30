import Link from "next/link";
import { Wallet, Plus, ArrowUpRight, ShieldCheck } from "lucide-react";

/** Display only: balance always comes from the server wallet, never a new calculation. */
export default function AccountBalanceCard({
  balance,
  admin,
  available = true,
}: {
  balance: string;
  admin: boolean;
  available?: boolean;
}) {
  return (
    <section className="tw-account-balance" aria-label="অ্যাকাউন্ট ব্যালেন্স">
      <div className="tw-account-balance-label">
        <span className="tw-account-wallet-icon">
          <Wallet size={22} aria-hidden="true" />
        </span>
        <span>ব্যবহারযোগ্য ব্যালেন্স</span>
        {admin && (
          <span className="tw-account-badge">
            <ShieldCheck size={13} aria-hidden="true" /> অ্যাডমিন
          </span>
        )}
      </div>
      <strong className="tw-account-amount" aria-live="polite">
        {available ? balance : "যাচাই করা যায়নি"}
      </strong>
      <p>
        {!available
          ? "ব্যালেন্সের তথ্য পাওয়া যায়নি। ওয়ালেট খুলে আবার চেষ্টা করুন।"
          : admin
            ? "প্রশ্ন তৈরিতে চার্জ প্রযোজ্য নয়। রিচার্জের প্রয়োজন নেই।"
            : "প্রশ্ন তৈরি ও কেনায় এই ব্যালেন্স ব্যবহার করতে পারবেন।"}
      </p>
      <div className="tw-account-balance-actions">
        {!admin && (
          <Link className="tw-account-recharge" href="/wallet#recharge">
            <Plus size={18} aria-hidden="true" /> রিচার্জ করুন
          </Link>
        )}
        <Link className="tw-account-history" href="/wallet">
          {admin ? "ওয়ালেট ও লেনদেন" : "লেনদেন দেখুন"}
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {!admin && <small>অনুমোদনের পর রিচার্জ ব্যালেন্সে যোগ হবে।</small>}
    </section>
  );
}
