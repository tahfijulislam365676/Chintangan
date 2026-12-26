"use client";

import { createContext, useContext, useMemo } from "react";

import { ADMIN_LANG_META, makeT, type AdminLang, type TFn } from "@/lib/admin-i18n";

const Ctx = createContext<AdminLang>("bn");

export function AdminI18nProvider({ lang, children }: { lang: AdminLang; children: React.ReactNode }) {
    return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export const useAdminLang = () => useContext(Ctx);
export function useT(): TFn {
    const lang = useContext(Ctx);
    return useMemo(() => makeT(lang), [lang]);
}
export const useAdminDir = () => ADMIN_LANG_META[useContext(Ctx)].dir;
