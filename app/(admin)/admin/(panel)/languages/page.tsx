import { Badge, btnGhost, btnPrimary, Card, Field, inputCls, Notice, PageTitle } from "@/components/admin/ui";
import { adminLanguages } from "@/lib/admin-data";
import { getT } from "@/lib/admin-t";
import { addLanguage, deleteLanguage, updateLanguage } from "@/lib/actions/manage";
import { requirePerm } from "@/lib/auth";
import { locales } from "@/lib/i18n";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function LanguagesPage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
    const sp = await searchParams;
    await requirePerm("manage_languages");
    const t = await getT();
    const supabase = await createServerSupabase();
    const langs = await adminLanguages(supabase);
    const err: Record<string, string> = {
        name: t("নাম ও কোড ঠিকভাবে দিন (কোড ২-৩ ছোট ইংরেজি অক্ষর)।"), last: t("কমপক্ষে একটি ভাষা চালু থাকতে হবে।"),
        default: t("ডিফল্ট ভাষা বন্ধ করা যায় না। আগে অন্য ভাষাকে ডিফল্ট করুন।"), save: t("সংরক্ষণ করা যায়নি।"), exists: t("এই কোডের ভাষা আগেই আছে।"),
        builtin: t("মূল ভাষা মোছা যায় না।"), used: t("এই ভাষায় লেখা বা তথ্য আছে, তাই মোছা যাবে না। চাইলে বন্ধ করে রাখুন।"), delete: t("ভাষাটি মোছা যায়নি। ডিফল্ট ভাষা হলে আগে অন্য ভাষাকে ডিফল্ট করুন।"),
    };
    return (
        <>
            <PageTitle title={t("ভাষা ব্যবস্থাপনা")} hint={t("শুধু সুপার অ্যাডমিন। বন্ধ করা ভাষায় নতুন নিউজ তৈরি করা যায় না, কিন্তু আগের নিউজ ও কর্মীর ভাষা-অনুমতি মুছে যায় না।")} />
            {sp.done && <Notice kind="ok">{t("সংরক্ষিত হয়েছে।")}</Notice>}
            {sp.error && <Notice kind="error">{err[sp.error] ?? t("কাজটি করা যায়নি।")}</Notice>}
            <div className="space-y-3">
                {langs.map((l) => (
                    <Card key={l.code} className="!p-4">
                        <form action={updateLanguage.bind(null, l.code)} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[5rem_1fr_1fr_7rem_6rem_auto]">
                            <p className="font-mono text-lg" dir="ltr">{l.code} {l.is_default && <Badge color="blue">{t("ডিফল্ট")}</Badge>}</p>
                            <Field label={t("নিজস্ব নাম")}><input name="native_name" defaultValue={l.native_name} required maxLength={60} className={inputCls} /></Field>
                            <Field label={t("ইংরেজি নাম")}><input name="name" defaultValue={l.name} required maxLength={60} className={inputCls} /></Field>
                            <Field label={t("লেখার দিক")}>
                                <select name="dir" defaultValue={l.dir} className={inputCls}><option value="ltr">LTR</option><option value="rtl">RTL</option></select>
                            </Field>
                            <Field label={t("ক্রম")}><input name="sort_order" type="number" min={0} max={999} defaultValue={l.sort_order} className={inputCls} /></Field>
                            <div className="flex flex-wrap items-center gap-3 text-sm sm:col-span-2 lg:col-span-1">
                                <label className="flex items-center gap-1.5"><input type="checkbox" name="enabled" defaultChecked={l.enabled} />{t("চালু")}</label>
                                <label className="flex items-center gap-1.5"><input type="checkbox" name="is_default" defaultChecked={l.is_default} />{t("ডিফল্ট")}</label>
                                <button className={btnGhost}>{t("সংরক্ষণ")}</button>
                            </div>
                        </form>
                        {!(locales as readonly string[]).includes(l.code) && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{t("এই ভাষার পাবলিক সাইট পেজের জন্য ডেভেলপারের সহায়তা লাগবে।")}</p>}
                        {!(locales as readonly string[]).includes(l.code) && !l.is_default && (
                            <details className="mt-2 text-sm">
                                <summary className="cursor-pointer text-red-600 dark:text-red-400">{t("ভাষা মুছুন")}</summary>
                                <form action={deleteLanguage.bind(null, l.code)} className="mt-2">
                                    <button className={btnGhost}>{t("হ্যাঁ, স্থায়ীভাবে মুছুন")}</button>
                                </form>
                            </details>
                        )}
                    </Card>
                ))}
            </div>
            <Card className="mt-6">
                <h2 className="mb-3 text-lg">{t("নতুন ভাষা যোগ করুন")}</h2>
                <form action={addLanguage} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <Field label={t("কোড (যেমন hi)")}><input name="code" required pattern="[a-z]{2,3}" maxLength={3} dir="ltr" className={inputCls} /></Field>
                    <Field label={t("নিজস্ব নাম")}><input name="native_name" required maxLength={60} className={inputCls} /></Field>
                    <Field label={t("ইংরেজি নাম")}><input name="name" required maxLength={60} className={inputCls} /></Field>
                    <Field label={t("লেখার দিক")}><select name="dir" className={inputCls}><option value="ltr">LTR</option><option value="rtl">RTL</option></select></Field>
                    <button className={btnPrimary}>{t("যোগ করুন")}</button>
                </form>
                <p className="mt-3 text-xs text-muted-foreground">{t("নতুন ভাষা বন্ধ অবস্থায় যোগ হয়। কর্মীদের জন্য ভাষা দেওয়া ও নিউজ লেখা এখনই চলে; কিন্তু সাইটের মেনু/বাটনের অনুবাদ ও পাবলিক পেজ চালু করতে ডেভেলপারের কাজ লাগে।")}</p>
            </Card>
        </>
    );
}

export const instant = false;
