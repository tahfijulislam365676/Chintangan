"use server";

import { randomBytes } from "node:crypto";

import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import { getT } from "@/lib/admin-t";
import { RESERVED_SLUGS, logActivity } from "@/lib/admin-util";
import { PERMISSIONS } from "@/lib/roles";
import { canAssignRole, canManageRole, can, getRoles, isSuperAdmin, requirePerm, requireStaff } from "@/lib/auth";
import { languageCodes } from "@/lib/admin-data";
import { cleanHtml } from "@/lib/sanitize";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { hasServiceKey } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

const slugRe = /^[a-z0-9][a-z0-9-]{0,59}$/;
const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
const flag = (fd: FormData, k: string) => fd.get(k) === "on";

/* ------------------------------ Categories ------------------------------ */

export async function saveCategory(formData: FormData): Promise<void> {
    const staff = await requirePerm("manage_categories");
    const supabase = await createServerSupabase();
    const id = str(formData, "id", 40);
    const slug = str(formData, "slug", 60).toLowerCase();
    if (!slugRe.test(slug) || RESERVED_SLUGS.includes(slug)) redirect("/admin/categories?error=slug");

    const langs = await languageCodes(supabase);
    const names = langs.map((l) => ({ lang: l, name: str(formData, `name_${l}`, 120), description: str(formData, `desc_${l}`, 300) }));
    if (!names.some((n) => n.name)) redirect("/admin/categories?error=name");

    const parentRaw = str(formData, "parent_id", 40);
    const parent_id = z.string().uuid().safeParse(parentRaw).success && parentRaw !== id ? parentRaw : null;
    const row = {
        slug,
        parent_id,
        sort_order: Math.min(Math.max(parseInt(str(formData, "sort_order", 4), 10) || 0, 0), 999),
        is_active: flag(formData, "is_active"),
        show_in_nav: flag(formData, "show_in_nav"),
    };
    let categoryId = id;
    if (id) {
        // The address (slug) is never changed after creation: old links must keep working.
        const { slug: _keep, ...rest } = row;
        void _keep;
        const { error } = await supabase.from("categories").update(rest).eq("id", id);
        if (error) redirect(`/admin/categories?error=${/loop/.test(error.message) ? "loop" : "save"}`);
    } else {
        const { data, error } = await supabase.from("categories").insert(row).select("id").single();
        if (error || !data) redirect(`/admin/categories?error=${error?.code === "23505" ? "dup" : "save"}`);
        categoryId = data.id as string;
    }
    for (const n of names) {
        if (n.name) await supabase.from("category_translations").upsert({ category_id: categoryId, lang: n.lang, name: n.name, description: n.description || null }, { onConflict: "category_id,lang" });
        else await supabase.from("category_translations").delete().eq("category_id", categoryId).eq("lang", n.lang);
    }
    await logActivity(supabase, staff, id ? "category.update" : "category.create", "category", categoryId);
    updateTag("content");
    revalidatePath("/admin/categories");
    redirect("/admin/categories?done=1");
}

/**
 * Delete a category. If stories use it, a target category is required and the stories (and sub-categories) are
 * moved there first, inside one database function, so nothing is ever left without a category.
 */
export async function deleteCategory(id: string, formData: FormData): Promise<void> {
    const staff = await requirePerm("delete_categories");
    if (!z.string().uuid().safeParse(id).success) redirect("/admin/categories?error=save");
    const moveRaw = str(formData, "move_to", 40);
    const move_to = z.string().uuid().safeParse(moveRaw).success ? moveRaw : null;
    const supabase = await createServerSupabase();
    const { error } = await supabase.rpc("delete_category", { p_id: id, p_move_to: move_to });
    if (error) redirect(`/admin/categories?error=${/category_in_use/.test(error.message) ? "inuse" : "delete"}`);
    void staff;
    updateTag("content");
    revalidatePath("/admin/categories");
    redirect("/admin/categories?done=1");
}

/* ------------------------------ Pages ------------------------------ */

export type PageState = { error?: string; ok?: boolean };

