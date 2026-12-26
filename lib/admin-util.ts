import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Staff } from "@/lib/auth";

/** Writes one line to the activity log. Never blocks the main action if logging fails. */
export async function logActivity(
    supabase: SupabaseClient,
    staff: Staff,
    action: string,
    entity: string,
    entityId?: string | null,
    detail?: Record<string, unknown>,
) {
    try {
        await supabase.from("activity_logs").insert({
            actor_id: staff.id,
            action,
            entity,
            entity_id: entityId ?? null,
            detail: detail ?? null,
        });
    } catch {
        /* ignore */
    }
}

export const LANGS = ["bn", "en", "ar", "ur"] as const;
export const RESERVED_SLUGS = ["search", "account", "admin", "api", "login", "sitemap", "robots", "feed", "newsletter", "unsubscribe", "team", "author"];

export const CONTENT_TYPES = [
    "article", "short", "editorial", "opinion", "explainer", "interview", "feature", "photo_story",
    "video_story", "gallery", "infographic", "special_report", "announcement", "sponsored",
] as const;

/** Media files must live in this project's public "media" bucket. */
export function isOwnMediaUrl(url: string | null | undefined): boolean {
    if (!url) return false;
    const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
    return !!base && url.startsWith(`${base}/storage/v1/object/public/media/`);
}
