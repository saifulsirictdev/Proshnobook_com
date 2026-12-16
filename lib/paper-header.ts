import { z } from "zod";
import type { PaperSettings } from "@/lib/paper-builder";
export const headerFieldDefinitions = [
  ["institute", "Institute Name", "প্রতিষ্ঠানের নাম"],
  ["program", "Program", "পরীক্ষা / প্রোগ্রামের নাম"],
  ["class", "Class/Exam", "শ্রেণি / পরীক্ষা"],
  ["subject", "Subject/Syllabus", "বিষয় / সিলেবাস"],
  ["subjectCode", "Subject Code", "বিষয় কোড"],
  ["setCode", "Set Code", "সেট ক"],
  ["time", "Time", "৩০ মিনিট"],
  ["fullMarks", "Full Marks", "৫০"],
  ["questionType", "Question Type", "বহুনির্বাচনি"],
  ["note", "Note", "বিশেষ দ্রষ্টব্য: সঠিক উত্তরের বৃত্তটি ভরাট করো।"],
  [
    "extraInfo",
    "Extra Info",
    "প্রশ্নপত্রে কোনো প্রকার দাগ/চিহ্ন দেয়া যাবে না।",
  ],
  [
    "addNew",
    "Add New",
    "ব্যাচ, তারিখ, মোবাইল নম্বর, ঠিকানা, ব্র্যান্ডিং ইত্যাদি",
  ],
  [
    "studentName",
    "Student Name",
    "পরীক্ষার্থীর নাম: ................................",
  ],
  ["studentRoll", "Student Roll", "রোল: ................"],
] as const;
export type HeaderKey = (typeof headerFieldDefinitions)[number][0];
const entry = z.object({ enabled: z.boolean(), value: z.string().max(2000) });
const baseFields = Object.fromEntries(
  headerFieldDefinitions.map(([key, , hint]) => [
    key,
    {
      enabled: !["class", "addNew", "studentName", "studentRoll"].includes(key),
      value:
        key === "institute"
          ? "আপনার প্রতিষ্ঠানের নাম"
          : key === "program"
            ? "মডেল টেস্ট"
            : key === "subject"
              ? "বিষয় / সিলেবাস"
              : key === "subjectCode"
                ? "১০১"
                : key === "fullMarks"
                  ? "৫০"
                  : hint,
    },
  ]),
) as Record<HeaderKey, z.infer<typeof entry>>;
export const headerLanguages = ["bn", "en", "ar"] as const;
export type HeaderLanguage = (typeof headerLanguages)[number];
/** Default header label texts per format. Values (default or
 * user-entered) translate best-effort via translateHeaderText. */
export const headerLabels: Record<
  HeaderLanguage,
  {
    class: string; subject: string; subjectCode: string; set: string;
    time: string; fullMarks: string; exam: string; date: string;
    roll: string; name: string; section: string; branch: string;
    obtainedMarks: string; notSet: string;
  }
> = {
  bn: {
    class: "শ্রেণি", subject: "বিষয়", subjectCode: "বিষয় কোড", set: "সেট",
    time: "সময়", fullMarks: "পূর্ণমান", exam: "পরীক্ষা", date: "তারিখ",
    roll: "রোল", name: "নাম", section: "বিভাগ", branch: "শাখা",
    obtainedMarks: "প্রাপ্ত নম্বর", notSet: "নির্ধারিত নয়",
  },
  en: {
    class: "Class", subject: "Subject", subjectCode: "Subject Code", set: "Set",
    time: "Time", fullMarks: "Full Marks", exam: "Exam", date: "Date",
    roll: "Roll", name: "Name", section: "Section", branch: "Branch",
    obtainedMarks: "Marks Obtained", notSet: "Not set",
  },
  ar: {
    class: "الصف", subject: "المادة", subjectCode: "رمز المادة", set: "المجموعة",
    time: "الوقت", fullMarks: "الدرجات الكاملة", exam: "الامتحان", date: "التاريخ",
    roll: "الرقم", name: "الاسم", section: "الشعبة", branch: "الفرع",
    obtainedMarks: "الدرجات المحصلة", notSet: "غير محدد",
  },
};
/** Best-effort full header translation (owner request 2026-12-16):
 * switching বাংলা/English/العربية translates ALL header text, not only
 * untouched defaults. Known phrases (classes, catalog subjects, exam
 * names, notes, institution words) translate exactly and reversibly;
 * other text gets word-by-word dictionary replacement for common
 * header words plus numeral conversion. Unknown proper nouns are left
 * unchanged rather than garbled. Stored values are never rewritten —
 * translation happens at render time, so switching back restores the
 * original text. */

