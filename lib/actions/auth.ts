"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";

import { ADMIN_LANG_COOKIE, isAdminLang, makeT } from "@/lib/admin-i18n";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { hasServiceKey, hasSupabase, siteUrl } from "@/lib/supabase/env";
import { mailerReady, sendMail } from "@/lib/mailer";

export type LoginState = { error?: string; ok?: string };

async function tr() {
    const c = (await cookies()).get(ADMIN_LANG_COOKIE)?.value;
    return makeT(isAdminLang(c) ? c : "bn");
}

type Prof = { role: string; status: string } | null;
const unusable = (p: Prof) => !p || p.status !== "active" || p.role === "reader";

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
    const t = await tr();
    if (!hasSupabase()) return { error: t("Supabase এখনো সংযুক্ত হয়নি। .env.local ফাইলে URL ও key বসান।") };
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    if (!email || !password) return { error: t("ইমেইল ও পাসওয়ার্ড দিন।") };

    const supabase = await createServerSupabase();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) return { error: t("ইমেইল বা পাসওয়ার্ড ঠিক নয়।") };

    const read = () => supabase.from("profiles").select("role,status").eq("id", data.user!.id).maybeSingle();
    let { data: profile, error: pErr } = await read();
    // Self-repair: the owner's account may have been created before the database script ran.
    if (unusable(profile as Prof) && hasServiceKey()) {
        try {
            await createAdminSupabase().rpc("repair_owner", { p_email: email });
            ({ data: profile, error: pErr } = await read());
        } catch { /* fall through to the message below */ }
    }
    if (pErr) {
        await supabase.auth.signOut();
        return { error: `${t("ডেটাবেজ পড়া যায়নি। supabase/SETUP.sql পুরোটা চালানো হয়েছে কি না দেখুন।")} [${pErr.message}]` };
    }
    const p = profile as Prof;
    if (unusable(p)) {
        await supabase.auth.signOut();
        if (!p) return { error: t("এই অ্যাকাউন্টের প্রোফাইল পাওয়া যায়নি। অ্যাডমিনকে জানান।") };
        if (p.status !== "active") return { error: t("এই অ্যাকাউন্টটি স্থগিত করা আছে।") };
        return { error: t("এই অ্যাকাউন্টে এখনো কোনো পদ দেওয়া হয়নি। অ্যাডমিনকে জানান।") };
    }
    redirect("/admin");
}

export async function logout() {
    const supabase = await createServerSupabase();
    await supabase.auth.signOut();
    redirect("/admin/login");
}

/* ---------------------- first-time owner account ---------------------- */

/** True while the database has no super admin yet (only meaningful when the server key is set). */
export async function ownerSetupOpen(): Promise<{ open: boolean; email: string }> {
    if (!hasSupabase() || !hasServiceKey()) return { open: false, email: "" };
    try {
        const admin = createAdminSupabase();
        const [{ data: need }, { data: owner }] = await Promise.all([
            admin.rpc("needs_owner_setup"),
            admin.from("app_owner").select("email").eq("id", true).maybeSingle(),
        ]);
        return { open: need === true, email: (owner?.email as string | undefined) ?? "" };
    } catch {
        return { open: false, email: "" };
    }
}

export async function createOwner(_prev: LoginState, formData: FormData): Promise<LoginState> {
    const t = await tr();
    const st = await ownerSetupOpen();
    if (!st.open) return { error: t("মালিক অ্যাকাউন্ট আগেই খোলা হয়েছে। লগইন করুন।") };
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const name = String(formData.get("name") ?? "").trim().slice(0, 120) || st.email.split("@")[0];
    const password = String(formData.get("password") ?? "");
    const again = String(formData.get("again") ?? "");
    const code = String(formData.get("code") ?? "");
    if (process.env.SETUP_CODE && code !== process.env.SETUP_CODE) return { error: t("সেটআপ কোড ঠিক নয়।") };
    if (email !== st.email.toLowerCase()) return { error: t("এই ইমেইলে মালিক অ্যাকাউন্ট খোলা যাবে না।") };
    if (password.length < 8) return { error: t("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।") };
    if (password.length > 72) return { error: t("পাসওয়ার্ড ৭২ অক্ষরের বেশি হতে পারবে না।") };
    if (password !== again) return { error: t("দুটি পাসওয়ার্ড মেলেনি।") };

    const admin = createAdminSupabase();
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
    if (created.error) {
        // The account may already exist (created from the Supabase panel earlier): set its password instead.
        const list = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const found = list.data?.users.find((u) => (u.email ?? "").toLowerCase() === email);
        if (!found) return { error: `${t("অ্যাকাউন্ট তৈরি করা যায়নি।")} [${created.error.message}]` };
        const upd = await admin.auth.admin.updateUserById(found.id, { password, email_confirm: true });
        if (upd.error) return { error: `${t("অ্যাকাউন্ট তৈরি করা যায়নি।")} [${upd.error.message}]` };
    }
    const fixed = await admin.rpc("repair_owner", { p_email: email });
    if (fixed.error || fixed.data !== true) return { error: `${t("ডেটাবেজ পড়া যায়নি। supabase/SETUP.sql পুরোটা চালানো হয়েছে কি না দেখুন।")} ${fixed.error ? `[${fixed.error.message}]` : ""}` };
    await admin.from("profiles").update({ full_name: name }).eq("email", email);

    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) redirect("/admin/login");
    redirect("/admin");
}

