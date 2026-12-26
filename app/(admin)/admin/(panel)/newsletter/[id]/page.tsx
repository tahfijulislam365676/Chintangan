import Link from "next/link";
import { notFound } from "next/navigation";

import { Badge, btnDanger, btnGhost, btnPrimary, Card, Field, inputCls, Notice, PageTitle } from "@/components/admin/ui";
import { approveCampaign, cancelCampaign, continueSending, requestApproval, retryFailed, saveCampaign, sendNow, sendTest } from "@/lib/actions/newsletter-admin";
import { adminLanguages } from "@/lib/admin-data";
import { getAdminLang, getT } from "@/lib/admin-t";
import { requirePerm } from "@/lib/auth";
import { mailerReady } from "@/lib/mailer";
import { renderCampaign } from "@/lib/newsletter";
import { createServerSupabase } from "@/lib/supabase/server";

const ERR: Record<string, string> = {
    mailer: "ইমেইল সেবা (Resend) সেট করা নেই।", locked: "এই অবস্থায় কাজটি করা যায় না।", nobody: "পাঠানোর মতো যাচাই-করা সক্রিয় সাবস্ক্রাইবার নেই (এই ভাষা/ক্যাটাগরিতে)।",
    invalid: "তথ্য ঠিক নয়।", send: "টেস্ট ইমেইল পাঠানো যায়নি।", save: "সংরক্ষণ করা যায়নি।",
};