const pageSchema = z.object({
    slug: z.string().regex(slugRe),
    kind: z.enum(["company", "policy"]),
    is_published: z.boolean(),
    show_in_footer: z.boolean(),
    sort_order: z.number().int().min(0).max(999),
    translations: z.record(z.string(), z.object({ title: z.string().max(200), description: z.string().max(400), body: z.string().max(300000) })),
});

export async function savePage(_prev: PageState, formData: FormData): Promise<PageState> {
    const staff = await requirePerm("manage_pages");
    const t = await getT();
    let raw: unknown;
    try { raw = JSON.parse(String(formData.get("payload") ?? "{}")); } catch { return { error: t("ফর্মের তথ্য পড়া যায়নি।") }; }
    const parsed = pageSchema.safeParse(raw);
    if (!parsed.success) return { error: t("পেজের ঠিকানা (ইংরেজি ছোট হাতের অক্ষর, সংখ্যা ও -) বা অন্য ঘর ঠিক নেই।") };
    const p = parsed.data;
    if (RESERVED_SLUGS.includes(p.slug)) return { error: t("এই ঠিকানা ব্যবহার করা যাবে না।") };
    const supabase = await createServerSupabase();
    const LANGS = await languageCodes(supabase);
    const active = LANGS.filter((l) => p.translations[l]?.title.trim());
    if (!active.length) return { error: t("অন্তত একটি ভাষায় শিরোনাম দিন।") };

    const { data: page, error } = await supabase
        .from("pages")
        .upsert({ slug: p.slug, kind: p.kind, is_published: p.is_published, show_in_footer: p.show_in_footer, sort_order: p.sort_order, updated_at: new Date().toISOString() }, { onConflict: "slug" })
        .select("id").single();
    if (error || !page) return { error: t("সংরক্ষণ করা যায়নি।") };

    for (const l of LANGS) {
        const tr = p.translations[l];
        if (tr?.title.trim()) {
            await supabase.from("page_translations").upsert({ page_id: page.id, lang: l, title: tr.title.trim(), description: tr.description.trim() || null, body: cleanHtml(tr.body) }, { onConflict: "page_id,lang" });
        } else {
            await supabase.from("page_translations").delete().eq("page_id", page.id).eq("lang", l);
        }
    }
    await logActivity(supabase, staff, "page.save", "page", p.slug);
    updateTag("content");
    revalidatePath("/admin/pages");
    return { ok: true };
}

/* ------------------------------ Settings ------------------------------ */

export async function saveSettings(formData: FormData): Promise<void> {
    const staff = await requirePerm("manage_settings");
    const supabase = await createServerSupabase();
    const LANGS = await languageCodes(supabase);
    const perLang = (prefix: string, max: number) => Object.fromEntries(LANGS.map((l) => [l, str(formData, `${prefix}_${l}`, max)]));

    const rows = [
        { key: "site_name", value: perLang("site_name", 80) },
        { key: "tagline", value: perLang("tagline", 160) },
        { key: "about_short", value: perLang("about", 500) },
        { key: "about_full", value: perLang("about_full", 5000) },
        { key: "seo_title", value: perLang("seo_title", 70) },
        { key: "seo_description", value: perLang("seo_description", 200) },
        { key: "seo_keywords", value: perLang("seo_keywords", 300) },
    ].map((r) => ({ ...r, is_public: true, updated_at: new Date().toISOString() }));
    const { error } = await supabase.from("site_settings").upsert(rows, { onConflict: "key" });
    if (error) redirect("/admin/settings?error=1");
    await logActivity(supabase, staff, "settings.save", "settings");
    updateTag("content");
    redirect("/admin/settings?done=1");
}

/* ------------------------------ Newsletter & messages ------------------------------ */

