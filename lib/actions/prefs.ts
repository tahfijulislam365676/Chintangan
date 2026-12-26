"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

import { ADMIN_LANG_COOKIE, isAdminLang } from "@/lib/admin-i18n";
import { getStaff } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";

/** Each person picks their own dashboard language. It is saved on their profile (and in a cookie for the login page). */
export async function setAdminLang(lang: string): Promise<void> {
    if (!isAdminLang(lang)) return;
    (await cookies()).set(ADMIN_LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    const staff = await getStaff();
    if (staff) {
        const supabase = await createServerSupabase();
        await supabase.from("profiles").update({ ui_lang: lang }).eq("id", staff.id);
    }
    revalidatePath("/admin", "layout");
}
