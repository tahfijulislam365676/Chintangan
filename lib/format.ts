import type { Locale } from "@/lib/i18n";

const intlLocale: Record<Locale, string> = { bn: "bn-BD", en: "en-GB", ar: "ar", ur: "ur-PK" };

export function formatDate(iso: string, locale: Locale, withTime = false): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat(intlLocale[locale], {
        day: "numeric",
        month: "long",
        year: "numeric",
        ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
        timeZone: "Asia/Dhaka",
    }).format(d);
}

export function formatNumber(n: number, locale: Locale): string {
    return new Intl.NumberFormat(intlLocale[locale]).format(n);
}

/** Rough reading time from HTML. Works for any script: counts words split by whitespace. */
export function readingMinutes(html: string, wpm = 200): number {
    const text = html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ");
    const words = text.split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words / wpm));
}

export function stripHtml(html: string, max = 200): string {
    const text = html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
    return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
