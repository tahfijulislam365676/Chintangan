"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { languageCodes } from "@/lib/admin-data";
import { logActivity } from "@/lib/admin-util";
import { requirePerm } from "@/lib/auth";
import { mailerReady, sendMail } from "@/lib/mailer";
import { nextRun, queueCampaign, renderCampaign, runSchedules, sendChunk } from "@/lib/newsletter";
import { createServerSupabase } from "@/lib/supabase/server";

const str = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? "").trim().slice(0, max);
const uuid = z.string().uuid();
const BACK = "/admin/newsletter";
const go = (q: string, id?: string): never => redirect(`${id ? `${BACK}/${id}` : BACK}?${q}`);

const CAMPAIGN_COLS = "id,name,lang,subject,preheader,body_html,template_id,category_id,article_ids,status,scheduled_at";

async function loadCampaign(id: string) {
    const supabase = await createServerSupabase();
    const { data } = await supabase.from("newsletter_campaigns").select(CAMPAIGN_COLS).eq("id", id).maybeSingle();
    return { supabase, c: data };
}

/** Create a draft campaign (also used by "save" on an existing one). */
export async function saveCampaign(formData: FormData): Promise<void> {
    const staff = await requirePerm("manage_newsletter");
    const supabase = await createServerSupabase();
    const id = str(formData, "id", 40);
    const lang = str(formData, "lang", 12);
    const name = str(formData, "name", 120), subject = str(formData, "subject", 200);
    if (!name || !subject || !(await languageCodes(supabase)).includes(lang)) return go("error=invalid", uuid.safeParse(id).success ? id : undefined);
    const ids = formData.getAll("article_ids").map(String).filter((x) => uuid.safeParse(x).success).slice(0, 30);
    const cat = str(formData, "category_id", 40);
    const row = {
        name, lang, subject, preheader: str(formData, "preheader", 200) || null,
        body_html: String(formData.get("body_html") ?? "").slice(0, 200000),
        category_id: uuid.safeParse(cat).success ? cat : null,
        template_id: uuid.safeParse(str(formData, "template_id", 40)).success ? str(formData, "template_id", 40) : null,
        article_ids: ids,
    };
    if (uuid.safeParse(id).success) {
        const { c } = await loadCampaign(id);
        if (!c || !["draft", "pending_approval", "scheduled"].includes(c.status)) return go("error=locked", id);
        const { data, error } = await supabase.from("newsletter_campaigns").update({ ...row, status: "draft", scheduled_at: null }).eq("id", id).select("id");
        if (error || !data?.length) return go("error=save", id);
        await logActivity(supabase, staff, "newsletter.update", "campaign", id);
        revalidatePath(`${BACK}/${id}`);
        return go("done=1", id);
    }
    const { data, error } = await supabase.from("newsletter_campaigns").insert({ ...row, created_by: staff.id }).select("id").single();
    if (error || !data) return go("error=save");
    await logActivity(supabase, staff, "newsletter.create", "campaign", data.id);
    redirect(`${BACK}/${data.id}?done=1`);
}

async function setStatus(id: string, from: string[], to: string, extra: Record<string, unknown> = {}) {
    const staff = await requirePerm("manage_newsletter");
    if (!uuid.safeParse(id).success) return go("error=save");
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("newsletter_campaigns").update({ status: to, ...extra }).eq("id", id).in("status", from).select("id");
    if (error || !data?.length) return go("error=locked", id);
    await logActivity(supabase, staff, `newsletter.${to}`, "campaign", id);
    revalidatePath(BACK);
    return go("done=1", id);
}

export async function requestApproval(id: string): Promise<void> { await setStatus(id, ["draft"], "pending_approval"); }

