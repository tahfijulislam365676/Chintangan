import { OG_DEFAULT, ogLocale } from "@/lib/seo";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import PageShell, { EmptyState } from "@/components/layout/frontend/page-shell";
import ArticleCard from "@/components/public/article-card";
import CardGrid from "@/components/public/card-grid";
import { getAuthor } from "@/lib/data/public";
import { isLocale } from "@/lib/i18n";
import { nrText } from "@/lib/newsroom-text";
import { siteUrl } from "@/lib/supabase/env";

type Props = { params: Promise<{ locale: string; handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { locale, handle } = await params;
    if (!isLocale(locale) || !/^u[0-9a-f]{8}$/.test(handle)) return {};
    const a = await getAuthor(handle, locale);
    if (!a) return {};
    return {
        title: `${a.staff.name} | চিন্তাঙ্গন | Chintangan`, description: a.staff.bio ?? `${a.staff.name} — ${a.staff.title}`,
        alternates: { canonical: `${siteUrl}/${locale}/author/${handle}` },
        openGraph: { type: "profile", title: a.staff.name, description: a.staff.bio ?? `${a.staff.name} — ${a.staff.title}`, url: `${siteUrl}/${locale}/author/${handle}`, locale: ogLocale(locale), images: a.staff.avatar ? [{ url: a.staff.avatar }] : [OG_DEFAULT] },
    };
}

async function View({ params }: Props) {
    const { locale, handle } = await params;
    if (!isLocale(locale) || !/^u[0-9a-f]{8}$/.test(handle)) notFound();
    const a = await getAuthor(handle, locale);
    if (!a) notFound();
    const x = nrText(locale);
    const jsonLd = {
        "@context": "https://schema.org", "@type": "Person", name: a.staff.name, jobTitle: a.staff.title,
        url: `${siteUrl}/${locale}/author/${handle}`, ...(a.staff.bio ? { description: a.staff.bio } : {}),
        ...(a.staff.avatar?.startsWith("https://") ? { image: a.staff.avatar } : {}), worksFor: { "@type": "NewsMediaOrganization", name: "Chintangan" },
    };
    return (
        <PageShell title={a.staff.name} description={a.staff.title}>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
            {(a.staff.avatar || a.staff.bio) && (
                <div className="mb-8 flex items-start gap-5">
                    {a.staff.avatar && <Image src={a.staff.avatar} alt={a.staff.name} width={96} height={96} unoptimized className="h-24 w-24 shrink-0 rounded-full object-cover" />}
                    {a.staff.bio && <p className="max-w-2xl whitespace-pre-line text-base leading-8">{a.staff.bio}</p>}
                </div>
            )}
            <h2 className="mb-4 text-xl">{x.authorStories}</h2>
            {a.stories.length === 0 ? <EmptyState title={x.authorStories} text={x.noStories} /> : (
                <CardGrid className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{a.stories.map((s) => <ArticleCard key={s.id} article={s} locale={locale} />)}</CardGrid>
            )}
            <p className="mt-8"><Link href={`/${locale}/team`} className="font-semibold text-cyan-700 hover:underline dark:text-[#00F6FF]">{x.allTeam} →</Link></p>
        </PageShell>
    );
}

export default function Page(props: Props) {
    return <Suspense fallback={null}><View {...props} /></Suspense>;
}
