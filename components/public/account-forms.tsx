"use client";

import PasswordInput from "@/components/ui/password-input";
import { useActionState, useState } from "react";

import {
    readerChangePassword,
    readerRequestReset,
    readerSignIn,
    readerSignUp,
    readerUpdateProfile,
    type ReaderState,
} from "@/lib/actions/reader";
import type { Dict } from "@/lib/dictionary";

const input = "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base outline-none focus:border-cyan-600 dark:focus:border-[#00F6FF]";
const primary = "water-hover rounded-lg bg-[#060638] px-5 py-2.5 text-sm font-semibold text-[#00f6ff] disabled:opacity-60 dark:bg-[#00f6ff] dark:text-[#03031f]";
const label = "mb-1 block text-sm font-semibold";

const initial: ReaderState = {};

function Msg({ state, d }: { state: ReaderState; d: Dict }) {
    if (state.error) return <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">{d[state.error as keyof Dict] ?? d.accError}</p>;
    if (state.ok) return <p role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">{d[state.ok as keyof Dict] ?? d.accUpdated}</p>;
    return null;
}

/** Sign in / create account / forgot password, for visitors who are not signed in. */
export function AuthPanel({ d, locale }: { d: Dict; locale: string }) {
    const [tab, setTab] = useState<"in" | "up" | "forgot">("in");
    const [inState, inAction, inPending] = useActionState(readerSignIn, initial);
    const [upState, upAction, upPending] = useActionState(readerSignUp, initial);
    const [fState, fAction, fPending] = useActionState(readerRequestReset, initial);

    const tabBtn = (id: "in" | "up", text: string) => (
        <button type="button" onClick={() => setTab(id)} aria-pressed={tab === id}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === id ? "bg-[#060638] text-[#00f6ff] dark:bg-[#00f6ff] dark:text-[#03031f]" : "border border-border"}`}>
            {text}
        </button>
    );

    return (
        <div className="glossy-card mx-auto max-w-md rounded-2xl p-6 sm:p-8">
            <div className="mb-5 flex gap-2">{tabBtn("in", d.accSignIn)}{tabBtn("up", d.accSignUp)}</div>

            {tab === "in" && (
                <form action={inAction} className="space-y-4">
                    <input type="hidden" name="locale" value={locale} />
                    <div><label className={label} htmlFor="si-email">{d.accEmail}</label><input id="si-email" name="email" type="email" autoComplete="email" required dir="ltr" className={input} /></div>
                    <div><label className={label} htmlFor="si-pass">{d.accPassword}</label><PasswordInput id="si-pass" name="password" autoComplete="current-password" required className={input} showLabel={d.accShowPassword} hideLabel={d.accHidePassword} /></div>
                    <Msg state={inState} d={d} />
                    <button className={primary} disabled={inPending}>{d.accSignIn}</button>
                    <p><button type="button" onClick={() => setTab("forgot")} className="text-sm text-cyan-700 hover:underline dark:text-[#00F6FF]">{d.accForgot}</button></p>
                </form>
            )}

            {tab === "up" && (
                <form action={upAction} className="space-y-4">
                    <input type="hidden" name="locale" value={locale} />
                    {/* Hidden trap field for bots */}
                    <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><input name="website" tabIndex={-1} autoComplete="off" /></div>
                    <div><label className={label} htmlFor="su-name">{d.accName}</label><input id="su-name" name="name" required maxLength={120} autoComplete="name" className={input} /></div>
                    <div><label className={label} htmlFor="su-email">{d.accEmail}</label><input id="su-email" name="email" type="email" autoComplete="email" required dir="ltr" className={input} /></div>
                    <div><label className={label} htmlFor="su-pass">{d.accPassword}</label><PasswordInput id="su-pass" name="password" autoComplete="new-password" required minLength={8} maxLength={72} className={input} showLabel={d.accShowPassword} hideLabel={d.accHidePassword} /></div>
                    <Msg state={upState} d={d} />
                    <button className={primary} disabled={upPending}>{d.accSignUp}</button>
                </form>
            )}

            {tab === "forgot" && (
                <form action={fAction} className="space-y-4">
                    <input type="hidden" name="locale" value={locale} />
                    <div><label className={label} htmlFor="fp-email">{d.accEmail}</label><input id="fp-email" name="email" type="email" autoComplete="email" required dir="ltr" className={input} /></div>
                    <Msg state={fState} d={d} />
                    <button className={primary} disabled={fPending}>{d.accSendReset}</button>
                    <p><button type="button" onClick={() => setTab("in")} className="text-sm text-cyan-700 hover:underline dark:text-[#00F6FF]">{d.accSignIn}</button></p>
                </form>
            )}
        </div>
    );
}

export function ProfileForm({ d, name }: { d: Dict; name: string }) {
    const [state, action, pending] = useActionState(readerUpdateProfile, initial);
    return (
        <form action={action} className="space-y-4">
            <div><label className={label} htmlFor="pf-name">{d.accName}</label><input id="pf-name" name="name" defaultValue={name} required maxLength={120} className={input} /></div>
            <Msg state={state} d={d} />
            <button className={primary} disabled={pending}>{d.accSaveProfile}</button>
        </form>
    );
}

export function PasswordForm({ d, title }: { d: Dict; title?: string }) {
    const [state, action, pending] = useActionState(readerChangePassword, initial);
    return (
        <form action={action} className="space-y-4">
            {title && <h2 className="text-lg">{title}</h2>}
            <div><label className={label} htmlFor="np-pass">{d.accNewPassword}</label><PasswordInput id="np-pass" name="password" autoComplete="new-password" required minLength={8} maxLength={72} className={input} showLabel={d.accShowPassword} hideLabel={d.accHidePassword} /></div>
            <Msg state={state} d={d} />
            <button className={primary} disabled={pending}>{d.accChangePassword}</button>
        </form>
    );
}

/** Two-step delete so nobody removes their account by accident. */
export function DeleteAccount({ d, locale, action }: { d: Dict; locale: string; action: (f: FormData) => Promise<void> }) {
    const [sure, setSure] = useState(false);
    return (
        <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{d.accDeleteWarn}</p>
            {!sure ? (
                <button type="button" onClick={() => setSure(true)} className="rounded-lg border border-red-500/50 px-4 py-2 text-sm font-semibold text-red-700 dark:text-red-300">{d.accDelete}</button>
            ) : (
                <form action={action}><input type="hidden" name="locale" value={locale} />
                    <button className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white">{d.accDeleteConfirm}</button></form>
            )}
        </div>
    );
}
