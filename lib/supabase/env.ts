/** Central place for Supabase environment variables. Never put secret keys in NEXT_PUBLIC_* variables. */
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export function hasSupabase(): boolean {
    return Boolean(supabaseUrl && supabaseAnonKey);
}
export function hasServiceKey(): boolean {
    return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
}
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://chintangan.com").replace(/\/$/, "");
