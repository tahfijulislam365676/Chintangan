import Link from "next/link";

import { Badge, btnDanger, btnGhost, btnPrimary, Card, Field, inputCls, Notice, PageTitle } from "@/components/admin/ui";
import { deleteCampaign, deleteSchedule, deleteTemplate, runScheduleNow, saveCampaign, saveSchedule, saveTemplate } from "@/lib/actions/newsletter-admin";
import { adminLanguages } from "@/lib/admin-data";
import { getAdminLang, getT } from "@/lib/admin-t";
import { requirePerm } from "@/lib/auth";
import { mailerReady } from "@/lib/mailer";
import { DEFAULT_TEMPLATE } from "@/lib/newsletter";
import { createServerSupabase } from "@/lib/supabase/server";

const ST: Record<string, [string, "gray" | "amber" | "blue" | "green" | "red"]> = {
    draft: ["ড্রাফট", "gray"], pending_approval: ["অনুমোদনের অপেক্ষায়", "amber"], scheduled: ["নির্ধারিত", "blue"],
    sending: ["পাঠানো চলছে", "amber"], sent: ["পাঠানো হয়েছে", "green"], cancelled: ["বাতিল", "red"],
};
const ERR: Record<string, string> = {
    invalid: "তথ্য ঠিক নয়।", save: "সংরক্ষণ করা যায়নি।", locked: "এই অবস্থায় কাজটি করা যায় না।", template: "টেমপ্লেটে {{content}} ও {{unsubscribe_url}} দুটোই থাকতে হবে।",
    nonews: "এই শিডিউলের জন্য শেষ রানের পর নতুন প্রকাশিত খবর নেই।", mailer: "ইমেইল সেবা (Resend) সেট করা নেই।",
};
const DAYS = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];

