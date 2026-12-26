import { NextResponse, type NextRequest } from "next/server";

import { createAdminSupabase } from "@/lib/supabase/admin";
import { hasServiceKey, siteUrl } from "@/lib/supabase/env";

/** The link inside the confirmation email. Activates the subscriber and shows a page in their language. */
export async function GET(req: NextRequest) {
    const t = req.nextUrl.searchParams.get("t") ?? "";
    const bad = (lang = "bn") => NextResponse.redirect(`${siteUrl}/${lang}/newsletter/invalid`, 303);
    if (!/^[0-9a-f-]{36}$/i.test(t) || !hasServiceKey()) return bad();
    const sb = createAdminSupabase();
    const { data } = await sb.from("newsletter_subscribers").select("id,lang").eq("confirm_token", t).maybeSingle();
    if (!data) return bad();
    await sb.from("newsletter_subscribers").update({ status: "active", verified_at: new Date().toISOString(), unsubscribed_at: null }).eq("id", data.id);
    return NextResponse.redirect(`${siteUrl}/${data.lang}/newsletter/confirmed`, 303);
}
