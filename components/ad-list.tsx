"use client";
import { usePathname } from "next/navigation";

export type Ad = { id: string; image_url: string; link_url: string; pages: string };

export default function AdList({ ads, className }: { ads: Ad[]; className: string }) {
    const home = /^\/[a-z]{2,3}\/?$/.test(usePathname());
    const shown = ads.filter((a) => a.pages === "all" || (a.pages === "home") === home);
    if (!shown.length) return null;
    // Normal page flow only (no fixed or floating boxes), so an ad never covers text.
    return (
        <aside aria-label="Advertisement" className={`flex flex-col items-center gap-3 ${className}`}>
            {shown.map((a) => (
                <a key={a.id} href={a.link_url} target="_blank" rel="sponsored noopener noreferrer" className="max-w-full">
                    <img src={a.image_url} alt="Advertisement" loading="lazy" className="h-auto max-h-64 max-w-full rounded-lg object-contain" />
                </a>
            ))}
        </aside>
    );
}