export async function setSubscriberStatus(id: string, status: "pending" | "active" | "unsubscribed"): Promise<void> {
    const staff = await requirePerm("manage_newsletter");
    const supabase = await createServerSupabase();
    await supabase.from("newsletter_subscribers").update({ status, ...(status === "active" ? { verified_at: new Date().toISOString() } : {}), ...(status === "unsubscribed" ? { unsubscribed_at: new Date().toISOString() } : {}) }).eq("id", id);
    await logActivity(supabase, staff, "subscriber.status", "subscriber", id, { status });
    revalidatePath("/admin/subscribers");
}
export async function deleteSubscriber(id: string): Promise<void> {
    const staff = await requirePerm("manage_newsletter");
    const supabase = await createServerSupabase();
    await supabase.from("newsletter_subscribers").delete().eq("id", id);
    await logActivity(supabase, staff, "subscriber.delete", "subscriber", id);
    revalidatePath("/admin/subscribers");
}
async function requireInbox() {
    const staff = await requireStaff();
    if (!can(staff, "manage_settings") && !can(staff, "manage_newsletter")) redirect("/admin?denied=1");
    return staff;
}
export async function markMessage(id: string, read: boolean): Promise<void> {
    await requireInbox();
    const supabase = await createServerSupabase();
    await supabase.from("contact_messages").update({ is_read: read }).eq("id", id);
    revalidatePath("/admin/messages");
    revalidatePath("/admin");
}
export async function deleteMessage(id: string): Promise<void> {
    await requireInbox();
    const supabase = await createServerSupabase();
    await supabase.from("contact_messages").delete().eq("id", id);
    revalidatePath("/admin/messages");
}

/* ------------------------------ Team (by rank) ------------------------------ */

export type TeamState = { error?: string; email?: string; password?: string; ok?: boolean };

const newPassword = () => randomBytes(12).toString("base64url");
const noService = "SUPABASE_SERVICE_ROLE_KEY সেট করা নেই। .env.local ফাইলে বসিয়ে সার্ভার আবার চালু করুন (START-BN.md দেখুন)।";

/** A password typed by the super admin, or empty. Returns an error text when it is too weak/long. */
function chosenPassword(formData: FormData): { value: string | null; error?: string } {
    const v = String(formData.get("password") ?? "");
    if (!v) return { value: null };
    if (v.length < 8) return { value: null, error: "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।" };
    if (v.length > 72) return { value: null, error: "পাসওয়ার্ড ৭২ অক্ষরের বেশি হতে পারবে না।" };
    return { value: v };
}

const langCodes = (formData: FormData) =>
    formData.getAll("languages").map(String).filter((v) => /^[a-z]{2,3}$/.test(v));

const catIds = (formData: FormData) =>
    formData.getAll("categories").map(String).filter((v) => z.string().uuid().safeParse(v).success);

/** Can this person manage that account? Same rule as the database: strictly higher rank (super admins: anyone). */
async function mayManage(staff: Awaited<ReturnType<typeof requireStaff>>, targetId: string): Promise<boolean> {
    const admin = hasServiceKey() ? createAdminSupabase() : await createServerSupabase();
    const { data } = await admin.from("profiles").select("role").eq("id", targetId).maybeSingle();
    if (!data) return false;
    return canManageRole(staff, data.role as string, await getRoles());
}

