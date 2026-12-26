import { NextResponse, type NextRequest } from "next/server";

import { createAdminSupabase } from "@/lib/supabase/admin";
import { hasServiceKey, siteUrl } from "@/lib/supabase/env";

/** POST only (so mail scanners opening links cannot unsubscribe anyone). Used by the page button and by the one-click List-Unsubscribe header. */
export async function POST(req: NextRequest) {
    let t = req.nextUrl.searchParams.get("t") ?? "";
    if (!t) { try { t = String((await req.formData()).get("t") ?? ""); } catch { /* none */ } }
    if (!/^[0-9a-f-]{36}$/i.test(t) || !hasServiceKey()) return NextResponse.redirect(`${siteUrl}/bn/newsletter/invalid`, 303);
    const sb = createAdminSupabase();
    const { data } = await sb.from("newsletter_subscribers").select("id,lang").eq("confirm_token", t).maybeSingle();
    if (!data) return NextResponse.redirect(`${siteUrl}/bn/newsletter/invalid`, 303);
    await sb.from("newsletter_subscribers").update({ status: "unsubscribed", unsubscribed_at: new Date().toISOString() }).eq("id", data.id);
    return NextResponse.redirect(`${siteUrl}/${data.lang}/newsletter/unsubscribed`, 303);
}
