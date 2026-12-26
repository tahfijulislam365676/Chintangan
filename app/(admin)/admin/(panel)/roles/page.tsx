import { Badge, btnDanger, btnGhost, btnPrimary, Card, Field, inputCls, Notice, PageTitle } from "@/components/admin/ui";
import { createRole, deleteRole, resetRoleDefaults, saveRolePermissions, updateRole } from "@/lib/actions/roles";
import { getT } from "@/lib/admin-t";
import { can, getRoles, isSuperAdmin, requirePerm } from "@/lib/auth";
import { PERMISSIONS, PERMISSION_LABEL } from "@/lib/roles";
import { createServerSupabase } from "@/lib/supabase/server";

type SP = { error?: string; done?: string; role?: string };
const ERR: Record<string, string> = {
    name: "ভূমিকার কী (ইংরেজি ছোট হাতের অক্ষর/সংখ্যা/_), বাংলা ও ইংরেজি নাম দিন।",
    rank: "নিজের পদের সমান বা উপরের স্তরের ভূমিকা বানানো/বদলানো যায় না।",
    exists: "এই কী দিয়ে ভূমিকা আগেই আছে।",
    save: "সংরক্ষণ করা যায়নি।",
    system: "বিল্ট-ইন ভূমিকা মোছা যায় না।",
    inuse: "কেউ এই ভূমিকায় আছেন, আগে তাঁদের ভূমিকা বদলান।",
};

