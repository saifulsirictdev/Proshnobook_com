import Link from "next/link";
import type { Metadata } from "next";
import { landingMetadata, jsonLd } from "@/lib/seo";
import { PUBLIC_SITE_ORIGIN } from "@/lib/brand";

const PATH = "/madrasa-arabic-question-paper";
const BUILDER = "/question-builder?category=Madrasa";

export const metadata: Metadata = {
  ...landingMetadata(
    "মাদরাসা আরবি প্রশ্নপত্র তৈরি — এক Click-এ Full Model | দাখিল ৮ম ও ৯ম–১০ম",
    "মাদরাসা শিক্ষকদের জন্য আরবি প্রশ্নপত্র তৈরি করুন মিনিটেই। দাখিল ৮ম ও ৯ম–১০ম শ্রেণির আরবি ১ম ও ২য় পত্রে Auto Model-এ section অনুযায়ী সাজানো পূর্ণমান ১০০-এর সম্পূর্ণ লিখিত model প্রশ্নপত্র, উত্তরপত্র, বাংলা/English/আরবি header ও সরাসরি print/PDF।",
    PATH,
  ),
  keywords: [
    "মাদরাসা প্রশ্ন তৈরি",
    "মাদরাসা আরবি প্রশ্নপত্র",
    "আরবি প্রশ্নপত্র তৈরি",
    "দাখিল আরবি ১ম পত্র প্রশ্ন",
    "দাখিল আরবি ২য় পত্র প্রশ্ন",
    "আরবি মডেল প্রশ্নপত্র",
    "madrasah arabic question paper",
    "madrasa question maker",
    "arabic question paper maker bangladesh",
    "proshnobook",
  ],
  robots: { index: true, follow: true },
};

const faqs: [string, string][] = [
  [
    "মাদরাসা আরবি প্রশ্নপত্র কীভাবে তৈরি করব?",
    "Proshnobook.com-এ মাদরাসা প্রশ্ন তৈরির পেজে যান, শ্রেণি (দাখিল ৮ম অথবা ৯ম–১০ম) ও আরবি ১ম বা ২য় পত্র বেছে Auto Model চাপুন। Section অনুযায়ী সাজানো পূর্ণমান ১০০-এর সম্পূর্ণ model প্রশ্নপত্র এক click-এ editor-এ তৈরি হয়ে যাবে।",
  ],
  [
    "কোন কোন শ্রেণি ও পত্র চালু আছে?",
    "এখন দাখিল ৮ম শ্রেণি এবং দাখিল ৯ম–১০ম শ্রেণির আরবি ১ম পত্র ও আরবি ২য় পত্র চালু আছে। বাকি শ্রেণি ধীরে ধীরে যোগ হচ্ছে।",
  ],
  [
    "আরবি ১ম ও ২য় পত্রে MCQ আছে কি?",
    "না। মাদরাসা আরবি ১ম ও ২য় পত্রের পরীক্ষায় MCQ হয় না, তাই এখানে পুরো লিখিত model প্রশ্নপত্রই তৈরি হয় — ঠিক বোর্ড পরীক্ষার format-এ, section অনুযায়ী নম্বরসহ।",
  ],
  [
    "Auto Model ছাড়া নিজে প্রশ্ন বাছাই করা যায়?",
    "হ্যাঁ। Chapter/section থেকে নিজে প্রশ্ন বেছে নিয়েও প্রশ্নপত্র সাজানো যায়। সময় কম থাকলে Auto Model প্রতিবার section অনুযায়ী এলোমেলোভাবে নতুন model সাজিয়ে দেয়।",
  ],
  [
    "উত্তরপত্র পাওয়া যাবে কি?",
    "হ্যাঁ। Editor-এ উত্তরসহ version দেখা যায়, আর ছাত্রদের প্রশ্নপত্রে উত্তর লুকানো থাকে। ফলে একই প্রশ্নপত্র থেকে ছাত্রদের কপি ও শিক্ষকের উত্তরপত্র দুটোই পাওয়া যায়।",
  ],
  [
    "Header বাংলা, English বা আরবিতে করা যায়?",
    "হ্যাঁ। প্রশ্নপত্রের header এক click-এ বাংলা, English অথবা العربية format-এ বদলে নেওয়া যায় — প্রতিষ্ঠানের নাম, শ্রেণি, বিষয়, সময় ও পূর্ণমানসহ সব লেখা auto translate হয়ে যায়।",
  ],
  [
    "প্রশ্নপত্র print বা PDF করা যায়?",
    "হ্যাঁ। Editor-এ সাজিয়ে সরাসরি print করা যায় অথবা PDF download করে রাখা যায়। এক column ও দুই column — দুই layout-ই ব্যবহার করা যায়।",
  ],
  [
    "খরচ কেমন?",
    "প্রশ্ন অনুযায়ী খুব কম খরচে প্রশ্নপত্র তৈরি করা যায় (সংক্ষিপ্ত প্রশ্ন ৩০ পয়সা, সৃজনশীল/লিখিত প্রশ্ন ৫০ পয়সা)। Package থাকলে আলাদা খরচ লাগে না।",
  ],
];

