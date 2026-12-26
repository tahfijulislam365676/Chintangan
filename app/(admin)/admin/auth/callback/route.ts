import { NextResponse, type NextRequest } from "next/server";

import { createServerSupabase } from "@/lib/supabase/server";

/** Landing point of the password-reset email link: turns the one-time code into a short login, then opens the reset page. */
export async function GET(request: NextRequest) {
    const url = request.nextUrl;
    const code = url.searchParams.get("code");
    const tokenHash = url.searchParams.get("token_hash");
    const supabase = await createServerSupabase();
    let ok = false;
    if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
    else if (tokenHash) ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" })).error;
    return NextResponse.redirect(new URL(ok ? "/admin/reset" : "/admin/forgot?expired=1", request.url));
}
