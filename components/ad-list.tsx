"use client";
import { usePathname } from "next/navigation";
import AdMedia, { isVideoLink } from "@/components/ad-media";
import { AD_SLOTS, type AdPosition, type AdSlotConfig } from "@/lib/ad-slots";

export type Ad = { id: string; image_url: string; link_url: string; pages: string };

const SHOW = { all: "", mobile: "lg:hidden", desktop: "max-lg:hidden" };

export default function AdList({ ads, slot, className }: { ads: Ad[]; slot: AdPosition; className: string }) {
    const home = /^\/[a-z]{2,3}\/?$/.test(usePathname());
    const config: AdSlotConfig = AD_SLOTS[slot];
    const shown = ads.filter((a) => a.pages === "all" || (a.pages === "home") === home).slice(0, config.max);
    if (!shown.length) return null;
    // The picture's box is sized before it loads, so the page does not jump.
    const { mobile, tablet, desktop } = config;
    const size = {
        "--ad-m": mobile.join("/"), "--ad-t": tablet.join("/"), "--ad-d": desktop.join("/"),
        "--ad-mw": `${mobile[0]}px`, "--ad-tw": `${tablet[0]}px`, "--ad-dw": `${desktop[0]}px`,
    } as React.CSSProperties;
    const layout = config.row && shown.length > 1
        ? "grid sm:grid-cols-2 [&>:first-child:nth-last-child(odd)]:sm:col-span-2"
        : "flex flex-col items-center";
    // Normal page flow only (no fixed or floating boxes), so an ad never covers text.
    return (
        <aside aria-label="Advertisement" data-ad-slot={slot} style={size} className={`gap-4 ${layout} ${SHOW[config.show]} ${className}`}>
            {shown.map((a) => {
                const media = <AdMedia src={a.image_url} className="mx-auto aspect-[var(--ad-m)] w-full max-w-[var(--ad-mw)] rounded-lg object-contain sm:aspect-[var(--ad-t)] sm:max-w-[var(--ad-tw)] lg:aspect-[var(--ad-d)] lg:max-w-[var(--ad-dw)]" />;
                return (
                    <div key={a.id} className="flex w-full min-w-0 flex-col items-center gap-1">
                        {isVideoLink(a.image_url) ? (
                            <>
                                <AdMedia src={a.image_url} className="aspect-video w-full max-w-md rounded-lg" />
                                <a href={a.link_url} target="_blank" rel="sponsored noopener noreferrer" className="text-sm underline">Advertisement &#8599;</a>
                            </>
                        ) : (
                            <a href={a.link_url} target="_blank" rel="sponsored noopener noreferrer" className="block w-full">{media}</a>
                        )}
                    </div>
                );
            })}
        </aside>
    );
}
