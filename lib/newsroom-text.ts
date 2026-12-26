import type { Locale } from "@/lib/i18n";

/** Small public texts for the team, author and correction features (all four site languages). */
type T = {
    team: string; teamIntro: string; noTeam: string; authorStories: string; noStories: string; byline: string; allTeam: string;
    correction: string; update: string; clarification: string; storiesBy: string;
};

const TEXT: Record<string, T> = {
    bn: { team: "আমাদের টিম", teamIntro: "যাঁরা চিন্তাঙ্গনের জন্য প্রতিদিন কাজ করেন।", noTeam: "এখনো কোনো সদস্যের প্রোফাইল প্রকাশ করা হয়নি।", authorStories: "প্রকাশিত লেখা", noStories: "এই ভাষায় এখনো কোনো লেখা নেই।", byline: "লেখক", allTeam: "পুরো টিম দেখুন", correction: "সংশোধনী", update: "হালনাগাদ", clarification: "স্পষ্টীকরণ", storiesBy: "এর লেখা" },
    en: { team: "Our team", teamIntro: "The people who work for Chintangan every day.", noTeam: "No team profiles have been published yet.", authorStories: "Published stories", noStories: "No stories in this language yet.", byline: "Author", allTeam: "Meet the whole team", correction: "Correction", update: "Update", clarification: "Clarification", storiesBy: "Stories by" },
    ar: { team: "فريقنا", teamIntro: "الأشخاص الذين يعملون من أجل تشينتانغان كل يوم.", noTeam: "لم يتم نشر أي ملف تعريفي بعد.", authorStories: "المقالات المنشورة", noStories: "لا توجد مقالات بهذه اللغة بعد.", byline: "الكاتب", allTeam: "تعرّف على الفريق", correction: "تصحيح", update: "تحديث", clarification: "توضيح", storiesBy: "مقالات" },
    ur: { team: "ہماری ٹیم", teamIntro: "وہ لوگ جو روزانہ چنتانگن کے لیے کام کرتے ہیں۔", noTeam: "ابھی کسی رکن کا پروفائل شائع نہیں ہوا۔", authorStories: "شائع شدہ تحریریں", noStories: "اس زبان میں ابھی کوئی تحریر نہیں۔", byline: "مصنف", allTeam: "پوری ٹیم سے ملیں", correction: "تصحیح", update: "تازہ کاری", clarification: "وضاحت", storiesBy: "کی تحریریں" },
};

export const nrText = (l: Locale | string): T => TEXT[l] ?? TEXT.en;
