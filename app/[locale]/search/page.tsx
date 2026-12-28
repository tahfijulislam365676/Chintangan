import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import ArticleCard from "@/components/public/article-card";
import CardGrid from "@/components/public/card-grid";
import PageShell, { EmptyState } from "@/components/layout/frontend/page-shell";
import { searchArticles } from "@/lib/data/public";
import { getDictionary } from "@/lib/dictionary";
import { isLocale, locales } from "@/lib/i18n";

type Props = {
    params: Promise<{ locale: string }>;
    searchParams: Promise<{ q?: string; page?: string }>;
};

export function generateStaticParams() {
    return locales.map((locale) => ({ locale }));
}

export const metadata: Metadata = { robots: { index: false, follow: true } };

async function Results({ params, searchParams }: Props) {
    const { locale } = await params;
    if (!isLocale(locale)) notFound();
    const d = getDictionary(locale);
    const sp = await searchParams;
    const q = (sp.q ?? "").trim();
    const page = Math.max(parseInt(sp.page ?? "1", 10) || 1, 1);
    const pageSize = 12;

    if (!q) {
        return (
            <PageShell title={d.search} description={d.searchHint}>
                <span />
            </PageShell>
        );
    }

    const { items, total } = await searchArticles(locale, q, page, pageSize);
    const pages = Math.max(Math.ceil(total / pageSize), 1);
    const href = (p: number) => `/${locale}/search?q=${encodeURIComponent(q)}&page=${p}`;

    return (
        <PageShell title={d.searchResultsFor} description={`“${q}”`}>
            {items.length === 0 ? (
                <EmptyState title={d.noResults} text={d.noResultsText} />
            ) : (
                <>
                    <CardGrid className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {items.map((a) => (
                            <ArticleCard key={a.id} article={a} locale={locale} />
                        ))}
                    </CardGrid>
                    {pages > 1 && (
                        <nav className="mt-8 flex items-center justify-between gap-4" aria-label="Pagination">
                            {page > 1 ? (
                                <Link href={href(page - 1)} className="water-hover rounded-xl border border-border px-4 py-2 text-sm font-semibold">
                                    {d.previous}
                                </Link>
                            ) : <span />}
                            <span className="text-sm text-muted-foreground">{page} / {pages}</span>
                            {page < pages ? (
                                <Link href={href(page + 1)} className="water-hover rounded-xl border border-border px-4 py-2 text-sm font-semibold">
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

export default function SearchPage(props: Props) {
    return (
        <Suspense fallback={<div className="site-container py-14" aria-busy="true" />}>
            <Results {...props} />
        </Suspense>
    );
}
