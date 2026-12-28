import { parseVideoUrl } from "@/lib/video";
import { cacheLife, cacheTag } from "next/cache";

import { createPublicClient } from "@/lib/supabase/public";
import { localeMeta, locales, type Locale } from "@/lib/i18n";
import { categories as fallbackCategories, companyPages, policyPages } from "@/lib/site-config";

/**
 * Public (reader-facing) data. Every function is cached for a short time and tagged "content";
 * saving anything in the dashboard calls updateTag("content") so changes appear immediately.
 * If Supabase is not configured yet, functions return safe empty/fallback values.
 */

// Saving in the dashboard expires the "content" tag at once, so a longer lifetime only makes the site faster.
const life = () => cacheLife({ stale: 60, revalidate: 300, expire: 86400 });

export type CategoryItem = { slug: string; name: string; description: string };
export type PageLink = { slug: string; kind: "company" | "policy"; title: string };
export type LangItem = { code: Locale; native: string; dir: "ltr" | "rtl"; isDefault: boolean };
export type ArticleCard = {
    id: string;
    slug: string;
    lang: Locale;
    title: string;
    summary: string;
    cover: string | null;
    coverAlt: string;
    hasVideo: boolean;
    categorySlug: string | null;
    categoryName: string | null;
    publishedAt: string;
    isBreaking: boolean;
    isFeatured: boolean;
    isSponsored: boolean;
    type: string;
};

/** Removes Markdown "**" marks left in summaries by copy and paste. */
const plainSummary = (v: string | null | undefined) => (v ?? "").replace(/\*{2,}/g, " ").replace(/\s+/g, " ").trim();

type Tr = { lang: string; name?: string; title?: string; description?: string | null };

/** Choose the best translation: requested language, then English, then Bengali, then anything. */
function pick<T extends { lang: string }>(list: T[] | null | undefined, locale: string): T | undefined {
    if (!list?.length) return undefined;
    return (
        list.find((t) => t.lang === locale) ??
        list.find((t) => t.lang === "en") ??
        list.find((t) => t.lang === "bn") ??
        list[0]
    );
}

export async function getSettings(): Promise<Record<string, unknown>> {
    "use cache";
    cacheTag("content");
    life();
    const sb = createPublicClient();
    if (!sb) return {};
    const { data } = await sb.from("site_settings").select("key,value").eq("is_public", true);
    return Object.fromEntries((data ?? []).map((r) => [r.key as string, r.value]));
}

export async function getLanguages(): Promise<LangItem[]> {
    "use cache";
    cacheTag("content");
    life();
    const fallback = locales.map((c) => ({
        code: c,
        native: localeMeta[c].native,
        dir: localeMeta[c].dir,
        isDefault: c === "bn",
    }));
    const sb = createPublicClient();
    if (!sb) return fallback;
    const { data } = await sb
        .from("languages")
        .select("code,native_name,dir,is_default")
        .eq("enabled", true)
        .order("sort_order");
    const rows = (data ?? []).filter((r) => (locales as readonly string[]).includes(r.code));
    if (!rows.length) return fallback;
    return rows.map((r) => ({
        code: r.code as Locale,
        native: r.native_name as string,
        dir: r.dir as "ltr" | "rtl",
        isDefault: !!r.is_default,
    }));
}

export async function getCategories(locale: Locale): Promise<CategoryItem[]> {
    "use cache";
    cacheTag("content");
    life();
    const fallback = fallbackCategories.map((c) => ({
        slug: c.slug,
        name: c.title[locale],
        description: c.description[locale],
    }));
    const sb = createPublicClient();
    if (!sb) return fallback;
    const { data } = await sb
        .from("categories")
        .select("slug,show_in_nav,sort_order,category_translations(lang,name,description)")
        .eq("is_active", true)
        .order("sort_order");
    if (!data?.length) return fallback;
    return data
        .filter((c) => c.show_in_nav)
        .map((c) => {
            const t = pick(c.category_translations as Tr[], locale);
            return { slug: c.slug as string, name: t?.name ?? (c.slug as string), description: t?.description ?? "" };
        });
}