export default async function NewsletterPage({ searchParams }: { searchParams: Promise<{ error?: string; done?: string }> }) {
    const t = await getT();
    const uiLang = await getAdminLang();
    await requirePerm("manage_newsletter");
    const sp = await searchParams;
    const supabase = await createServerSupabase();
    const [langs, camps, scheds, tpls, subs, cats] = await Promise.all([
        adminLanguages(supabase),
        supabase.from("newsletter_campaigns").select("id,name,lang,subject,status,scheduled_at,sent_at,created_at").order("created_at", { ascending: false }).limit(50),
        supabase.from("newsletter_schedules").select("*").order("created_at"),
        supabase.from("newsletter_templates").select("id,name,html,is_default").order("created_at"),
        supabase.from("newsletter_subscribers").select("status,lang,created_at,verified_at").limit(100000),
        supabase.from("categories").select("id,slug,category_translations(lang,name)").order("sort_order"),
    ]);
    const catName = (c: { slug: string; category_translations: { lang: string; name: string }[] }) => c.category_translations.find((x) => x.lang === uiLang)?.name || c.category_translations.find((x) => x.lang === "bn")?.name || c.slug;
    const catList = (cats.data ?? []) as unknown as { id: string; slug: string; category_translations: { lang: string; name: string }[] }[];

    const s = subs.data ?? [];
    const count = (f: (x: (typeof s)[number]) => boolean) => s.filter(f).length;
    const byLang = new Map<string, number>();
    for (const x of s.filter((y) => y.status === "active")) byLang.set(x.lang as string, (byLang.get(x.lang as string) ?? 0) + 1);
    const monthAgo = cutoff30();
    const stat = (label: string, n: number | string) => <div className="rounded-xl border border-border p-3 text-center"><p className="text-2xl font-bold">{n}</p><p className="text-xs text-muted-foreground">{t(label)}</p></div>;

    const ids = (camps.data ?? []).map((c) => c.id as string);
    const { data: dl } = ids.length ? await supabase.from("newsletter_deliveries").select("campaign_id,status").in("campaign_id", ids).limit(100000) : { data: [] as { campaign_id: string; status: string }[] };
    const dstat = new Map<string, { sent: number; failed: number; queued: number }>();
    for (const d of dl ?? []) {
        const k = dstat.get(d.campaign_id as string) ?? { sent: 0, failed: 0, queued: 0 };
        k[d.status as "sent" | "failed" | "queued"]++;
        dstat.set(d.campaign_id as string, k);
    }
    const langSel = (name: string, def?: string) => <select name={name} defaultValue={def} className={inputCls}>{langs.map((l) => <option key={l.code} value={l.code}>{l.native_name}</option>)}</select>;
    const catSel = (def?: string | null) => <select name="category_id" defaultValue={def ?? ""} className={inputCls}><option value="">{t("সব ক্যাটাগরি")}</option>{catList.map((c) => <option key={c.id} value={c.id}>{catName(c)}</option>)}</select>;

    return (
        <>
            <PageTitle title={t("নিউজলেটার")} hint={t("ক্যাম্পেইন, স্বয়ংক্রিয় শিডিউল, টেমপ্লেট ও পাঠানোর রিপোর্ট। শুধু যাচাই-করা (ইমেইল নিশ্চিত করা) সাবস্ক্রাইবার, তাদের নিজের ভাষার ক্যাম্পেইনেই ইমেইল পায়।")} action={<Link href="/admin/subscribers" className={btnGhost}>{t("সাবস্ক্রাইবার তালিকা")}</Link>} />
            {!mailerReady() && <Notice kind="error">{t("ইমেইল সেবা সংযুক্ত নেই: RESEND_API_KEY ও NEWSLETTER_FROM সার্ভারে দিন, তখনই সত্যিকারের ইমেইল যাবে। তার আগে ক্যাম্পেইন বানানো ও প্রিভিউ করা যাবে, পাঠানো যাবে না।")}</Notice>}
            {sp.done && <Notice kind="ok">{t("সংরক্ষণ হয়েছে।")}</Notice>}
            {sp.error && <Notice kind="error">{t(ERR[sp.error] ?? ERR.save)}</Notice>}

            <Card className="mb-6">
                <h2 className="mb-3 text-lg">{t("পরিসংখ্যান")}</h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    {stat("সক্রিয় সাবস্ক্রাইবার", count((x) => x.status === "active"))}
                    {stat("নিশ্চিতের অপেক্ষায়", count((x) => x.status === "pending"))}
                    {stat("আনসাবস্ক্রাইব", count((x) => x.status === "unsubscribed"))}
                    {stat("গত ৩০ দিনে নতুন", count((x) => new Date(x.created_at as string).getTime() > monthAgo))}
                    {stat("পাঠানো ইমেইল", [...dstat.values()].reduce((a, b) => a + b.sent, 0))}
                    {stat("ব্যর্থ ইমেইল", [...dstat.values()].reduce((a, b) => a + b.failed, 0))}
                </div>
                <p className="mt-3 text-sm text-muted-foreground">{t("ভাষা অনুযায়ী সক্রিয়")}: {langs.map((l) => `${l.native_name} ${byLang.get(l.code) ?? 0}`).join(" · ")}</p>
            </Card>

            <Card className="mb-6">
                <h2 className="mb-4 text-lg">{t("নতুন ক্যাম্পেইন")}</h2>
                <form action={saveCampaign} className="grid gap-4 sm:grid-cols-4">
                    <Field label={t("ক্যাম্পেইনের নাম (ভেতরের)")}><input name="name" required maxLength={120} className={inputCls} /></Field>
                    <Field label={t("ভাষা")}>{langSel("lang")}</Field>
                    <Field label={t("ক্যাটাগরি (ঐচ্ছিক)")}>{catSel()}</Field>
                    <Field label={t("বিষয় (subject)")}><input name="subject" required maxLength={200} className={inputCls} /></Field>
                    <div className="sm:col-span-4"><button className={btnPrimary}>{t("ড্রাফট তৈরি করে সম্পাদনা করুন")}</button></div>
                </form>
            </Card>

            <h2 className="mb-3 text-lg">{t("ক্যাম্পেইন")}</h2>
            <div className="mb-8 space-y-2">
                {(camps.data ?? []).length === 0 && <Card><p className="py-4 text-center text-muted-foreground">{t("এখনো কোনো ক্যাম্পেইন নেই।")}</p></Card>}
                {(camps.data ?? []).map((c) => {
                    const d = dstat.get(c.id as string);
                    return (
                        <Card key={c.id} className="!p-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <p className="flex flex-wrap items-center gap-3">
                                    <Link href={`/admin/newsletter/${c.id}`} className="font-semibold underline-offset-2 hover:underline">{c.name}</Link>
                                    <Badge color={ST[c.status as string][1]}>{t(ST[c.status as string][0])}</Badge>
                                    <span className="text-sm text-muted-foreground">{String(c.lang).toUpperCase()}{d ? ` · ✓${d.sent} ✗${d.failed} …${d.queued}` : ""}</span>
                                </p>
                                {c.status !== "sending" && <form action={deleteCampaign.bind(null, c.id as string)}><button className={btnDanger}>{t("মুছুন")}</button></form>}
                            </div>
                        </Card>
                    );
                })}
            </div>

            <h2 className="mb-3 text-lg">{t("স্বয়ংক্রিয় শিডিউল (প্রকাশিত খবর থেকে)")}</h2>
            <p className="mb-3 text-sm text-muted-foreground">{t("সময় ঢাকার সময়ে। নির্ধারিত সময়ে শেষ রানের পর প্রকাশিত খবর (ওই ভাষার) দিয়ে নিজে থেকে ক্যাম্পেইন তৈরি হয়; “অনুমোদন লাগবে” থাকলে আপনি দেখে অনুমোদন না দেওয়া পর্যন্ত যায় না। এর জন্য সার্ভারের ক্রন চালু থাকতে হবে।")}</p>
            <div className="mb-4 space-y-3">
                {(scheds.data ?? []).map((x) => (
                    <Card key={x.id}>
                        <details>
                            <summary className="cursor-pointer font-semibold">{x.name} <span className="text-sm font-normal text-muted-foreground">· {String(x.lang).toUpperCase()} · {x.frequency === "daily" ? t("প্রতিদিন") : x.frequency === "weekly" ? `${t("সাপ্তাহিক")} ${t(DAYS[x.weekday ?? 0])}` : `${t("প্রতি")} ${x.every_hours} ${t("ঘণ্টা")}`}{x.is_active ? "" : ` · ${t("বন্ধ")}`}</span></summary>
                            <div className="mt-4 space-y-3">
                                <ScheduleForm t={t} langSel={langSel} catSel={catSel} x={x} />
                                <div className="flex gap-2">
                                    <form action={runScheduleNow.bind(null, x.id as string)}><button className={btnGhost}>{t("এখনই ক্যাম্পেইন বানান")}</button></form>
                                    <form action={deleteSchedule.bind(null, x.id as string)}><button className={btnDanger}>{t("মুছুন")}</button></form>
                                </div>
                            </div>
                        </details>
                    </Card>
                ))}
                <Card><h3 className="mb-3 font-semibold">{t("নতুন শিডিউল")}</h3><ScheduleForm t={t} langSel={langSel} catSel={catSel} /></Card>
            </div>

            <h2 className="mb-3 mt-8 text-lg">{t("ইমেইল টেমপ্লেট")}</h2>
            <p className="mb-3 text-sm text-muted-foreground">{t("HTML-এ {{content}} (ক্যাম্পেইনের লেখা) ও {{unsubscribe_url}} থাকতেই হবে। ডিফল্ট টেমপ্লেট সব ক্যাম্পেইনে ব্যবহার হয়।")}</p>
            <div className="space-y-3">
                {(tpls.data ?? []).map((x) => (
                    <Card key={x.id}>
                        <details>
                            <summary className="cursor-pointer font-semibold">{x.name} {x.is_default && <Badge color="green">{t("ডিফল্ট")}</Badge>}</summary>
                            <div className="mt-4 space-y-3">
                                <TemplateForm t={t} x={x} />
                                {!x.is_default && <form action={deleteTemplate.bind(null, x.id as string)}><button className={btnDanger}>{t("মুছুন")}</button></form>}
                            </div>
                        </details>
                    </Card>
                ))}
                <Card><h3 className="mb-3 font-semibold">{t("নতুন টেমপ্লেট")}</h3><TemplateForm t={t} /></Card>
            </div>
        </>
    );
}