type Triple = [bn: string, en: string, ar: string];

const PHRASES: Triple[] = [
  // Defaults / placeholders
  ["আপনার প্রতিষ্ঠানের নাম", "Your Institution Name", "اسم مؤسستك"],
  ["প্রশ্নবুক.কম উচ্চ বিদ্যালয় ও কলেজ", "Proshnobook.com High School and College", "مدرسة وكلية برشنوبوك.كوم الثانوية"],
  ["মডেল টেস্ট", "Model Test", "اختبار نموذجي"],
  ["শ্রেণি / পরীক্ষা", "Class / Exam", "الصف / الامتحان"],
  ["বিষয় / সিলেবাস", "Subject / Syllabus", "المادة / المنهج"],
  ["সেট ক", "Set Ka", "المجموعة ك"],
  ["বহুনির্বাচনি", "Multiple Choice", "اختيار من متعدد"],
  ["বিশেষ দ্রষ্টব্য: সঠিক উত্তরের বৃত্তটি ভরাট করো।", "Note: Fill in the circle for the correct answer.", "ملاحظة: املأ دائرة الإجابة الصحيحة."],
  ["প্রশ্নপত্রে কোনো প্রকার দাগ/চিহ্ন দেয়া যাবে না।", "Do not make any mark or sign on the question paper.", "لا تضع أي علامة على ورقة الأسئلة."],
  ["ব্যাচ, তারিখ, মোবাইল নম্বর, ঠিকানা, ব্র্যান্ডিং ইত্যাদি", "Batch, date, mobile number, address, branding, etc.", "الدفعة، التاريخ، رقم الجوال، العنوان، العلامة التجارية، إلخ"],
  ["পরীক্ষার্থীর নাম", "Student Name", "اسم الطالب"],
  ["নির্ভুল প্রশ্নে হোক শ্রেষ্ঠ প্রস্তুতি", "Accurate questions for the best preparation", "أسئلة دقيقة لأفضل استعداد"],
  ["শ্রেণি নির্ধারিত নয়", "Class not set", "الصف غير محدد"],
  ["বিষয় নির্ধারিত নয়", "Subject not set", "المادة غير محددة"],
  ["নির্ধারিত নয়", "Not set", "غير محدد"],
  // Exam names
  ["মডেল টেস্ট — অনুশীলন", "Model Test — Practice", "اختبار نموذجي — تدريب"],
  ["অর্ধ-বার্ষিক পরীক্ষা", "Half-Yearly Examination", "امتحان نصف السنة"],
  ["অর্ধ বার্ষিক পরীক্ষা", "Half-Yearly Examination", "امتحان نصف السنة"],
  ["বার্ষিক পরীক্ষা", "Annual Examination", "الامتحان السنوي"],
  ["অর্ধ বার্ষিক/বার্ষিক পরীক্ষা", "Half-Yearly/Annual Examination", "امتحان نصف السنة/السنوي"],
  ["নির্বাচনি পরীক্ষা", "Test Examination", "الامتحان التجريبي"],
  ["প্রাক-নির্বাচনি পরীক্ষা", "Pre-Test Examination", "الامتحان ما قبل التجريبي"],
  ["প্রথম সাময়িক পরীক্ষা", "First Term Examination", "امتحان الفصل الأول"],
  ["দ্বিতীয় সাময়িক পরীক্ষা", "Second Term Examination", "امتحان الفصل الثاني"],
  ["তৃতীয় সাময়িক পরীক্ষা", "Third Term Examination", "امتحان الفصل الثالث"],
  ["সাময়িক পরীক্ষা", "Term Examination", "امتحان فصلي"],
  ["মাসিক পরীক্ষা", "Monthly Examination", "الامتحان الشهري"],
  ["সাপ্তাহিক পরীক্ষা", "Weekly Examination", "الامتحان الأسبوعي"],
  ["শ্রেণি পরীক্ষা", "Class Test", "اختبار الصف"],
  ["অধ্যায়ভিত্তিক পরীক্ষা", "Chapter-wise Examination", "امتحان حسب الفصول"],
  ["বোর্ড পরীক্ষা", "Board Examination", "امتحان المجلس"],
  ["ভর্তি পরীক্ষা", "Admission Test", "امتحان القبول"],
  ["অনুশীলনী পরীক্ষা", "Practice Examination", "امتحان تدريبي"],
  // Subjects (catalog)
  ["আরবি ১ম পত্র (আল-লুগাতুল আরাবিয়্যাতুল ইত্তিসালিয়্যাহ)", "Arabic 1st Paper", "اللغة العربية: الورقة الأولى"],
  ["আরবি ২য় পত্র (কাওয়াইদুল লুগাতিল আরাবিয়্যাহ)", "Arabic 2nd Paper", "اللغة العربية: الورقة الثانية"],
  ["আরবি ২য় পত্র (কাওয়াইদুল লুগাতিল আরাবিয়্যাহ)", "Arabic 2nd Paper", "اللغة العربية: الورقة الثانية"],
  ["আরবি ১ম পত্র", "Arabic 1st Paper", "اللغة العربية: الورقة الأولى"],
  ["আরবি ২য় পত্র", "Arabic 2nd Paper", "اللغة العربية: الورقة الثانية"],
  ["আরবি সাহিত্য", "Arabic Literature", "الأدب العربي"],
  ["আরবি সাহিত্য (আল-লুগাতুল আরাবিয়্যাতুল ইত্তিসালিয়্যাহ)", "Arabic Literature", "الأدب العربي"],
  ["আরবি সাহিত্যের ইতিহাস", "History of Arabic Literature", "تاريخ الأدب العربي"],
  ["কুরআন মাজিদ", "Quran Majid", "القرآن المجيد"],
  ["হাদিস ও উসুলুল হাদিস", "Hadith and Usulul Hadith", "الحديث وأصول الحديث"],
  ["আল-ফিকহ ১ম পত্র (শরহে বেকায়া)", "Al-Fiqh 1st Paper", "الفقه: الورقة الأولى"],
  ["আল-ফিকহ ২য় পত্র (উসুলুল ফিকহ ও ফারায়েজ)", "Al-Fiqh 2nd Paper", "الفقه: الورقة الثانية"],
  ["তাজভিদ (মুজাব্বিদ বিভাগ)", "Tajweed", "التجويد"],
  ["কুরআন মাজিদ ও তাজভিদ", "Quran Majid and Tajweed", "القرآن المجيد والتجويد"],
  ["হাদিস শরিফ", "Hadith Sharif", "الحديث الشريف"],
  ["আকাইদ ও ফিকহ", "Aqaid and Fiqh", "العقائد والفقه"],
  ["বালাগাত ও মানতিক", "Balagat and Mantiq", "البلاغة والمنطق"],
  ["ইসলামের ইতিহাস", "History of Islam", "تاريخ الإسلام"],
  ["তাজভিদ নসর ও নজম (মুজাব্বিদ বিভাগ)", "Tajweed Nasr and Nazm", "التجويد نثرا ونظما"],
  ["বাংলা ১ম পত্র", "Bangla 1st Paper", "اللغة البنغالية: الورقة الأولى"],
  ["বাংলা ২য় পত্র", "Bangla 2nd Paper", "اللغة البنغالية: الورقة الثانية"],
  ["ইংরেজি প্রথম পত্র", "English 1st Paper", "اللغة الإنجليزية: الورقة الأولى"],
  ["ইংরেজি দ্বিতীয় পত্র", "English 2nd Paper", "اللغة الإنجليزية: الورقة الثانية"],
  ["ইংরেজি ১ম পত্র", "English 1st Paper", "اللغة الإنجليزية: الورقة الأولى"],
  ["ইংরেজি ২য় পত্র", "English 2nd Paper", "اللغة الإنجليزية: الورقة الثانية"],
  ["বাংলা", "Bangla", "اللغة البنغالية"],
  ["ইংরেজি", "English", "اللغة الإنجليزية"],
  ["গণিত", "Mathematics", "الرياضيات"],
  ["উচ্চতর গণিত", "Higher Mathematics", "الرياضيات العليا"],
  ["সাধারণ গণিত", "General Mathematics", "الرياضيات العامة"],
  ["বিজ্ঞান", "Science", "العلوم"],
  ["পদার্থবিজ্ঞান", "Physics", "الفيزياء"],
  ["রসায়ন", "Chemistry", "الكيمياء"],
  ["জীববিজ্ঞান", "Biology", "علم الأحياء"],
  ["তথ্য ও যোগাযোগ প্রযুক্তি", "Information and Communication Technology", "تقنية المعلومات والاتصالات"],
  ["বাংলাদেশ ও বিশ্বপরিচয়", "Bangladesh and Global Studies", "بنغلاديش والدراسات العالمية"],
  ["বাংলাদেশের ইতিহাস ও বিশ্বসভ্যতা", "History of Bangladesh and World Civilization", "تاريخ بنغلاديش وحضارة العالم"],
  ["ইসলাম ও নৈতিক শিক্ষা", "Islam and Moral Education", "الإسلام والتربية الأخلاقية"],
  ["ইসলাম শিক্ষা", "Islamic Studies", "الدراسات الإسلامية"],
  ["হিন্দুধর্ম ও নৈতিক শিক্ষা", "Hindu Religion and Moral Education", "الديانة الهندوسية والتربية الأخلاقية"],
  ["হিসাববিজ্ঞান", "Accounting", "المحاسبة"],
  ["ফিন্যান্স ও ব্যাংকিং", "Finance and Banking", "المالية والمصارف"],
  ["ব্যবসায় উদ্যোগ", "Business Entrepreneurship", "ريادة الأعمال"],
  ["ব্যবসায় সংগঠন ও ব্যবস্থাপনা", "Business Organization and Management", "تنظيم الأعمال وإدارتها"],
  ["কৃষি শিক্ষা", "Agriculture Studies", "الدراسات الزراعية"],
  ["গার্হস্থ্য বিজ্ঞান", "Home Science", "الاقتصاد المنزلي"],
  ["শারীরিক শিক্ষা ও স্বাস্থ্য", "Physical Education and Health", "التربية البدنية والصحة"],
  ["চারু ও কারুকলা", "Arts and Crafts", "الفنون والحرف"],
  ["সমাজবিজ্ঞান", "Sociology", "علم الاجتماع"],
  ["অর্থনীতি", "Economics", "الاقتصاد"],
  ["পৌরনীতি ও সুশাসন", "Civics and Good Governance", "التربية المدنية والحكم الرشيد"],
  ["ইতিহাস", "History", "التاريخ"],
  ["ভূগোল ও পরিবেশ", "Geography and Environment", "الجغرافيا والبيئة"],
  ["মনোবিজ্ঞান", "Psychology", "علم النفس"],
  ["যুক্তিবিদ্যা", "Logic", "المنطق"],
  ["পরিসংখ্যান", "Statistics", "الإحصاء"],
  ["সমাজকর্ম", "Social Work", "العمل الاجتماعي"],
  ["উৎপাদন ব্যবস্থাপনা ও বিপণন", "Production Management and Marketing", "إدارة الإنتاج والتسويق"],
  ["বাংলা (চারুপাঠ) / বাংলা ১ম পত্র", "Bangla 1st Paper", "اللغة البنغالية: الورقة الأولى"],
  ["বাংলা সহপাঠ", "Bangla Supplementary Reading", "القراءة التكميلية البنغالية"],
  ["বাংলা ভাষার ব্যাকরণ ও নির্মিতি", "Bangla Grammar and Composition", "قواعد اللغة البنغالية والإنشاء"],
  ["বাংলাদেশ ও বিশ্ব পরিচয়", "Bangladesh and Global Studies", "بنغلاديش والدراسات العالمية"],
  ["কৃষিশিক্ষা", "Agriculture Studies", "الدراسات الزراعية"],
  ["ক্যারিয়ার শিক্ষা", "Career Education", "التربية المهنية"],
  ["খ্রীষ্টধর্ম শিক্ষা", "Christian Religion Education", "التربية الدينية المسيحية"],
  ["বৌদ্ধধর্ম শিক্ষা", "Buddhist Religion Education", "التربية الدينية البوذية"],
  ["হিন্দুধর্ম শিক্ষা", "Hindu Religion Education", "التربية الدينية الهندوسية"],
  ["পৌরনীতি ও নাগরিকতা", "Civics and Citizenship", "التربية المدنية والمواطنة"],
  ["শারীরিক শিক্ষা, স্বাস্থ্যবিজ্ঞান ও খেলাধুলা", "Physical Education, Health Science and Sports", "التربية البدنية وعلوم الصحة والرياضة"],
  ["গার্হস্থ্যবিজ্ঞান", "Home Science", "الاقتصاد المنزلي"],
  ["ইসলামের ইতিহাস ও সংস্কৃতি", "History and Culture of Islam", "تاريخ الإسلام وثقافته"],
  ["আরবি", "Arabic", "اللغة العربية"],
  ["পালি", "Pali", "اللغة البالية"],
  ["সংস্কৃত", "Sanskrit", "اللغة السنسكريتية"],
  ["সংগীত", "Music", "الموسيقى"],
  ["ভূগোল", "Geography", "الجغرافيا"],
  // Common note/instruction phrases
  ["সব প্রশ্নের উত্তর দিতে হবে", "Answer all questions", "أجب عن جميع الأسئلة"],
  ["যেকোনো প্রশ্নের উত্তর দাও", "Answer any question", "أجب عن أي سؤال"],
  ["ডান পাশের সংখ্যা প্রশ্নের পূর্ণমান জ্ঞাপক", "The figures in the right margin indicate full marks", "الأرقام في الهامش الأيمن تدل على الدرجات الكاملة"],
  ["প্রশ্নপত্রে কোনো দাগ দেওয়া যাবে না", "Do not make any mark on the question paper", "لا تضع أي علامة على ورقة الأسئلة"],
  // Institution / common words (also used word-by-word)
  ["উচ্চ বিদ্যালয় ও কলেজ", "High School and College", "المدرسة الثانوية والكلية"],
  ["উচ্চ বিদ্যালয়", "High School", "المدرسة الثانوية"],
  ["বিদ্যালয় ও কলেজ", "School and College", "المدرسة والكلية"],
  ["মহাবিদ্যালয়", "College", "الكلية"],
  ["বিশ্ববিদ্যালয়", "University", "الجامعة"],
  ["মাদরাসা", "Madrasah", "مدرسة"],
  ["মাদ্রাসা", "Madrasah", "مدرسة"],
  ["বিদ্যালয়", "School", "مدرسة"],
  ["কলেজ", "College", "كلية"],
  ["একাডেমি", "Academy", "أكاديمية"],
  ["ইনস্টিটিউট", "Institute", "معهد"],
  ["প্রতিষ্ঠান", "Institution", "مؤسسة"],
];

