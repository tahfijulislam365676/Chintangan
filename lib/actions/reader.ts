"use server";

import { redirect } from "next/navigation";

import { defaultLocale, isLocale, type Locale } from "@/lib/i18n";
import { getReader } from "@/lib/reader";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { hasServiceKey, hasSupabase, siteUrl } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

/** Result of a reader form. `error` / `ok` are keys of the public dictionary (so every language gets its own text). */
export type ReaderState = { error?: string; ok?: string };

const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const loc = (f: FormData): Locale => {
    const l = String(f.get("locale") ?? "");
    return isLocale(l) ? l : defaultLocale;
};
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const callback = (locale: Locale, next: string) => `${siteUrl}/api/auth/callback?next=${encodeURIComponent(next)}&l=${locale}`;

export async function readerSignIn(_p: ReaderState, f: FormData): Promise<ReaderState> {
    const locale = loc(f);
    if (!hasSupabase()) return { error: "accNotConfigured" };
    const email = text(f, "email", 254).toLowerCase();
    const password = String(f.get("password") ?? "");
    if (!EMAIL.test(email) || !password) return { error: "accBadLogin" };
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) return { error: "accBadLogin" };
    const { data: p } = await supabase.from("profiles").select("status").eq("id", data.user.id).maybeSingle();
    if (p?.status === "suspended") {
        await supabase.auth.signOut();
        return { error: "accSuspended" };
    }
    redirect(`/${locale}/account`);
}

export async function readerSignUp(_p: ReaderState, f: FormData): Promise<ReaderState> {
    const locale = loc(f);
    if (!hasSupabase()) return { error: "accNotConfigured" };
    if (text(f, "website", 50)) return { ok: "accCheckEmail" }; // hidden field: bots fill it, people do not
    const email = text(f, "email", 254).toLowerCase();
    const name = text(f, "name", 120);
    const password = String(f.get("password") ?? "");
    if (!EMAIL.test(email) || !name) return { error: "accInvalid" };
    if (password.length < 8 || password.length > 72) return { error: "accPasswordShort" };
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name }, emailRedirectTo: callback(locale, `/${locale}/account`) },
    });
    if (error) return { error: /registered|exists/i.test(error.message) ? "accExists" : "accError" };
    // With email confirmation on there is no session yet; with it off the visitor is already signed in.
    if (data.session) redirect(`/${locale}/account`);
    return { ok: "accCheckEmail" };
}

export async function readerRequestReset(_p: ReaderState, f: FormData): Promise<ReaderState> {
    const locale = loc(f);
    if (!hasSupabase()) return { error: "accNotConfigured" };
    const email = text(f, "email", 254).toLowerCase();
    if (!EMAIL.test(email)) return { error: "accInvalid" };
    const supabase = await createServerSupabase();
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: callback(locale, `/${locale}/account?mode=reset`) });
    return { ok: "accResetSent" }; // same answer whether or not the email exists
}

export async function readerUpdateProfile(_p: ReaderState, f: FormData): Promise<ReaderState> {
    const me = await getReader();
    if (!me) return { error: "accError" };
    const name = text(f, "name", 120);
    if (!name) return { error: "accInvalid" };
    const supabase = await createServerSupabase();
    const { error } = await supabase.from("profiles").update({ full_name: name }).eq("id", me.id);
    return error ? { error: "accError" } : { ok: "accUpdated" };
}

export async function readerChangePassword(_p: ReaderState, f: FormData): Promise<ReaderState> {
    const me = await getReader();
    if (!me) return { error: "accError" };
    const password = String(f.get("password") ?? "");
    if (password.length < 8 || password.length > 72) return { error: "accPasswordShort" };
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.updateUser({ password });
    return error ? { error: "accError" } : { ok: "accUpdated" };
}

export async function readerSignOut(f: FormData): Promise<void> {
    const locale = loc(f);
    const supabase = await createServerSupabase();
    await supabase.auth.signOut();
    redirect(`/${locale}/account`);
}

/** A reader may delete their own account. Team members cannot (a super admin removes them from the dashboard). */
export async function readerDeleteAccount(f: FormData): Promise<void> {
    const locale = loc(f);
    const me = await getReader();
    if (!me || me.role !== "reader" || !hasServiceKey()) redirect(`/${locale}/account`);
    const { error } = await createAdminSupabase().auth.admin.deleteUser(me.id);
    if (!error) {
        const supabase = await createServerSupabase();
        await supabase.auth.signOut();
    }
    redirect(`/${locale}/account`);
}

/** Is this story in the signed-in visitor's saved list? `null` = not signed in. */
export async function getSavedState(articleId: string): Promise<boolean | null> {
    if (!/^[0-9a-f-]{36}$/i.test(articleId) || !hasSupabase()) return null;
    const me = await getReader();
    if (!me) return null;
    const supabase = await createServerSupabase();
    const { data } = await supabase.from("bookmarks").select("article_id").eq("user_id", me.id).eq("article_id", articleId).maybeSingle();
    return !!data;
}

/** Save / un-save a story. Returns the new state, or null when the visitor is not signed in. */
export async function toggleSaved(articleId: string): Promise<boolean | null> {
    if (!/^[0-9a-f-]{36}$/i.test(articleId)) return null;
    const me = await getReader();
    if (!me) return null;
    const supabase = await createServerSupabase();
    const { data } = await supabase.from("bookmarks").select("article_id").eq("user_id", me.id).eq("article_id", articleId).maybeSingle();
    if (data) {
        await supabase.from("bookmarks").delete().eq("user_id", me.id).eq("article_id", articleId);
        return false;
    }
    const { error } = await supabase.from("bookmarks").insert({ user_id: me.id, article_id: articleId });
    return error ? false : true;
}
