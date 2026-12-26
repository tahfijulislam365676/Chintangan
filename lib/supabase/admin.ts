import "server-only";
import { createClient } from "@supabase/supabase-js";

import { supabaseUrl } from "./env";

/**
 * Service-role client: bypasses Row Level Security. SERVER ONLY.
 * Used only for owner-level jobs that Supabase requires (inviting staff by email).
 * Always check the caller's role BEFORE using it.
 */
export function createAdminSupabase() {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key || !supabaseUrl) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
    return createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
