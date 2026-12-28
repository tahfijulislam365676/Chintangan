import { OG_DEFAULT, ogLocale } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import AdSlot from "@/components/ad-slot";
import ArticleCard from "@/components/public/article-card";
import { NewsGrid } from "@/components/public/story-slots";
import { EmptyState } from "@/components/layout/frontend/page-shell";
import { getArticles, getCategories, getSettings, type ArticleCard as Card } from "@/lib/data/public";
import { getDictionary } from "@/lib/dictionary";
import { isLocale, locales } from "@/lib/i18n";
import { siteUrl } from "@/lib/supabase/env";

type Props = { params: Promise<{ locale: string }> };

// Language comes from the URL; the data below is cached, so blocking on it is fine.
export const instant = false;

export function generateStaticParams() {
    return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { locale } = await params;
    if (!isLocale(locale)) return {};
    const settings = await getSettings();
    const pick = (v: unknown) => {
        const m = v as Record<string, string> | undefined;
        return m?.[locale] || m?.bn || m?.en || "";
    };
    const name = locale === "bn" ? pick(settings.site_name) || "চিন্তাঙ্গন" : "Chintangan";
    const tagline = pick(settings.tagline) || getDictionary(locale).tagline;
    const description = pick(settings.seo_description) || pick(settings.about_short) || getDictionary(locale).siteAbout;
    const keywords = pick(settings.seo_keywords);
    // Both spellings (চিন্তাঙ্গন / Chintangan) are in the title of every language's home page.
    const title = pick(settings.seo_title) || `চিন্তাঙ্গন | Chintangan — ${tagline}`;
    void name;
    return {
        title,
        description,
        ...(keywords ? { keywords: keywords.split(/[,،]\s*/).filter(Boolean) } : {}),
        alternates: {
            canonical: `${siteUrl}/${locale}`,
            languages: { ...Object.fromEntries(locales.map((l) => [l, `${siteUrl}/${l}`])), "x-default": `${siteUrl}/en` },
        },
        openGraph: { type: "website", siteName: "Chintangan | চিন্তাঙ্গন", title, description, url: `${siteUrl}/${locale}`, locale: ogLocale(locale), images: [OG_DEFAULT] },
        twitter: { card: "summary_large_image", title, description, images: [OG_DEFAULT.url] },
    };
}

function SectionHeading({ title, href, more }: { title: string; href?: string; more?: string }) {
    return (
        <div className="mb-5 flex items-end justify-between gap-4 border-b border-border pb-3">
            <h2 className="text-2xl text-[#060638] dark:text-white">{title}</h2>
            {href && more && (
                <Link href={href} className="text-sm font-semibold text-cyan-700 hover:underline dark:text-[#00F6FF]">
                    {more}
                </Link>
            )}
        </div>
    );
}

export default async function HomePage({ params }: Props) {
    const { locale } = await params;
    if (!isLocale(locale)) notFound();
    const d = getDictionary(locale);
    // The page's main heading names the site in both spellings; visually hidden so the design stays the same.
    const heading = <h1 className="sr-only">চিন্তাঙ্গন | Chintangan — {d.tagline}</h1>;

    // Everything is fetched in one parallel round (all cached), so the home page does not wait step by step.
    const categories = await getCategories(locale);
    const highlightCats = categories.slice(0, 6);
    const [latest, featured, ...highlightData] = await Promise.all([
        getArticles({ locale, limit: 16 }),
        getArticles({ locale, featured: true, limit: 3 }),
        ...highlightCats.map((c) => getArticles({ locale, categorySlug: c.slug, limit: 3 })),
    ]);

    if (latest.items.length === 0) {
        return (
            <div className="site-container py-10 sm:py-14">
                {heading}
                <EmptyState title={d.noStories} text={d.noStoriesText} />
            </div>
        );
    }

    const used = new Set<string>();
    const take = (a: Card) => (used.add(a.id), a);
    const hero = take(featured.items[0] ?? latest.items[0]);
    const seen = new Set<string>();
    const sideSource = [...featured.items.slice(1), ...latest.items].filter((a) => !used.has(a.id) && !seen.has(a.id) && !!seen.add(a.id));
    const side = sideSource.slice(0, 3).map(take);
    const rest = latest.items.filter((a) => !used.has(a.id)).slice(0, 9);

    const highlights = highlightCats.map((c, i) => ({ cat: c, data: highlightData[i] }));

    return (
        <div className="site-container py-8 sm:py-12">
            {heading}
            {hero.cover || hero.hasVideo ? (
                <section aria-label={d.featured} className="grid gap-5 lg:grid-cols-3">
                    <div className="flex flex-col lg:col-span-2 [&>article]:flex-1">
                        <ArticleCard article={hero} locale={locale} size="lg" priority />
                    </div>
                    <div className="flex flex-col gap-4">
                        <AdSlot position="featured" className="" />
                        {/* secondary stories are compact, side by side picture and headline */}
                        {side.map((a) => (
                            <div key={a.id} className="flex flex-col lg:flex-1 [&>article]:flex-1">
                                <ArticleCard article={a} locale={locale} size="sm" />
                            </div>
                        ))}
                    </div>
                </section>
            ) : (
                // no picture for the lead story: a big card would be mostly empty, so all latest stories share one grid
                <section aria-label={d.latest}>
                    <AdSlot position="featured" className="mb-5" />
                    <SectionHeading title={d.latest} />
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
                        <div className="min-w-0 flex-1">
                            <NewsGrid stories={[hero, ...side, ...rest]} locale={locale} />
                        </div>
                        <AdSlot position="grid" className="lg:w-[300px] lg:shrink-0" />
                    </div>
                </section>
            )}

            {(hero.cover || hero.hasVideo) && rest.length > 0 && (
                <section className="mt-12" aria-label={d.latest}>
                    <SectionHeading title={d.latest} />
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
                        <div className="min-w-0 flex-1">
                            <NewsGrid stories={rest} locale={locale} />
                        </div>
                        <AdSlot position="grid" className="lg:w-[300px] lg:shrink-0" />
                    </div>
                </section>
            )}

            <AdSlot position="section" className="mt-12" />

            {highlights
                .filter((h) => h.data.items.length > 0)
                .map(({ cat, data }) => (
                    <section key={cat.slug} className="mt-12" aria-label={cat.name}>
                        <SectionHeading title={cat.name} href={`/${locale}/${cat.slug}`} more={d.moreStories} />
                        <NewsGrid stories={data.items} locale={locale} />
                    </section>
                ))}
        </div>
    );
}
