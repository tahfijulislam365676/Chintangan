import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { createServerClient } from "@supabase/ssr";

import { LOCALE_COOKIE, defaultLocale, isLocale } from "@/lib/i18n";
import { hasSupabase, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

/**
 * Handles "/" (language choice) and returns real 404s for unknown URLs.
 * Priority: 1) the visitor's saved choice (cookie)  2) Bangladesh visitors → Bengali
 * 3) Bengali anywhere in the browser languages  4) device clock set to Bangladesh  5) English.
 * An explicit choice (cookie, set by the language switcher) is never overridden.
 */
export async function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;

    if (pathname !== "/") {
        // Dashboard: refresh the login session and send signed-out visitors to the login page.
        // (Roles are checked again, on the server and in the database, for every page and action.)
        if (pathname === "/admin" || pathname.startsWith("/admin/")) {
            if (!hasSupabase()) return NextResponse.next();
            let response = NextResponse.next({ request });
            const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
                cookies: {
                    getAll: () => request.cookies.getAll(),
                    setAll: (items) => {
                        items.forEach(({ name, value }) => request.cookies.set(name, value));
                        response = NextResponse.next({ request });
                        items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
                    },
                },
            });
            // Reading the session avoids a network call on every dashboard click (pages still verify the user on the server).
            // The login page keeps the verified check, so a revoked session cannot cause a redirect loop.
            const data = pathname === "/admin/login"
                ? (await supabase.auth.getUser()).data
                : { user: (await supabase.auth.getSession()).data.session?.user ?? null };
            const open = ["/admin/login", "/admin/setup", "/admin/forgot", "/admin/auth/callback"];
            if (!data.user && !open.includes(pathname)) {
                return NextResponse.redirect(new URL("/admin/login", request.url));
            }
            if (data.user && pathname === "/admin/login") {
                return NextResponse.redirect(new URL("/admin", request.url));
            }
            return response;
        }
        // Unknown languages get a real 404. Unknown pages inside a language are handled by the page itself.
        const [locale] = pathname.split("/").filter(Boolean);
        if (!isLocale(locale)) return NextResponse.rewrite(new URL("/__not-found__", request.url));
        // Signed-in readers: keep their login fresh (the access token expires every hour).
        // Visitors without a login cookie are not affected and stay fully cacheable.
        if (hasSupabase() && request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
            let response = NextResponse.next({ request });
            const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
                cookies: {
                    getAll: () => request.cookies.getAll(),
                    setAll: (items) => {
                        items.forEach(({ name, value }) => request.cookies.set(name, value));
                        response = NextResponse.next({ request });
                        items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
                    },
                },
            });
            await supabase.auth.getSession(); // refreshes an expired token
            return response;
        }
        return NextResponse.next();
    }

    const saved = request.cookies.get(LOCALE_COOKIE)?.value;
    let locale = defaultLocale;

    if (saved && isLocale(saved)) {
        locale = saved;
    } else {
        const country = (
            request.headers.get("cf-ipcountry") ??
            request.headers.get("x-vercel-ip-country") ??
            ""
        ).toUpperCase();
        const acceptLanguage = (request.headers.get("accept-language") ?? "").toLowerCase();

        if (country === "BD" || /(^|,)\s*bn\b/.test(acceptLanguage)) {
            locale = "bn";
        }
    }

    const response = NextResponse.redirect(new URL(`/${locale}`, request.url));
    // An English guess without a saved choice: let the browser check its clock (see app/layout.tsx).
    if (!saved && locale === "en") response.cookies.set("lang_auto", "1", { path: "/", maxAge: 60, sameSite: "lax" });
    return response;
}

export const config = {
    matcher: ["/((?!_next/|api/|.*\\..*).*)"],
};
