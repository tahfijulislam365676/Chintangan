import { createBrowserClient } from "@supabase/ssr";

/** Browser-side client (uses the signed-in person's own login). Used only for large video uploads straight to storage. */
export function createBrowserSupabase() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
    return createBrowserClient(url, key);
}
