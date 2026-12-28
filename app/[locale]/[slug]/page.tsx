import AdSlot, { splitBody } from "@/components/ad-slot";
import { OG_DEFAULT, ogLocale, breadcrumbLd, ldScript } from "@/lib/seo";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { NewsGrid } from "@/components/public/story-slots";
import VideoPlayer from "@/components/public/video-player";
import SaveButton from "@/components/public/save-button";
import ViewCounter from "@/components/public/view-counter";
import PageShell, { EmptyState } from "@/components/layout/frontend/page-shell";
import {
    getArticle,
    getArticles,
    getCategory,
    getPage,
    type ArticleFull,
} from "@/lib/data/public";
import { getDictionary } from "@/lib/dictionary";
import { nrText } from "@/lib/newsroom-text";
import { formatDate, readingMinutes, stripHtml } from "@/lib/format";
import { dirOf, isLocale, locales, type Locale } from "@/lib/i18n";
import { siteUrl } from "@/lib/supabase/env";

type Props = {
    params: Promise<{ locale: string; slug: string }>;
    searchParams: Promise<{ page?: string }>;
};

const PAGE_SIZE = 12;

/** Bengali / Arabic / Urdu addresses arrive percent-encoded (%E0%A6...); turn them back into the real slug before looking it up. */
const decodeSlug = (s: string) => {
    try { return decodeURIComponent(s); } catch { return s; }
};

/** The address /bn/something can be a category, a static page (About, Privacy…) or a story. */
async function resolve(locale: Locale, slug: string) {
    const [category, page] = await Promise.all([getCategory(locale, slug), getPage(locale, slug)]);
    if (category) return { type: "category" as const, category };
    if (page) return { type: "page" as const, page };
    const article = await getArticle(locale, slug);
    if (article.kind === "found") return { type: "article" as const, ...article };
    if (article.kind === "redirect") return { type: "redirect" as const, slug: article.slug };
    return { type: "missing" as const };
}

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
    const { locale, slug: rawSlug } = await params;
    const slug = decodeSlug(rawSlug);
    if (!isLocale(locale)) return {};
    const r = await resolve(locale, slug);
    const brand = locale === "bn" ? "চিন্তাঙ্গন" : "Chintangan | চিন্তাঙ্গন";

    if (r.type === "category") {
        return {
            title: `${r.category.name} | ${brand}`,
            description: r.category.description,
            alternates: {
                canonical: `${siteUrl}/${locale}/${slug}`,
                languages: { ...Object.fromEntries(locales.map((l) => [l, `${siteUrl}/${l}/${slug}`])), "x-default": `${siteUrl}/en/${slug}` },
            },
            openGraph: { type: "website", siteName: "Chintangan | চিন্তাঙ্গন", title: r.category.name, description: r.category.description, url: `${siteUrl}/${locale}/${slug}`, locale: ogLocale(locale), images: [OG_DEFAULT] },
            twitter: { card: "summary_large_image", title: r.category.name, description: r.category.description, images: [OG_DEFAULT.url] },
        };
    }
    if (r.type === "page") {
        return {
            title: `${r.page.title} | ${brand}`,
            description: r.page.description,
            alternates: {
                canonical: `${siteUrl}/${locale}/${slug}`,
                languages: { ...Object.fromEntries(locales.map((l) => [l, `${siteUrl}/${l}/${slug}`])), "x-default": `${siteUrl}/en/${slug}` },
            },
            openGraph: { type: "website", siteName: "Chintangan | চিন্তাঙ্গন", title: r.page.title, description: r.page.description, url: `${siteUrl}/${locale}/${slug}`, locale: ogLocale(locale), images: [OG_DEFAULT] },
        };
    }
    if (r.type === "article") {
        const a = r.article;
        const description = a.seoDescription || a.summary || stripHtml(a.body, 160);
        return {
            title: `${a.seoTitle || a.title} | ${brand}`,
            description,
            robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } },
            alternates: {
                canonical: `${siteUrl}/${a.lang}/${a.slug}`,
                languages: Object.fromEntries(a.alternates.map((x) => [x.lang, `${siteUrl}/${x.lang}/${x.slug}`])),
            },
            openGraph: {
                type: "article",
                title: a.seoTitle || a.title,
                description,
                url: `${siteUrl}/${a.lang}/${a.slug}`,
                siteName: "Chintangan | চিন্তাঙ্গন",
                locale: ogLocale(a.lang),
                publishedTime: a.publishedAt,
                modifiedTime: a.updatedAt,
                ...(a.authorName ? { authors: [a.authorName] } : {}),
                ...(a.categoryName ? { section: a.categoryName } : {}),
                ...(a.tags.length ? { tags: a.tags } : {}),
                images: a.cover ? [{ url: a.cover, alt: a.coverAlt }] : [OG_DEFAULT],
            },
            twitter: { card: "summary_large_image", title: a.seoTitle || a.title, description, images: [a.cover || OG_DEFAULT.url] },
        };
    }
    return { robots: { index: false } };
}

