import { io } from "next/cache";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

import { supabaseAnonKey, supabaseUrl } from "./env";

/** Client acting as the signed-in visitor (reads the login cookie). Use in Server Components and Server Actions. */
export async function createServerSupabase() {
    await io(); // signed-in data is always request-time work (avoids the "Blocking Route / Date.now()" error)
    const cookieStore = await cookies();
    return createServerClient(supabaseUrl, supabaseAnonKey, {
        cookies: {
            getAll: () => cookieStore.getAll(),
            setAll: (items) => {
                try {
                    items.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
                } catch {
                    // Called from a Server Component: cookies are refreshed by proxy.ts instead.
                }
            },
        },
    });
}