const steps: [string, string][] = [
  ["মাদরাসা প্রশ্ন তৈরির পেজে যান", "Homepage থেকে “মাদরাসা প্রশ্ন তৈরি করুন” বেছে নিন।"],
  ["শ্রেণি ও পত্র বাছুন", "দাখিল ৮ম অথবা ৯ম–১০ম শ্রেণি, তারপর আরবি ১ম পত্র বা আরবি ২য় পত্র সিলেক্ট করুন।"],
  ["Auto Model চাপুন", "Section অনুযায়ী সাজানো পূর্ণমান ১০০, সময় ৩ ঘণ্টার সম্পূর্ণ লিখিত model প্রশ্নপত্র এক click-এ তৈরি হবে। চাইলে chapter/section থেকে নিজেও প্রশ্ন বাছাই করতে পারবেন।"],
  ["Editor-এ সাজান", "Header বাংলা/English/আরবি format-এ বদলান, এক বা দুই column layout বেছে নিন, উত্তরপত্র দেখে যাচাই করুন।"],
  ["Print বা PDF করুন", "সরাসরি print করুন অথবা PDF download করে পরীক্ষার জন্য তৈরি রাখুন।"],
];

export default function MadrasaArabicQuestionPaperPage() {
  const url = `${PUBLIC_SITE_ORIGIN}${PATH}`;
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <nav aria-label="অবস্থান">
        <Link className="qm-action-link" href="/">হোম</Link> / মাদরাসা আরবি প্রশ্নপত্র তৈরি
      </nav>

      <h1 className="text-3xl font-bold leading-snug">
        মাদরাসা আরবি প্রশ্নপত্র তৈরি — এক click-এ full model
      </h1>
      <p className="leading-8">
        বাংলাদেশে এই প্রথম মাদরাসা শিক্ষকদের জন্য আরবি প্রশ্নপত্র তৈরির সহজ ব্যবস্থা
        এনেছে <strong>Proshnobook.com</strong>। দাখিল ৮ম ও ৯ম–১০ম শ্রেণির আরবি ১ম
        পত্র ও আরবি ২য় পত্রের প্রশ্নপত্র এখন মিনিটেই তৈরি করা যায় — Auto Model-এ
        section অনুযায়ী সাজানো পূর্ণমান ১০০-এর সম্পূর্ণ লিখিত model, ঠিক বোর্ড
        পরীক্ষার format-এ। হাতে লিখে প্রশ্ন সাজানোর ঝামেলা ছাড়াই পরীক্ষার জন্য তৈরি
        প্রশ্নপত্র পেয়ে যাবেন।
      </p>
      <p>
        <Link className="qm-action-link" href={BUILDER}>
          এখনই মাদরাসা প্রশ্ন তৈরি করুন →
        </Link>
      </p>

      <section className="rounded-xl border p-5">
        <h2 className="text-xl font-bold">কোন শ্রেণি ও পত্রে প্রশ্নপত্র তৈরি করা যায়</h2>
        <ul className="mt-3 list-disc space-y-2 pl-6 leading-8">
          <li>
            <strong>দাখিল ৮ম শ্রেণি — আরবি ১ম পত্র:</strong> النص المدروس (৩২),
            النص غير المدروس (১৮), النظم (২০) ও اختبار المفردات والكتابة (৩০) —
            চার section-এ পূর্ণমান ১০০।
          </li>
          <li>
            <strong>দাখিল ৮ম শ্রেণি — আরবি ২য় পত্র:</strong> القواعد (৩০),
            اختبار القواعد (৩০) ও الترجمة والإنشاء (৪০) — তিন section-এ পূর্ণমান ১০০।
          </li>
          <li>
            <strong>দাখিল ৯ম–১০ম শ্রেণি — আরবি ১ম পত্র:</strong> النص المدروس,
            النص غير المدروس, قسم النظم, اختبار المفردات ও اختبار الكتابة —
            পাঁচ section-এর প্রতিটিতে ২০ নম্বর করে পূর্ণমান ১০০।
          </li>
          <li>
            <strong>দাখিল ৯ম–১০ম শ্রেণি — আরবি ২য় পত্র:</strong> القواعد (৫৫) ও
            الترجمة والإنشاء (৪৫) — দুই section-এ পূর্ণমান ১০০।
          </li>
        </ul>
        <p className="mt-3 leading-8">
          প্রতিটি model-এর সময় ৩ ঘণ্টা। বাকি শ্রেণির আরবি প্রশ্নপত্র ধীরে ধীরে যোগ হচ্ছে।
        </p>
      </section>

      <section className="rounded-xl border p-5">
        <h2 className="text-xl font-bold">কীভাবে আরবি প্রশ্নপত্র তৈরি করবেন</h2>
        <ol className="mt-3 list-decimal space-y-3 pl-6 leading-8">
          {steps.map(([title, body]) => (
            <li key={title}>
              <strong>{title}:</strong> {body}
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-xl border p-5">
        <h2 className="text-xl font-bold">কেন Proshnobook-এ মাদরাসা প্রশ্ন তৈরি করবেন</h2>
        <ul className="mt-3 list-disc space-y-2 pl-6 leading-8">
          <li>Auto Model প্রতিবার section অনুযায়ী এলোমেলোভাবে নতুন model সাজায়, তাই প্রতিবার আলাদা প্রশ্নপত্র পাওয়া যায়।</li>
          <li>আরবি ১ম ও ২য় পত্রে MCQ হয় না বলে পুরো লিখিত model-ই তৈরি হয় — বোর্ড format অনুযায়ী।</li>
          <li>Chapter/section থেকে নিজে প্রশ্ন বাছাই করার সুবিধাও আছে।</li>
          <li>ছাত্রদের কাগজে উত্তর লুকানো থাকে; শিক্ষকের জন্য উত্তরসহ version editor-এ দেখা যায়।</li>
          <li>Header বাংলা, English ও العربية — তিন format-এই এক click-এ বদলানো যায়।</li>
          <li>এক column ও দুই column layout, সরাসরি print ও PDF download।</li>
          <li>প্রশ্ন অনুযায়ী খুব কম খরচ; package থাকলে আলাদা খরচ নেই।</li>
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-bold">সাধারণ জিজ্ঞাসা</h2>
        {faqs.map(([q, a]) => (
          <section key={q} className="rounded-xl border p-5">
            <h3 className="text-lg font-bold">{q}</h3>
            <p className="mt-2 leading-8">{a}</p>
          </section>
        ))}
      </section>

      <section className="rounded-xl border p-5">
        <h2 className="text-xl font-bold">এখনই শুরু করুন</h2>
        <p className="mt-2 leading-8">
          মাদরাসা আরবি প্রশ্নপত্র তৈরি করতে সরাসরি প্রশ্ন তৈরির পেজে যান। সাধারণ
          প্রশ্নপত্র তৈরির নিয়ম জানতে{" "}
          <Link className="underline" href="/question-paper-guide">
            প্রশ্নপত্র তৈরির নির্দেশিকা
          </Link>{" "}
          দেখুন।
        </p>
        <p className="mt-3">
          <Link className="qm-action-link" href={BUILDER}>
            মাদরাসা প্রশ্ন তৈরি করুন →
          </Link>
        </p>
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLd([
            {
              "@context": "https://schema.org",
              "@type": "WebPage",
              name: "মাদরাসা আরবি প্রশ্নপত্র তৈরি — এক click-এ full model",
              url,
              inLanguage: "bn-BD",
              description:
                "দাখিল ৮ম ও ৯ম–১০ম শ্রেণির আরবি ১ম ও ২য় পত্রের পূর্ণমান ১০০-এর লিখিত model প্রশ্নপত্র Auto Model-এ মিনিটেই তৈরি করুন।",
              isPartOf: { "@type": "WebSite", name: "Proshnobook", url: PUBLIC_SITE_ORIGIN },
            },
            {
              "@context": "https://schema.org",
              "@type": "SoftwareApplication",
              name: "Proshnobook — মাদরাসা আরবি প্রশ্নপত্র তৈরি",
              applicationCategory: "EducationalApplication",
              operatingSystem: "Web",
              url,
              inLanguage: "bn-BD",
              offers: { "@type": "Offer", priceCurrency: "BDT", price: "0.30" },
            },
            {
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: faqs.map(([q, a]) => ({
                "@type": "Question",
                name: q,
                acceptedAnswer: { "@type": "Answer", text: a },
              })),
            },
            {
              "@context": "https://schema.org",
              "@type": "HowTo",
              name: "কীভাবে মাদরাসা আরবি প্রশ্নপত্র তৈরি করবেন",
              inLanguage: "bn-BD",
              step: steps.map(([title, body], i) => ({
                "@type": "HowToStep",
                position: i + 1,
                name: title,
                text: body,
              })),
            },
            {
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "হোম", item: PUBLIC_SITE_ORIGIN },
                { "@type": "ListItem", position: 2, name: "মাদরাসা আরবি প্রশ্নপত্র তৈরি", item: url },
              ],
            },
          ]),
        }}
      />
    </main>
  );
}
