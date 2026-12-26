"use server";

import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";

import { requirePerm } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";

/** Removes every demo story, subscriber, message, campaign and picture in one go (real content is never touched). */
export async function removeDemoContent(): Promise<void> {
    await requirePerm("manage_settings");
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("remove_demo_content");
    if (error) redirect("/admin/system?demo=error");
    updateTag("content");
    revalidatePath("/admin", "layout");
    const d = (data ?? {}) as Record<string, number>;
    redirect(`/admin/system?demo=ok&a=${d.articles ?? 0}`);
}
