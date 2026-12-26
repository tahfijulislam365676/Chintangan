"use client";

import PasswordInput from "@/components/ui/password-input";
import { useActionState, useState } from "react";

import { useT } from "@/components/admin/i18n";
import { btnDanger, btnGhost, btnPrimary, Field, inputCls } from "@/components/admin/ui";
import { createStaff, deleteStaff, resetStaffPassword, setStaffAccess, type TeamState } from "@/lib/actions/manage";
import { PERMISSIONS, PERMISSION_LABEL, type RoleRow } from "@/lib/roles";

type Cat = { id: string; name: string };
type Lang = { code: string; native_name: string; enabled: boolean };

function Secret({ email, password }: { email?: string; password: string }) {
    const t = useT();
    return (
        <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200">
            <p className="font-semibold">{t("এই পাসওয়ার্ড শুধু এখনই দেখা যাচ্ছে। কপি করে নিরাপদে ওই ব্যক্তিকে দিন।")}</p>
            {email && <p className="mt-1" dir="ltr">{t("ইমেইল")}: {email}</p>}
            <p className="mt-1 select-all font-mono" dir="ltr">{t("পাসওয়ার্ড")}: {password}</p>
        </div>
    );
}

function CategoryChecks({ cats, selected = [] }: { cats: Cat[]; selected?: string[] }) {
    return (
        <div className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {cats.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="categories" value={c.id} defaultChecked={selected.includes(c.id)} /> {c.name}
                </label>
            ))}
        </div>
    );
}

function LangChecks({ langs, selected = [] }: { langs: Lang[]; selected?: string[] }) {
    const t = useT();
    return (
        <div className="flex flex-wrap gap-x-5 gap-y-1.5">
            {langs.map((l) => (
                <label key={l.code} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="languages" value={l.code} defaultChecked={selected.includes(l.code)} /> {l.native_name}
                    {!l.enabled && <span className="text-xs text-muted-foreground">({t("বন্ধ")})</span>}
                </label>
            ))}
        </div>
    );
}

export function CreateStaffForm({ categories, languages, roles, lang }: { categories: Cat[]; languages: Lang[]; roles: RoleRow[]; lang: string }) {
    const t = useT();
    const [state, action, pending] = useActionState<TeamState, FormData>(createStaff, {});
    const [role, setRole] = useState(roles[roles.length - 1]?.key ?? "reporter");
    const manager = !!roles.find((r) => r.key === role)?.scope_all;
    return (
        <form action={action} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label={t("নাম")}><input name="name" required maxLength={120} className={inputCls} /></Field>
                <Field label={t("ইমেইল")}><input name="email" type="email" required dir="ltr" className={inputCls} /></Field>
                <Field label={t("ভূমিকা")}>
                    <select name="role" value={role} onChange={(e) => setRole(e.target.value)} className={inputCls}>
                        {roles.map((r) => <option key={r.key} value={r.key}>{lang === "bn" ? r.label_bn : r.label_en}</option>)}
                    </select>
                </Field>
                <Field label={t("পাসওয়ার্ড (ঐচ্ছিক)")} hint={t("খালি রাখলে নিজে থেকে শক্ত পাসওয়ার্ড তৈরি হবে। নিজে দিলে কমপক্ষে ৮ অক্ষর।")}>
                    <PasswordInput name="password" minLength={8} maxLength={72} autoComplete="new-password" className={inputCls} showLabel={t("পাসওয়ার্ড দেখান")} hideLabel={t("পাসওয়ার্ড লুকান")} />
                </Field>
            </div>
            {manager ? (
                <p className="text-sm text-muted-foreground">{t("এই ভূমিকা সব ভাষা ও সব ক্যাটাগরিতে কাজ করতে পারে।")}</p>
            ) : (
                <>
                    <fieldset className="rounded-xl border border-border p-4">
                        <legend className="px-2 text-sm font-semibold">{t("কোন কোন ভাষায় কাজ করতে পারবেন")}</legend>
                        <LangChecks langs={languages} />
                    </fieldset>
                    <fieldset className="rounded-xl border border-border p-4">
                        <legend className="px-2 text-sm font-semibold">{t("কোন কোন ক্যাটাগরিতে কাজ করতে পারবেন")}</legend>
                        <CategoryChecks cats={categories} />
                        <p className="mt-2 text-xs text-muted-foreground">{t("ক্যাটাগরি না দিলে সব ক্যাটাগরিতে কাজ করতে পারবেন (বিভাগীয় সম্পাদক ছাড়া: তাঁর জন্য অন্তত একটি লাগবে)।")}</p>
                    </fieldset>
                </>
            )}
            {state.error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{state.error}</p>}
            {state.password && <Secret email={state.email} password={state.password} />}
            <button disabled={pending} className={btnPrimary}>{pending ? t("অপেক্ষা করুন…") : t("অ্যাকাউন্ট তৈরি করুন")}</button>
        </form>
    );
}

