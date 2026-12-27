import type { MetadataRoute } from "next";

import { locales } from "@/lib/i18n";
import { getAllCategorySlugs, getAllPageSlugs, getPublicStaff, getSitemapEntries } from "@/lib/data/public";
import { siteUrl } from "@/lib/supabase/env";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const [articles, categories, pages] = await Promise.all([
        getSitemapEntries(),
        getAllCategorySlugs(),
        getAllPageSlugs(),
    ]);
    const staff = await getPublicStaff("bn");
    // lastModified is given only where the real date is known (stories). Google ignores dates that always say "now".
    const altFor = (path: string) => ({ languages: Object.fromEntries(locales.map((x) => [x, `${siteUrl}/${x}${path}`])) });
    const out: MetadataRoute.Sitemap = [];

    const alt = Object.fromEntries(locales.map((x) => [x, `${siteUrl}/${x}`]));
    for (const l of locales) out.push({ url: `${siteUrl}/${l}`, changeFrequency: "hourly", priority: 1, alternates: { languages: alt } });
    for (const l of locales) {
        for (const s of categories) out.push({ url: `${siteUrl}/${l}/${encodeURIComponent(s)}`, changeFrequency: "hourly", priority: 0.7, alternates: altFor(`/${encodeURIComponent(s)}`) });
        for (const s of pages.filter((x) => x !== "team")) out.push({ url: `${siteUrl}/${l}/${encodeURIComponent(s)}`, changeFrequency: "monthly", priority: 0.3, alternates: altFor(`/${encodeURIComponent(s)}`) });
    }
    {
        const talt = Object.fromEntries(locales.map((x) => [x, `${siteUrl}/${x}/team`]));
        for (const l of locales) {
            out.push({ url: `${siteUrl}/${l}/team`, changeFrequency: "weekly", priority: 0.4, alternates: { languages: talt } });
            if (staff.length) for (const m of staff) out.push({ url: `${siteUrl}/${l}/author/${m.handle}`, changeFrequency: "weekly", priority: 0.4 });
        }
    }
    for (const a of articles) {
        out.push({ url: `${siteUrl}/${a.lang}/${encodeURIComponent(a.slug)}`, lastModified: new Date(a.updatedAt), changeFrequency: "weekly", priority: 0.8 });
    }
    return out;
}
