import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { cookies } from "next/headers";

import { ADMIN_LANG_COOKIE, isAdminLang, makeT, type AdminLang } from "@/lib/admin-i18n";
import { getStaff } from "@/lib/auth";

/** The dashboard language: the signed-in person's own choice, else the cookie (login page), else Bengali. */
export const getAdminLang = cache(async (): Promise<AdminLang> => {
    await io(); // admin pages are always rendered per request
    const staff = await getStaff();
    if (staff) return staff.uiLang;
    const c = (await cookies()).get(ADMIN_LANG_COOKIE)?.value;
    return isAdminLang(c) ? c : "bn";
});

export async function getT() {
    return makeT(await getAdminLang());
}
