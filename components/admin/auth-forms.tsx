"use client";

import Link from "next/link";
import { useActionState } from "react";

import PasswordInput from "@/components/ui/password-input";
import { useT } from "@/components/admin/i18n";
import { btnPrimary, inputCls } from "@/components/admin/ui";
import { createOwner, requestPasswordReset, setNewPassword, type LoginState } from "@/lib/actions/auth";

export function FormMsg({ state }: { state: LoginState }) {
    if (state.error) return (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">{state.error}</p>
    );
    if (state.ok) return (
        <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300">{state.ok}</p>
    );
    return null;
}

function Pw({ name, label, autoComplete = "new-password" }: { name: string; label: string; autoComplete?: string }) {
    const t = useT();
    return (
        <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{label}</span>
            <PasswordInput name={name} required minLength={8} maxLength={72} autoComplete={autoComplete} className={inputCls} showLabel={t("পাসওয়ার্ড দেখান")} hideLabel={t("পাসওয়ার্ড লুকান")} />
        </label>
    );
}

export function SetupForm({ email, needsCode }: { email: string; needsCode: boolean }) {
    const t = useT();
    const [state, action, pending] = useActionState<LoginState, FormData>(createOwner, {});
    return (
        <form action={action} className="space-y-4">
            <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">{t("আপনার নাম")}</span>
                <input name="name" required maxLength={120} className={inputCls} autoComplete="name" defaultValue="MD. TAHFIJUL ISLAM" />
            </label>
            <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">{t("ইমেইল")}</span>
                <input name="email" type="email" required readOnly dir="ltr" className={`${inputCls} opacity-80`} defaultValue={email} />
            </label>
            <Pw name="password" label={t("নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)")} />
            <Pw name="again" label={t("পাসওয়ার্ড আবার লিখুন")} />
            {needsCode && (
                <label className="block">
                    <span className="mb-1.5 block text-sm font-semibold">{t("সেটআপ কোড")}</span>
                    <input name="code" required className={inputCls} dir="ltr" autoComplete="off" />
                </label>
            )}
            <FormMsg state={state} />
            <button type="submit" disabled={pending} className={`${btnPrimary} w-full`}>{pending ? t("অপেক্ষা করুন…") : t("মালিক অ্যাকাউন্ট খুলুন")}</button>
        </form>
    );
}

export function ForgotForm() {
    const t = useT();
    const [state, action, pending] = useActionState<LoginState, FormData>(requestPasswordReset, {});
    return (
        <form action={action} className="space-y-4">
            <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">{t("ইমেইল")}</span>
                <input name="email" type="email" required autoComplete="username" dir="ltr" className={inputCls} />
            </label>
            <FormMsg state={state} />
            <button type="submit" disabled={pending} className={`${btnPrimary} w-full`}>{pending ? t("অপেক্ষা করুন…") : t("রিসেট লিংক পাঠান")}</button>
            <p className="text-center text-sm"><Link href="/admin/login" className="font-semibold text-cyan-700 hover:underline dark:text-[#00F6FF]">{t("লগইনে ফিরুন")}</Link></p>
        </form>
    );
}

export function ResetForm() {
    const t = useT();
    const [state, action, pending] = useActionState<LoginState, FormData>(setNewPassword, {});
    return (
        <form action={action} className="space-y-4">
            <Pw name="password" label={t("নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)")} />
            <Pw name="again" label={t("পাসওয়ার্ড আবার লিখুন")} />
            <FormMsg state={state} />
            <button type="submit" disabled={pending} className={`${btnPrimary} w-full`}>{pending ? t("অপেক্ষা করুন…") : t("পাসওয়ার্ড বদলান")}</button>
        </form>
    );
}
