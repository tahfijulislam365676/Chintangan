import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { hasSupabase, supabaseAnonKey, supabaseUrl } from "./env";

/**
 * Cookie-free client for public (anonymous) reads. Safe inside "use cache" functions.
 * Row Level Security still applies: it only ever sees published content.
 * Returns null when Supabase is not configured yet, so the site still builds and renders.
 */
export function createPublicClient(): SupabaseClient | null {
    if (!hasSupabase()) return null;
    return createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
}
