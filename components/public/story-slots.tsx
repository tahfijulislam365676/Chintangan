import ArticleCard from "@/components/public/article-card";
import type { ArticleCard as Card } from "@/lib/data/public";
import type { Locale } from "@/lib/i18n";

/**
 * One grid cell per story with a picture or video. Stories with neither share a cell two at a
 * time (one above the other), so a row has no large empty areas. Use inside a CSS grid.
 */
export default function StorySlots({ stories, locale }: { stories: Card[]; locale: Locale }) {
    const slots: Card[][] = [];
    let half: Card[] | null = null; // a text-only cell still waiting for its second story
    for (const story of stories) {
        if (story.cover || story.hasVideo) slots.push([story]);
        else if (half) {
            half.push(story);
            half = null;
        } else slots.push((half = [story]));
    }

    return slots.map((slot) => {
        const loneText = slot.length === 1 && !slot[0].cover && !slot[0].hasVideo;
        return (
            // a text story without a partner keeps its own height instead of stretching
            <div key={slot[0].id} className={`flex flex-col gap-5 [&>article]:flex-1 ${loneText ? "self-start" : ""}`}>
                {slot.map((a) => (
                    <ArticleCard key={a.id} article={a} locale={locale} />
                ))}
            </div>
        );
    });
}
