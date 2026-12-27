import AdSlot from "@/components/ad-slot";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import LocaleShell from "@/components/providers/locale-shell";

import Header from "@/components/layout/frontend/header";
import Footer from "@/components/layout/frontend/footer";
import { getCategories, getLanguages, getPageLinks, getPublicStaff, getSettings, getSocialLinks } from "@/lib/data/public";
import { getDictionary } from "@/lib/dictionary";
import { nrText } from "@/lib/newsroom-text";
import { dirOf, isLocale, locales } from "@/lib/i18n";
import { siteUrl } from "@/lib/supabase/env";

// Language comes from the URL; the data below is cached, so blocking on it is fine.
export const instant = false;

export function generateStaticParams() {
    return locales.map((locale) => ({ locale }));
}

type Localized = Record<string, string> | undefined;
// Own language first, then the default language (bn), then English.
const loc = (v: unknown, locale: string): string | undefined => {
    const m = v as Localized;
    return m?.[locale] || m?.bn || m?.en || undefined;
};

export default async function LocaleLayout({
    children,
    params,
}: {
    children: React.ReactNode;
    params: Promise<{ locale: string }>;
}) {
    const { locale } = await params;

    if (!isLocale(locale)) notFound();

    const [languages, categories, pageLinks, settings, socialItems, team] = await Promise.all([
        getLanguages(),
        getCategories(locale),
        getPageLinks(locale),
        getSettings(),
        getSocialLinks(locale),
        getPublicStaff(locale),
    ]);

    // A language switched off in the dashboard is not served.
    if (!languages.some((l) => l.code === locale)) notFound();

    const d = getDictionary(locale);
    const base = `/${locale}`;
    const toLink = (p: { slug: string; title: string }) => ({ label: p.title, href: `${base}/${p.slug}` });

    const navigation = [
        { name: d.home, path: "" },
        ...categories.map((c) => ({ name: c.name, path: `/${c.slug}` })),
    ];

    const links = {
        navigation: [{ label: d.home, href: base }, ...categories.map((c) => ({ label: c.name, href: `${base}/${c.slug}` }))],
        company: [...pageLinks.filter((p) => p.kind === "company").map(toLink), ...(team.length && !pageLinks.some((p) => p.slug === "team") ? [{ label: nrText(locale).team, href: `${base}/team` }] : [])],
        resources: pageLinks.filter((p) => p.kind === "policy").map(toLink),
    };

    const dir = dirOf(locale);

    const social = socialItems.map((x) => x.url).filter((u) => /^https:\/\//.test(u));
    const jsonLd = [
        {
            "@context": "https://schema.org",
            "@type": "NewsMediaOrganization",
            "@id": `${siteUrl}/#organization`,
            name: "Chintangan",
            alternateName: ["চিন্তাঙ্গন", "Chintangan Global Media"],
            url: siteUrl,
            logo: { "@type": "ImageObject", url: `${siteUrl}/images/chintangan-logo-512.png` },
            image: `${siteUrl}/images/og-chintangan.png`,
            founder: { "@type": "Person", name: "MD. TAHFIJUL ISLAM" },
            knowsLanguage: ["bn", "en", "ar", "ur"],
            ...(social.length ? { sameAs: social } : {}),
        },
        {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "@id": `${siteUrl}/#website`,
            name: "Chintangan",
            alternateName: ["চিন্তাঙ্গন"],
            url: siteUrl,
            inLanguage: locale,
            publisher: { "@id": `${siteUrl}/#organization` },
            potentialAction: { "@type": "SearchAction", target: `${siteUrl}/${locale}/search?q={search_term_string}`, "query-input": "required name=search_term_string" },
        },
    ];

    return (
        <LocaleShell locale={locale} dir={dir}>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
            <Suspense fallback={<div className="h-[134px] w-full border-b border-border" aria-hidden="true" />}>
                <Header navigation={navigation} languages={languages} />
            </Suspense>

            <AdSlot position="header" />

            <main lang={locale} dir={dir} className="min-h-[60vh] w-full bg-background text-foreground dark:bg-transparent">
                {children}
                <AdSlot position="footer" />
            </main>

            <Footer
                language={locale}
                links={links}
                socialItems={socialItems}
                about={loc(settings.about_short, locale)}
                tagline={loc(settings.tagline, locale)}
                siteName={locale === "ar" || locale === "ur" ? ((settings.site_name as Record<string, string> | undefined)?.[locale] || "Chintangan") : loc(settings.site_name, locale)}
            />
        </LocaleShell>
    );
}
