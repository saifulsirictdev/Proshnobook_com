import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Database, FilePlus2, FileText, FileUp, GraduationCap, Layers, LayoutTemplate, Search, Radio, Mic } from "lucide-react";
import LibraryBrowser from "@/components/ready-papers/library-browser";
import type { LibraryFilters, LibraryPaper } from "@/lib/ready-library-search";
import type { ReadyCatalog } from "@/components/ready-papers/class-subject";

export default function PdfLibraryHome({ papers, catalog, initial }: {
  papers: LibraryPaper[] | null;
  catalog: ReadyCatalog;
  initial: LibraryFilters;
}) {
  return (
    <div className="rp-root ph-home">
      <header className="ph-intro">
        <div className="ph-intro-copy">
          <span className="ph-eyebrow"><span aria-hidden="true" /> আপনার প্রশ্নপত্র তৈরির সহজ ঠিকানা</span>
          <h1>সঠিক প্রশ্ন খুঁজুন।<br /><span>নিজের মতো সাজান।</span></h1>
          <p>বোর্ড ও স্কুলের PDF থেকে পৃষ্ঠা বেছে নিন, নিজের প্রতিষ্ঠানের হেডার দিন। তৈরি করুন আপনার প্রয়োজনের প্রশ্নপত্র।</p>
          <a className="ph-browse-link" href="#paper-library">প্রশ্নপত্রের সংগ্রহ দেখুন <ArrowDown size={16} aria-hidden="true" /></a>
        </div>
        <aside className="ph-workflow" aria-label="প্রশ্নপত্র তৈরির তিন ধাপ">
          <div className="ph-workflow-heading"><span className="ph-workflow-icon"><FileText size={21} aria-hidden="true" /></span><div><strong>একটি প্রশ্নপত্র, আপনার পরিচয়ে</strong><small>বেছে নিন · সাজিয়ে নিন · প্রিন্ট করুন</small></div></div>
          <ol>
            <li><span className="ph-step-icon"><Search size={18} aria-hidden="true" /></span><div><strong>প্রশ্নপত্র খুঁজুন</strong><small>শ্রেণি, বিষয় বা বছর দিয়ে</small></div><span className="ph-step-no">০১</span></li>
            <li><span className="ph-step-icon"><Layers size={18} aria-hidden="true" /></span><div><strong>প্রয়োজনের পৃষ্ঠা বাছুন</strong><small>পছন্দের পৃষ্ঠাগুলো একসাথে সাজান</small></div><span className="ph-step-no">০২</span></li>
            <li><span className="ph-step-icon"><LayoutTemplate size={18} aria-hidden="true" /></span><div><strong>নিজের হেডার দিয়ে প্রিন্ট করুন</strong><small>প্রতিষ্ঠানের নাম ও পরীক্ষার তথ্যসহ</small></div><span className="ph-step-no">০৩</span></li>
          </ol>
        </aside>
      </header>

      <section className="ph-create" aria-label="প্রশ্নপত্র তৈরির পদ্ধতি">
        <Link href="/question-builder/voice" className="ph-create-card ph-create-voice">
          <span className="ph-create-icon"><Mic size={26} aria-hidden="true" /></span>
          <span className="ph-create-copy"><small>নির্দেশ দিন, প্রশ্ন তৈরি করুন</small><strong>কথা বলে প্রশ্ন বানান</strong><span>কথা বলে বা লিখে নির্দেশ দিন, Preview দেখে Editor-এ নিন</span></span>
          <ArrowUpRight className="ph-create-arrow" size={23} aria-hidden="true" />
        </Link>

        <Link href="/question-builder" className="ph-create-card ph-create-database">
          <span className="ph-create-icon"><Database size={26} aria-hidden="true" /></span>
          <span className="ph-create-copy"><small>প্রশ্ন বেছে তৈরি করুন</small><strong>ডাটাবেজ থেকে প্রশ্ন তৈরি করুন</strong><span>MCQ, সৃজনশীল ও সংক্ষিপ্ত প্রশ্ন সাজান</span></span>
          <ArrowUpRight className="ph-create-arrow" size={23} aria-hidden="true" />
        </Link>
        <Link href="/ready-papers" className="ph-create-card ph-create-pdf">
          <span className="ph-create-icon"><FileText size={26} aria-hidden="true" /></span>
          <span className="ph-create-copy"><small>মূল প্রশ্নপত্র থেকে তৈরি করুন</small><strong>PDF থেকে প্রশ্ন তৈরি করুন</strong><span>প্রশ্নপত্র দেখুন, পৃষ্ঠা বাছুন, প্রিন্ট করুন</span></span>
          <ArrowUpRight className="ph-create-arrow" size={23} aria-hidden="true" />
        </Link>
        <Link href="/question-builder/docx" className="ph-create-card ph-create-docx">
          <span className="ph-create-icon"><FileUp size={26} aria-hidden="true" /></span>
          <span className="ph-create-copy"><small>নিজের ফাইল থেকে তৈরি করুন</small><strong>নিজের docx থেকে প্রশ্ন বানান</strong><span>Word (.docx) আপলোড বা লেখা পেস্ট করে প্রশ্নপত্র তৈরি করুন</span></span>
          <ArrowUpRight className="ph-create-arrow" size={23} aria-hidden="true" />
        </Link>
        <Link href="/online-exams" className="ph-create-card ph-create-online">
          <span className="ph-create-icon"><Radio size={26} aria-hidden="true" /></span>
          <span className="ph-create-copy"><small>Take Online Exam</small><strong>অনলাইন পরীক্ষা নিন</strong><span>পরীক্ষা তৈরি করুন, লিংক দিন, ফলাফল দেখুন</span></span>
          <ArrowUpRight className="ph-create-arrow" size={23} aria-hidden="true" />
        </Link>
        <Link href="/question-builder?category=Madrasa" className="ph-create-card ph-create-madrasa">
          <span className="ph-create-icon"><GraduationCap size={26} aria-hidden="true" /></span>
          <span className="ph-create-copy"><small>আরবি প্রশ্ন তৈরি করুন</small><strong>মাদরাসা প্রশ্ন তৈরি করুন</strong><span>দাখিল ৮ম ও ৯ম–১০ম আরবি ১ম/২য় পত্র — এক click-এ full model</span></span>
          <ArrowUpRight className="ph-create-arrow" size={23} aria-hidden="true" />
        </Link>
      </section>
      <p className="ph-madrasa-seo-link">
        <Link href="/madrasa-arabic-question-paper">মাদরাসা আরবি প্রশ্নপত্র তৈরি সম্পর্কে বিস্তারিত জানুন →</Link>
      </p>

      <section className="ph-library-section" id="paper-library" aria-labelledby="ph-library-title">
        <div className="ph-section-heading">
          <div><span className="ph-kicker">প্রশ্নপত্রের সংগ্রহ</span><h2 id="ph-library-title">বিগত সালের বোর্ড প্রশ্নপত্র থেকে প্রশ্ন তৈরি করুন মিনিটে</h2><p>উপলব্ধ বোর্ড প্রশ্ন ও স্কুলের মডেল টেস্ট থেকে বেছে নিন।</p></div>
          <Link href="/ready-papers/saved" className="ph-saved-link"><BookOpen size={17} aria-hidden="true" /> আমার প্রশ্নপত্র <ArrowUpRight size={16} aria-hidden="true" /></Link>
        </div>
        {papers === null ? (
          <div className="rp-panel ph-load-error" role="alert"><FileText size={28} aria-hidden="true" /><h3>প্রশ্নপত্রের সংগ্রহ লোড করা যায়নি</h3><p>কিছুক্ষণ পরে আবার চেষ্টা করুন। প্রশ্ন তৈরির অন্য পদ্ধতিগুলো ব্যবহার করতে পারেন।</p><Link href="/">আবার চেষ্টা করুন <ArrowRight size={16} aria-hidden="true" /></Link></div>
        ) : (
          <LibraryBrowser key={JSON.stringify(initial)} papers={papers} catalog={catalog} initial={initial} />
        )}
      </section>

      <aside className="ph-upload">
        <span className="ph-upload-icon"><FilePlus2 size={26} aria-hidden="true" /></span>
        <div><h2>নিজের PDF আছে?</h2><p>নিজের ফাইল আপলোড করে প্রয়োজনের পৃষ্ঠা বেছে প্রশ্নপত্র তৈরি করুন।</p></div>
        <Link href="/ready-papers/upload">নিজের PDF ব্যবহার করুন <ArrowUpRight size={18} aria-hidden="true" /></Link>
      </aside>

    </div>
  );
}
