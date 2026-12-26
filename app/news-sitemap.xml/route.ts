import { getSitemapEntries } from "@/lib/data/public";
import { siteUrl } from "@/lib/supabase/env";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Google News sitemap: only stories from the last 2 days, as Google asks. */
export async function GET() {
    const all = await getSitemapEntries();
    const since = Date.now() - 2 * 24 * 3600 * 1000;
    const rows = all
        .filter((a) => a.publishedAt && new Date(a.publishedAt).getTime() >= since)
        .map((a) => `<url><loc>${siteUrl}/${a.lang}/${encodeURIComponent(a.slug)}</loc><news:news><news:publication><news:name>Chintangan</news:name><news:language>${a.lang}</news:language></news:publication><news:publication_date>${new Date(a.publishedAt).toISOString()}</news:publication_date><news:title>${esc(a.title)}</news:title></news:news></url>`)
        .join("");
    const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${rows}</urlset>`;
    return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
}
