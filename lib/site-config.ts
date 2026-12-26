type Localized = { bn: string; en: string; ar: string; ur: string };

export type SectionKind = "category" | "page";

export type Section = {
    slug: string;
    kind: SectionKind;
    title: Localized;
    description: Localized;
};

/**
 * Safety fallback only: used while the database is not connected yet.
 * Once Supabase is set up, categories and pages come from the dashboard (Categories / Pages).
 */
const c = (slug: string, title: Localized, description: Localized): Section => ({ slug, kind: "category", title, description });
const p = (slug: string, title: Localized, description: Localized): Section => ({ slug, kind: "page", title, description });

export const categories: Section[] = [
    c("world", { bn: "বিশ্ব", en: "World", ar: "العالم", ur: "دنیا" }, { bn: "বিশ্বজুড়ে গুরুত্বপূর্ণ ঘটনা ও বিশ্লেষণ।", en: "Important events and analysis from around the world.", ar: "أحداث وتحليلات مهمة من حول العالم.", ur: "دنیا بھر کے اہم واقعات اور تجزیے۔" }),
    c("bangladesh", { bn: "বাংলাদেশ", en: "Bangladesh", ar: "بنغلاديش", ur: "بنگلہ دیش" }, { bn: "বাংলাদেশের সংবাদ, সমাজ ও অর্থনীতি।", en: "News, society and economy from Bangladesh.", ar: "أخبار بنغلاديش ومجتمعها واقتصادها.", ur: "بنگلہ دیش کی خبریں، معاشرہ اور معیشت۔" }),
    c("politics", { bn: "রাজনীতি", en: "Politics", ar: "سياسة", ur: "سیاست" }, { bn: "রাজনীতি ও নীতি-সংক্রান্ত প্রতিবেদন।", en: "Reporting on politics and policy.", ar: "تقارير عن السياسة والسياسات العامة.", ur: "سیاست اور پالیسی سے متعلق رپورٹیں۔" }),
    c("business", { bn: "ব্যবসা", en: "Business", ar: "أعمال", ur: "کاروبار" }, { bn: "ব্যবসা, বাজার ও অর্থনীতির খবর।", en: "Business, markets and the economy.", ar: "أخبار الأعمال والأسواق والاقتصاد.", ur: "کاروبار، منڈیوں اور معیشت کی خبریں۔" }),
    c("technology", { bn: "প্রযুক্তি", en: "Technology", ar: "تكنولوجيا", ur: "ٹیکنالوجی" }, { bn: "প্রযুক্তি ও উদ্ভাবনের খবর ও ব্যাখ্যা।", en: "Technology and innovation news and explainers.", ar: "أخبار وشروحات التكنولوجيا والابتكار.", ur: "ٹیکنالوجی اور جدت کی خبریں اور وضاحتیں۔" }),
    c("science", { bn: "বিজ্ঞান", en: "Science", ar: "علوم", ur: "سائنس" }, { bn: "বিজ্ঞান ও গবেষণার প্রতিবেদন।", en: "Science and research reporting.", ar: "تقارير العلوم والبحوث.", ur: "سائنس اور تحقیق کی رپورٹیں۔" }),
    c("education", { bn: "শিক্ষা", en: "Education", ar: "تعليم", ur: "تعلیم" }, { bn: "শিক্ষা ও শিক্ষাব্যবস্থার খবর।", en: "Education news and perspectives.", ar: "أخبار التعليم ووجهات النظر.", ur: "تعلیم کی خبریں اور نقطۂ نظر۔" }),
    c("sports", { bn: "খেলাধুলা", en: "Sports", ar: "رياضة", ur: "کھیل" }, { bn: "খেলাধুলার সর্বশেষ খবর।", en: "Latest sports coverage.", ar: "أحدث التغطيات الرياضية.", ur: "کھیلوں کی تازہ ترین خبریں۔" }),
    c("opinion", { bn: "মতামত", en: "Opinion", ar: "رأي", ur: "رائے" }, { bn: "বিশ্লেষণ ও মতামতধর্মী লেখা।", en: "Analysis and opinion pieces.", ar: "مقالات التحليل والرأي.", ur: "تجزیہ اور رائے پر مبنی تحریریں۔" }),
    c("videos", { bn: "ভিডিও", en: "Videos", ar: "فيديو", ur: "ویڈیوز" }, { bn: "ভিডিও প্রতিবেদন ও মাল্টিমিডিয়া।", en: "Video reports and multimedia.", ar: "تقارير مصورة ووسائط متعددة.", ur: "ویڈیو رپورٹیں اور ملٹی میڈیا۔" }),
];