/** Approve and queue for the next sending round (or at the chosen time). */
export async function approveCampaign(id: string, formData: FormData): Promise<void> {
    const at = str(formData, "scheduled_at", 40);
    const when = at ? new Date(at) : new Date();
    const staff = await requirePerm("manage_newsletter");
    await setStatus(id, ["draft", "pending_approval"], "scheduled", { scheduled_at: (isNaN(+when) ? new Date() : when).toISOString(), approved_by: staff.id });
}

export async function cancelCampaign(id: string): Promise<void> { await setStatus(id, ["draft", "pending_approval", "scheduled", "sending"], "cancelled"); }

export async function deleteCampaign(id: string): Promise<void> {
    const staff = await requirePerm("manage_newsletter");
    if (!uuid.safeParse(id).success) return;
    const supabase = await createServerSupabase();
    const { data } = await supabase.from("newsletter_campaigns").delete().eq("id", id).neq("status", "sending").select("id");
    if (!data?.length) return go("error=locked", id);
    await logActivity(supabase, staff, "newsletter.delete", "campaign", id);
    revalidatePath(BACK);
    return go("done=1");
}

/** "Send now": starts the queue and sends the first batch immediately; the cron job continues the rest. */
export async function sendNow(id: string): Promise<void> {
    const staff = await requirePerm("manage_newsletter");
    if (!mailerReady()) return go("error=mailer", id);
    const { supabase, c } = await loadCampaign(id);
    if (!c || !["draft", "pending_approval", "scheduled"].includes(c.status)) return go("error=locked", id);
    const q = await queueCampaign(supabase, c);
    if (q.error) return go("error=save", id);
    if (q.queued === 0) {
        await supabase.from("newsletter_campaigns").update({ status: "draft", started_at: null }).eq("id", id);
        return go("error=nobody", id);
    }
    await supabase.from("newsletter_campaigns").update({ approved_by: staff.id }).eq("id", id);
    await sendChunk(supabase, id, 40);
    await logActivity(supabase, staff, "newsletter.send", "campaign", id, { queued: q.queued });
    revalidatePath(BACK);
    return go("done=1", id);
}

/** Sends the next batch of an already running campaign (the cron job does this too). */
export async function continueSending(id: string): Promise<void> {
    await requirePerm("manage_newsletter");
    if (!mailerReady()) return go("error=mailer", id);
    const { supabase } = await loadCampaign(id);
    await sendChunk(supabase, id, 40);
    revalidatePath(`${BACK}/${id}`);
    return go("done=1", id);
}

/** Puts failed deliveries back in the queue and continues. */
export async function retryFailed(id: string): Promise<void> {
    await requirePerm("manage_newsletter");
    if (!mailerReady()) return go("error=mailer", id);
    const { supabase, c } = await loadCampaign(id);
    if (!c) return go("error=save");
    await supabase.from("newsletter_deliveries").update({ status: "queued", error: null }).eq("campaign_id", id).eq("status", "failed");
    await supabase.from("newsletter_campaigns").update({ status: "sending" }).eq("id", id);
    await sendChunk(supabase, id, 40);
    revalidatePath(`${BACK}/${id}`);
    return go("done=1", id);
}

/** A real test email to the address you type. */
export async function sendTest(id: string, formData: FormData): Promise<void> {
    await requirePerm("manage_newsletter");
    const to = str(formData, "to", 254).toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return go("error=invalid", id);
    if (!mailerReady()) return go("error=mailer", id);
    const { supabase, c } = await loadCampaign(id);
    if (!c) return go("error=save");
    const html = (await renderCampaign(supabase, c, "00000000-0000-0000-0000-000000000000")).replace("00000000-0000-0000-0000-000000000000", "test");
    const r = await sendMail({ to, subject: `[TEST] ${c.subject}`, html });
    return go(r.ok ? "test=ok" : "error=send", id);
}

// ---- schedules (automation from published news) -------------------------------------------------