export function ResetPasswordForm({ id }: { id: string }) {
    const t = useT();
    const [state, action, pending] = useActionState<TeamState, FormData>(resetStaffPassword, {});
    return (
        <form action={action} className="space-y-2">
            <input type="hidden" name="id" value={id} />
            <div className="flex gap-2">
                <div className="w-64"><PasswordInput name="password" minLength={8} maxLength={72} autoComplete="new-password" placeholder={t("নতুন পাসওয়ার্ড (খালি = নিজে তৈরি)")} className={inputCls} showLabel={t("পাসওয়ার্ড দেখান")} hideLabel={t("পাসওয়ার্ড লুকান")} /></div>
                <button disabled={pending} className={btnGhost}>{t("পাসওয়ার্ড বদলান")}</button>
            </div>
            {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
            {state.password && <Secret password={state.password} />}
        </form>
    );
}

/** Languages, categories and personal permission changes of one team member. */
export function AccessForm({ id, categories, languages, selectedCats, selectedLangs, defaults, overrides, roles, extraRoles, myPermissions, iAmSuper, lang }: {
    id: string; categories: Cat[]; languages: Lang[]; selectedCats: string[]; selectedLangs: string[];
    defaults: string[]; overrides: Record<string, boolean>;
    roles: RoleRow[]; extraRoles: string[]; myPermissions: string[]; iAmSuper: boolean; lang: string;
}) {
    const t = useT();
    return (
        <form action={setStaffAccess.bind(null, id)} className="mt-3 space-y-4 border-t border-border pt-3">
            <div>
                <p className="mb-1.5 text-sm font-semibold">{t("কাজের ভাষা")}</p>
                <LangChecks langs={languages} selected={selectedLangs} />
            </div>
            <div>
                <p className="mb-1.5 text-sm font-semibold">{t("নির্ধারিত ক্যাটাগরি")}</p>
                <CategoryChecks cats={categories} selected={selectedCats} />
            </div>
            {roles.length > 0 && (
                <div>
                    <p className="mb-1.5 text-sm font-semibold">{t("অতিরিক্ত দায়িত্ব (একাধিক ভূমিকা)")}</p>
                    <div className="flex flex-wrap gap-x-5 gap-y-1.5">
                        {roles.map((r) => (
                            <label key={r.key} className="flex items-center gap-2 text-sm">
                                <input type="checkbox" name="extra_roles" value={r.key} defaultChecked={extraRoles.includes(r.key)} /> {lang === "bn" ? r.label_bn : r.label_en}
                            </label>
                        ))}
                    </div>
                </div>
            )}
            <div>
                <p className="mb-1.5 text-sm font-semibold">{t("অনুমতি (ভূমিকার ডিফল্ট বা ব্যক্তিগত বদল)")}</p>
                <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                    {PERMISSIONS.map((p) => (
                        <label key={p} className="flex items-center justify-between gap-2 text-sm">
                            <span>{t(PERMISSION_LABEL[p])}</span>
                            <select name={`perm_${p}`} disabled={!iAmSuper && !myPermissions.includes(p) && !(p in overrides)} defaultValue={p in overrides ? (overrides[p] ? "allow" : "deny") : "default"} className={`${inputCls} !w-auto !py-1`}>
                                <option value="default">{t("ডিফল্ট")} ({defaults.includes(p) ? t("আছে") : t("নেই")})</option>
                                <option value="allow">{t("দিন")}</option>
                                <option value="deny">{t("বন্ধ")}</option>
                            </select>
                        </label>
                    ))}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{t("আপনি যে অনুমতি নিজে ধরেন না, তা কাউকে দিতে পারবেন না (ধূসর ঘর)। নিজের সমান বা উপরের পদের কারও অনুমতি বদলানো যায় না।")}</p>
            </div>
            <button className={btnGhost}>{t("সংরক্ষণ করুন")}</button>
        </form>
    );
}

export function DeleteStaffButton({ id }: { id: string }) {
    const t = useT();
    return (
        <form
            action={deleteStaff.bind(null, id)}
            onSubmit={(e) => { if (!window.confirm(t("এই সদস্যের অ্যাকাউন্ট স্থায়ীভাবে মুছে যাবে। তাঁর লেখা নিউজ সাইটে থেকে যাবে। নিশ্চিত?"))) e.preventDefault(); }}
        >
            <button className={btnDanger}>{t("অ্যাকাউন্ট মুছুন")}</button>
        </form>
    );
}