export async function getPageLinks(locale: Locale): Promise<PageLink[]> {
    "use cache";
    cacheTag("content");
    life();
    const fb = (kind: "company" | "policy") =>
        (kind === "company" ? companyPages : policyPages).map((p) => ({
            slug: p.slug,
            kind,
            title: p.title[locale],
        }));
    const sb = createPublicClient();
    if (!sb) return [...fb("company"), ...fb("policy")];
    const { data } = await sb
        .from("pages")
        .select("slug,kind,sort_order,page_translations(lang,title)")
        .eq("is_published", true)
        .eq("show_in_footer", true)
        .order("sort_order");
    if (!data?.length) return [...fb("company"), ...fb("policy")];
    return data.map((p) => ({
        slug: p.slug as string,
        kind: p.kind as "company" | "policy",
        title: pick(p.page_translations as Tr[], locale)?.title ?? (p.slug as string),
    }));
}

export type PageContent = {
    slug: string;
    kind: string;
    title: string;
    description: string;
    body: string;
    bodyLang: string;
    fellBack: boolean;
};

export async function getPage(locale: Locale, slug: string): Promise<PageContent | null> {
    "use cache";
    cacheTag("content");
    life();
    const sb = createPublicClient();
    if (!sb) return null;
    const { data } = await sb
        .from("pages")
        .select("slug,kind,page_translations(lang,title,description,body)")
        .eq("slug", slug)
        .eq("is_published", true)
        .maybeSingle();
    if (!data) return null;
    const list = data.page_translations as (Tr & { body: string })[];
    const own = list.find((t) => t.lang === locale);
    const t = own ?? pick(list, locale);
    if (!t) return null;
    // Title in own language if present, body from the best available language.
    const withBody = own?.body?.trim() ? own : list.find((x) => x.lang === "en" && x.body?.trim()) ?? list.find((x) => x.body?.trim());
    return {
        slug: data.slug as string,
        kind: data.kind as string,
        title: (own ?? t).title ?? "",
        description: ((own ?? t).description as string) ?? "",
        body: withBody?.body ?? "",
        bodyLang: withBody?.lang ?? locale,
        fellBack: !!withBody && withBody.lang !== locale,
    };
}

export async function getCategory(locale: Locale, slug: string): Promise<(CategoryItem & { id: string }) | null> {
    "use cache";
    cacheTag("content");
    life();
    const sb = createPublicClient();
    if (!sb) {
        const c = fallbackCategories.find((x) => x.slug === slug);
        return c
            ? { id: "", slug, name: c.title[locale], description: c.description[locale] }
            : null;
    }
    const { data } = await sb
        .from("categories")
        .select("id,slug,category_translations(lang,name,description)")
        .eq("slug", slug)
        .eq("is_active", true)
        .maybeSingle();
    if (!data) return null;
    const t = pick(data.category_translations as Tr[], locale);
    return { id: data.id as string, slug, name: t?.name ?? slug, description: t?.description ?? "" };
}

/**
 * Story lists are built from the language VERSIONS (article_translations), never from the story as a whole:
 * the site of one language shows only stories written in that language. There is no fallback to another language.
 * The database also hides versions that are not published yet (row level security).
 */
export const TR_CARD_SELECT = `
  lang, slug, title, summary, published_at,
  article:articles!inner(
    id, content_type, cover_image_url, cover_image_alt, video_url, is_breaking, is_featured, is_sponsored,
    category:categories(slug, category_translations(lang,name))
  )
`;
const TR_CARD_SELECT_CAT = TR_CARD_SELECT.replace("category:categories(", "category:categories!inner(");

export type TrCardRow = {
    lang: string;
    slug: string;
    title: string;
    summary: string | null;
    published_at: string;
    article: {
        id: string;
        content_type: string;
        cover_image_url: string | null;
        cover_image_alt: string | null;
        video_url?: string | null;
        is_breaking: boolean;
        is_featured: boolean;
        is_sponsored: boolean;
        category: { slug: string; category_translations: Tr[] } | null;
    };
};