export default async function RolesPage({ searchParams }: { searchParams: Promise<SP> }) {
    const t = await getT();
    const me = await requirePerm("manage_roles");
    const sp = await searchParams;
    const roles = (await getRoles()).filter((r) => r.is_staff).sort((a, b) => b.rank - a.rank);
    const supabase = await createServerSupabase();
    const [{ data: rp }, { data: users }] = await Promise.all([
        supabase.from("role_permissions").select("role,permission"),
        supabase.from("profiles").select("role"),
    ]);
    const perms = new Map<string, Set<string>>();
    for (const r of rp ?? []) perms.set(r.role as string, (perms.get(r.role as string) ?? new Set()).add(r.permission as string));
    const members = new Map<string, number>();
    for (const u of users ?? []) members.set(u.role as string, (members.get(u.role as string) ?? 0) + 1);
    const sup = isSuperAdmin(me.role);
    const name = (r: { label_bn: string; label_en: string }) => (me.uiLang === "bn" ? r.label_bn : r.label_en);

    return (
        <>
            <PageTitle title={t("ভূমিকা ও অনুমতি")} hint={t("প্রতিটি ভূমিকার জন্য কোন কাজের অনুমতি থাকবে ঠিক করুন, নতুন ভূমিকা বানান। আপনি শুধু নিজের চেয়ে নিচের পদের ভূমিকা বদলাতে পারবেন এবং নিজে যে অনুমতি ধরেন না তা দিতে পারবেন না। সুপার অ্যাডমিনের ক্ষমতা কখনো বদলানো যায় না।")} />
            {sp.done && <Notice kind="ok">{t("সংরক্ষণ হয়েছে।")}</Notice>}
            {sp.error && <Notice kind="error">{t(ERR[sp.error] ?? ERR.save)}</Notice>}

            <Card className="mb-6">
                <h2 className="mb-4 text-lg">{t("নতুন ভূমিকা")}</h2>
                <form action={createRole} className="grid gap-4 sm:grid-cols-5">
                    <Field label={t("কী (ইংরেজি)")} hint="e.g. night_editor"><input name="key" required pattern="[a-z][a-z0-9_]{1,40}" dir="ltr" className={inputCls} /></Field>
                    <Field label={t("বাংলা নাম")}><input name="label_bn" required maxLength={80} className={inputCls} /></Field>
                    <Field label={t("ইংরেজি নাম")}><input name="label_en" required maxLength={80} dir="ltr" className={inputCls} /></Field>
                    <Field label={t("পদস্তর (১–৯৯)")} hint={sup ? undefined : `${t("সর্বোচ্চ")} ${me.rank - 1}`}><input name="rank" type="number" min={1} max={sup ? 99 : Math.max(me.rank - 1, 1)} defaultValue={10} className={inputCls} /></Field>
                    <div className="flex flex-col justify-end gap-1.5 pb-2 text-sm">
                        <label className="flex items-center gap-2"><input type="checkbox" name="needs_categories" />{t("ক্যাটাগরি নির্ধারণ লাগবে")}</label>
                        {sup && <label className="flex items-center gap-2"><input type="checkbox" name="scope_all" />{t("সব ভাষা ও ক্যাটাগরি")}</label>}
                    </div>
                    <div className="sm:col-span-5"><button className={btnPrimary}>{t("ভূমিকা তৈরি করুন")}</button></div>
                </form>
            </Card>

            <div className="space-y-4">
                {roles.map((r) => {
                    const mine = perms.get(r.key) ?? new Set<string>();
                    const locked = r.key === "super_admin" || (!sup && r.rank >= me.rank);
                    return (
                        <Card key={r.key}>
                            <details open={sp.role === r.key}>
                                <summary className="flex cursor-pointer flex-wrap items-center gap-3 text-lg font-semibold">
                                    {name(r)} <span className="text-sm font-normal text-muted-foreground" dir="ltr">{r.key}</span>
                                    <Badge color="gray">{t("পদস্তর")} {r.rank}</Badge>
                                    <Badge color="blue">{members.get(r.key) ?? 0} {t("জন")}</Badge>
                                    {r.scope_all && <Badge color="amber">{t("সব ভাষা ও ক্যাটাগরি")}</Badge>}
                                    {r.is_system && <Badge>{t("বিল্ট-ইন")}</Badge>}
                                </summary>
                                {r.key === "super_admin" ? (
                                    <p className="mt-4 text-sm text-muted-foreground">{t("সুপার অ্যাডমিন সব কিছু করতে পারেন; এটি বদলানো যায় না।")}</p>
                                ) : locked ? (
                                    <p className="mt-4 text-sm text-muted-foreground">{t("এই ভূমিকা আপনার সমান বা উপরের স্তরের, তাই বদলানো যাবে না।")}</p>
                                ) : (
                                    <div className="mt-4 space-y-5">
                                        <form action={saveRolePermissions.bind(null, r.key)} className="space-y-3">
                                            <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
                                                {PERMISSIONS.map((p) => {
                                                    const held = sup || can(me, p);
                                                    return (
                                                        <label key={p} className={`flex items-center gap-2 text-sm ${held ? "" : "opacity-50"}`} title={held ? undefined : t("এই অনুমতি আপনার নিজের নেই")}>
                                                            <input type="checkbox" name={`p_${p}`} defaultChecked={mine.has(p)} disabled={!held} />{t(PERMISSION_LABEL[p])}
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                            <button className={btnPrimary}>{t("অনুমতি সংরক্ষণ")}</button>
                                        </form>
                                        {r.is_system && <form action={resetRoleDefaults.bind(null, r.key)}><button className={btnGhost}>{t("সুপারিশকৃত ডিফল্টে ফিরিয়ে দিন")}</button></form>}
                                        <form action={updateRole.bind(null, r.key)} className="grid gap-3 border-t border-border pt-4 sm:grid-cols-5">
                                            <Field label={t("বাংলা নাম")}><input name="label_bn" defaultValue={r.label_bn} maxLength={80} className={inputCls} /></Field>
                                            <Field label={t("ইংরেজি নাম")}><input name="label_en" defaultValue={r.label_en} maxLength={80} dir="ltr" className={inputCls} /></Field>
                                            <Field label={t("পদস্তর")}><input name="rank" type="number" min={1} max={sup ? 99 : Math.max(me.rank - 1, 1)} defaultValue={r.rank} className={inputCls} /></Field>
                                            <div className="flex flex-col justify-end gap-1.5 pb-2 text-sm">
                                                <label className="flex items-center gap-2"><input type="checkbox" name="needs_categories" defaultChecked={r.needs_categories} />{t("ক্যাটাগরি নির্ধারণ লাগবে")}</label>
                                                {sup && <label className="flex items-center gap-2"><input type="checkbox" name="scope_all" defaultChecked={r.scope_all} />{t("সব ভাষা ও ক্যাটাগরি")}</label>}
                                            </div>
                                            <div className="flex items-end gap-2 pb-1"><button className={btnGhost}>{t("নাম/স্তর সংরক্ষণ")}</button></div>
                                        </form>
                                        {!r.is_system && (
                                            <form action={deleteRole.bind(null, r.key)}><button className={btnDanger}>{t("এই ভূমিকা মুছুন")}</button></form>
                                        )}
                                    </div>
                                )}
                            </details>
                        </Card>
                    );
                })}
            </div>

            <Card className="mt-8 overflow-x-auto">
                <h2 className="mb-1 text-lg">{t("অনুমতির ম্যাট্রিক্স")}</h2>
                <p className="mb-4 text-sm text-muted-foreground">{t("কোন পদের কী ক্ষমতা, এক নজরে (✓ = আছে)। বদলাতে উপরে সেই পদ খুলুন।")}</p>
                <table className="w-full min-w-[900px] text-xs">
                    <thead>
                        <tr className="border-b border-border text-start">
                            <th className="py-2 pe-3 text-start">{t("পদ")}</th>
                            <th className="px-1 text-center">{t("স্তর")}</th>
                            {PERMISSIONS.map((p) => <th key={p} className="px-1 align-bottom"><span className="inline-block max-w-[5.5rem] font-medium leading-4">{t(PERMISSION_LABEL[p])}</span></th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {[{ key: "super_admin", label_bn: "সুপার অ্যাডমিন", label_en: "Super Admin", rank: 100 }, ...roles.filter((r) => r.key !== "super_admin")].map((r) => (
                            <tr key={r.key} className="border-b border-border/60 hover:bg-cyan-400/5">
                                <td className="whitespace-nowrap py-1.5 pe-3 font-semibold">{name(r)}</td>
                                <td className="px-1 text-center text-muted-foreground">{r.rank}</td>
                                {PERMISSIONS.map((p) => <td key={p} className="px-1 text-center">{r.key === "super_admin" || perms.get(r.key)?.has(p) ? <span className="text-emerald-600 dark:text-emerald-400">✓</span> : <span className="text-muted-foreground/40">·</span>}</td>)}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Card>
        </>
    );
}

export const instant = false;
