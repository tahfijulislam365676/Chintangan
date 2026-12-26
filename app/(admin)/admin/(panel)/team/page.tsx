import { redirect } from "next/navigation";
import { Badge, btnDanger, btnGhost, Card, inputCls, Notice, PageTitle } from "@/components/admin/ui";
import { AccessForm, CreateStaffForm, DeleteStaffButton, ResetPasswordForm } from "@/components/admin/team-forms";
import { adminCategories, adminLanguages } from "@/lib/admin-data";
import { getT } from "@/lib/admin-t";
import { changeRole, setStaffActive } from "@/lib/actions/manage";
import { can, canAssignRole, canManageRole, getRoles, isSuperAdmin, requireStaff } from "@/lib/auth";
import { hasServiceKey } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
    const sp = await searchParams;
    const me = await requireStaff();
    if (!can(me, "manage_staff") && !can(me, "manage_permissions")) redirect("/admin?denied=1");
    const t = await getT();
    const roles = await getRoles();
    const lang = me.uiLang;
    const roleName = (k: string) => { const r = roles.find((x) => x.key === k); return r ? (lang === "bn" ? r.label_bn : r.label_en) : k; };
    const assignable = roles.filter((r) => r.is_staff && canAssignRole(me, r.key, roles));
    const supabase = await createServerSupabase();
    const [{ data }, { data: links }, categories, languages, { data: sl }, { data: rp }, { data: sp2 }, { data: xr }] = await Promise.all([
        supabase.from("profiles").select("id,email,full_name,role,status").order("created_at"),
        supabase.from("staff_categories").select("user_id,category_id"),
        adminCategories(supabase),
        adminLanguages(supabase),
        supabase.from("staff_languages").select("user_id,lang"),
        supabase.from("role_permissions").select("role,permission"),
        supabase.from("staff_permissions").select("user_id,permission,granted"),
        supabase.from("staff_extra_roles").select("user_id,role"),
    ]);
    const extraBy = new Map<string, string[]>();
    for (const e of xr ?? []) extraBy.set(e.user_id as string, [...(extraBy.get(e.user_id as string) ?? []), e.role as string]);
    const userLangs = new Map<string, string[]>();
    for (const l of sl ?? []) userLangs.set(l.user_id as string, [...(userLangs.get(l.user_id as string) ?? []), l.lang as string]);
    const roleDefaults = new Map<string, string[]>();
    for (const r of rp ?? []) roleDefaults.set(r.role as string, [...(roleDefaults.get(r.role as string) ?? []), r.permission as string]);
    const userOverrides = new Map<string, Record<string, boolean>>();
    for (const o of sp2 ?? []) userOverrides.set(o.user_id as string, { ...(userOverrides.get(o.user_id as string) ?? {}), [o.permission as string]: !!o.granted });
    const assigned = new Map<string, string[]>();
    for (const l of links ?? []) assigned.set(l.user_id as string, [...(assigned.get(l.user_id as string) ?? []), l.category_id as string]);
    const catName = new Map(categories.map((c) => [c.id, c.name]));

    return (
        <>
            <PageTitle title={t("টিম ও ভূমিকা")} hint={t("আপনি শুধু নিজের চেয়ে নিচের পদের সদস্যদের পরিচালনা করতে পারেন। সুপার অ্যাডমিন একাধিক হতে পারে এবং সবার ক্ষমতা সমান।")} />
            {sp.done && <Notice kind="ok">{t("সম্পন্ন হয়েছে।")}</Notice>}
            {sp.error === "rank" && <Notice kind="error">{t("এই ব্যক্তির পদ আপনার সমান বা উপরে, অথবা এই ভূমিকা দেওয়ার অধিকার আপনার নেই।")}</Notice>}
            {sp.error === "last" && <Notice kind="error">{t("শেষ সক্রিয় সুপার অ্যাডমিনকে স্থগিত বা মোছা যাবে না।")}</Notice>}
            {sp.error && sp.error !== "last" && sp.error !== "rank" && <Notice kind="error">{t("কাজটি করা যায়নি। সিস্টেম পাতায় লাল চিহ্ন আছে কি না দেখুন; সেটআপ SQL পুরোটা চালানো হয়েছে কি না যাচাই করুন।")}</Notice>}
            {!hasServiceKey() && <Notice kind="error">{t("নতুন সদস্য যোগ করতে SUPABASE_SERVICE_ROLE_KEY দরকার। .env.local ফাইলে বসিয়ে সার্ভার আবার চালু করুন। (এই key কখনো কাউকে দেবেন না।)")}</Notice>}
            <Card className="mb-6"><h2 className="mb-4 text-lg">{t("নতুন সদস্য যোগ করুন")}</h2><CreateStaffForm categories={categories} languages={languages} roles={assignable} lang={lang} /></Card>
            <div className="space-y-3">
                {(data ?? []).map((u) => {
                    const self = u.id === me.id;
                    const isSuper = u.role === "super_admin";
                    const urole = roles.find((r) => r.key === u.role);
                    const may = !self && canManageRole(me, u.role, roles);
                    const allScope = !!urole?.scope_all;
                    const stuck = u.role === "reader";
                    const mine = assigned.get(u.id) ?? [];
                    return (
                        <Card key={u.id} className="!p-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <p className="flex flex-wrap items-center gap-3">
                                    <span className="font-semibold">{u.full_name || "—"}</span>
                                    <span dir="ltr" className="text-sm text-muted-foreground">{u.email}</span>
                                    <Badge color={isSuper ? "blue" : stuck ? "amber" : "gray"}>{roleName(u.role)}</Badge>
                                    {(extraBy.get(u.id) ?? []).map((x) => <Badge key={x} color="gray">+ {roleName(x)}</Badge>)}
                                    {stuck && <span className="text-xs text-amber-700">{t("ভূমিকা সেট হয়নি, তাই লগইন করা যাবে না। ডানের তালিকা থেকে ভূমিকা বাছাই করে \"ভূমিকা বদলান\" চাপুন।")}</span>}
                                    {u.status === "suspended" && <Badge color="red">{t("স্থগিত")}</Badge>}
                                </p>
                                {may && (
                                    <div className="flex flex-wrap items-start gap-2">
                                        <form action={changeRole.bind(null, u.id)} className="flex gap-2">
                                            <select name="role" defaultValue={stuck ? "reporter" : u.role} className={`${inputCls} !w-44`}>
                                                {(assignable.some((r) => r.key === u.role) ? assignable : [...assignable, ...roles.filter((r) => r.key === u.role)]).map((r) => <option key={r.key} value={r.key}>{lang === "bn" ? r.label_bn : r.label_en}</option>)}
                                            </select>
                                            <button className={btnGhost}>{t("ভূমিকা বদলান")}</button>
                                        </form>
                                        {u.status === "active"
                                            ? <form action={setStaffActive.bind(null, u.id, false)}><button className={btnDanger}>{t("স্থগিত করুন")}</button></form>
                                            : <form action={setStaffActive.bind(null, u.id, true)}><button className={btnGhost}>{t("সক্রিয় করুন")}</button></form>}
                                        <DeleteStaffButton id={u.id} />
                                    </div>
                                )}
                            </div>
                            {may && (
                                <div className="mt-3 border-t border-border pt-3"><ResetPasswordForm id={u.id} /></div>
                            )}
                            {!isSuper && !stuck && (
                                <>
                                    <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                                        <span className="text-muted-foreground">{t("ভাষা")}:</span>
                                        {allScope
                                            ? <Badge color="blue">{t("সব ভাষা")}</Badge>
                                            : (userLangs.get(u.id) ?? []).length === 0
                                                ? <Badge color="amber">{t("কোনো ভাষা দেওয়া হয়নি")}</Badge>
                                                : (userLangs.get(u.id) ?? []).map((c) => <Badge key={c} color="blue">{languages.find((l) => l.code === c)?.native_name ?? c}</Badge>)}
                                        <span className="ms-3 text-muted-foreground">{t("ক্যাটাগরি")}:</span>
                                        {allScope || mine.length === 0
                                            ? <Badge color={urole?.needs_categories ? "amber" : "gray"}>{urole?.needs_categories ? t("কোনো ক্যাটাগরি দেওয়া হয়নি") : t("সব ক্যাটাগরি")}</Badge>
                                            : mine.map((c) => <Badge key={c} color="blue">{catName.get(c) ?? "—"}</Badge>)}
                                    </p>
                                    {!allScope && may && (
                                        <details className="mt-2">
                                            <summary className="cursor-pointer text-sm font-semibold text-cyan-700 dark:text-[#00F6FF]">{t("ভাষা, ক্যাটাগরি ও অনুমতি বদলান")}</summary>
                                            <AccessForm id={u.id} categories={categories} languages={languages} selectedCats={mine} selectedLangs={userLangs.get(u.id) ?? []}
                                                defaults={[...(roleDefaults.get(u.role) ?? []), ...(extraBy.get(u.id) ?? []).flatMap((x) => roleDefaults.get(x) ?? [])]} overrides={userOverrides.get(u.id) ?? {}}
                                                roles={assignable.filter((r) => r.key !== u.role)} extraRoles={extraBy.get(u.id) ?? []} myPermissions={me.permissions} iAmSuper={isSuperAdmin(me.role)} lang={lang} />
                                        </details>
                                    )}
                                </>
                            )}
                        </Card>
                    );
                })}
            </div>
        </>
    );
}

export const instant = false;