export async function createStaff(_prev: TeamState, formData: FormData): Promise<TeamState> {
    const staff = await requirePerm("manage_staff");
    const t = await getT();
    if (!hasServiceKey()) return { error: t(noService) };
    const email = str(formData, "email", 254).toLowerCase();
    const name = str(formData, "name", 120);
    const role = str(formData, "role", 41);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) return { error: t("নাম ও সঠিক ইমেইল দিন।") };
    const roles = await getRoles();
    const roleRow = roles.find((r) => r.key === role && r.is_staff);
    if (!roleRow) return { error: t("ভূমিকা ঠিক নেই।") };
    // Nobody can create an account of the same or a higher rank than their own (super admins: any staff role).
    if (!canAssignRole(staff, role, roles)) return { error: t("আপনি নিজের পদের সমান বা উপরের পদে কাউকে নিয়োগ দিতে পারবেন না।") };
    const chosen = chosenPassword(formData);
    if (chosen.error) return { error: t(chosen.error) };
    const manager = roleRow.scope_all;
    const cats = manager ? [] : catIds(formData);
    const langs = manager ? [] : langCodes(formData);
    // A role that works on stories needs at least one language; desk roles (social, newsletter…) do not.
    const { data: defaults } = await (await createServerSupabase()).from("role_permissions").select("permission").eq("role", role);
    const touchesStories = (defaults ?? []).some((d) => ["create_articles", "edit_own_articles", "edit_assigned_articles", "review_articles"].includes(d.permission as string));
    if (!manager && langs.length === 0 && touchesStories) {
        return { error: t("অন্তত একটি ভাষা বাছাই করুন। ভাষা না দিলে এই সদস্য কোনো ভাষায় কাজ করতে পারবেন না।") };
    }
    if (roleRow.needs_categories && cats.length === 0) return { error: t("বিভাগীয় সম্পাদকের জন্য অন্তত একটি ক্যাটাগরি বাছাই করুন।") };

    const admin = createAdminSupabase();
    const password = chosen.value ?? newPassword();
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
    if (error || !data.user) return { error: error?.message.includes("already") ? t("এই ইমেইলে আগেই অ্যাকাউন্ট আছে।") : t("অ্যাকাউন্ট তৈরি করা যায়নি।") };
    // The role MUST be saved, otherwise the person could not sign in. If anything fails we undo the account.
    const undo = async () => { try { await admin.auth.admin.deleteUser(data.user!.id); } catch { /* nothing more to do */ } };
    const saved = await admin.from("profiles").upsert({ id: data.user.id, email, full_name: name, role, status: "active" }, { onConflict: "id" });
    if (saved.error) {
        await undo();
        return { error: `${t("ভূমিকা সংরক্ষণ করা যায়নি। supabase/SETUP.sql ঠিকমতো চালানো হয়েছে কি না দেখে আবার চেষ্টা করুন।")} [${saved.error.code ?? ""} ${saved.error.message}]` };
    }
    if (cats.length) {
        const linked = await admin.from("staff_categories").insert(cats.map((category_id) => ({ user_id: data.user!.id, category_id })));
        if (linked.error) {
            await undo();
            return { error: `${t("ক্যাটাগরি সংরক্ষণ করা যায়নি। supabase/SETUP.sql ঠিকমতো চালানো হয়েছে কি না দেখে আবার চেষ্টা করুন।")} [${linked.error.code ?? ""} ${linked.error.message}]` };
        }
    }

    if (langs.length) {
        const l = await admin.from("staff_languages").insert(langs.map((lang) => ({ user_id: data.user!.id, lang })));
        if (l.error) {
            await undo();
            return { error: `${t("ভাষা সংরক্ষণ করা যায়নি। supabase/SETUP.sql চালিয়েছেন কি না দেখুন।")} [${l.error.message}]` };
        }
    }
    const supabase = await createServerSupabase();
    await logActivity(supabase, staff, "team.create", "user", data.user.id, { role, categories: cats.length, languages: langs.length });
    revalidatePath("/admin/team");
    return { email, password };
}

export async function resetStaffPassword(_prev: TeamState, formData: FormData): Promise<TeamState> {
    const staff = await requirePerm("manage_staff");
    const t = await getT();
    if (!hasServiceKey()) return { error: t(noService) };
    const id = str(formData, "id", 40);
    if (!z.string().uuid().safeParse(id).success || id === staff.id) return { error: t("ভুল অনুরোধ।") };
    if (!(await mayManage(staff, id))) return { error: t("এই ব্যক্তির পদ আপনার সমান বা উপরে, তাই পরিবর্তন করা যাবে না।") };
    const chosen = chosenPassword(formData);
    if (chosen.error) return { error: t(chosen.error) };
    const password = chosen.value ?? newPassword();
    const admin = createAdminSupabase();
    const { error } = await admin.auth.admin.updateUserById(id, { password });
    if (error) return { error: t("পাসওয়ার্ড বদলানো যায়নি।") };
    const supabase = await createServerSupabase();
    await logActivity(supabase, staff, "team.reset_password", "user", id);
    return { password };
}

export async function changeRole(id: string, formData: FormData): Promise<void> {
    const staff = await requirePerm("manage_staff");
    const role = str(formData, "role", 41);
    const roles = await getRoles();
    if (!z.string().uuid().safeParse(id).success || id === staff.id || !roles.some((r) => r.key === role && r.is_staff)) redirect("/admin/team?error=1");
    if (!(await mayManage(staff, id)) || !canAssignRole(staff, role, roles)) redirect("/admin/team?error=rank");
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("profiles").update({ role }).eq("id", id).select("id");
    if (error || !data?.length) redirect("/admin/team?error=role");
    await logActivity(supabase, staff, "team.role", "user", id, { role });
    revalidatePath("/admin/team");
    redirect("/admin/team?done=role");
}

