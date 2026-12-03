import { getSite } from "@/lib/site";
import QbSavePaper from "@/components/qb-save-paper";
import DocxBuildFlow from "@/components/docx-build-flow";

// নিজের docx/লেখা থেকে প্রশ্ন যুক্ত করার নিজস্ব সেটআপ পেজ।
// ডাটাবেজ প্রশ্ন-সেটআপ (PaidBuilderGate-gated) থেকে আলাদা: এখানে কোনো
// payment/ad-watch gate নেই — নিজের docx থেকে আনা প্রশ্ন বিনামূল্য, তাই
// হোম কার্ড Click-এ সরাসরি এই setup পেজে আসে, আন্তর্জাতিক step নেই।
export const dynamic = "force-dynamic";
export const metadata = { title: "নিজের docx থেকে প্রশ্নপত্র তৈরি" };

export default async function DocxBuildPage() {
  const site = await getSite();
  const support = site.social.find((s) => s.name === "WhatsApp")?.url;
  const tutorial = site.social.find((s) => s.name === "YouTube")?.url;
  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6">
      <div data-noprint className="mb-4">
        <QbSavePaper />
      </div>
      <DocxBuildFlow
        supportHref={
          support?.startsWith("https://") ? support : "/contact-us"
        }
        tutorialHref={tutorial?.startsWith("https://") ? tutorial : undefined}
      />
    </main>
  );
}
