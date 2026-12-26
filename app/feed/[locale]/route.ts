import { getArticles, getSettings } from "@/lib/data/public";
import { isLocale } from "@/lib/i18n";
import { siteUrl } from "@/lib/supabase/env";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** RSS feed of one language: /feed/bn, /feed/en, /feed/ar, /feed/ur. Contains only stories written in that language. */
export async function GET(_req: Request, { params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    if (!isLocale(locale)) return new Response("Not found", { status: 404 });
    const [{ items }, settings] = await Promise.all([getArticles({ locale, limit: 30 }), getSettings()]);
    const tagline = (settings.tagline as Record<string, string> | undefined)?.[locale] ?? "";
    const rows = items.map((a) => `<item><title>${esc(a.title)}</title><link>${siteUrl}/${a.lang}/${encodeURIComponent(a.slug)}</link><guid isPermaLink="true">${siteUrl}/${a.lang}/${encodeURIComponent(a.slug)}</guid><pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate>${a.categoryName ? `<category>${esc(a.categoryName)}</category>` : ""}<description>${esc(a.summary)}</description></item>`).join("");
    const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Chintangan</title><link>${siteUrl}/${locale}</link><description>${esc(tagline)}</description><language>${locale}</language>${rows}</channel></rss>`;
    return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
}
