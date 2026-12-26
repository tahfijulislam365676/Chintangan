import type { ReactNode } from "react";

/** Small building blocks for the dashboard. They reuse the site's own tokens (glossy-card, border, brand colours). */

export const inputCls =
    "w-full rounded-xl border border-border bg-white/80 px-3.5 py-2.5 text-base text-foreground outline-none transition-colors placeholder:text-slate-400 focus:border-cyan-400 dark:bg-white/[0.05] dark:focus:border-[#00f6ff]/60";

export const btnPrimary =
    "water-hover inline-flex items-center justify-center gap-2 rounded-xl bg-[#060638] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60 dark:bg-[#00F6FF] dark:text-[#060638]";

export const btnGhost =
    "water-hover inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-white/60 px-4 py-2 text-sm font-semibold text-foreground disabled:opacity-60 dark:bg-white/[0.05]";

export const btnDanger =
    "water-hover inline-flex items-center justify-center gap-2 rounded-xl border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-60 dark:border-red-500/40 dark:text-red-400";

export function PageTitle({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
    return (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
            <div>
                <h1 className="text-2xl text-[#060638] dark:text-white sm:text-3xl">{title}</h1>
                {hint && <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">{hint}</p>}
            </div>
            {action}
        </div>
    );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
    return <div className={`glossy-card rounded-2xl p-5 ${className}`}>{children}</div>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{label}</span>
            {children}
            {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
        </label>
    );
}

const tone: Record<string, string> = {
    green: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
    amber: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
    blue: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
    red: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
    gray: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300",
};

export function Badge({ children, color = "gray" }: { children: ReactNode; color?: keyof typeof tone }) {
    return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone[color]}`}>{children}</span>;
}

export const STATUS_LABEL: Record<string, { label: string; color: keyof typeof tone }> = {
    draft: { label: "ড্রাফট", color: "gray" },
    submitted: { label: "রিভিউয়ের অপেক্ষায়", color: "amber" },
    under_review: { label: "রিভিউ চলছে", color: "amber" },
    revision_requested: { label: "সংশোধন চাওয়া হয়েছে", color: "red" },
    approved: { label: "অনুমোদিত", color: "blue" },
    scheduled: { label: "নির্ধারিত", color: "blue" },
    published: { label: "প্রকাশিত", color: "green" },
    archived: { label: "আর্কাইভ", color: "gray" },
    rejected: { label: "বাতিল", color: "red" },
    trashed: { label: "ট্র্যাশ", color: "red" },
};

export const ROLE_LABEL: Record<string, string> = {
    super_admin: "সুপার অ্যাডমিন",
    managing_editor: "ম্যানেজিং এডিটর",
    editor: "সম্পাদক",
    section_editor: "বিভাগীয় সম্পাদক",
    reporter: "প্রতিবেদক",
    writer: "লেখক",
    contributor: "অবদানকারী",
    photographer: "ফটোগ্রাফার",
    video_editor: "ভিডিও এডিটর",
    seo_editor: "SEO এডিটর",
    reader: "পাঠক",
};

export const TYPE_LABEL: Record<string, string> = {
    article: "সংবাদ",
    short: "সংক্ষিপ্ত সংবাদ",
    editorial: "সম্পাদকীয়",
    opinion: "মতামত",
    explainer: "ব্যাখ্যা",
    interview: "সাক্ষাৎকার",
    feature: "ফিচার",
    photo_story: "ফটো স্টোরি",
    video_story: "ভিডিও স্টোরি",
    gallery: "গ্যালারি",
    infographic: "ইনফোগ্রাফিক",
    special_report: "বিশেষ প্রতিবেদন",
    announcement: "ঘোষণা",
    sponsored: "স্পনসর্ড",
};

export function Notice({ kind = "info", children }: { kind?: "info" | "error" | "ok"; children: ReactNode }) {
    const cls =
        kind === "error"
            ? "border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300"
            : kind === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "border-cyan-300 bg-cyan-50 text-cyan-900 dark:border-[#00f6ff]/30 dark:bg-[#00f6ff]/10 dark:text-cyan-100";
    return (
        <div role={kind === "error" ? "alert" : "status"} className={`mb-5 rounded-xl border px-4 py-3 text-sm leading-6 ${cls}`}>
            {children}
        </div>
    );
}
