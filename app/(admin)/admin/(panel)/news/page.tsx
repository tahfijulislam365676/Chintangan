import Link from "next/link";

import { Badge, btnDanger, btnGhost, btnPrimary, Card, inputCls, Notice, PageTitle, STATUS_LABEL, TYPE_LABEL } from "@/components/admin/ui";
import { adminLanguages, bestName } from "@/lib/admin-data";
import { deleteArticleForever, trashArticle } from "@/lib/actions/news";
import { getAdminLang, getT } from "@/lib/admin-t";
import { can, canCategory, requireStaff } from "@/lib/auth";
import { canEditAnyLanguage } from "@/lib/news-rules";
import { formatDate } from "@/lib/format";
import { createServerSupabase } from "@/lib/supabase/server";

const TABS = [
    { key: "all", label: "সব" },
    { key: "draft", label: "ড্রাফট" },
    { key: "review", label: "রিভিউ" },
    { key: "scheduled", label: "নির্ধারিত" },
    { key: "published", label: "প্রকাশিত" },
    { key: "archived", label: "আর্কাইভ" },
    { key: "trashed", label: "ট্র্যাশ" },
];
const PER_PAGE = 30;

type Row = {
    id: string; category_id: string | null; status: string; content_type: string; published_at: string | null; scheduled_at: string | null; updated_at: string;
    is_breaking: boolean; is_featured: boolean;
    author: { full_name: string | null } | null;
    category: { category_translations: { lang: string; name: string }[] } | null;
    author_id: string | null; deleted_at: string | null;
    article_translations: { lang: string; title: string; status: string }[];
};

