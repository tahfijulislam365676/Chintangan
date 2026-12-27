import { OG_DEFAULT, ogLocale } from "@/lib/seo";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import PageShell, { EmptyState } from "@/components/layout/frontend/page-shell";
import { getPublicStaff } from "@/lib/data/public";
import { isLocale, locales } from "@/lib/i18n";
import { nrText } from "@/lib/newsroom-text";
import { siteUrl } from "@/lib/supabase/env";

type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
    return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { locale } = await params;
    if (!isLocale(locale)) return {};
    const x = nrText(locale);
    return {
        title: `${x.team} | চিন্তাঙ্গন | Chintangan`, description: x.teamIntro,
        openGraph: { type: "website", title: x.team, description: x.teamIntro, url: `${siteUrl}/${locale}/team`, locale: ogLocale(locale), images: [OG_DEFAULT] },
        alternates: { canonical: `${siteUrl}/${locale}/team`, languages: Object.fromEntries(locales.map((l) => [l, `${siteUrl}/${l}/team`])) },
    };
}

async function View({ params }: Props) {
    const { locale } = await params;
    if (!isLocale(locale)) notFound();
    const x = nrText(locale);
    const staff = await getPublicStaff(locale);
    return (
        <PageShell title={x.team} description={x.teamIntro}>
            {staff.length === 0 ? <EmptyState title={x.team} text={x.noTeam} /> : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {staff.map((s) => (
                        <Link key={s.id} href={`/${locale}/author/${s.handle}`} className="glossy-card water-hover flex items-start gap-4 rounded-2xl p-4">
                            {s.avatar ? <Image src={s.avatar} alt="" width={64} height={64} unoptimized className="h-16 w-16 shrink-0 rounded-full object-cover" /> : <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#060638] text-2xl text-[#00F6FF]">{s.name.slice(0, 1)}</span>}
                            <span className="min-w-0">
                                <span className="block text-lg font-semibold text-[#060638] dark:text-white">{s.name}</span>
                                <span className="block text-sm text-cyan-700 dark:text-[#00F6FF]">{s.title}</span>
                                {s.bio && <span className="mt-1 line-clamp-3 block text-sm text-muted-foreground">{s.bio}</span>}
                            </span>
                        </Link>
                    ))}
                </div>
            )}
        </PageShell>
    );
}

export default function Page(props: Props) {
    return <Suspense fallback={null}><View {...props} /></Suspense>;
}