async function Content({ params, searchParams }: Props) {
    const { locale, slug: rawSlug } = await params;
    const slug = decodeSlug(rawSlug);
    if (!isLocale(locale)) notFound();
    const d = getDictionary(locale);
    const r = await resolve(locale, slug);

    if (r.type === "missing") notFound();
    if (r.type === "redirect") redirect(`/${locale}/${encodeURIComponent(r.slug)}`);

    if (r.type === "category") {
        const sp = await searchParams;
        const page = Math.max(parseInt(sp.page ?? "1", 10) || 1, 1);
        const { items, total } = await getArticles({
            locale,
            categorySlug: slug,
            limit: PAGE_SIZE,
            offset: (page - 1) * PAGE_SIZE,
        });
        const pages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
        return (
            <PageShell eyebrow={d.section} title={r.category.name} description={r.category.description}>
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: ldScript([
                        { "@context": "https://schema.org", "@type": "CollectionPage", name: r.category.name, description: r.category.description || undefined, url: `${siteUrl}/${locale}/${slug}`, inLanguage: locale, isPartOf: { "@id": `${siteUrl}/#website` } },
                        breadcrumbLd([{ name: d.home, url: `${siteUrl}/${locale}` }, { name: r.category.name, url: `${siteUrl}/${locale}/${slug}` }]),
                    ]) }}
                />
                {items.length === 0 ? (
                    <EmptyState title={d.noStories} text={d.noStoriesText} />
                ) : (
                    <>
                        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
                            <div className="min-w-0 flex-1">
                                <NewsGrid stories={items} locale={locale} />
                            </div>
                            <AdSlot position="grid" className="lg:w-[300px] lg:shrink-0" />
                        </div>
                        <AdSlot position="section" className="mt-8" />
                        {pages > 1 && (
                            <nav className="mt-8 flex items-center justify-between gap-4" aria-label="Pagination">
                                {page > 1 ? (
                                    <Link href={`/${locale}/${slug}?page=${page - 1}`} className="water-hover rounded-xl border border-border px-4 py-2 text-sm font-semibold">
                                        {d.previous}
                                    </Link>
                                ) : <span />}
                                <span className="text-sm text-muted-foreground">{page} / {pages}</span>
                                {page < pages ? (
                                    <Link href={`/${locale}/${slug}?page=${page + 1}`} className="water-hover rounded-xl border border-border px-4 py-2 text-sm font-semibold">
                                        {d.next}
                                    </Link>
                                ) : <span />}
                            </nav>
                        )}
                    </>
                )}
            </PageShell>
        );
    }

    if (r.type === "page") {
        const p = r.page;
        return (
            <PageShell title={p.title} description={p.description}>
                {p.body.trim() ? (
                    <>
                        {p.fellBack && (
                            <p className="mb-6 rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
                                {d.pageBody}
                            </p>
                        )}
                        <div
                            lang={p.bodyLang}
                            dir={dirOf(isLocale(p.bodyLang) ? p.bodyLang : "en")}
                            className="article-body max-w-3xl"
                            dangerouslySetInnerHTML={{ __html: p.body }}
                        />
                    </>
                ) : (
                    <EmptyState title={d.pagePrep} text={d.pagePrepText} />
                )}
            </PageShell>
        );
    }

    return <ArticleView locale={locale} article={r.article} fellBack={r.fellBack} />;
}

