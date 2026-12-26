"use client";

import Link from "next/link";
import { useActionState } from "react";

import PasswordInput from "@/components/ui/password-input";
import { useT } from "@/components/admin/i18n";
import { login, type LoginState } from "@/lib/actions/auth";
import { btnPrimary, inputCls } from "@/components/admin/ui";
import { FormMsg } from "@/components/admin/auth-forms";

export default function LoginForm() {
    const t = useT();
    const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
    return (
        <form action={action} className="space-y-4">
            <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">{t("ইমেইল")}</span>
                <input name="email" type="email" required autoComplete="username" dir="ltr" className={inputCls} />
            </label>
            <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">{t("পাসওয়ার্ড")}</span>
                <PasswordInput name="password" required autoComplete="current-password" className={inputCls} showLabel={t("পাসওয়ার্ড দেখান")} hideLabel={t("পাসওয়ার্ড লুকান")} />
            </label>
            <FormMsg state={state} />
            <button type="submit" disabled={pending} className={`${btnPrimary} w-full`}>
                {pending ? t("অপেক্ষা করুন…") : t("প্রবেশ করুন")}
            </button>
            <p className="text-center text-sm">
                <Link href="/admin/forgot" className="font-semibold text-cyan-700 hover:underline dark:text-[#00F6FF]">{t("পাসওয়ার্ড ভুলে গেছেন?")}</Link>
            </p>
        </form>
    );
}