const WORDS: Triple[] = [
  ["পরীক্ষা", "Examination", "امتحان"],
  ["প্রশ্নপত্র", "Question Paper", "ورقة الأسئلة"],
  ["প্রশ্ন", "Question", "سؤال"],
  ["উত্তর", "Answer", "إجابة"],
  ["শ্রেণি", "Class", "الصف"],
  ["বিষয়", "Subject", "المادة"],
  ["সময়", "Time", "الوقت"],
  ["পূর্ণমান", "Full Marks", "الدرجات الكاملة"],
  ["নম্বর", "Number", "الرقم"],
  ["নাম", "Name", "الاسم"],
  ["রোল", "Roll", "الرقم"],
  ["তারিখ", "Date", "التاريخ"],
  ["বিভাগ", "Section", "الشعبة"],
  ["শাখা", "Branch", "الفرع"],
  ["সেট", "Set", "المجموعة"],
  ["কোড", "Code", "الرمز"],
  ["ঘণ্টা", "hours", "ساعات"],
  ["মিনিট", "minutes", "دقائق"],
  ["সৃজনশীল", "Creative", "إبداعي"],
  ["সংক্ষিপ্ত", "Short", "قصير"],
  ["লিখিত", "Written", "تحريري"],
  ["অনুশীলন", "Practice", "تدريب"],
  ["বার্ষিক", "Annual", "السنوي"],
  ["সাময়িক", "Term", "فصلي"],
  ["ব্যাচ", "Batch", "الدفعة"],
  ["মোবাইল", "Mobile", "الجوال"],
  ["ঠিকানা", "Address", "العنوان"],
  ["সঠিক", "Correct", "الصحيحة"],
  ["বিশেষ", "Special", "خاصة"],
  ["দ্রষ্টব্য", "Note", "ملاحظة"],
  ["প্রাপ্ত", "Obtained", "المحصلة"],
  ["সাধারণ", "General", "عام"],
  ["বিজ্ঞান", "Science", "العلوم"],
  ["মানবিক", "Humanities", "الإنسانيات"],
  ["ব্যবসায়", "Business", "الأعمال"],
  ["দাখিল", "Dakhil", "الداخل"],
  ["আলিম", "Alim", "العالم"],
  ["ফাজিল", "Fazil", "الفاضل"],
  ["কামিল", "Kamil", "الكامل"],
  ["ইবতিদায়ি", "Ibtidai", "الابتدائي"],
  ["প্রথম", "First", "الأول"],
  ["দ্বিতীয়", "Second", "الثاني"],
  ["তৃতীয়", "Third", "الثالث"],
  ["পত্র", "Paper", "الورقة"],
  ["এবং", "and", "و"],
  ["ও", "and", "و"],
];

