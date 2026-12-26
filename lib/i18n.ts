export const locales = ["bn", "en", "ar", "ur"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";
export const LOCALE_COOKIE = "NEXT_LOCALE";

export type LocaleMeta = { code: Locale; name: string; native: string; dir: "ltr" | "rtl" };

/** Static fallback. The live list (enable/disable, default) is controlled from the dashboard (table: languages). */
export const localeMeta: Record<Locale, LocaleMeta> = {
    bn: { code: "bn", name: "Bengali", native: "বাংলা", dir: "ltr" },
    en: { code: "en", name: "English", native: "English", dir: "ltr" },
    ar: { code: "ar", name: "Arabic", native: "العربية", dir: "rtl" },
    ur: { code: "ur", name: "Urdu", native: "اردو", dir: "rtl" },
};

export function isLocale(value: string | undefined | null): value is Locale {
    return !!value && (locales as readonly string[]).includes(value);
}

export function dirOf(locale: Locale): "ltr" | "rtl" {
    return localeMeta[locale].dir;
}

/** Detect locale from a pathname like /bn/world. Dashboard (/admin) is Bengali. Otherwise English. */
export function localeFromPathname(pathname: string): Locale {
    if (pathname === "/admin" || pathname.startsWith("/admin/")) return "bn";
    const first = pathname.split("/").filter(Boolean)[0];
    return isLocale(first) ? first : defaultLocale;
}

/** Remove the leading /xx locale segment: "/bn/world" -> "/world". */
export function stripLocale(pathname: string): string {
    const parts = pathname.split("/").filter(Boolean);
    if (isLocale(parts[0])) parts.shift();
    return parts.length ? `/${parts.join("/")}` : "";
}
