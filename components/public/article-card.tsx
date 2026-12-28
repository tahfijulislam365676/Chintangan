import Image from "next/image";
import Link from "next/link";

import type { ArticleCard as Card } from "@/lib/data/public";
import { getDictionary } from "@/lib/dictionary";
import { formatDate } from "@/lib/format";
import type { Locale } from "@/lib/i18n";

type Props = { article: Card; locale: Locale; size?: "lg" | "md" | "sm"; priority?: boolean };

/** Story card used on the homepage, category pages and search. Uses the site's existing glossy-card style. */
export default function ArticleCard({ article, locale, size = "md", priority = false }: Props) {
    const d = getDictionary(locale);
    const href = `/${locale}/${article.slug}`;
    const big = size === "lg";

    return (
        <article className={`glossy-card water-hover group flex cursor-pointer overflow-hidden rounded-2xl ${size === "sm" ? "flex-row gap-4 p-3" : "flex-col @2xl:flex-row"}`}>
            {article.cover ? (
                <Link
                    href={href}
                    tabIndex={-1}
                    aria-hidden="true"
                    className={`relative block shrink-0 overflow-hidden bg-muted ${size === "sm" ? "h-24 w-28 rounded-xl" : big ? "aspect-[16/9] lg:aspect-auto lg:min-h-80 lg:flex-1" : "aspect-[16/10] @2xl:aspect-auto @2xl:min-h-72 @2xl:w-1/2"}`}
                >
                    <Image
                        src={article.cover}
                        alt=""
                        fill
                        priority={priority}
                        sizes={size === "sm" ? "112px" : big ? "(min-width: 1024px) 720px, 100vw" : "(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"}
                        className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                </Link>
            ) : article.hasVideo ? (
                // a video without a thumbnail still gets a picture area with a play sign
                <div aria-hidden="true" className={`grid shrink-0 place-items-center bg-[#060638] text-4xl text-white ${size === "sm" ? "h-24 w-28 rounded-xl" : "aspect-[16/10]"}`}>
                    ▶
                </div>
            ) : null /* no picture or video: the card is just text */}

            <div className={`flex min-w-0 flex-col ${big && article.cover ? "" : "flex-1"} ${size === "sm" ? "" : "p-4 sm:p-5"}`}>
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
                    {article.isBreaking && (
                        <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-white">{d.breaking}</span>
                    )}
                    {article.isSponsored && (
                        <span className="rounded-full border border-border px-2.5 py-0.5 text-muted-foreground">{d.sponsored}</span>
                    )}
                    {article.categoryName && (
                        <Link href={`/${locale}/${article.categorySlug}`} className="relative z-[2] text-cyan-700 hover:underline dark:text-[#00F6FF]">
                            {article.categoryName}
                        </Link>
                    )}
                </div>

                <h3 className={`[overflow-wrap:anywhere] ${big ? "" : "line-clamp-3"} ${big ? "text-2xl sm:text-3xl" : size === "sm" ? "text-base" : "text-lg"} leading-snug text-[#060638] dark:text-white`}>
                    <Link href={href} className="after:absolute after:inset-0 after:z-[1] after:content-[''] hover:text-cyan-700 dark:hover:text-[#00F6FF]">
                        {article.title}
                    </Link>
                </h3>

                {size !== "sm" && article.summary && (
                    <p className={`mt-2 text-muted-foreground ${big ? "text-base leading-7" : "line-clamp-3 text-sm leading-6"}`}>
                        {article.summary}
                    </p>
                )}

                <p className="mt-auto pt-3 text-xs text-muted-foreground">
                    <time dateTime={article.publishedAt}>{formatDate(article.publishedAt, locale)}</time>
                </p>
            </div>
        </article>
    );
}
