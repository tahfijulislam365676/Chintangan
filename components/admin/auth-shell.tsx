import { Suspense, type ReactNode } from "react";
import type { TFn } from "@/lib/admin-i18n";
import Image from "next/image";
import { cookies } from "next/headers";

import { AdminI18nProvider } from "@/components/admin/i18n";
import LangSwitcher from "@/components/admin/lang-switcher";
import LocaleShell from "@/components/providers/locale-shell";
import { ADMIN_LANG_COOKIE, ADMIN_LANG_META, isAdminLang, makeT } from "@/lib/admin-i18n";

type Render = (t: TFn) => ReactNode;

async function Inner({ title, subtitle, children }: { title: string; subtitle?: string; children: Render }) {
    const c = (await cookies()).get(ADMIN_LANG_COOKIE)?.value;
    const lang = isAdminLang(c) ? c : "bn";
    const t = makeT(lang);
    return (
        <AdminI18nProvider lang={lang}>
            <LocaleShell locale={lang} dir="ltr">
                <div className="flex min-h-screen items-center justify-center px-4 py-10">
                    <div dir={ADMIN_LANG_META[lang].dir} className="glossy-card auth-card w-full max-w-md rounded-3xl p-7 sm:p-9">
                        <div className="mb-6 flex flex-col items-center gap-3 text-center">
                            <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-cyan-400/30 bg-white/70 dark:bg-[#080d2c]/80">
                                <Image src="/images/chintangan-logo-192.png" alt="Chintangan" width={64} height={64} className="h-full w-full rounded-full object-contain p-1" />
                            </span>
                            <h1 className="text-2xl text-[#060638] dark:text-white">{t(title)}</h1>
                            {subtitle && <p className="text-sm text-muted-foreground">{t(subtitle)}</p>}
                        </div>
                        {children(t)}
                        <div className="mt-5 border-t border-border pt-4"><LangSwitcher /></div>
                    </div>
                </div>
            </LocaleShell>
        </AdminI18nProvider>
    );
}

/** The centred glass card used by the sign-in, first-time setup and password-reset pages. */
export default function AuthShell(props: { title: string; subtitle?: string; children: Render }) {
    return (
        <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}>
            <Inner {...props} />
        </Suspense>
    );
}
