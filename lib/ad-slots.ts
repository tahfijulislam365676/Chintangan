/**
 * Every advertisement slot on the site. The key is the slot's unique ID, saved in ads.positions.
 * Ads themselves (picture/video, link, pages, dates, on/off) are managed in Dashboard → Ads.
 * A slot with no live ad takes no space. Ads in a slot are shown newest first.
 */
type Size = [width: number, height: number];
export type AdSlotConfig = {
    label: string; // placement name shown in the dashboard
    active: boolean; // false switches the whole slot off
    max: number; // most ads shown at once
    show: "all" | "mobile" | "desktop";
    row?: boolean; // several ads sit side by side (an odd first one spans the full width)
    mobile: Size;
    tablet: Size;
    desktop: Size;
};

const box: Size = [300, 250];
const banner = { mobile: [320, 100] as Size, tablet: [728, 120] as Size, desktop: [970, 150] as Size };

export const AD_SLOTS = {
    header: { label: "হেডারের নিচে", active: true, max: 2, show: "all", ...banner },
    featured: { label: "প্রধান খবরের পাশে", active: true, max: 1, show: "all", mobile: box, tablet: box, desktop: box },
    grid: { label: "খবরের কার্ডের পাশে", active: true, max: 3, show: "all", mobile: box, tablet: box, desktop: box },
    section: { label: "বিভাগের মাঝখানে", active: true, max: 3, show: "all", row: true, ...banner },
    article: { label: "সংবাদের মাঝখানে", active: true, max: 2, show: "all", mobile: box, tablet: [728, 250], desktop: [728, 250] },
    sidebar: { label: "সংবাদের পাশে", active: true, max: 4, show: "all", mobile: box, tablet: box, desktop: box },
    before_related: { label: "সম্পর্কিত খবরের আগে", active: true, max: 2, show: "all", row: true, ...banner },
    after_related: { label: "সম্পর্কিত খবরের পরে", active: true, max: 2, show: "all", row: true, ...banner },
    footer: { label: "ফুটারের আগে", active: true, max: 3, show: "all", ...banner },
} satisfies Record<string, AdSlotConfig>;

export type AdPosition = keyof typeof AD_SLOTS;
