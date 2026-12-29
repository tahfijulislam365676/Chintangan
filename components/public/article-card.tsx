import Image from "next/image";
import Link from "next/link";

import type { ArticleCard as Card } from "@/lib/data/public";
import { getDictionary } from "@/lib/dictionary";
import { formatDate } from "@/lib/format";
import type { Locale } from "@/lib/i18n";

type Props = { article: Card; locale: Locale; size?: "lg" | "md" | "sm"; priority?: boolean };

/**
 * Newspaper-style story: no box, a thin rule under each one. The whole area opens the story.
 *  lg — the lead story: wide picture, large headline.
 *  md — grid story: headline beside a small picture on a phone, picture on top on wider screens.
 *  sm — list row: headline with a small picture beside it.
 */
export default function ArticleCard({ article, locale, size = "md", priority = false }: Props) {
    const d = getDictionary(locale);
    const href = `/${locale}/${article.slug}`;
    const big = size === "lg";
    const small = size === "sm";
    const media = !!article.cover || article.hasVideo;

    // @2xl: a story alone in a full-width cell turns side by side
    const layout = big ? "flex-col gap-4" : small ? "flex-row-reverse gap-4" : "flex-row-reverse gap-4 sm:flex-col sm:gap-3 @2xl:flex-row @2xl:gap-5";
    const frame = big
        ? "aspect-[16/9] w-full"
        : small
          ? "aspect-[4/3] w-28 self-start"
          : "aspect-[4/3] w-28 self-start sm:aspect-[16/10] sm:w-full @2xl:w-1/2";

    return (
        <article className={`group relative flex cursor-pointer border-b border-border pb-5 ${layout}`}>
            {media && (
                <div aria-hidden="true" className={`relative shrink-0 overflow-hidden rounded-xl bg-muted ${frame}`}>
                    {article.cover ? (
                        <Image
                            src={article.cover}
                            alt=""
                            fill
                            priority={priority}
                            sizes={big ? "(min-width: 1024px) 790px, 100vw" : small ? "112px" : "(min-width: 1024px) 390px, (min-width: 640px) 50vw, 112px"}
                            className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                    ) : (
                        // a video without a thumbnail still gets a picture area with a play sign
                        <div className="grid h-full place-items-center bg-[#060638] text-3xl text-white">▶</div>
                    )}
                </div>
            )}

            <div className="flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere]">
                <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold">
                    {article.isBreaking && <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-white">{d.breaking}</span>}
                    {article.isSponsored && <span className="rounded-full border border-border px-2.5 py-0.5 text-muted-foreground">{d.sponsored}</span>}
                    {article.categoryName && (
                        <Link href={`/${locale}/${article.categorySlug}`} className="relative z-[2] text-cyan-700 hover:underline dark:text-[#00F6FF]">
                            {article.categoryName}
                        </Link>
                    )}
                </div>

                <h3 className={`leading-snug text-[#060638] dark:text-white ${big ? "text-2xl sm:text-3xl lg:text-4xl" : small ? "line-clamp-3 text-base" : "line-clamp-3 text-base sm:text-xl"}`}>
                    <Link href={href} className="after:absolute after:inset-0 after:z-[1] after:content-[''] group-hover:text-cyan-700 dark:group-hover:text-[#00F6FF]">
                        {article.title}
                    </Link>
                </h3>

                {!small && article.summary && (
                    <p className={`mt-2 text-muted-foreground ${big ? "line-clamp-3 text-base leading-7" : media ? "hidden text-sm leading-6 sm:line-clamp-2" : "line-clamp-3 text-sm leading-6"}`}>
                        {article.summary}
                    </p>
                )}

                <p className="pt-2 text-xs text-muted-foreground">
                    <time dateTime={article.publishedAt}>{formatDate(article.publishedAt, locale)}</time>
                </p>
            </div>
        </article>
    );
}