/** A story with a YouTube video but no cover photo uses the video's own thumbnail. */
function videoThumb(url: string | null | undefined): string | null {
    const v = parseVideoUrl(url);
    return v?.kind === "youtube" ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : null;
}

export function toCard(r: TrCardRow, locale: Locale): ArticleCard {
    const a = r.article;
    return {
        id: a.id,
        slug: r.slug,
        lang: r.lang as Locale,
        title: r.title,
        summary: plainSummary(r.summary),
        cover: a.cover_image_url || videoThumb(a.video_url),
        coverAlt: a.cover_image_alt ?? r.title,
        hasVideo: !!a.video_url,
        categorySlug: a.category?.slug ?? null,
        categoryName: a.category ? pick(a.category.category_translations, locale)?.name ?? null : null,
        publishedAt: r.published_at,
        isBreaking: a.is_breaking,
        isFeatured: a.is_featured,
        isSponsored: a.is_sponsored,
        type: a.content_type,
    };
}

export async function getArticles(opts: {
    locale: Locale;
    categorySlug?: string;
    limit?: number;
    offset?: number;
    featured?: boolean;
    breaking?: boolean;
    excludeId?: string;
}): Promise<{ items: ArticleCard[]; total: number }> {
    "use cache";
    cacheTag("content");
    life();
    const sb = createPublicClient();
    if (!sb) return { items: [], total: 0 };
    const { locale, categorySlug, limit = 12, offset = 0, featured, breaking, excludeId } = opts;
    let q = sb
        .from("article_translations")
        .select(categorySlug ? TR_CARD_SELECT_CAT : TR_CARD_SELECT, { count: "exact" })
        .eq("lang", locale)
        .in("status", ["published", "scheduled"])
        .lte("published_at", new Date().toISOString())
        .order("published_at", { ascending: false })
        .range(offset, offset + limit - 1);
    if (categorySlug) q = q.eq("article.category.slug", categorySlug);
    if (featured) q = q.eq("article.is_featured", true);
    if (breaking) q = q.eq("article.is_breaking", true);
    if (excludeId) q = q.neq("article_id", excludeId);
    const { data, count } = await q;
    return { items: ((data ?? []) as unknown as TrCardRow[]).map((r) => toCard(r, locale)), total: count ?? 0 };
}

export async function searchArticles(
    locale: Locale,
    query: string,
    page: number,
    pageSize = 12,
): Promise<{ items: ArticleCard[]; total: number }> {
    "use cache";
    cacheTag("content");
    life();
    const sb = createPublicClient();
    const term = query.replace(/[%,()*\\_]/g, " ").trim().slice(0, 80);
    if (!sb || term.length < 1) return { items: [], total: 0 };
    const from = (Math.max(page, 1) - 1) * pageSize;
    const { data, count } = await sb
        .from("article_translations")
        .select(TR_CARD_SELECT, { count: "exact" })
        .eq("lang", locale)
        .in("status", ["published", "scheduled"])
        .lte("published_at", new Date().toISOString())
        .or(`title.ilike.%${term}%,summary.ilike.%${term}%`)
        .order("published_at", { ascending: false })
        .range(from, from + pageSize - 1);
    return { items: ((data ?? []) as unknown as TrCardRow[]).map((r) => toCard(r, locale)), total: count ?? 0 };
}

export type ArticleFull = {
    id: string;
    lang: Locale;
    slug: string;
    title: string;
    subtitle: string;
    summary: string;
    body: string;
    seoTitle: string;
    seoDescription: string;
    cover: string | null;
    coverAlt: string;
    coverCredit: string;
    videoUrl: string | null;
    type: string;
    tags: string[];
    sources: string;
    isSponsored: boolean;
    publishedAt: string;
    updatedAt: string;
    categoryId: string | null;
    categorySlug: string | null;
    categoryName: string | null;
    authorName: string | null;
    authorHandle: string | null;
    corrections: { kind: string; note: string; createdAt: string }[];
    alternates: { lang: Locale; slug: string }[];
};

export type ArticleResult =
    | { kind: "found"; article: ArticleFull; fellBack: boolean }
    | { kind: "redirect"; slug: string }
    | { kind: "missing" };

