import "server-only";
import { getAdminLang } from "@/lib/admin-t";
import type { SupabaseClient } from "@supabase/supabase-js";

type NameRow = { lang: string; name?: string; title?: string };

export function bestName(list: NameRow[] | null | undefined, key: "name" | "title" = "name", lang = "bn"): string {
    if (!list?.length) return "";
    const f = (l: string) => list.find((t) => t.lang === l)?.[key];
    return f(lang) || f("bn") || f("en") || f("ar") || f("ur") || "";
}

export async function adminCategories(supabase: SupabaseClient, onlyIds?: string[]): Promise<{ id: string; name: string; slug: string }[]> {
    const lang = await getAdminLang();
    const { data } = await supabase
        .from("categories")
        .select("id,slug,is_active,sort_order,category_translations(lang,name)")
        .eq("is_active", true)
        .order("sort_order");
    return (data ?? []).filter((c) => !onlyIds || onlyIds.includes(c.id as string)).map((c) => ({
        id: c.id as string,
        slug: c.slug as string,
        name: bestName(c.category_translations as NameRow[], "name", lang) || (c.slug as string),
    }));
}

export type AdminLanguage = { code: string; name: string; native_name: string; dir: "ltr" | "rtl"; enabled: boolean; is_default: boolean; sort_order: number };

/** All site languages (the Super Admin manages this list). */
export async function adminLanguages(supabase: SupabaseClient): Promise<AdminLanguage[]> {
    const { data } = await supabase.from("languages").select("code,name,native_name,dir,enabled,is_default,sort_order").order("sort_order");
    return ((data ?? []) as AdminLanguage[]);
}

/** Codes of all languages in the database (enabled or not), so no saved text is ever dropped. Falls back to the four default languages. */
export async function languageCodes(supabase: SupabaseClient): Promise<string[]> {
    const { data } = await supabase.from("languages").select("code").order("sort_order");
    const codes = (data ?? []).map((r) => r.code as string);
    return codes.length ? codes : ["bn", "en", "ar", "ur"];
}
