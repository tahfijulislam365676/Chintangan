import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import PageShell from "@/components/layout/frontend/page-shell";
import { isLocale, locales } from "@/lib/i18n";

type Props = { params: Promise<{ locale: string; action: string }>; searchParams: Promise<{ t?: string }> };

export const metadata: Metadata = { robots: { index: false, follow: false } };

export function generateStaticParams() {
    return locales.flatMap((locale) => ["confirmed", "unsubscribe", "unsubscribed", "invalid"].map((action) => ({ locale, action })));
}

const TXT: Record<string, Record<string, { title: string; body: string; btn?: string }>> = {
    confirmed: {
        bn: { title: "ধন্যবাদ, ইমেইল নিশ্চিত হয়েছে", body: "এখন থেকে আপনি চিন্তাঙ্গনের নিউজলেটার পাবেন।" },
        en: { title: "Thank you, your email is confirmed", body: "You will now receive the Chintangan newsletter." },
        ar: { title: "شكرًا، تم تأكيد بريدك", body: "ستصلك الآن نشرة تشينتانغان." },
        ur: { title: "شکریہ، آپ کا ای میل تصدیق ہو گیا", body: "اب آپ کو چنتانگن کا نیوز لیٹر ملے گا۔" },
    },
    unsubscribe: {
        bn: { title: "নিউজলেটার বন্ধ করবেন?", body: "বোতামে চাপ দিলে আর কোনো নিউজলেটার পাঠানো হবে না।", btn: "আনসাবস্ক্রাইব করুন" },
        en: { title: "Unsubscribe from the newsletter?", body: "Press the button and we will stop sending you emails.", btn: "Unsubscribe" },
        ar: { title: "إلغاء الاشتراك؟", body: "اضغط الزر لنتوقف عن إرسال الرسائل.", btn: "إلغاء الاشتراك" },
        ur: { title: "نیوز لیٹر بند کریں؟", body: "بٹن دبائیں تو ہم ای میل بھیجنا بند کر دیں گے۔", btn: "رکنیت ختم کریں" },
    },
    unsubscribed: {
        bn: { title: "আনসাবস্ক্রাইব সম্পন্ন", body: "আপনাকে আর নিউজলেটার পাঠানো হবে না।" },
        en: { title: "You are unsubscribed", body: "We will not send you the newsletter any more." },
        ar: { title: "تم إلغاء الاشتراك", body: "لن نرسل لك النشرة بعد الآن." },
        ur: { title: "رکنیت ختم ہو گئی", body: "اب آپ کو نیوز لیٹر نہیں بھیجا جائے گا۔" },
    },
    invalid: {
        bn: { title: "লিংকটি সঠিক নয়", body: "লিংকটি পুরোনো বা ভুল। আবার সাবস্ক্রাইব করে দেখুন।" },
        en: { title: "This link is not valid", body: "The link is old or wrong. Please subscribe again." },
        ar: { title: "الرابط غير صالح", body: "الرابط قديم أو خاطئ. اشترك مرة أخرى." },
        ur: { title: "لنک درست نہیں", body: "لنک پرانا یا غلط ہے۔ دوبارہ سبسکرائب کریں۔" },
    },
};

async function View({ params, searchParams }: Props) {
    const { locale, action } = await params;
    if (!isLocale(locale) || !TXT[action]) notFound();
    const x = TXT[action][locale] ?? TXT[action].en;
    const t = (await searchParams).t ?? "";
    return (
        <PageShell title={x.title} description={x.body}>
            {action === "unsubscribe" && /^[0-9a-f-]{36}$/i.test(t) ? (
                <form method="post" action="/api/newsletter/unsubscribe">
                    <input type="hidden" name="t" value={t} />
                    <button className="water-hover rounded-xl bg-[#060638] px-6 py-3 font-semibold text-white dark:bg-[#00F6FF] dark:text-[#060638]">{x.btn}</button>
                </form>
            ) : <span />}
        </PageShell>
    );
}

export default function Page(props: Props) {
    return <Suspense fallback={null}><View {...props} /></Suspense>;
}
