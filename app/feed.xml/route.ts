import { getArticles, getSettings } from "@/lib/data/public";
import { siteUrl } from "@/lib/supabase/env";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** RSS feed of the latest stories (Bengali first). Helps Google News, feed readers and faster discovery. */
export async function GET() {
    const [{ items }, settings] = await Promise.all([getArticles({ locale: "bn", limit: 30 }), getSettings()]);
    const tagline = ((settings.tagline as Record<string, string> | undefined)?.bn) || "শিরোনামের বাইরে। উপলব্ধির পথে।";
    const rows = items.map((a) => `<item><title>${esc(a.title)}</title><link>${siteUrl}/${a.lang}/${encodeURIComponent(a.slug)}</link><guid isPermaLink="true">${siteUrl}/${a.lang}/${encodeURIComponent(a.slug)}</guid><pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate>${a.categoryName ? `<category>${esc(a.categoryName)}</category>` : ""}<description>${esc(a.summary)}</description></item>`).join("");
    const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>চিন্তাঙ্গন | Chintangan</title><link>${siteUrl}</link><description>${esc(tagline)}</description><language>bn</language>${rows}</channel></rss>`;
    return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
}
