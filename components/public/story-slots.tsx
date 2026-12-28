import ArticleCard from "@/components/public/article-card";
import type { ArticleCard as Card } from "@/lib/data/public";
import type { Locale } from "@/lib/i18n";

const hasMedia = (a: Card) => !!a.cover || a.hasVideo;

/** One cell per story with a picture or video; stories with neither share a cell two at a time. */
function group(stories: Card[]) {
    const slots: Card[][] = [];
    let half: Card[] | null = null; // a text-only cell still waiting for its second story
    for (const story of stories) {
        if (hasMedia(story)) slots.push([story]);
        else if (half) {
            half.push(story);
            half = null;
        } else slots.push((half = [story]));
    }
    return slots;
}

const cards = (slot: Card[], locale: Locale) => slot.map((a) => <ArticleCard key={a.id} article={a} locale={locale} />);
// a text story without a partner keeps its own height instead of stretching
const alone = (slot: Card[]) => (slot.length === 1 && !hasMedia(slot[0]) ? "self-start" : "");

/** Cells for a custom column, such as the one beside the lead story. */
export default function StorySlots({ stories, locale }: { stories: Card[]; locale: Locale }) {
    return group(stories).map((slot) => (
        <div key={slot[0].id} className={`flex flex-col gap-5 [&>article]:flex-1 ${alone(slot)}`}>
            {cards(slot, locale)}
        </div>
    ));
}

/**
 * Editorial grid: three columns on a desktop, two on a tablet, one on a phone. When the last row
 * would be short, its cells widen to fill it (a full-width story turns side by side). Reading order
 * is never changed.
 */
export function NewsGrid({ stories, locale }: { stories: Card[]; locale: Locale }) {
    const slots = group(stories);
    const n = slots.length;
    const halves = n % 3 === 2 ? 2 : n % 3 === 1 ? 4 : 0; // how many last cells are half-width on desktop
    return (
        <div className="grid gap-5 sm:grid-cols-6">
            {slots.map((slot, i) => {
                const tablet = n % 2 === 1 && i === n - 1 ? "sm:col-span-6" : "sm:col-span-3";
                const desktop = n === 1 ? "lg:col-span-6" : i >= n - halves ? "lg:col-span-3" : "lg:col-span-2";
                return (
                    <div key={slot[0].id} className={`@container flex flex-col ${tablet} ${desktop} ${alone(slot)}`}>
                        <div className="flex flex-1 flex-col gap-5 @2xl:flex-row [&>article]:flex-1">{cards(slot, locale)}</div>
                    </div>
                );
            })}
        </div>
    );
}