export async function getArticle(locale: Locale, slug: string): Promise<ArticleResult> {
    "use cache";
    cacheTag("content");
    life();
    const sb = createPublicClient();
    if (!sb) return { kind: "missing" };

    // Only a version written in THIS language counts. The same address in another language is "not found" here.
    const { data: tr } = await sb
        .from("article_translations")
        .select("article_id,lang,slug,title,subtitle,summary,body,seo_title,seo_description,published_at,updated_at,status")
        .eq("lang", locale)
        .eq("slug", slug)
        .in("status", ["published", "scheduled"])
        .lte("published_at", new Date().toISOString())
        .maybeSingle();
    if (!tr) return { kind: "missing" };

    const { data: a } = await sb
        .from("articles")
        .select(
            `id, content_type, cover_image_url, cover_image_alt, cover_image_credit, video_url, tags, sources,
             is_sponsored, author_id, category_id,
             category:categories(slug, category_translations(lang,name)),
             article_translations(lang,slug,status,published_at)`,
        )
        .eq("id", tr.article_id)
        .maybeSingle();
    if (!a) return { kind: "missing" };

    const row = a as unknown as {
        id: string; content_type: string; cover_image_url: string | null; cover_image_alt: string | null;
        cover_image_credit: string | null; video_url: string | null; tags: string[]; sources: string | null;
        is_sponsored: boolean; author_id: string | null; category_id: string | null;
        category: { slug: string; category_translations: Tr[] } | null;
        article_translations: { lang: string; slug: string; status: string; published_at: string | null }[];
    };

    const [au, ps, { data: corr }] = await Promise.all([
        row.author_id ? sb.from("authors").select("full_name").eq("id", row.author_id).maybeSingle() : null,
        row.author_id ? sb.from("public_staff").select("handle").eq("id", row.author_id).maybeSingle() : null,
        sb.from("article_corrections").select("kind,note,created_at").eq("article_id", row.id).eq("lang", locale).order("created_at", { ascending: true }).limit(20),
    ]);
    const authorName = (au?.data?.full_name as string | undefined) ?? null;
    const authorHandle = (ps?.data?.handle as string | undefined) ?? null;
    const now = Date.now();
    const visible = row.article_translations.filter((x) => ["published", "scheduled"].includes(x.status) && x.published_at && Date.parse(x.published_at) <= now);

    return {
        kind: "found",
        fellBack: false,
        article: {
            id: row.id,
            lang: locale,
            slug: tr.slug as string,
            title: tr.title as string,
            subtitle: (tr.subtitle as string | null) ?? "",
            summary: plainSummary(tr.summary as string | null),
            body: tr.body as string,
            seoTitle: (tr.seo_title as string | null) ?? "",
            seoDescription: (tr.seo_description as string | null) ?? "",
            cover: row.cover_image_url,
            coverAlt: row.cover_image_alt ?? (tr.title as string),
            coverCredit: row.cover_image_credit ?? "",
            videoUrl: row.video_url,
            type: row.content_type,
            tags: row.tags ?? [],
            sources: row.sources ?? "",
            isSponsored: row.is_sponsored,
            publishedAt: tr.published_at as string,
            updatedAt: tr.updated_at as string,
            categoryId: row.category_id,
            categorySlug: row.category?.slug ?? null,
            categoryName: row.category ? pick(row.category.category_translations, locale)?.name ?? null : null,
            authorName,
            authorHandle,
            corrections: (corr ?? []).map((c) => ({ kind: c.kind as string, note: c.note as string, createdAt: c.created_at as string })),
            // hreflang: only versions that are really published; a language without a version is never linked
            alternates: visible.map((x) => ({ lang: x.lang as Locale, slug: x.slug })),
        },
    };
}

