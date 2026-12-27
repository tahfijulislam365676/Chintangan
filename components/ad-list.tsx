"use client";
import { usePathname } from "next/navigation";
import AdMedia, { isVideoLink } from "@/components/ad-media";

export type Ad = { id: string; image_url: string; link_url: string; pages: string };

export default function AdList({ ads, className }: { ads: Ad[]; className: string }) {
    const home = /^\/[a-z]{2,3}\/?$/.test(usePathname());
    const shown = ads.filter((a) => a.pages === "all" || (a.pages === "home") === home);
    if (!shown.length) return null;
    // Normal page flow only (no fixed or floating boxes), so an ad never covers text.
    return (
        <aside aria-label="Advertisement" className={`flex flex-col items-center gap-3 ${className}`}>
            {shown.map((a) => (
                <div key={a.id} className="flex w-full flex-col items-center gap-1">
                    {isVideoLink(a.image_url) ? (
                        <>
                            <AdMedia src={a.image_url} />
                            <a href={a.link_url} target="_blank" rel="sponsored noopener noreferrer" className="text-sm underline">Advertisement &#8599;</a>
                        </>
                    ) : (
                        <a href={a.link_url} target="_blank" rel="sponsored noopener noreferrer" className="max-w-full"><AdMedia src={a.image_url} /></a>
                    )}
                </div>
            ))}
        </aside>
    );
}
