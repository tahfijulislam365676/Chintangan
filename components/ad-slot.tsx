import { Suspense } from "react";
import { cacheLife, cacheTag } from "next/cache";
import AdList from "@/components/ad-list";
import { AD_SLOTS, type AdPosition } from "@/lib/ad-slots";
import { createPublicClient } from "@/lib/supabase/public";

async function Ads({ position, className }: { position: AdPosition; className: string }) {
    "use cache";
    cacheTag("content");
    cacheLife("minutes");
    const db = createPublicClient();
    const { data } = db ? await db.from("ads").select("id,image_url,link_url,pages,starts_on,ends_on").eq("active", true).contains("positions", [position]).order("created_at", { ascending: false }) : { data: null };
    const today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10); // Dhaka date
    const live = (data ?? []).filter((a) => (!a.starts_on || a.starts_on <= today) && (!a.ends_on || a.ends_on >= today));
    return live.length ? <AdList ads={live} slot={position} className={className} /> : null;
}

export default function AdSlot({ position, className = "site-container my-6" }: { position: AdPosition; className?: string }) {
    if (!AD_SLOTS[position].active) return null;
    return <Suspense fallback={null}><Ads position={position} className={className} /></Suspense>;
}

/** Split an article after its third top-level paragraph, so an ad can sit between the two parts. */
export function splitBody(html: string): [string, string] {
    let count = 0;
    for (const m of html.matchAll(/<\/p>/g)) {
        const head = html.slice(0, m.index + 4);
        const open = (head.match(/<(blockquote|ul|ol|table|div|figure)\b/g) ?? []).length;
        const closed = (head.match(/<\/(blockquote|ul|ol|table|div|figure)>/g) ?? []).length;
        if (open === closed && ++count === 3) return [head, html.slice(head.length)];
    }
    return [html, ""];
}