export const companyPages: Section[] = [
    p("about", { bn: "আমাদের সম্পর্কে", en: "About Us", ar: "من نحن", ur: "ہمارے بارے میں" }, { bn: "চিন্তাঙ্গন সম্পর্কে জানুন।", en: "Learn about Chintangan.", ar: "تعرّف على تشينتانغان.", ur: "چنتنگن کے بارے میں جانیں۔" }),
    p("contact", { bn: "যোগাযোগ", en: "Contact Us", ar: "اتصل بنا", ur: "رابطہ کریں" }, { bn: "আমাদের সঙ্গে যোগাযোগের মাধ্যম।", en: "How to get in touch with us.", ar: "طرق التواصل معنا.", ur: "ہم سے رابطے کے طریقے۔" }),
    p("advertising", { bn: "বিজ্ঞাপন", en: "Advertising", ar: "الإعلان", ur: "اشتہارات" }, { bn: "চিন্তাঙ্গনে বিজ্ঞাপনের তথ্য।", en: "Advertising with Chintangan.", ar: "الإعلان مع تشينتانغان.", ur: "چنتنگن کے ساتھ اشتہار۔" }),
    p("team", { bn: "আমাদের দল", en: "Our Team", ar: "فريقنا", ur: "ہماری ٹیم" }, { bn: "চিন্তাঙ্গনের সম্পাদকীয় দল।", en: "The Chintangan editorial team.", ar: "الفريق التحريري.", ur: "ادارتی ٹیم۔" }),
];

export const policyPages: Section[] = [
    p("editorial-policy", { bn: "সম্পাদকীয় নীতিমালা", en: "Editorial Policy", ar: "السياسة التحريرية", ur: "ادارتی پالیسی" }, { bn: "আমরা কীভাবে সংবাদ তৈরি ও যাচাই করি।", en: "How we report and verify.", ar: "كيف نُعدّ الأخبار ونتحقق منها.", ur: "ہم خبر کیسے تیار اور تصدیق کرتے ہیں۔" }),
    p("corrections-policy", { bn: "সংশোধনী নীতিমালা", en: "Corrections Policy", ar: "سياسة التصحيحات", ur: "اصلاح کی پالیسی" }, { bn: "ভুল সংশোধনের নীতি।", en: "How we handle corrections.", ar: "كيف نتعامل مع الأخطاء.", ur: "غلطیوں کی درستی کا طریقہ۔" }),
    p("privacy-policy", { bn: "গোপনীয়তা নীতি", en: "Privacy Policy", ar: "سياسة الخصوصية", ur: "رازداری کی پالیسی" }, { bn: "আপনার তথ্যের গোপনীয়তা।", en: "How we protect your information.", ar: "كيف نحمي معلوماتك.", ur: "ہم آپ کی معلومات کا تحفظ کیسے کرتے ہیں۔" }),
    p("terms", { bn: "ব্যবহারের শর্তাবলি", en: "Terms & Conditions", ar: "الشروط والأحكام", ur: "شرائط و ضوابط" }, { bn: "সাইট ব্যবহারের শর্ত।", en: "Terms of using this site.", ar: "شروط استخدام الموقع.", ur: "سائٹ کے استعمال کی شرائط۔" }),
    p("cookie-policy", { bn: "কুকি নীতি", en: "Cookie Policy", ar: "سياسة ملفات تعريف الارتباط", ur: "کوکی پالیسی" }, { bn: "কুকি ব্যবহারের তথ্য।", en: "How we use cookies.", ar: "كيف نستخدم ملفات تعريف الارتباط.", ur: "ہم کوکیز کیسے استعمال کرتے ہیں۔" }),
    p("advertisement-policy", { bn: "বিজ্ঞাপন নীতিমালা", en: "Advertisement Policy", ar: "سياسة الإعلانات", ur: "اشتہاری پالیسی" }, { bn: "বিজ্ঞাপন ও স্পনসর্ড কনটেন্টের নিয়ম।", en: "Rules for advertising and sponsored content.", ar: "قواعد الإعلانات والمحتوى الممول.", ur: "اشتہارات اور اسپانسرڈ مواد کے اصول۔" }),
    p("copyright-policy", { bn: "কপিরাইট ও লাইসেন্সিং", en: "Copyright & Licensing", ar: "حقوق النشر والترخيص", ur: "کاپی رائٹ اور لائسنسنگ" }, { bn: "কপিরাইট ও কনটেন্ট লাইসেন্স।", en: "Copyright and content licensing.", ar: "حقوق النشر وترخيص المحتوى.", ur: "کاپی رائٹ اور مواد کی لائسنسنگ۔" }),
];

export const allSections: Section[] = [...categories, ...companyPages, ...policyPages];

export function getSection(slug: string): Section | undefined {
    return allSections.find((section) => section.slug === slug);
}