const LANG_INDEX: Record<HeaderLanguage, number> = { bn: 0, en: 1, ar: 2 };
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function convertHeaderDigits(
  value: string,
  language: HeaderLanguage,
): string {
  const target = language === "bn" ? BN_DIGITS : language === "ar" ? AR_DIGITS : "0123456789";
  return value.replace(/[০-৯٠-٩0-9]/g, (d) => {
    const n =
      BN_DIGITS.indexOf(d) >= 0
        ? BN_DIGITS.indexOf(d)
        : AR_DIGITS.indexOf(d) >= 0
          ? AR_DIGITS.indexOf(d)
          : Number(d);
    return target[n];
  });
}

const BN_ORDINALS = [
  "প্রথম", "দ্বিতীয়", "তৃতীয়", "চতুর্থ", "পঞ্চম", "ষষ্ঠ",
  "সপ্তম", "অষ্টম", "নবম", "দশম", "একাদশ", "দ্বাদশ",
];
const BN_ORDINAL_SUFFIX = [
  "১ম", "২য়", "৩য়", "৪র্থ", "৫ম", "৬ষ্ঠ",
  "৭ম", "৮ম", "৯ম", "১০ম", "১১শ", "১২শ",
];
const AR_ORDINALS = [
  "الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس",
  "السابع", "الثامن", "التاسع", "العاشر", "الحادي عشر", "الثاني عشر",
];