/** For sitemap.xml and the news sitemap: every published language version (each language is listed on its own). */
export async function getSitemapEntries(): Promise<{ lang: Locale; slug: string; updatedAt: string; publishedAt: string; title: string }[]> {
    "use cache";
    cacheTag("content");
    cacheLife({ stale: 300, revalidate: 900, expire: 86400 });
    const sb = createPublicClient();
    if (!sb) return [];
    const { data } = await sb
        .from("article_translations")
        .select("lang,slug,title,updated_at,published_at")
        .in("status", ["published", "scheduled"])
        .lte("published_at", new Date().toISOString())
        .order("published_at", { ascending: false })
        .limit(5000);
    return ((data ?? []) as { lang: string; slug: string; title: string; updated_at: string; published_at: string }[]).map((t) => ({
        lang: t.lang as Locale, slug: t.slug, title: t.title, updatedAt: t.updated_at, publishedAt: t.published_at,
    }));
}

export async function getAllCategorySlugs(): Promise<string[]> {
    "use cache";
    cacheTag("content");
    life();
    const sb = createPublicClient();
    if (!sb) return fallbackCategories.map((c) => c.slug);
    const { data } = await sb.from("categories").select("slug").eq("is_active", true);
    return (data ?? []).map((r) => r.slug as string);
}

export async function getAllPageSlugs(): Promise<string[]> {
    "use cache";
    cacheTag("content");
    life();
    const sb = createPublicClient();
    if (!sb) return [];
    const { data } = await sb.from("pages").select("slug").eq("is_published", true);
    return (data ?? []).map((r) => r.slug as string);
}


export type SocialItem = { platform: string; name: string; url: string; iconUrl: string | null; label: string };

/** Active social links for the footer, with the display name of the visitor's language (falls back to the platform name). */
export async function getSocialLinks(locale: string): Promise<SocialItem[]> {
    "use cache";
    cacheTag("content");
    life();
    const sb = createPublicClient();
    if (!sb) return [];
    const { data } = await sb.from("social_links").select("platform,name,url,icon_url,labels").eq("is_active", true).eq("show_in_footer", true).order("sort_order").order("created_at");
    return (data ?? []).map((r) => ({
        platform: r.platform as string, name: r.name as string, url: r.url as string, iconUrl: (r.icon_url as string | null) ?? null,
        label: ((r.labels as Record<string, string> | null) ?? {})[locale] || (r.name as string),
    }));
}


export type StaffCard = { id: string; handle: string; name: string; avatar: string | null; bio: string | null; title: string; rank: number };

type StaffRow = { id: string; handle: string; full_name: string | null; avatar_url: string | null; bio: string | null; public_title: string | null; label_bn: string; label_en: string; rank: number };
const toStaff = (r: StaffRow, locale: string): StaffCard => ({
    id: r.id, handle: r.handle, name: r.full_name || "—", avatar: r.avatar_url, bio: r.bio,
    title: r.public_title || (locale === "bn" ? r.label_bn : r.label_en), rank: r.rank,
});

/** Team members who chose to show their profile (dashboard > My profile). */
export async function getPublicStaff(locale: string): Promise<StaffCard[]> {
    "use cache";
    cacheTag("content");
    life();
    const sb = createPublicClient();
    if (!sb) return [];
    const { data } = await sb.from("public_staff").select("id,handle,full_name,avatar_url,bio,public_title,label_bn,label_en,rank").order("rank", { ascending: false }).order("full_name");
    return ((data ?? []) as StaffRow[]).map((r) => toStaff(r, locale));
}

/** One author with the stories they wrote in this language. */
export async function getAuthor(handle: string, locale: Locale): Promise<{ staff: StaffCard; stories: ArticleCard[] } | null> {
    "use cache";
    cacheTag("content");
    life();
    const sb = createPublicClient();
    if (!sb) return null;
    const { data: st } = await sb.from("public_staff").select("id,handle,full_name,avatar_url,bio,public_title,label_bn,label_en,rank").eq("handle", handle).maybeSingle();
    if (!st) return null;
    const staff = toStaff(st as StaffRow, locale);
    const { data } = await sb
        .from("article_translations")
        .select(TR_CARD_SELECT)
        .eq("lang", locale)
        .eq("article.author_id", staff.id)
        .in("status", ["published", "scheduled"])
        .lte("published_at", new Date().toISOString())
        .order("published_at", { ascending: false })
        .limit(30);
    return { staff, stories: ((data ?? []) as unknown as TrCardRow[]).map((r) => toCard(r, locale)) };
}
