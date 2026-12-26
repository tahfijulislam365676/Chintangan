import { DICT } from "@/lib/admin-dict";

/**
 * Dashboard languages. Every dashboard text is written once in Bengali (the key);
 * other languages look it up in lib/admin-dict.ts. A missing translation falls back to the Bengali text,
 * so a screen is never blank.
 */
export const ADMIN_LANGS = ["bn", "en", "ar", "ur"] as const;
export type AdminLang = (typeof ADMIN_LANGS)[number];
export const ADMIN_LANG_COOKIE = "admin_lang";

export const ADMIN_LANG_META: Record<AdminLang, { label: string; dir: "ltr" | "rtl" }> = {
    bn: { label: "বাংলা", dir: "ltr" },
    en: { label: "English", dir: "ltr" },
    ar: { label: "العربية", dir: "rtl" },
    ur: { label: "اردو", dir: "rtl" },
};

export const isAdminLang = (v: unknown): v is AdminLang => typeof v === "string" && (ADMIN_LANGS as readonly string[]).includes(v);

export type TFn = (key: string, vars?: Record<string, string | number>) => string;

export function makeT(lang: AdminLang): TFn {
    const table = lang === "bn" ? null : DICT[lang];
    return (key, vars) => {
        let s = table?.[key] ?? key;
        if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
    };
}