const cutoff30 = () => Date.now() - 30 * 86400_000;

type TFn = Awaited<ReturnType<typeof getT>>;
type Sched = { id: string; name: string; lang: string; category_id: string | null; frequency: string; weekday: number | null; hour: number; every_hours: number | null; max_articles: number; require_approval: boolean; is_active: boolean };

function ScheduleForm({ t, langSel, catSel, x }: { t: TFn; langSel: (n: string, d?: string) => React.ReactNode; catSel: (d?: string | null) => React.ReactNode; x?: Sched }) {
    return (
        <form action={saveSchedule} className="grid gap-4 sm:grid-cols-4">
            {x && <input type="hidden" name="id" value={x.id} />}
            <Field label={t("নাম")}><input name="name" required maxLength={120} defaultValue={x?.name} className={inputCls} /></Field>
            <Field label={t("ভাষা")}>{langSel("lang", x?.lang)}</Field>
            <Field label={t("ক্যাটাগরি")}>{catSel(x?.category_id)}</Field>
            <Field label={t("ধরন")}><select name="frequency" defaultValue={x?.frequency ?? "daily"} className={inputCls}><option value="daily">{t("প্রতিদিন")}</option><option value="weekly">{t("সাপ্তাহিক")}</option><option value="custom">{t("কাস্টম (প্রতি N ঘণ্টা)")}</option></select></Field>
            <Field label={t("ঘণ্টা (০–২৩, ঢাকা)")}><input name="hour" type="number" min={0} max={23} defaultValue={x?.hour ?? 8} className={inputCls} /></Field>
            <Field label={t("সাপ্তাহিকের বার")}><select name="weekday" defaultValue={x?.weekday ?? 0} className={inputCls}>{DAYS.map((d, i) => <option key={d} value={i}>{t(d)}</option>)}</select></Field>
            <Field label={t("কাস্টম: প্রতি কত ঘণ্টা")}><input name="every_hours" type="number" min={1} max={720} defaultValue={x?.every_hours ?? 24} className={inputCls} /></Field>
            <Field label={t("সর্বোচ্চ খবর")}><input name="max_articles" type="number" min={1} max={30} defaultValue={x?.max_articles ?? 8} className={inputCls} /></Field>
            <div className="flex flex-wrap items-end gap-5 pb-2 text-sm sm:col-span-4">
                <label className="flex items-center gap-2"><input type="checkbox" name="require_approval" defaultChecked={x?.require_approval ?? true} />{t("পাঠানোর আগে অনুমোদন লাগবে")}</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked={x?.is_active ?? true} />{t("সক্রিয়")}</label>
                <button className={btnPrimary}>{t("সংরক্ষণ")}</button>
            </div>
        </form>
    );
}

function TemplateForm({ t, x }: { t: TFn; x?: { id: string; name: string; html: string; is_default: boolean } }) {
    return (
        <form action={saveTemplate} className="space-y-3">
            {x && <input type="hidden" name="id" value={x.id} />}
            <Field label={t("নাম")}><input name="name" required maxLength={80} defaultValue={x?.name} className={inputCls} /></Field>
            <Field label="HTML"><textarea name="html" required rows={10} defaultValue={x?.html ?? DEFAULT_TEMPLATE} dir="ltr" className={`${inputCls} font-mono text-xs`} /></Field>
            <div className="flex flex-wrap items-center gap-5 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" name="is_default" defaultChecked={x?.is_default} />{t("ডিফল্ট টেমপ্লেট")}</label>
                <button className={btnPrimary}>{t("সংরক্ষণ")}</button>
            </div>
        </form>
    );
}

export const instant = false;