export async function saveSchedule(formData: FormData): Promise<void> {
    const staff = await requirePerm("manage_newsletter");
    const supabase = await createServerSupabase();
    const id = str(formData, "id", 40);
    const lang = str(formData, "lang", 12);
    const freq = str(formData, "frequency", 10);
    if (!["daily", "weekly", "custom"].includes(freq) || !(await languageCodes(supabase)).includes(lang) || !str(formData, "name", 120)) return go("error=invalid");
    const num = (k: string, lo: number, hi: number, d: number) => Math.min(hi, Math.max(lo, parseInt(str(formData, k, 4), 10) || d));
    const hour = num("hour", 0, 23, 8), weekday = freq === "weekly" ? num("weekday", 0, 6, 0) : null, every = freq === "custom" ? num("every_hours", 1, 720, 24) : null;
    const cat = str(formData, "category_id", 40);
    const row = {
        name: str(formData, "name", 120), lang, frequency: freq, hour, weekday, every_hours: every,
        category_id: uuid.safeParse(cat).success ? cat : null, max_articles: num("max_articles", 1, 30, 8),
        require_approval: formData.get("require_approval") === "on", is_active: formData.get("is_active") === "on",
        next_run_at: nextRun(freq, hour, weekday, every).toISOString(),
    };
    const q = uuid.safeParse(id).success
        ? supabase.from("newsletter_schedules").update(row).eq("id", id).select("id")
        : supabase.from("newsletter_schedules").insert({ ...row, created_by: staff.id }).select("id");
    const { data, error } = await q;
    if (error || !data?.length) return go("error=save");
    await logActivity(supabase, staff, "newsletter.schedule", "schedule", data[0].id);
    revalidatePath(BACK);
    return go("done=1");
}

export async function deleteSchedule(id: string): Promise<void> {
    const staff = await requirePerm("manage_newsletter");
    if (!uuid.safeParse(id).success) return;
    const supabase = await createServerSupabase();
    await supabase.from("newsletter_schedules").delete().eq("id", id);
    await logActivity(supabase, staff, "newsletter.schedule.delete", "schedule", id);
    revalidatePath(BACK);
    return go("done=1");
}

/** Make a campaign from the schedule right now (from stories published since its last run). */
export async function runScheduleNow(id: string): Promise<void> {
    const staff = await requirePerm("manage_newsletter");
    if (!uuid.safeParse(id).success) return;
    const supabase = await createServerSupabase();
    const n = await runSchedules(supabase, id, staff.id);
    revalidatePath(BACK);
    return go(n ? "done=1" : "error=nonews");
}

// ---- templates ------------------------------------------------------------------------------------

export async function saveTemplate(formData: FormData): Promise<void> {
    const staff = await requirePerm("manage_newsletter");
    const supabase = await createServerSupabase();
    const id = str(formData, "id", 40), name = str(formData, "name", 80);
    const html = String(formData.get("html") ?? "").slice(0, 100000);
    if (!name || !html.includes("{{content}}") || !html.includes("{{unsubscribe_url}}")) return go("error=template");
    const makeDefault = formData.get("is_default") === "on";
    if (makeDefault) await supabase.from("newsletter_templates").update({ is_default: false }).eq("is_default", true);
    const q = uuid.safeParse(id).success
        ? supabase.from("newsletter_templates").update({ name, html, is_default: makeDefault }).eq("id", id).select("id")
        : supabase.from("newsletter_templates").insert({ name, html, is_default: makeDefault }).select("id");
    const { data, error } = await q;
    if (error || !data?.length) return go("error=save");
    await logActivity(supabase, staff, "newsletter.template", "template", data[0].id);
    revalidatePath(BACK);
    return go("done=1");
}

export async function deleteTemplate(id: string): Promise<void> {
    await requirePerm("manage_newsletter");
    if (!uuid.safeParse(id).success) return;
    const supabase = await createServerSupabase();
    await supabase.from("newsletter_templates").delete().eq("id", id).eq("is_default", false);
    revalidatePath(BACK);
    return go("done=1");
}
