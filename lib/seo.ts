import { siteUrl } from "@/lib/supabase/env";

/** Share-card image used whenever a page has no picture of its own. */
export const OG_DEFAULT = { url: "/images/og-chintangan.png", width: 1200, height: 630, alt: "Chintangan | চিন্তাঙ্গন" };

export function ogLocale(locale: string): string {
    return locale === "bn" ? "bn_BD" : locale === "ar" ? "ar_AR" : locale === "ur" ? "ur_PK" : "en_US";
}

/** Search-engine breadcrumb trail (Home > Section > Story). */
export function breadcrumbLd(items: { name: string; url: string }[]) {
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: it.url })),
    };
}

export const ldScript = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
export { siteUrl };