export default async function CampaignPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; done?: string; test?: string }> }) {
    const t = await getT();
    const uiLang = await getAdminLang();
    await requirePerm("manage_newsletter");
    const { id } = await params;
    const sp = await searchParams;
    if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
    const supabase = await createServerSupabase();
    const { data: c } = await supabase.from("newsletter_campaigns").select("*").eq("id", id).maybeSingle();
    if (!c) notFound();
    const [langs, { data: tpls }, { data: cats }, { data: dl }] = await Promise.all([
        adminLanguages(supabase),
        supabase.from("newsletter_templates").select("id,name"),
        supabase.from("categories").select("id,slug,category_translations(lang,name)").order("sort_order"),
        supabase.from("newsletter_deliveries").select("email,status,error,sent_at").eq("campaign_id", id).order("status").limit(500),
    ]);
    const preview = await renderCampaign(supabase, c, "preview");
    // choose among published stories of this language
    const { data: pub } = await supabase.from("article_translations").select("article_id,title,published_at").eq("lang", c.lang).in("status", ["published", "scheduled"]).lte("published_at", new Date().toISOString()).order("published_at", { ascending: false }).limit(40);
    const editable = ["draft", "pending_approval", "scheduled"].includes(c.status);
    const n = { sent: 0, failed: 0, queued: 0 };
    for (const d of dl ?? []) n[d.status as keyof typeof n]++;
    const catList = (cats ?? []) as unknown as { id: string; slug: string; category_translations: { lang: string; name: string }[] }[];
    return (
        <>
            <PageTitle title={c.name} hint={`${String(c.lang).toUpperCase()} · ${c.status}`} action={<Link href="/admin/newsletter" className={btnGhost}>← {t("সব ক্যাম্পেইন")}</Link>} />
            {sp.done && <Notice kind="ok">{t("সম্পন্ন।")}</Notice>}
            {sp.test && <Notice kind="ok">{t("টেস্ট ইমেইল পাঠানো হয়েছে।")}</Notice>}
            {sp.error && <Notice kind="error">{t(ERR[sp.error] ?? ERR.save)}</Notice>}

            {editable ? (
                <Card className="mb-6">
                    <form action={saveCampaign} className="space-y-4">
                        <input type="hidden" name="id" value={c.id} />
                        <div className="grid gap-4 sm:grid-cols-4">
                            <Field label={t("নাম")}><input name="name" required defaultValue={c.name} maxLength={120} className={inputCls} /></Field>
                            <Field label={t("ভাষা")}><select name="lang" defaultValue={c.lang} className={inputCls}>{langs.map((l) => <option key={l.code} value={l.code}>{l.native_name}</option>)}</select></Field>
                            <Field label={t("ক্যাটাগরি")}><select name="category_id" defaultValue={c.category_id ?? ""} className={inputCls}><option value="">{t("সব ক্যাটাগরি")}</option>{catList.map((x) => <option key={x.id} value={x.id}>{x.category_translations.find((y) => y.lang === uiLang)?.name || x.category_translations.find((y) => y.lang === "bn")?.name || x.slug}</option>)}</select></Field>
                            <Field label={t("টেমপ্লেট")}><select name="template_id" defaultValue={c.template_id ?? ""} className={inputCls}><option value="">{t("ডিফল্ট")}</option>{(tpls ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
                        </div>
                        <Field label={t("বিষয় (subject)")}><input name="subject" required defaultValue={c.subject} maxLength={200} className={inputCls} /></Field>
                        <Field label={t("প্রিহেডার (ঐচ্ছিক)")}><input name="preheader" defaultValue={c.preheader ?? ""} maxLength={200} className={inputCls} /></Field>
                        <Field label={t("লেখা (HTML)")}><textarea name="body_html" rows={8} defaultValue={c.body_html} dir="ltr" className={`${inputCls} font-mono text-xs`} /></Field>
                        <div>
                            <p className="mb-1.5 text-sm font-semibold">{t("খবর যুক্ত করুন (এই ভাষার প্রকাশিত খবর)")}</p>
                            <div className="max-h-56 space-y-1 overflow-auto rounded-xl border border-border p-3">
                                {(pub ?? []).length === 0 && <p className="text-sm text-muted-foreground">{t("এই ভাষায় প্রকাশিত খবর নেই।")}</p>}
                                {(pub ?? []).map((a) => (
                                    <label key={a.article_id} className="flex items-center gap-2 text-sm"><CheckIds id={a.article_id} on={(c.article_ids ?? []).includes(a.article_id)} />{a.title}</label>
                                ))}
                            </div>
                        </div>
                        <p className="text-xs text-muted-foreground">{t("সংরক্ষণ করলে ক্যাম্পেইন আবার “ড্রাফট” হয় এবং অনুমোদন নতুন করে নিতে হয়।")}</p>
                        <button className={btnPrimary}>{t("সংরক্ষণ")}</button>
                    </form>
                </Card>
            ) : (
                <Notice>{t("এই ক্যাম্পেইন আর সম্পাদনা করা যায় না।")}</Notice>
            )}

            <Card className="mb-6">
                <h2 className="mb-3 text-lg">{t("প্রিভিউ")}</h2>
                <p className="mb-2 text-sm"><b>{c.subject}</b></p>
                <iframe title="preview" sandbox="" srcDoc={preview} className="h-[480px] w-full rounded-xl border border-border bg-white" />
            </Card>

            <Card className="mb-6">
                <h2 className="mb-3 text-lg">{t("কাজ")}</h2>
                <div className="flex flex-wrap items-start gap-3">
                    <form action={sendTest.bind(null, c.id)} className="flex gap-2"><input name="to" type="email" required placeholder="you@example.com" dir="ltr" className={inputCls} /><button className={btnGhost}>{t("টেস্ট ইমেইল")}</button></form>
                    {c.status === "draft" && <form action={requestApproval.bind(null, c.id)}><button className={btnGhost}>{t("অনুমোদনের জন্য জমা")}</button></form>}
                    {["draft", "pending_approval"].includes(c.status) && (
                        <form action={approveCampaign.bind(null, c.id)} className="flex flex-wrap gap-2">
                            <input name="scheduled_at" type="datetime-local" className={inputCls} title={t("খালি = এখনই (ক্রনের পরের রানে)")} />
                            <button className={btnGhost}>{t("অনুমোদন ও সময় নির্ধারণ")}</button>
                        </form>
                    )}
                    {["draft", "pending_approval", "scheduled"].includes(c.status) && <form action={sendNow.bind(null, c.id)}><button className={btnPrimary} disabled={!mailerReady()}>{t("এখনই পাঠান")}</button></form>}
                    {c.status === "sending" && <form action={continueSending.bind(null, c.id)}><button className={btnPrimary}>{t("পরের ব্যাচ পাঠান")}</button></form>}
                    {n.failed > 0 && <form action={retryFailed.bind(null, c.id)}><button className={btnGhost}>{t("ব্যর্থগুলো আবার চেষ্টা")}</button></form>}
                    {["draft", "pending_approval", "scheduled", "sending"].includes(c.status) && <form action={cancelCampaign.bind(null, c.id)}><button className={btnDanger}>{t("বাতিল")}</button></form>}
                </div>
                {c.scheduled_at && c.status === "scheduled" && <p className="mt-3 text-sm text-muted-foreground">{t("নির্ধারিত সময়")}: {new Date(c.scheduled_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })} (Dhaka)</p>}
            </Card>

            <Card>
                <h2 className="mb-3 flex flex-wrap items-center gap-3 text-lg">{t("পাঠানোর রিপোর্ট")} <Badge color="green">✓ {n.sent}</Badge> <Badge color="red">✗ {n.failed}</Badge> <Badge color="amber">… {n.queued}</Badge></h2>
                <div className="max-h-72 overflow-auto text-sm">
                    {(dl ?? []).map((d) => <p key={d.email} className="flex gap-3 border-b border-border py-1"><span dir="ltr" className="flex-1">{d.email}</span><span>{d.status}</span><span className="text-red-600" dir="ltr">{d.error}</span></p>)}
                    {(dl ?? []).length === 0 && <p className="text-muted-foreground">{t("এখনো কিছু পাঠানো হয়নি।")}</p>}
                </div>
            </Card>
        </>
    );
}

/** Checkbox that writes the chosen ids into one comma list, without client JS: one hidden-named checkbox per article. */
function CheckIds({ id, on }: { id: string; on: boolean }) {
    return <input type="checkbox" name="article_ids" value={id} defaultChecked={on} />;
}

export const instant = false;