/** Class label in the target language for grade 1-12, optionally
 * Madrasah level (দাখিল/আলিম). Returns null when not a class label. */
function classLabel(
  grade: number,
  level: "dakhil" | "alim" | null,
  language: HeaderLanguage,
): string {
  if (language === "en")
    return `${level === "dakhil" ? "Dakhil " : level === "alim" ? "Alim " : ""}Class ${grade}`;
  if (language === "ar")
    return `${level === "dakhil" ? "الداخل: " : level === "alim" ? "العالم: " : ""}الصف ${AR_ORDINALS[grade - 1]}`;
  return level
    ? `${level === "dakhil" ? "দাখিল" : "আলিম"} ${BN_ORDINAL_SUFFIX[grade - 1]} শ্রেণি`
    : `${BN_ORDINALS[grade - 1]} শ্রেণি`;
}

function translateClassText(
  value: string,
  language: HeaderLanguage,
): string | null {
  const v = value.trim();
  // Madrasah ranges: দাখিল ৯ম - ১০ম শ্রেণি / Dakhil Class 9–10 / الداخل: الصفوف ٩–١٠
  const range =
    /^(?:দাখিল|আলিম|Dakhil|Alim|الداخل:?|العالم:?)?\s*(?:শ্রেণি|Class|الصفوف)?\s*([০-৯0-9٠-٩]+)(?:ম|শ|ষ্ঠ|র্থ|য়)?\s*[-–—]\s*([০-৯0-9٠-٩]+)(?:ম|শ|ষ্ঠ|র্থ|য়)?\s*(?:শ্রেণি)?$/i.exec(v);
  const level = /দাখিল|Dakhil|الداخل/i.test(v)
    ? "dakhil"
    : /আলিম|Alim|العالم/i.test(v)
      ? "alim"
      : null;
  const num = (s: string) =>
    Number(convertHeaderDigits(s, "en"));
  if (range && (level || /শ্রেণি|Class|الصفوف/i.test(v))) {
    const a = num(range[1]);
    const b = num(range[2]);
    if (a >= 1 && b <= 12 && a < b) {
      if (language === "en")
        return `${level === "dakhil" ? "Dakhil " : level === "alim" ? "Alim " : ""}Class ${a}–${b}`;
      if (language === "ar")
        return `${level === "dakhil" ? "الداخل: " : level === "alim" ? "العالم: " : ""}الصفوف ${convertHeaderDigits(String(a), "ar")}–${convertHeaderDigits(String(b), "ar")}`;
      return `${level === "dakhil" ? "দাখিল " : level === "alim" ? "আলিম " : ""}${BN_ORDINAL_SUFFIX[a - 1]} - ${BN_ORDINAL_SUFFIX[b - 1]} শ্রেণি`;
    }
  }
  // Single class: দাখিল ৮ম শ্রেণি / অষ্টম শ্রেণি / Class 8 / الصف الثامن / الداخل: الصف الثامن
  let grade: number | null = null;
  const digitMatch =
    /(?:শ্রেণি|Class|Grade)\s*[:：]?\s*([০-৯0-9٠-٩]+)|([০-৯0-9٠-٩]+)(?:ম|শ|ষ্ঠ|র্থ|য়)\s*শ্রেণি/i.exec(v);
  if (digitMatch) grade = num(digitMatch[1] || digitMatch[2]);
  if (grade === null) {
    const bnIdx = BN_ORDINALS.findIndex((o) => v.includes(o));
    if (bnIdx >= 0 && /শ্রেণি/.test(v)) grade = bnIdx + 1;
  }
  if (grade === null) {
    const arIdx = AR_ORDINALS.findIndex((o) => v.includes(o));
    if (arIdx >= 0 && /الصف/.test(v)) grade = arIdx + 1;
  }
  if (grade !== null && grade >= 1 && grade <= 12)
    return classLabel(grade, level, language);
  return null;
}