/**
 * Languages, categories, personal permission changes and extra duties of one team member.
 * Permission fields: perm_<name> = "default" | "allow" | "deny". You can only give a permission you hold yourself,
 * and only to people ranked below you (the database enforces this too).
 */
export async function setStaffAccess(id: string, formData: FormData): Promise<void> {
    const staff = await requireStaff();
    if (!can(staff, "manage_permissions") && !isSuperAdmin(staff.role)) redirect("/admin?denied=1");
    if (!z.string().uuid().safeParse(id).success || id === staff.id) return;
    if (!(await mayManage(staff, id))) redirect("/admin/team?error=rank");
    const supabase = await createServerSupabase();
    const { data: target } = await supabase.from("profiles").select("role").eq("id", id).maybeSingle();
    if (!target || target.role === "super_admin") return;   // a super admin's power is never reduced here
    const roles = await getRoles();
    const langOk = new Set(await languageCodes(supabase));
    const cats = catIds(formData);
    const langs = langCodes(formData).filter((l) => langOk.has(l));
    const extra = formData.getAll("extra_roles").map(String).filter((r) => roles.some((x) => x.key === r && x.is_staff) && r !== target.role && canAssignRole(staff, r, roles));
    const e1 = (await supabase.from("staff_categories").delete().eq("user_id", id)).error;
    if (!e1 && cats.length) await supabase.from("staff_categories").insert(cats.map((category_id) => ({ user_id: id, category_id })));
    await supabase.from("staff_languages").delete().eq("user_id", id);
    if (langs.length) await supabase.from("staff_languages").insert(langs.map((lang) => ({ user_id: id, lang })));
    await supabase.from("staff_extra_roles").delete().eq("user_id", id);
    if (extra.length) await supabase.from("staff_extra_roles").insert(extra.map((role) => ({ user_id: id, role })));
    await supabase.from("staff_permissions").delete().eq("user_id", id);
    const rows: { user_id: string; permission: string; granted: boolean }[] = [];
    for (const perm of PERMISSIONS) {
        const v = String(formData.get(`perm_${perm}`) ?? "default");
        if (v !== "allow" && v !== "deny") continue;
        if (v === "allow" && !isSuperAdmin(staff.role) && !can(staff, perm)) continue;   // cannot give what you do not hold
        rows.push({ user_id: id, permission: perm, granted: v === "allow" });
    }
    if (rows.length) await supabase.from("staff_permissions").insert(rows);
    await logActivity(supabase, staff, "team.access", "user", id, { languages: langs.length, categories: cats.length, overrides: rows.length, extra_roles: extra.length });
    revalidatePath("/admin/team");
    redirect("/admin/team?done=access");
}

export async function setStaffActive(id: string, active: boolean): Promise<void> {
    const staff = await requirePerm("manage_staff");
    if (!z.string().uuid().safeParse(id).success || id === staff.id) return;
    if (!(await mayManage(staff, id))) redirect("/admin/team?error=rank");
    const supabase = await createServerSupabase();
    const { error } = await supabase.from("profiles").update({ status: active ? "active" : "suspended" }).eq("id", id);
    if (error) redirect("/admin/team?error=last");
    if (hasServiceKey()) {
        try { await createAdminSupabase().auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" }); } catch { /* profile status already blocks access */ }
    }
    await logActivity(supabase, staff, active ? "team.activate" : "team.suspend", "user", id);
    revalidatePath("/admin/team");
}

/** Remove a team member's account for good. Their stories stay on the site (the author name becomes blank). */
export async function deleteStaff(id: string): Promise<void> {
    const staff = await requirePerm("manage_staff");
    if (!z.string().uuid().safeParse(id).success || id === staff.id || !hasServiceKey()) return;
    if (!(await mayManage(staff, id))) redirect("/admin/team?error=rank");
    const supabase = await createServerSupabase();
    const { data: target } = await supabase.from("profiles").select("role,email").eq("id", id).maybeSingle();
    if (!target) return;
    // Another super admin may be removed (equal power), but the last active one never can be.
    if (target.role === "super_admin") {
        const { count } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "super_admin").eq("status", "active").neq("id", id);
        if (!count) redirect("/admin/team?error=last");
    }
    const { error } = await createAdminSupabase().auth.admin.deleteUser(id);
    if (error) redirect("/admin/team?error=delete");
    await logActivity(supabase, staff, "team.delete", "user", id, { email: target.email, role: target.role });
    updateTag("content");
    revalidatePath("/admin/team");
    redirect("/admin/team?done=delete");
}
/* ------------------------------ Languages (super admin only) ------------------------------ */

