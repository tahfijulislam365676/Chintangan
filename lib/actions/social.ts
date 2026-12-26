"use server";

import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import { languageCodes } from "@/lib/admin-data";
import { logActivity } from "@/lib/admin-util";
import { requirePerm } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";

const str = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? "").trim().slice(0, max);

/** Add or edit a social link. Only http(s) addresses are accepted. */
export async function saveSocial(formData: FormData): Promise<void> {
    const staff = await requirePerm("manage_social");
    const id = str(formData, "id", 40);
    const platform = str(formData, "platform", 31).toLowerCase().replace(/[^a-z0-9_-]/g, "");
    const name = str(formData, "name", 60);
    const url = str(formData, "url", 500);
    const iconUrl = str(formData, "icon_url", 500);
    if (!/^[a-z][a-z0-9_-]{0,30}$/.test(platform) || !name || !/^https?:\/\/[^\s]+$/i.test(url)) redirect("/admin/social?error=invalid");
    if (iconUrl && !/^https?:\/\/[^\s]+$/i.test(iconUrl)) redirect("/admin/social?error=invalid");
    const supabase = await createServerSupabase();
    const labels: Record<string, string> = {};
    for (const l of await languageCodes(supabase)) {
        const v = str(formData, `label_${l}`, 60);
        if (v) labels[l] = v;
    }
    const row = {
        platform, name, url, icon_url: iconUrl || null, labels,
        sort_order: Math.min(Math.max(parseInt(str(formData, "sort_order", 4), 10) || 0, 0), 999),
        is_active: formData.get("is_active") === "on",
        show_in_footer: formData.get("show_in_footer") === "on",
    };
    const q = id && z.string().uuid().safeParse(id).success
        ? supabase.from("social_links").update(row).eq("id", id).select("id")
        : supabase.from("social_links").insert(row).select("id");
    const { data, error } = await q;
    if (error || !data?.length) redirect("/admin/social?error=save");
    await logActivity(supabase, staff, id ? "social.update" : "social.create", "social", platform);
    updateTag("content");
    revalidatePath("/admin/social");
    redirect("/admin/social?done=1");
}

export async function deleteSocial(id: string): Promise<void> {
    const staff = await requirePerm("manage_social");
    if (!z.string().uuid().safeParse(id).success) return;
    const supabase = await createServerSupabase();
    const { error } = await supabase.from("social_links").delete().eq("id", id);
    if (error) redirect("/admin/social?error=save");
    await logActivity(supabase, staff, "social.delete", "social", id);
    updateTag("content");
    revalidatePath("/admin/social");
    redirect("/admin/social?done=1");
}
