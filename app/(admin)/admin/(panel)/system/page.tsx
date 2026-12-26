import { Badge, btnDanger, Card, Notice, PageTitle } from "@/components/admin/ui";
import { removeDemoContent } from "@/lib/actions/demo";
import { requirePerm } from "@/lib/auth";
import { hasServiceKey, siteUrl } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { getT } from "@/lib/admin-t";

const TABLES = ["languages", "profiles", "categories", "category_translations", "articles", "article_translations", "article_revisions", "pages", "page_translations", "media", "site_settings", "newsletter_subscribers", "contact_messages", "activity_logs", "staff_categories", "roles", "staff_extra_roles", "social_links", "newsletter_campaigns", "newsletter_deliveries", "newsletter_templates", "newsletter_schedules", "article_corrections", "assignments", "role_defaults", "app_migrations"];
const EXPECTED = ["20261218000000_core_schema", "20261218000001_security_rls_storage", "20261218000002_seed_defaults", "20261219000003_ar_ur_page_bodies", "20261219000004_category_admin_video_ui_lang", "20261220000006_reader_accounts", "20261221000007_language_workflow_permissions", "20261222000008_roles_permissions_social_newsletter", "20261224000009_role_default_powers", "20261224000010_demo_content", "20261225000011_newsroom_tools", "20261226000012_owner_bootstrap"];

export default async function SystemPage({ searchParams }: { searchParams: Promise<{ demo?: string; a?: string }> }) {
    const sp = await searchParams;
    const t = await getT();
    await requirePerm("view_activity");
    const supabase = await createServerSupabase();

    const tableChecks = await Promise.all(
        TABLES.map(async (name) => {
            const { error } = await supabase.from(name).select("*", { count: "exact", head: true });
            return { name, ok: !error };
        }),
    );
    const { data: mig } = await supabase.from("app_migrations").select("name");
    const applied = new Set((mig ?? []).map((m) => m.name as string));
    const { count: langs } = await supabase.from("languages").select("code", { count: "exact", head: true }).eq("enabled", true);
    const { count: cats } = await supabase.from("categories").select("id", { count: "exact", head: true });
    const { count: supers } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "super_admin");
    const { error: storageErr } = await supabase.storage.from("media").list("", { limit: 1 });
    const { error: videoErr } = await supabase.storage.from("videos").list("", { limit: 1 });

    const rows: { label: string; ok: boolean; note?: string }[] = [
        ...EXPECTED.map((m) => ({ label: `${t("মাইগ্রেশন")}: ${m}`, ok: applied.has(m), note: applied.has(m) ? undefined : t("supabase/SETUP.sql সম্পূর্ণ চালানো হয়েছে কি না দেখুন") })),
        { label: t("সুপার অ্যাডমিন আছে"), ok: (supers ?? 0) >= 1 },
        { label: t("ভাষা চালু আছে"), ok: (langs ?? 0) > 0, note: t("{n}টি", { n: langs ?? 0 }) },
        { label: t("ক্যাটাগরি আছে"), ok: (cats ?? 0) > 0, note: t("{n}টি", { n: cats ?? 0 }) },
        { label: t("ছবির স্টোরেজ (media বাকেট)"), ok: !storageErr, note: storageErr ? t("supabase/SETUP.sql চালান") : undefined },
        { label: t("ভিডিও স্টোরেজ (videos বাকেট)"), ok: !videoErr, note: videoErr ? t("supabase/SETUP.sql চালান") : undefined },
        { label: t("SUPABASE_SERVICE_ROLE_KEY (টিমে সদস্য যোগের জন্য)"), ok: hasServiceKey(), note: hasServiceKey() ? undefined : t("ঐচ্ছিক, কিন্তু টিম যোগ করতে লাগবে") },
        { label: "NEXT_PUBLIC_SITE_URL", ok: !!process.env.NEXT_PUBLIC_SITE_URL, note: siteUrl },
    ];
    const { data: demoCount } = await supabase.rpc("demo_content_count");
    const bad = tableChecks.filter((x) => !x.ok);

    return (
        <>
            <PageTitle title={t("সিস্টেম স্বাস্থ্য")} hint={t("ডেটাবেজ ঠিকঠাক সাজানো আছে কি না এখানে দেখুন। লাল চিহ্ন থাকলে START-BN.md অনুযায়ী supabase/SETUP.sql ঠিকমতো চালানো হয়েছে কি না দেখুন।")} />
            <Card className="mb-5">
                <ul className="space-y-2.5">
                    {rows.map((r) => (
                        <li key={r.label} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <span>{r.label}</span>
                            <span className="flex items-center gap-2">{r.note && <span className="text-muted-foreground">{r.note}</span>}<Badge color={r.ok ? "green" : "red"}>{r.ok ? t("ঠিক আছে") : t("সমস্যা")}</Badge></span>
                        </li>
                    ))}
                </ul>
            </Card>
            {sp.demo === "ok" && <Notice kind="ok">{t("ডেমো কনটেন্ট মুছে ফেলা হয়েছে।")}</Notice>}
            {sp.demo === "error" && <Notice kind="error">{t("ডেমো মোছা যায়নি। সিস্টেমের মাইগ্রেশন চালানো আছে কি দেখুন।")}</Notice>}
            <Card className="mb-5">
                <h2 className="mb-2 text-lg">{t("ডেমো কনটেন্ট")}</h2>
                <p className="mb-3 text-sm text-muted-foreground">{t("সাইট ভরা দেখাতে বসানো নমুনা খবর, সাবস্ক্রাইবার, বার্তা, ক্যাম্পেইন ও ছবি। আপনার নিজের কনটেন্ট এতে মোছে না।")} {t("এখন ডেমো খবর আছে")}: <b>{Number(demoCount ?? 0)}</b></p>
                {Number(demoCount ?? 0) > 0 ? <form action={removeDemoContent}><button className={btnDanger}>{t("ডেমো কনটেন্ট মুছুন")}</button></form> : <p className="text-sm text-emerald-700 dark:text-emerald-400">{t("কোনো ডেমো কনটেন্ট নেই।")}</p>}
            </Card>
            <Card>
                <h2 className="mb-3 text-lg">{t("টেবিল ({ok}/{all} ঠিক)", { ok: tableChecks.length - bad.length, all: tableChecks.length })}</h2>
                <div className="flex flex-wrap gap-2">
                    {tableChecks.map((x) => <Badge key={x.name} color={x.ok ? "green" : "red"}>{x.name}</Badge>)}
                </div>
            </Card>
        </>
    );
}

export const instant = false;