export default async function NewsListPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; page?: string; done?: string }> }) {
    const sp = await searchParams;
    const staff = await requireStaff();
    const t = await getT();
    const lang = await getAdminLang();
    // Trash needs the delete permission (and the category, if the person is limited to some).
    const canDelete = (r: Row) => can(staff, "delete_articles") && canCategory(staff, r.category_id);
    const tab = TABS.some((x) => x.key === sp.status) ? sp.status! : "all";
    const page = Math.max(parseInt(sp.page ?? "1", 10) || 1, 1);
    const q = (sp.q ?? "").trim().replace(/[%,()*\\_]/g, " ").slice(0, 80);

    const supabase = await createServerSupabase();
    const langs = await adminLanguages(supabase);
    const enabled = langs.filter((l) => l.enabled).map((l) => l.code);
    let query = supabase
        .from("articles")
        .select(
            `id,category_id,author_id,deleted_at,status,content_type,published_at,scheduled_at,updated_at,is_breaking,is_featured,
             author:profiles!author_id(full_name),
             category:categories(category_translations(lang,name)),
             article_translations${q ? "!inner" : ""}(lang,title,status)`,
            { count: "exact" },
        )
        .order("updated_at", { ascending: false })
        .range((page - 1) * PER_PAGE, page * PER_PAGE - 1);
    if (tab === "review") query = query.in("status", ["submitted", "under_review", "revision_requested", "approved"]);
    else if (tab === "published") query = query.eq("status", "published");
    else if (tab === "all") query = query.neq("status", "trashed");
    else query = query.eq("status", tab);
    if (q) query = query.ilike("article_translations.title", `%${q}%`);

    const { data, count } = await query;
    const rows = (data ?? []) as unknown as Row[];
    const pages = Math.max(Math.ceil((count ?? 0) / PER_PAGE), 1);
    const href = (p: number) => `/admin/news?status=${tab}&page=${p}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

    const done: Record<string, string> = {
        published: t("নিউজ প্রকাশ হয়েছে।"), scheduled: t("নির্ধারিত সময়ে প্রকাশের জন্য রাখা হয়েছে।"),
        submitted: t("রিভিউয়ের জন্য জমা হয়েছে।"), draft: t("ড্রাফট সংরক্ষিত হয়েছে।"),
    };

    return (
        <>
            <PageTitle title={t("সব নিউজ")} action={<Link href="/admin/news/new" className={btnPrimary}>+ {t("নতুন নিউজ")}</Link>} />
            {sp.done && done[sp.done] && <Notice kind="ok">{done[sp.done]}</Notice>}

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5" role="tablist">
                    {TABS.map((x) => (
                        <Link key={x.key} href={`/admin/news?status=${x.key}`} role="tab" aria-selected={tab === x.key}
                            className={`rounded-xl border px-3.5 py-1.5 text-sm font-semibold ${tab === x.key ? "border-transparent bg-[#060638] text-white dark:bg-[#00F6FF] dark:text-[#060638]" : "border-border"}`}>
                            {t(x.label)}
                        </Link>
                    ))}
                </div>
                <form action="/admin/news" className="flex gap-2">
                    <input type="hidden" name="status" value={tab} />
                    <input name="q" defaultValue={q} placeholder={t("শিরোনামে খুঁজুন")} className={`${inputCls} !w-56`} />
                    <button className={btnGhost}>{t("খুঁজুন")}</button>
                </form>
            </div>

            {rows.length === 0 ? (
                <Card><p className="py-8 text-center text-muted-foreground">{t("এখানে কোনো নিউজ নেই।")}</p></Card>
            ) : (
                <div className="space-y-3">
                    {rows.map((r) => {
                        const st = STATUS_LABEL[r.status];
                        
                        const when = r.status === "scheduled" ? r.scheduled_at : r.published_at ?? r.updated_at;
                        return (
                            <Card key={r.id} className="!p-4">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                        <Link href={`/admin/news/${r.id}`} className="text-lg font-semibold leading-snug hover:text-cyan-700 dark:hover:text-[#00F6FF]">
                                            {bestName(r.article_translations, "title", lang) || t("(শিরোনাম নেই)")}
                                        </Link>
                                        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                                            {st && <Badge color={st.color}>{t(st.label)}</Badge>}
                                            {r.is_breaking && <Badge color="red">{t("ব্রেকিং")}</Badge>}
                                            {r.is_featured && <Badge color="blue">{t("বিশেষ")}</Badge>}
                                            <span>{TYPE_LABEL[r.content_type] ? t(TYPE_LABEL[r.content_type]) : r.content_type}</span>
                                            {r.category && <span>{bestName(r.category.category_translations, "name", lang)}</span>}
                                            {[...r.article_translations].sort((a, b) => a.lang.localeCompare(b.lang)).map((x) => (
                                                <Badge key={x.lang} color={STATUS_LABEL[x.status]?.color ?? "gray"}>{x.lang.toUpperCase()} · {t(STATUS_LABEL[x.status]?.label ?? x.status)}</Badge>
                                            ))}
                                            {r.author?.full_name && <span>{r.author.full_name}</span>}
                                            {when && <time dateTime={when}>{formatDate(when, lang, true)}</time>}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        {canEditAnyLanguage(staff, { authorId: r.author_id, categoryId: r.category_id, trashed: !!r.deleted_at }, r.article_translations, enabled)
                                            ? <Link href={`/admin/news/${r.id}`} className={btnGhost}>{t("সম্পাদনা")}</Link>
                                            : <Link href={`/admin/news/${r.id}`} className={btnGhost}>{t("দেখুন")}</Link>}
                                        {canDelete(r) && r.status !== "trashed" && (
                                            <form action={trashArticle.bind(null, r.id, false)}><button className={btnDanger}>{t("ট্র্যাশ")}</button></form>
                                        )}
                                        {canDelete(r) && r.status === "trashed" && (
                                            <form action={trashArticle.bind(null, r.id, true)}><button className={btnGhost}>{t("ফিরিয়ে আনুন")}</button></form>
                                        )}
                                        {(staff.scopeAll || can(staff, "delete_articles")) && r.status === "trashed" && (
                                            <details className="relative">
                                                <summary className={`${btnDanger} cursor-pointer list-none`}>{t("স্থায়ী মুছে ফেলা")}</summary>
                                                <form action={deleteArticleForever.bind(null, r.id)} className="absolute end-0 z-10 mt-2 w-60 rounded-xl border border-border bg-white p-3 text-sm shadow-md dark:bg-[#0b0b35]">
                                                    <p className="mb-2">{t("এটি আর ফেরানো যাবে না। নিশ্চিত?")}</p>
                                                    <button className={btnDanger}>{t("হ্যাঁ, মুছে ফেলুন")}</button>
                                                </form>
                                            </details>
                                        )}
                                    </div>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {pages > 1 && (
                <nav className="mt-6 flex items-center justify-between" aria-label={t("পাতা")}>
                    {page > 1 ? <Link href={href(page - 1)} className={btnGhost}>{t("আগের")}</Link> : <span />}
                    <span className="text-sm text-muted-foreground">{page} / {pages}</span>
                    {page < pages ? <Link href={href(page + 1)} className={btnGhost}>{t("পরের")}</Link> : <span />}
                </nav>
            )}
        </>
    );
}

export const instant = false;
