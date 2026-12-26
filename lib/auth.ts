import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";

import { createServerSupabase } from "@/lib/supabase/server";
import { hasSupabase } from "@/lib/supabase/env";
import { isAdminLang, type AdminLang } from "@/lib/admin-i18n";
import { PERMISSIONS, type RoleRow } from "@/lib/roles";

export type Role = string;

export type Staff = {
    id: string; email: string; fullName: string; role: Role;
    /** Dashboard language chosen by this person. */
    uiLang: AdminLang;
    /** Effective permissions (role defaults + personal overrides), read from the database. */
    permissions: string[];
    /** Languages this person may work in. Managers work in all languages. */
    languages: string[];
    allLanguages: boolean;
    /** Categories this person is limited to (when limited). */
    categoryIds: string[];
    categoryLimited: boolean;
    /** Position in the hierarchy (100 = super admin). A person can only manage people below their own rank. */
    rank: number;
    /** Works in all languages and categories (super admin, MD, chief editors…). */
    scopeAll: boolean;
    roleLabel: string;
    roleLabelEn: string;
    extraRoles: string[];
};

export const isSuperAdmin = (r: Role) => r === "super_admin";

/** All roles (cached per request). */
export const getRoles = cache(async (): Promise<RoleRow[]> => {
    const supabase = await createServerSupabase();
    const { data } = await supabase.from("roles").select("key,label_bn,label_en,rank,scope_all,needs_categories,is_staff,is_system").order("rank", { ascending: false });
    return (data ?? []) as RoleRow[];
});

/** May this person manage someone holding `targetRole`? Super admins: anyone. Others need manage_staff and a strictly higher rank. */
export const canManageRole = (staff: Pick<Staff, "role" | "rank" | "permissions">, targetRole: string, roles: RoleRow[]) => {
    if (staff.role === "super_admin") return true;
    const t = roles.find((r) => r.key === targetRole);
    return can(staff, "manage_staff") && !!t && t.rank < staff.rank;
};
/** May this person give this role? (Roles strictly below their own rank; super admins any staff role.) */
export const canAssignRole = (staff: Pick<Staff, "role" | "rank" | "permissions">, role: string, roles: RoleRow[]) => {
    if (staff.role === "super_admin") return true;
    const t = roles.find((r) => r.key === role);
    return can(staff, "manage_staff") && !!t && t.is_staff && t.rank < staff.rank;
};

export const can = (staff: Pick<Staff, "permissions">, perm: string) => staff.permissions.includes(perm);
export const canLang = (staff: Pick<Staff, "allLanguages" | "languages">, lang: string) => staff.allLanguages || staff.languages.includes(lang);
export const canCategory = (staff: Pick<Staff, "categoryLimited" | "categoryIds" | "allLanguages">, categoryId: string | null | undefined) =>
    staff.allLanguages /* managers */ || !staff.categoryLimited || (!!categoryId && staff.categoryIds.includes(categoryId));
/** May this person publish a story of this category? */
export const canPublishIn = (staff: Staff, categoryId: string | null | undefined) => can(staff, "publish_articles") && canCategory(staff, categoryId);
/** Does this person see stories written by others (review / edit / view)? */
export const reviewsOthers = (staff: Pick<Staff, "permissions">) =>
    ["view_articles", "edit_assigned_articles", "review_articles", "request_revision", "approve_articles", "publish_articles", "unpublish_articles"].some((p) => staff.permissions.includes(p));

/** Current signed-in staff member, or null. The role is read from the database, never from the browser. */
export const getStaff = cache(async (): Promise<Staff | null> => {
    if (!hasSupabase()) return null;
    const supabase = await createServerSupabase();
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) return null;
    // Start these now so they run alongside the profile and role queries (fewer round trips per page).
    const related = Promise.all([
        supabase.rpc("my_permissions"),
        supabase.from("staff_languages").select("lang").eq("user_id", user.id),
        supabase.from("staff_categories").select("category_id").eq("user_id", user.id),
        supabase.from("staff_extra_roles").select("role").eq("user_id", user.id),
    ]);
    // ui_lang exists only after the step-6 database update; fall back gracefully so nobody is locked out.
    let profile: { id: string; email: string | null; full_name: string | null; role: string; status: string; ui_lang?: string } | null = null;
    const first = await supabase.from("profiles").select("id,email,full_name,role,status,ui_lang").eq("id", user.id).maybeSingle();
    if (first.error) {
        const second = await supabase.from("profiles").select("id,email,full_name,role,status").eq("id", user.id).maybeSingle();
        profile = second.data;
    } else {
        profile = first.data;
    }
    if (!profile || profile.status !== "active" || profile.role === "reader") return null;

    const { data: roleRow } = await supabase.from("roles").select("label_bn,label_en,rank,scope_all,needs_categories,is_staff").eq("key", profile.role).maybeSingle();
    if (!roleRow || !roleRow.is_staff) return null;
    const manager = !!roleRow.scope_all;
    const [perms, langs, cats, extra] = await related;
    const categoryIds = (cats.data ?? []).map((r) => r.category_id as string);
    return {
        id: profile.id,
        email: profile.email ?? user.email ?? "",
        fullName: profile.full_name ?? "",
        role: profile.role as Role,
        uiLang: isAdminLang(profile.ui_lang) ? profile.ui_lang : "bn",
        // Super admin always has every permission (same as has_perm in SQL), even if my_permissions() in the database is outdated.
        permissions: profile.role === "super_admin" ? [...PERMISSIONS] : ((perms.data ?? []) as unknown as string[]).map(String),
        languages: (manager ? [] : (langs.data ?? [])).map((r) => r.lang as string),
        allLanguages: manager,
        categoryIds,
        categoryLimited: !manager && (!!roleRow.needs_categories || categoryIds.length > 0),
        rank: roleRow.rank as number,
        scopeAll: manager,
        roleLabel: roleRow.label_bn as string,
        roleLabelEn: roleRow.label_en as string,
        extraRoles: (extra.data ?? []).map((r) => r.role as string),
    };
});

export async function requireStaff(): Promise<Staff> {
    const staff = await getStaff();
    if (!staff) redirect("/admin/login");
    return staff;
}

/** Page-level guard: send people without permission back to the dashboard home. */
export async function requireRole(check: (r: Role) => boolean): Promise<Staff> {
    const staff = await requireStaff();
    if (!check(staff.role)) redirect("/admin?denied=1");
    return staff;
}

/** Page-level guard by permission name. */
export async function requirePerm(perm: string): Promise<Staff> {
    const staff = await requireStaff();
    if (!can(staff, perm)) redirect("/admin?denied=1");
    return staff;
}
