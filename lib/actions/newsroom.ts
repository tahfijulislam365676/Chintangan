"use server";

import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import { languageCodes } from "@/lib/admin-data";
import { logActivity } from "@/lib/admin-util";
import { requirePerm, requireStaff } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";

const str = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? "").trim().slice(0, max);
const uuid = z.string().uuid();

// ---- my public profile -------------------------------------------------------------------------

export async function saveMyProfile(formData: FormData): Promise<void> {
    const staff = await requireStaff();
    const avatar = str(formData, "avatar_url", 500);
    if (avatar && !/^(https:\/\/|\/)/.test(avatar)) redirect("/admin/profile?error=avatar");
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("profiles").update({
        full_name: str(formData, "full_name", 120) || null,
        public_title: str(formData, "public_title", 120) || null,
        bio: str(formData, "bio", 1200) || null,
        avatar_url: avatar || null,
        show_public: formData.get("show_public") === "on",
    }).eq("id", staff.id).select("id");
    if (error || !data?.length) redirect("/admin/profile?error=save");
    await logActivity(supabase, staff, "profile.update", "profile", staff.id);
    updateTag("content");
    revalidatePath("/admin/profile");
    redirect("/admin/profile?done=1");
}

// ---- corrections ---------------------------------------------------------------------------------

export async function addCorrection(articleId: string, lang: string, formData: FormData): Promise<void> {
    const staff = await requirePerm("add_corrections");
    const back = (q: string): never => redirect(`/admin/news/${articleId}?lang=${lang}&${q}`);
    const note = str(formData, "note", 2000);
    const kind = str(formData, "kind", 20);
    const supabase = await createServerSupabase();
    if (!uuid.safeParse(articleId).success || !(await languageCodes(supabase)).includes(lang)) redirect("/admin/news");
    if (note.length < 3 || !["correction", "update", "clarification"].includes(kind)) return back("error=correction");
    const { error } = await supabase.from("article_corrections").insert({ article_id: articleId, lang, kind, note, created_by: staff.id });
    if (error) return back("error=correction");
    await logActivity(supabase, staff, "article.correction", "article", articleId, { lang, kind });
    updateTag("content");
    return back("done=corrected");
}

export async function deleteCorrection(id: number, articleId: string, lang: string): Promise<void> {
    const staff = await requirePerm("add_corrections");
    const supabase = await createServerSupabase();
    await supabase.from("article_corrections").delete().eq("id", id);
    await logActivity(supabase, staff, "article.correction.delete", "article", articleId);
    updateTag("content");
    redirect(`/admin/news/${articleId}?lang=${lang}&done=corrected`);
}

// ---- assignments ---------------------------------------------------------------------------------

export async function createAssignment(formData: FormData): Promise<void> {
    const staff = await requirePerm("assign_stories");
    const supabase = await createServerSupabase();
    const assignee = str(formData, "assignee_id", 40);
    const title = str(formData, "title", 200);
    const lang = str(formData, "lang", 12);
    const cat = str(formData, "category_id", 40);
    const due = str(formData, "due_at", 40);
    if (!uuid.safeParse(assignee).success || title.length < 3) redirect("/admin/assignments?error=invalid");
    const dueAt = due ? new Date(due) : null;
    const { data, error } = await supabase.from("assignments").insert({
        title, brief: str(formData, "brief", 3000) || null, assignee_id: assignee, assigned_by: staff.id,
        lang: lang && (await languageCodes(supabase)).includes(lang) ? lang : null,
        category_id: uuid.safeParse(cat).success ? cat : null,
        due_at: dueAt && !isNaN(+dueAt) ? dueAt.toISOString() : null,
    }).select("id");
    if (error || !data?.length) redirect("/admin/assignments?error=save");
    await logActivity(supabase, staff, "assignment.create", "assignment", data[0].id as string);
    revalidatePath("/admin/assignments");
    redirect("/admin/assignments?done=1");
}

const STATUSES = ["todo", "in_progress", "submitted", "done", "cancelled"];

export async function setAssignmentStatus(id: string, status: string): Promise<void> {
    const staff = await requireStaff();
    if (!uuid.safeParse(id).success || !STATUSES.includes(status)) redirect("/admin/assignments?error=invalid");
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("assignments").update({ status }).eq("id", id).select("id");
    if (error || !data?.length) redirect("/admin/assignments?error=denied");
    await logActivity(supabase, staff, "assignment.status", "assignment", id, { status });
    revalidatePath("/admin/assignments");
    redirect("/admin/assignments?done=1");
}

export async function deleteAssignment(id: string): Promise<void> {
    const staff = await requireStaff();
    if (!uuid.safeParse(id).success) redirect("/admin/assignments");
    const supabase = await createServerSupabase();
    const { data } = await supabase.from("assignments").delete().eq("id", id).select("id");
    if (!data?.length) redirect("/admin/assignments?error=denied");
    await logActivity(supabase, staff, "assignment.delete", "assignment", id);
    revalidatePath("/admin/assignments");
    redirect("/admin/assignments?done=1");
}