/** Translate one header value into the target language (best effort,
 * reversible for known patterns; proper nouns unchanged). */
/** Bengali য়/ড়/ঢ় appear both precomposed (য়) and decomposed (য + ়)
 * in catalogs vs dictionary; canonicalize for matching so a subject
 * name never half-translates and leaves its bracket part behind. */
function normalizeBn(value: string): string {
  return value
    .replace(/\u09df/g, "\u09af\u09bc")
    .replace(/\u09dc/g, "\u09a1\u09bc")
    .replace(/\u09dd/g, "\u09a2\u09bc");
}

export function translateHeaderText(
  value: string,
  language: HeaderLanguage,
): string {
  if (!value || !value.trim()) return value;
  const target = LANG_INDEX[language];
  const trimmed = normalizeBn(value.trim());

  // Already Bengali in Bangla format: keep exactly as written.
  if (language === "bn" && /[\u0980-\u09ff]/.test(trimmed))
    return convertHeaderDigits(value.trim(), "bn");
  // Exact known phrase in any language. Translated subjects are
  // bracket-free, so en/ar forms can match both the full catalog name
  // and the short name; prefer the short (bracket-free) Bangla form.
  const exact = PHRASES.filter((triple) =>
    triple.some((t) => normalizeBn(t) === trimmed),
  );
  if (exact.length) {
    const pick =
      exact.find((t) => !t[target].includes("(")) ?? exact[0];
    return pick[target];
  }
  // Subject with paper suffix: "<subject> ১ম/২য় পত্র" for any catalog
  // subject whose base name is known (bracket-free in en/ar).
  const paperSuffix =
    /^(.+?)\s+(১ম|২য়|প্রথম|দ্বিতীয়)\s+পত্র$/.exec(trimmed);
  if (paperSuffix && language !== "bn") {
    const base = PHRASES.find(
      (t) => normalizeBn(t[0]) === paperSuffix[1],
    );
    if (base) {
      const first = paperSuffix[2] === "১ম" || paperSuffix[2] === "প্রথম";
      return language === "en"
        ? `${base[1]} ${first ? "1st" : "2nd"} Paper`
        : `${base[2]}: الورقة ${first ? "الأولى" : "الثانية"}`;
    }
  }
  // Class labels.
  const cls = translateClassText(trimmed, language);
  if (cls) return cls;

  // Phrase/word replacement, longest first, from either other language.
  let out = normalizeBn(value);
  const replacements: { from: string; to: string }[] = [];
  for (const triple of [...PHRASES, ...WORDS]) {
    for (let i = 0; i < 3; i++) {
      if (i !== target && triple[i] && triple[i] !== triple[target])
        replacements.push({
          from: normalizeBn(triple[i]),
          to: triple[target],
        });
    }
  }
  replacements.sort((a, b) => b.from.length - a.from.length);
  for (const { from, to } of replacements) {
    if (out.includes(from)) out = out.split(from).join(to);
  }
  // Time units with singular/plural cleanup for English.
  if (language === "en") {
    out = out
      .replace(/\b1 hours\b/g, "1 hour")
      .replace(/\b1 minutes\b/g, "1 minute");
  }
  if (language !== "bn") {
    // A bracket part that stayed Bengali (unknown transliteration)
    // must not remain in English/Arabic format.
    out = out
      .replace(/\s*\([^)]*[\u0980-\u09ff][^)]*\)/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }
  return convertHeaderDigits(out, language);
}

