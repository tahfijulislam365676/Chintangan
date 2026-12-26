import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type MediaUse = { kind: "cover" | "body" | "page" | "category" | "profile" | "setting"; label: string; href: string | null };

/**
 * Where is this picture used? Looked up with the given client (use the service client so every row is visible).
 * Used both to block deleting a picture that a story still shows and to tell the person exactly where it is used.
 */
export async function mediaUsage(sb: SupabaseClient, url: string): Promise<MediaUse[]> {
    const out: MediaUse[] = [];
    const like = `%${url.replace(/[%_]/g, (c) => `\\${c}`)}%`;
    const [covers, bodies, pages, cats, profs, settings] = await Promise.all([
        sb.from("articles").select("id").eq("cover_image_url", url).limit(10),
        sb.from("article_translations").select("article_id,lang,title").ilike("body", like).limit(10),
        sb.from("page_translations").select("lang,title,pages(slug)").ilike("body", like).limit(10),
        sb.from("categories").select("id,slug").eq("image_url", url).limit(10),
        sb.from("profiles").select("id,full_name").eq("avatar_url", url).limit(10),
        sb.from("site_settings").select("key,value"),
    ]);
    for (const r of covers.data ?? []) out.push({ kind: "cover", label: "নিউজের কভার ছবি", href: `/admin/news/${r.id}` });
    for (const r of bodies.data ?? []) out.push({ kind: "body", label: `নিউজের লেখার ভেতরে (${String(r.lang).toUpperCase()}): ${r.title}`, href: `/admin/news/${r.article_id}?lang=${r.lang}` });
    for (const r of (pages.data ?? []) as unknown as { lang: string; title: string; pages: { slug: string } | { slug: string }[] | null }[]) {
        const slug = Array.isArray(r.pages) ? r.pages[0]?.slug : r.pages?.slug;
        out.push({ kind: "page", label: `পেজ: ${r.title}`, href: slug ? `/admin/pages/${slug}` : null });
    }
    for (const r of cats.data ?? []) out.push({ kind: "category", label: `ক্যাটাগরি: ${r.slug}`, href: "/admin/categories" });
    for (const r of profs.data ?? []) out.push({ kind: "profile", label: `প্রোফাইল ছবি: ${r.full_name ?? ""}`, href: null });
    for (const r of settings.data ?? []) if (JSON.stringify(r.value ?? "").includes(url)) out.push({ kind: "setting", label: `সাইট সেটিংস: ${r.key}`, href: "/admin/settings" });
    return out;
}
