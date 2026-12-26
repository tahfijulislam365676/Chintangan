import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { defaultLocale, isLocale } from "@/lib/i18n";
import { createServerSupabase } from "@/lib/supabase/server";

/** Landing point of the links in confirmation / password-reset emails: swaps the one-time code for a login. */
export async function GET(request: NextRequest) {
    const { searchParams, origin } = request.nextUrl;
    const l = searchParams.get("l") ?? "";
    const locale = isLocale(l) ? l : defaultLocale;
    const rawNext = searchParams.get("next") ?? `/${locale}/account`;
    // Only ever go to a page on this site.
    const next = rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.includes("\\") ? rawNext : `/${locale}/account`;
    const code = searchParams.get("code");
    if (code) {
        const supabase = await createServerSupabase();
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error) return NextResponse.redirect(new URL(next, origin));
    }
    return NextResponse.redirect(new URL(`/${locale}/account?link=expired`, origin));
}