/** Translate a header field value into the selected format: known
 * phrases/classes/subjects/exams exactly, other text word-by-word with
 * numeral conversion; proper nouns stay unchanged. Render-time only —
 * stored values are never rewritten, so switching back restores them. */
export function translateDefaultHeaderValue(
  key: HeaderKey,
  value: string,
  language: HeaderLanguage,
) {
  void key;
  return translateHeaderText(value, language);
}
export function translateDefaultBranding(
  value: string,
  language: HeaderLanguage,
) {
  return translateHeaderText(value, language);
}
export const paperHeaderSchema = z.object({
  enabled: z.boolean().default(false),
  // Header format; old saved headers without it stay Bangla.
  language: z.enum(headerLanguages).default("bn"),
  mode: z.enum(["smart", "dynamic"]).default("smart"),
  layout: z.enum(["header", "branded"]).default("header"),
  name: z.string().trim().max(120).default(""),
  templateId: z.string().max(200).default(""),
  branding: z
    .string()
    .max(300)
    .default("নির্ভুল প্রশ্নে হোক শ্রেষ্ঠ প্রস্তুতি"),
  fields: z
    .object(
      Object.fromEntries(
        headerFieldDefinitions.map(([key]) => [key, entry]),
      ) as Record<HeaderKey, typeof entry>,
    )
    // Zod defaults are shallow: never share mutable field entries between
    // independently prepared papers (or let one grade rewrite another header).
    .default(() => structuredClone(baseFields)),
});
// Optional default-header presentation data; old header schema and stock stay unchanged.
const defaultHeaderText = z.string().max(2000);
export const defaultPaperHeaderSchema = z.object({
  enabled:z.boolean(),
  language:z.enum(headerLanguages).optional(),
  // Missing means automatic; an explicit empty string is an intentional edit.
  overrides:z.object({institute:defaultHeaderText.optional(),exam:defaultHeaderText.optional(),className:defaultHeaderText.optional(),subject:defaultHeaderText.optional(),time:defaultHeaderText.optional(),fullMarks:defaultHeaderText.optional()}).strict(),
}).strict();
export type PaperHeaderConfig = z.infer<typeof paperHeaderSchema>;
export const newHeader = () => paperHeaderSchema.parse({});
const maps = {
  institute: ["inst", "title"],
  program: ["exam", "exam"],
  class: ["cls", "cls"],
  subject: ["subject", "subject"],
  subjectCode: ["code", "subjCode"],
  setCode: [null, "setCode"],
  time: ["minutes", null],
  fullMarks: ["marks", null],
  questionType: ["section", null],
  extraInfo: ["instr", "instr"],
} as const;
// Reflect changes made in the existing Page Setup and visibility switches.
export function currentHeader(s: PaperSettings): PaperHeaderConfig {
  const header = structuredClone(s.header);
  if (!header.enabled) return header;
  for (const [key, [info, show]] of Object.entries(maps)) {
    const field = header.fields[key as HeaderKey];
    if (info) field.value = s.info[info];
    if (show) field.enabled = s.show[show];
  }
  return header;
}
export function applyHeader(
  s: PaperSettings,
  header: PaperHeaderConfig,
): PaperSettings {
  const next = {
    ...s,
    info: { ...s.info },
    show: { ...s.show },
    header: { ...header, enabled: true },
    // Keep the shared format selector in sync with the applied template's
    // language (old templates without one default to Bangla via schema).
    ...(s.defaultHeader ? {defaultHeader:{...s.defaultHeader,enabled:false,language:header.language ?? "bn"}} : {}),
  };
  for (const [key, [info, show]] of Object.entries(maps)) {
    const field = header.fields[key as HeaderKey];
    if (info) next.info[info] = field.value;
    if (show) next.show[show] = field.enabled;
  }
  return next;
}
