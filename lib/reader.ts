import "server-only";
import { cache } from "react";

import { hasSupabase } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export type Reader = { id: string; email: string; name: string; role: string; suspended: boolean };

/** The signed-in visitor (reader or staff), or null. Reads the login cookie, so call it only inside <Suspense>. */
export const getReader = cache(async (): Promise<Reader | null> => {
    if (!hasSupabase()) return null;
    const supabase = await createServerSupabase();
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) return null;
    const { data: p } = await supabase.from("profiles").select("full_name,role,status").eq("id", user.id).maybeSingle();
    return {
        id: user.id,
        email: user.email ?? "",
        name: p?.full_name ?? "",
        role: p?.role ?? "reader",
        suspended: p?.status === "suspended",
    };
});