async function ArticleView({ locale, article: a, fellBack }: { locale: Locale; article: ArticleFull; fellBack: boolean }) {
    const d = getDictionary(locale);
    const related = a.categorySlug
        ? (await getArticles({ locale, categorySlug: a.categorySlug, limit: 4, excludeId: a.id })).items.slice(0, 3)
        : [];
    const url = `${siteUrl}/${a.lang}/${a.slug}`;
    const share = encodeURIComponent(url);
    const shareTitle = encodeURIComponent(a.title);
    const mins = readingMinutes(a.body);

    const jsonLd = {
        "@context": "https://schema.org",
        "@type": "NewsArticle",
        headline: a.title,
        datePublished: a.publishedAt,
        dateModified: a.updatedAt,
        inLanguage: a.lang,
        mainEntityOfPage: url,
        url,
        image: [a.cover || `${siteUrl}${OG_DEFAULT.url}`],
        thumbnailUrl: a.cover || undefined,
        wordCount: stripHtml(a.body, 100000).split(/\s+/).filter(Boolean).length || undefined,
        isPartOf: { "@id": `${siteUrl}/#website` },
        ...(a.authorName ? { author: [{ "@type": "Person", name: a.authorName, ...(a.authorHandle ? { url: `${siteUrl}/${a.lang}/author/${a.authorHandle}` } : {}) }] } : { author: [{ "@id": `${siteUrl}/#organization` }] }),
        description: a.seoDescription || a.summary || undefined,
        articleSection: a.categoryName || undefined,
        keywords: a.tags.length ? a.tags.join(", ") : undefined,
        isAccessibleForFree: true,
        publisher: { "@type": "NewsMediaOrganization", "@id": `${siteUrl}/#organization`, name: "Chintangan", alternateName: "চিন্তাঙ্গন", url: siteUrl, logo: { "@type": "ImageObject", url: `${siteUrl}/images/chintangan-logo-512.png` } },
    };

    const shareClass = "water-hover rounded-lg border border-border px-3 py-1.5 text-sm font-semibold hover:text-cyan-700 dark:hover:text-[#00F6FF]";

    return (
        <article className="site-container py-8 sm:py-12" lang={a.lang} dir={dirOf(a.lang)}>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: ldScript(breadcrumbLd([
                    { name: d.home, url: `${siteUrl}/${locale}` },
                    ...(a.categorySlug && a.categoryName ? [{ name: a.categoryName, url: `${siteUrl}/${locale}/${a.categorySlug}` }] : []),
                    { name: a.title, url },
                ])) }}
            />
            <ViewCounter articleId={a.id} />

            <div className="flex flex-col items-center gap-8 lg:flex-row lg:items-start lg:justify-center">
            <div className="w-full min-w-0 max-w-3xl">
                {fellBack && (
                    <p className="mb-6 rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
                        {d.notTranslated}
                    </p>
                )}

                <header className="mb-6">
                    <div className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold">
                        {a.isSponsored && (
                            <span className="rounded-full border border-border px-3 py-0.5 text-muted-foreground">{d.sponsored}</span>
                        )}
                        {a.categoryName && (
                            <Link href={`/${locale}/${a.categorySlug}`} className="text-cyan-700 hover:underline dark:text-[#00F6FF]">
                                {a.categoryName}
                            </Link>
                        )}
                    </div>
                    <h1 className="text-3xl leading-tight text-[#060638] [overflow-wrap:anywhere] dark:text-white sm:text-4xl">{a.title}</h1>
                    {a.subtitle && <p className="mt-3 text-lg leading-8 text-muted-foreground">{a.subtitle}</p>}

                    <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        {a.authorName && <span>{d.by} {a.authorHandle ? <Link href={`/${locale}/author/${a.authorHandle}`} className="font-semibold text-cyan-700 hover:underline dark:text-[#00F6FF]">{a.authorName}</Link> : a.authorName}</span>}
                        <span>{d.published}: <time dateTime={a.publishedAt}>{formatDate(a.publishedAt, locale)}</time></span>
                        {new Date(a.updatedAt).getTime() - new Date(a.publishedAt).getTime() > 3600_000 && (
                            <span>{d.updated}: <time dateTime={a.updatedAt}>{formatDate(a.updatedAt, locale)}</time></span>
                        )}
                        <span>{mins} {d.minRead}</span>
                    </p>
                    <div className="mt-4">
                        <SaveButton articleId={a.id} locale={locale} labels={{ save: d.accSave, saved: d.accSavedBtn, signIn: d.accSignInToSave }} />
                    </div>
                </header>

                {a.cover && (
                    <figure className="mb-8">
                        <div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-muted">
                            <Image src={a.cover} alt={a.coverAlt} fill priority sizes="(min-width: 768px) 768px, 100vw" className="object-cover" />
                        </div>
                        {a.coverCredit && <figcaption className="mt-2 text-xs text-muted-foreground">{a.coverCredit}</figcaption>}
                    </figure>
                )}

                <VideoPlayer url={a.videoUrl} title={a.title} />

                {a.corrections.length > 0 && (
                    <aside aria-label={nrText(locale).correction} className="mb-6 space-y-2 rounded-2xl border border-amber-400/50 bg-amber-50/70 p-4 text-sm dark:bg-amber-400/10">
                        {a.corrections.map((c, i) => (
                            <p key={i}><b>{nrText(locale)[c.kind === "update" ? "update" : c.kind === "clarification" ? "clarification" : "correction"]}</b> <time dateTime={c.createdAt} className="text-xs text-muted-foreground">({formatDate(c.createdAt, locale)})</time>: {c.note}</p>
                        ))}
                    </aside>
                )}
                <div className="article-body" dangerouslySetInnerHTML={{ __html: splitBody(a.body)[0] }} />
                <AdSlot position="article" className="my-6" />
                {splitBody(a.body)[1] && <div className="article-body" dangerouslySetInnerHTML={{ __html: splitBody(a.body)[1] }} />}

                {a.sources && (
                    <section className="mt-8 border-t border-border pt-5">
                        <h2 className="mb-2 text-lg">{d.sources}</h2>
                        <p className="whitespace-pre-line text-sm leading-7 text-muted-foreground">{a.sources}</p>
                    </section>
                )}

                {a.tags.length > 0 && (
                    <p className="mt-6 flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-semibold">{d.tags}:</span>
                        {a.tags.map((t) => (
                            <Link key={t} href={`/${locale}/search?q=${encodeURIComponent(t)}`} className="rounded-full border border-border px-3 py-0.5 text-muted-foreground hover:text-cyan-700 dark:hover:text-[#00F6FF]">
                                {t}
                            </Link>
                        ))}
                    </p>
                )}

                <div className="mt-6 flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{d.share}:</span>
                    <a className={shareClass} target="_blank" rel="noopener noreferrer" href={`https://www.facebook.com/sharer/sharer.php?u=${share}`}>Facebook</a>
                    <a className={shareClass} target="_blank" rel="noopener noreferrer" href={`https://twitter.com/intent/tweet?url=${share}&text=${shareTitle}`}>X</a>
                    <a className={shareClass} target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${shareTitle}%20${share}`}>WhatsApp</a>
                    <SaveButton articleId={a.id} locale={locale} labels={{ save: d.accSave, saved: d.accSavedBtn, signIn: d.accSignInToSave }} />
                </div>
            </div>
            <AdSlot position="sidebar" className="w-full lg:w-[300px] lg:shrink-0" />
            </div>

            <AdSlot position="before_related" className="mx-auto mt-10 max-w-5xl" />
            {related.length > 0 && (
                <section className="mx-auto mt-14 max-w-5xl" aria-label={d.related}>
                    <h2 className="mb-5 border-b border-border pb-3 text-2xl">{d.related}</h2>
                    <NewsGrid stories={related} locale={locale} />
                </section>
            )}
            <AdSlot position="after_related" className="mx-auto mt-10 max-w-5xl" />
        </article>
    );
}

// Unknown addresses must answer with a real 404 (not a "200 with a not-found message"), so the check
// happens here, before anything is streamed. The lookups are cached, so this costs almost nothing.
export const instant = false;

export default async function SlugPage(props: Props) {
    const { locale, slug: rawSlug } = await props.params;
    const slug = decodeSlug(rawSlug);
    if (isLocale(locale) && (await resolve(locale, slug)).type === "missing") notFound();
    return (
        <Suspense fallback={<div className="site-container py-14" aria-busy="true" />}>
            <Content {...props} />
        </Suspense>
    );
}
