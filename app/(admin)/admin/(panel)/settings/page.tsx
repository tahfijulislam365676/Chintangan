import Link from "next/link";

import { btnPrimary, Card, Notice, PageTitle, inputCls } from "@/components/admin/ui";
import { saveSettings } from "@/lib/actions/manage";
import { adminLanguages } from "@/lib/admin-data";
import { getT } from "@/lib/admin-t";
import { requirePerm } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
    const t = await getT();
    const sp = await searchParams;
    await requirePerm("manage_settings");
    const supabase = await createServerSupabase();
    const [{ data: rows }, languages] = await Promise.all([supabase.from("site_settings").select("key,value"), adminLanguages(supabase)]);
    const s = Object.fromEntries((rows ?? []).map((r) => [r.key, r.value as Record<string, string>]));
    const v = (key: string, sub: string) => s[key]?.[sub] ?? "";
    // Every language in the list gets its own identity fields (disabled ones too, so text is kept for when they are switched on).
    return (
        <>
            <PageTitle title={t("সাইট সেটিংস ও ওয়েবসাইট পরিচিতি")} hint={t("প্রতিটি ভাষার জন্য আলাদা নাম, ট্যাগলাইন, পরিচিতি ও SEO। কোনো ভাষায় ফাঁকা থাকলে ডিফল্ট ভাষার লেখা দেখানো হবে।")} />
            {sp.done && <Notice kind="ok">{t("সংরক্ষিত হয়েছে।")}</Notice>}
            {sp.error && <Notice kind="error">{t("সংরক্ষণ করা যায়নি।")}</Notice>}
            <form action={saveSettings} className="space-y-6">
                {languages.map((l) => (
                    <Card key={l.code}>
                        <h2 className="mb-4 flex items-center gap-2 text-lg">{l.native_name} <span className="font-mono text-xs text-muted-foreground" dir="ltr">{l.code}</span>
                            {!l.enabled && <span className="text-xs text-muted-foreground">({t("বন্ধ")})</span>}{l.is_default && <span className="text-xs text-cyan-700 dark:text-[#00F6FF]">({t("ডিফল্ট")})</span>}</h2>
                        <div className="grid gap-3 sm:grid-cols-2" data-content dir={l.dir} lang={l.code}>
                            <label className="text-sm font-semibold">{t("ওয়েবসাইটের নাম")}<input name={`site_name_${l.code}`} defaultValue={v("site_name", l.code)} maxLength={80} className={`${inputCls} mt-1 font-normal`} /></label>
                            <label className="text-sm font-semibold">{t("ট্যাগলাইন")}<input name={`tagline_${l.code}`} defaultValue={v("tagline", l.code)} maxLength={160} className={`${inputCls} mt-1 font-normal`} /></label>
                            <label className="text-sm font-semibold sm:col-span-2">{t("ছোট পরিচিতি (ফুটারে)")}<textarea name={`about_${l.code}`} defaultValue={v("about_short", l.code)} rows={2} maxLength={500} className={`${inputCls} mt-1 font-normal`} /></label>
                            <label className="text-sm font-semibold sm:col-span-2">{t("বিস্তারিত পরিচিতি")}<textarea name={`about_full_${l.code}`} defaultValue={v("about_full", l.code)} rows={4} maxLength={5000} className={`${inputCls} mt-1 font-normal`} /></label>
                            <label className="text-sm font-semibold">{t("SEO শিরোনাম")}<input name={`seo_title_${l.code}`} defaultValue={v("seo_title", l.code)} maxLength={70} className={`${inputCls} mt-1 font-normal`} /></label>
                            <label className="text-sm font-semibold">{t("কীওয়ার্ড (কমা দিয়ে)")}<input name={`seo_keywords_${l.code}`} defaultValue={v("seo_keywords", l.code)} maxLength={300} className={`${inputCls} mt-1 font-normal`} /></label>
                            <label className="text-sm font-semibold sm:col-span-2">{t("SEO বর্ণনা")}<textarea name={`seo_description_${l.code}`} defaultValue={v("seo_description", l.code)} rows={2} maxLength={200} className={`${inputCls} mt-1 font-normal`} /></label>
                        </div>
                    </Card>
                ))}
                <p className="text-sm text-muted-foreground">
                    {t("ভাষা চালু/বন্ধ ও ডিফল্ট ঠিক করুন")} <Link href="/admin/languages" className="font-semibold text-cyan-700 underline dark:text-[#00F6FF]">{t("ভাষা ব্যবস্থাপনা")}</Link>{t(" পেজে। সোশ্যাল লিংক")} <Link href="/admin/social" className="font-semibold text-cyan-700 underline dark:text-[#00F6FF]">{t("সোশ্যাল মিডিয়া লিংক")}</Link>{t(" পেজে।")}
                </p>
                <button className={btnPrimary}>{t("সংরক্ষণ করুন")}</button>
            </form>
        </>
    );
}

export const instant = false;