/** Rename, reorder, switch RTL/LTR, enable/disable, or make one the default language. Nothing is ever deleted. */
export async function updateLanguage(code: string, formData: FormData): Promise<void> {
    const staff = await requirePerm("manage_languages");
    if (!/^[a-z]{2,3}$/.test(code)) return;
    const supabase = await createServerSupabase();
    const native = str(formData, "native_name", 60);
    const name = str(formData, "name", 60);
    const dir = formData.get("dir") === "rtl" ? "rtl" : "ltr";
    const sort = Math.max(0, Math.min(999, parseInt(String(formData.get("sort_order") ?? "0"), 10) || 0));
    const makeDefault = formData.get("is_default") === "on";
    const enabled = formData.get("enabled") === "on" || makeDefault;
    if (!native || !name) redirect("/admin/languages?error=name");
    if (!enabled) {
        const { data } = await supabase.from("languages").select("code").eq("enabled", true).neq("code", code);
        if (!data?.length) redirect("/admin/languages?error=last");
        const { data: cur } = await supabase.from("languages").select("is_default").eq("code", code).maybeSingle();
        if (cur?.is_default) redirect("/admin/languages?error=default");
    }
    if (makeDefault) await supabase.from("languages").update({ is_default: false }).neq("code", code);
    const { error } = await supabase.from("languages").update({ native_name: native, name, dir, sort_order: sort, enabled, is_default: makeDefault || undefined }).eq("code", code);
    if (error) redirect("/admin/languages?error=save");
    await logActivity(supabase, staff, "language.update", "language", code, { enabled, dir });
    updateTag("content");
    revalidatePath("/admin/languages");
    redirect("/admin/languages?done=1");
}

/** Delete an added language. Built-in and default languages stay; the database refuses a language that still has content. */
export async function deleteLanguage(code: string): Promise<void> {
    const staff = await requirePerm("manage_languages");
    if (!/^[a-z]{2,3}$/.test(code) || ["bn", "en", "ar", "ur"].includes(code)) redirect("/admin/languages?error=builtin");
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("languages").delete().eq("code", code).eq("is_default", false).select("code");
    if (error?.code === "23503") redirect("/admin/languages?error=used");
    if (error || !data?.length) redirect("/admin/languages?error=delete");
    await logActivity(supabase, staff, "language.delete", "language", code, {});
    updateTag("content");
    revalidatePath("/admin/languages");
    redirect("/admin/languages?done=1");
}

/** Add a language to the list (starts disabled). The public site pages for a brand-new language also need a developer step. */
export async function addLanguage(formData: FormData): Promise<void> {
    const staff = await requirePerm("manage_languages");
    const code = str(formData, "code", 3).toLowerCase();
    const native = str(formData, "native_name", 60);
    const name = str(formData, "name", 60);
    const dir = formData.get("dir") === "rtl" ? "rtl" : "ltr";
    if (!/^[a-z]{2,3}$/.test(code) || !native || !name) redirect("/admin/languages?error=name");
    const supabase = await createServerSupabase();
    const { count } = await supabase.from("languages").select("code", { count: "exact", head: true });
    const { error } = await supabase.from("languages").insert({ code, name, native_name: native, dir, enabled: false, is_default: false, sort_order: (count ?? 0) + 1 });
    if (error) redirect("/admin/languages?error=exists");
    await logActivity(supabase, staff, "language.add", "language", code);
    revalidatePath("/admin/languages");
    redirect("/admin/languages?done=1");
}
