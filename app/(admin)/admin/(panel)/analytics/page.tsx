import Link from "next/link";

import { btnGhost, Card, Notice, PageTitle } from "@/components/admin/ui";
import { getT } from "@/lib/admin-t";
import { requirePerm } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";

type Summary = {
    days: number;
    totals: { published: number; published_period: number; views: number; subscribers: number; subscribers_new: number; pending_review: number };
    daily: { day: string; n: number }[];
    by_lang: { lang: string; n: number }[];
    top: { id: string; views: number; title: string; lang: string; slug: string }[];
    by_category: { slug: string; name: string; stories: number; views: number }[];
    by_author: { name: string; stories: number; views: number }[];
    subs_daily: { day: string; n: number }[];
};

function Bars({ data, label }: { data: { day: string; n: number }[]; label: string }) {
    const max = Math.max(1, ...data.map((d) => d.n));
    return (
        <div role="img" aria-label={label} className="flex h-32 items-end gap-[3px]">
            {data.map((d) => (
                <div key={d.day} title={`${d.day}: ${d.n}`} className="group relative flex-1 rounded-t bg-gradient-to-t from-[#060638] to-cyan-500 opacity-80 transition hover:opacity-100 dark:from-cyan-700 dark:to-[#00F6FF]" style={{ height: `${Math.max(3, (d.n / max) * 100)}%` }} />
            ))}
        </div>
    );
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
    const t = await getT();
    await requirePerm("view_analytics");
    const sp = await searchParams;
    const days = [7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 30;
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("analytics_summary", { p_days: days });
    if (error || !data) return (<><PageTitle title={t("অ্যানালিটিক্স")} /><Notice kind="error">{t("তথ্য আনা যায়নি। মাইগ্রেশন চালানো আছে কি দেখুন।")}</Notice></>);
    const s = data as Summary;
    const stat = (label: string, n: number) => <div className="rounded-xl border border-border p-4 text-center"><p className="text-3xl font-bold">{Number(n).toLocaleString("en-US")}</p><p className="mt-1 text-xs text-muted-foreground">{t(label)}</p></div>;
    const table = (rows: { a: string; b: number; c: number }[], h: [string, string, string]) => (
        <table className="w-full text-sm">
            <thead><tr className="border-b border-border text-start text-xs text-muted-foreground"><th className="py-1.5 text-start">{t(h[0])}</th><th className="text-end">{t(h[1])}</th><th className="text-end">{t(h[2])}</th></tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-border/50"><td className="py-1.5 pe-3">{r.a}</td><td className="text-end">{Number(r.b).toLocaleString("en-US")}</td><td className="text-end">{Number(r.c).toLocaleString("en-US")}</td></tr>)}</tbody>
        </table>
    );
    return (
        <>
            <PageTitle title={t("অ্যানালিটিক্স")} hint={t("ডেটাবেজের আসল সংখ্যা। ভিউ = পাঠক নিউজ খুললে গোনা সংখ্যা (সব ভাষা মিলিয়ে)।")} action={<div className="flex gap-2">{[7, 30, 90].map((d) => <Link key={d} href={`/admin/analytics?days=${d}`} className={btnGhost}>{d} {t("দিন")}{d === days ? " ✓" : ""}</Link>)}</div>} />
            <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {stat("প্রকাশিত (মোট)", s.totals.published)}
                {stat("এই সময়ে প্রকাশিত", s.totals.published_period)}
                {stat("মোট ভিউ", s.totals.views)}
                {stat("সক্রিয় সাবস্ক্রাইবার", s.totals.subscribers)}
                {stat("এই সময়ে নতুন সাবস্ক্রাইবার", s.totals.subscribers_new)}
                {stat("রিভিউয়ের অপেক্ষায়", s.totals.pending_review)}
            </div>
            <div className="mb-6 grid gap-4 lg:grid-cols-2">
                <Card><h2 className="mb-3 text-lg">{t("দিনে কতগুলো প্রকাশ")}</h2><Bars data={s.daily} label={t("দিনে প্রকাশিত নিউজ")} /></Card>
                <Card><h2 className="mb-3 text-lg">{t("দিনে নতুন সাবস্ক্রাইবার")}</h2><Bars data={s.subs_daily} label={t("দিনে নতুন সাবস্ক্রাইবার")} /></Card>
            </div>
            <div className="mb-6 grid gap-4 lg:grid-cols-2">
                <Card><h2 className="mb-3 text-lg">{t("সবচেয়ে বেশি পড়া নিউজ")}</h2>
                    <ol className="space-y-1.5 text-sm">{s.top.map((x, i) => <li key={x.id} className="flex justify-between gap-3 border-b border-border/50 py-1.5"><span>{i + 1}. {x.title} <span className="text-xs text-muted-foreground">{x.lang.toUpperCase()}</span></span><b>{Number(x.views).toLocaleString("en-US")}</b></li>)}</ol>
                </Card>
                <Card><h2 className="mb-3 text-lg">{t("ভাষা অনুযায়ী প্রকাশিত")}</h2>
                    <ul className="space-y-1.5 text-sm">{s.by_lang.map((x) => <li key={x.lang} className="flex justify-between border-b border-border/50 py-1.5"><span>{x.lang.toUpperCase()}</span><b>{x.n}</b></li>)}</ul>
                </Card>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
                <Card><h2 className="mb-3 text-lg">{t("ক্যাটাগরি অনুযায়ী")}</h2>{table(s.by_category.map((x) => ({ a: x.name, b: x.stories, c: x.views })), ["ক্যাটাগরি", "নিউজ", "ভিউ"])}</Card>
                <Card><h2 className="mb-3 text-lg">{t("লেখক/প্রতিবেদক অনুযায়ী")}</h2>{table(s.by_author.map((x) => ({ a: x.name, b: x.stories, c: x.views })), ["নাম", "নিউজ", "ভিউ"])}</Card>
            </div>
        </>
    );
}

export const instant = false;
