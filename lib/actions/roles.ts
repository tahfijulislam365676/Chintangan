"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { logActivity } from "@/lib/admin-util";
import { can, getRoles, isSuperAdmin, requirePerm } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/roles";
import { createServerSupabase } from "@/lib/supabase/server";

const str = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);

/** Create a new role (below your own rank). Super admins may also make an "all languages and categories" role. */
export async function createRole(formData: FormData): Promise<void> {
    const staff = await requirePerm("manage_roles");
    const key = str(formData, "key", 41).toLowerCase();
    const bn = str(formData, "label_bn", 80);
    const en = str(formData, "label_en", 80);
    const rank = Math.max(1, Math.min(99, parseInt(str(formData, "rank", 3), 10) || 0));
    if (!/^[a-z][a-z0-9_]{1,40}$/.test(key) || !bn || !en) redirect("/admin/roles?error=name");
    if (!isSuperAdmin(staff.role) && rank >= staff.rank) redirect("/admin/roles?error=rank");
    const supabase = await createServerSupabase();
    const { error } = await supabase.from("roles").insert({
        key, label_bn: bn, label_en: en, rank,
        scope_all: isSuperAdmin(staff.role) && formData.get("scope_all") === "on",
        needs_categories: formData.get("needs_categories") === "on",
        is_staff: true, is_system: false,
    });
    if (error) redirect(`/admin/roles?error=${error.code === "23505" ? "exists" : "save"}`);
    await logActivity(supabase, staff, "role.create", "role", key, { rank });
    revalidatePath("/admin/roles");
    redirect(`/admin/roles?done=1&role=${key}`);
}

/** Rename / re-rank a role. System roles keep their key; the database refuses anything above your own rank. */
export async function updateRole(key: string, formData: FormData): Promise<void> {
    const staff = await requirePerm("manage_roles");
    const roles = await getRoles();
    const cur = roles.find((r) => r.key === key);
    if (!cur) redirect("/admin/roles?error=save");
    if (!isSuperAdmin(staff.role) && cur.rank >= staff.rank) redirect("/admin/roles?error=rank");
    const rank = Math.max(1, Math.min(99, parseInt(str(formData, "rank", 3), 10) || cur.rank));
    if (!isSuperAdmin(staff.role) && rank >= staff.rank) redirect("/admin/roles?error=rank");
    const patch: Record<string, unknown> = {
        label_bn: str(formData, "label_bn", 80) || cur.label_bn,
        label_en: str(formData, "label_en", 80) || cur.label_en,
        needs_categories: formData.get("needs_categories") === "on",
    };
    if (key !== "super_admin") patch.rank = rank;
    if (isSuperAdmin(staff.role) && key !== "super_admin") patch.scope_all = formData.get("scope_all") === "on";
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("roles").update(patch).eq("key", key).select("key");
    if (error || !data?.length) redirect("/admin/roles?error=save");
    await logActivity(supabase, staff, "role.update", "role", key);
    revalidatePath("/admin/roles");
    redirect(`/admin/roles?done=1&role=${key}`);
}

/** Delete a custom role. Not possible while someone holds it, and never for built-in roles. */
export async function deleteRole(key: string): Promise<void> {
    const staff = await requirePerm("manage_roles");
    const supabase = await createServerSupabase();
    const { data: cur } = await supabase.from("roles").select("is_system").eq("key", key).maybeSingle();
    if (!cur || cur.is_system) redirect("/admin/roles?error=system");
    const { error } = await supabase.from("roles").delete().eq("key", key);
    if (error) redirect("/admin/roles?error=inuse");
    await logActivity(supabase, staff, "role.delete", "role", key);
    revalidatePath("/admin/roles");
    redirect("/admin/roles?done=1");
}

/** Replace the default permissions of a role. You can only keep/give permissions you hold yourself. */
export async function saveRolePermissions(key: string, formData: FormData): Promise<void> {
    const staff = await requirePerm("manage_roles");
    const roles = await getRoles();
    const cur = roles.find((r) => r.key === key);
    if (!cur || key === "super_admin") redirect("/admin/roles?error=save");
    if (!isSuperAdmin(staff.role) && cur.rank >= staff.rank) redirect("/admin/roles?error=rank");
    const supabase = await createServerSupabase();
    const { data: existing } = await supabase.from("role_permissions").select("permission").eq("role", key);
    const had = new Set((existing ?? []).map((r) => r.permission as string));
    const want = PERMISSIONS.filter((p) => formData.get(`p_${p}`) === "on");
    // Permissions the editor does not hold stay exactly as they were (cannot be added; removing is not offered either).
    const locked = PERMISSIONS.filter((p) => !isSuperAdmin(staff.role) && !can(staff, p));
    const finalSet = new Set<string>([...want.filter((p) => !locked.includes(p)), ...locked.filter((p) => had.has(p))]);
    const del = await supabase.from("role_permissions").delete().eq("role", key);
    if (del.error) redirect("/admin/roles?error=save");
    if (finalSet.size) {
        const ins = await supabase.from("role_permissions").insert([...finalSet].map((permission) => ({ role: key, permission })));
        if (ins.error) {
            // put the old set back so the role never ends up empty by accident
            await supabase.from("role_permissions").insert([...had].map((permission) => ({ role: key, permission })));
            redirect("/admin/roles?error=save");
        }
    }
    await logActivity(supabase, staff, "role.permissions", "role", key, { count: finalSet.size });
    revalidatePath("/admin/roles");
    redirect(`/admin/roles?done=1&role=${key}`);
}

/** Puts a role back to the recommended permission set (role_defaults). Personal overrides of people are not touched. */
export async function resetRoleDefaults(key: string): Promise<void> {
    const staff = await requirePerm("manage_roles");
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("reset_role_defaults", { p_role: key });
    if (error || typeof data !== "number" || data < 0) redirect(`/admin/roles?error=save&role=${key}`);
    await logActivity(supabase, staff, "role.reset", "role", key, { permissions: data });
    revalidatePath("/admin/roles");
    redirect(`/admin/roles?done=1&role=${key}`);
}