/* ---------------------- forgot / reset password ---------------------- */

export async function requestPasswordReset(_prev: LoginState, formData: FormData): Promise<LoginState> {
    const t = await tr();
    if (!hasSupabase()) return { error: t("Supabase এখনো সংযুক্ত হয়নি। .env.local ফাইলে URL ও key বসান।") };
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: t("সঠিক ইমেইল দিন।") };
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
    const origin = host ? `${proto}://${host}` : siteUrl;

    if (hasServiceKey()) {
        const admin = createAdminSupabase();
        // This is a staff-only dashboard, so we say plainly whether the address has an account.
        const found = await admin.from("profiles").select("id,status").ilike("email", email.replace(/[%_\\]/g, (c) => `\\${c}`)).maybeSingle();
        if (found.error) return { error: `${t("ডেটাবেজ পড়া যায়নি। supabase/SETUP.sql পুরোটা চালানো হয়েছে কি না দেখুন।")} [${found.error.message}]` };
        if (!found.data) return { error: t("এই ইমেইলে কোনো অ্যাকাউন্ট নেই।") };
        if (found.data.status !== "active") return { error: t("এই অ্যাকাউন্টটি স্থগিত করা আছে। অ্যাডমিনকে জানান।") };
        // With Resend set up, the mail goes out through it (reliable, from your own domain).
        if (mailerReady()) {
            const gen = await admin.auth.admin.generateLink({ type: "recovery", email });
            const token = gen.data?.properties?.hashed_token;
            if (gen.error || !token) return { error: `${t("রিসেট লিংক বানানো যায়নি।")} [${gen.error?.message ?? ""}]` };
            const link = `${origin}/admin/auth/callback?token_hash=${encodeURIComponent(token)}`;
            const sent = await sendMail({
                to: email,
                subject: "চিন্তাঙ্গন — পাসওয়ার্ড বদলানোর লিংক",
                html: `<p>আপনার চিন্তাঙ্গন ড্যাশবোর্ডের পাসওয়ার্ড বদলাতে নিচের বোতামে চাপুন। লিংকটি অল্প সময় ও একবার কাজ করে।</p><p><a href="${link}" style="display:inline-block;background:#060638;color:#00F6FF;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">পাসওয়ার্ড বদলান</a></p><p style="color:#667">আপনি অনুরোধ না করলে এই ইমেইল উপেক্ষা করুন।</p>`,
                text: `পাসওয়ার্ড বদলানোর লিংক: ${link}`,
            });
            if (!sent.ok) return { error: `${t("ইমেইল পাঠানো যায়নি।")} [${sent.error}]` };
            return { ok: t("এই ইমেইলে অ্যাকাউন্ট আছে। পাসওয়ার্ড বদলানোর লিংক পাঠানো হয়েছে। স্প্যাম ফোল্ডারও দেখুন।") };
        }
    }
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/admin/auth/callback` });
    if (error) {
        if (/rate|seconds|limit/i.test(error.message)) return { error: t("অল্প সময়ে অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।") };
        return { error: error.message };
    }
    return { ok: t("লিংক পাঠানোর অনুরোধ হয়েছে। না এলে স্প্যাম দেখুন। Supabase-এর নিজস্ব ইমেইল খুব সীমিত, তাই নিশ্চিত পাঠাতে .env.local-এ RESEND_API_KEY ও NEWSLETTER_FROM দিন।") };
}

export async function setNewPassword(_prev: LoginState, formData: FormData): Promise<LoginState> {
    const t = await tr();
    const password = String(formData.get("password") ?? "");
    const again = String(formData.get("again") ?? "");
    if (password.length < 8) return { error: t("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।") };
    if (password.length > 72) return { error: t("পাসওয়ার্ড ৭২ অক্ষরের বেশি হতে পারবে না।") };
    if (password !== again) return { error: t("দুটি পাসওয়ার্ড মেলেনি।") };
    const supabase = await createServerSupabase();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return { error: t("লিংকের মেয়াদ শেষ। আবার \"পাসওয়ার্ড ভুলে গেছেন\" থেকে নতুন লিংক নিন।") };
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { error: error.message };
    await supabase.auth.signOut();
    redirect("/admin/login?reset=1");
}
