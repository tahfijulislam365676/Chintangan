import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/supabase/env";

export default function robots(): MetadataRoute.Robots {
    return {
        rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/*/account", "/*/search", "/*/newsletter/"] }],
        sitemap: [`${siteUrl}/sitemap.xml`, `${siteUrl}/news-sitemap.xml`],
        host: siteUrl,
    };
}
