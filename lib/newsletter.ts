import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { mailerReady, sendMail } from "@/lib/mailer";
import { siteUrl } from "@/lib/supabase/env";

/** Newsletter engine. It takes any Supabase client: the admin's own (row level security applies) or the service client (cron). */

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const DEFAULT_TEMPLATE = `<!doctype html><html><body style="margin:0;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#0b1020">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td style="background:#060638;color:#00F6FF;padding:18px 24px;font-size:22px;font-weight:bold">Chintangan</td></tr>
<tr><td style="padding:24px;font-size:16px;line-height:1.6">{{content}}</td></tr>
<tr><td style="padding:16px 24px;background:#f3f6fb;font-size:12px;color:#5b6477">
<a href="{{unsubscribe_url}}" style="color:#5b6477">Unsubscribe</a></td></tr>
</table></td></tr></table></body></html>`;

type Campaign = {
    id: string; lang: string; subject: string; preheader: string | null; body_html: string;
    template_id: string | null; category_id: string | null; article_ids: string[]; status: string;
};

type ArticleRow = { article_id: string; slug: string; title: string; summary: string | null };

export function unsubscribeUrl(token: string, lang: string) {
    return `${siteUrl}/${lang}/newsletter/unsubscribe?t=${token}`;
}
export function confirmUrl(token: string) {
    return `${siteUrl}/api/newsletter/confirm?t=${token}`;
}

/** Published versions (in this campaign's language only) for the chosen articles. */
async function loadArticles(sb: SupabaseClient, lang: string, ids: string[]): Promise<ArticleRow[]> {
    if (!ids.length) return [];
    const { data } = await sb.from("article_translations").select("article_id,slug,title,summary")
        .eq("lang", lang).in("article_id", ids).in("status", ["published", "scheduled"]).lte("published_at", new Date().toISOString());
    const rows = (data ?? []) as ArticleRow[];
    return ids.map((i) => rows.find((r) => r.article_id === i)).filter(Boolean) as ArticleRow[];
}

/** The HTML of one email. The token is replaced per subscriber when sending; use "{{token}}" in previews. */
export async function renderCampaign(sb: SupabaseClient, c: Campaign, token: string): Promise<string> {
    const arts = await loadArticles(sb, c.lang, c.article_ids ?? []);
    const list = arts.map((a) =>
        `<div style="margin:0 0 18px"><a href="${siteUrl}/${c.lang}/${encodeURIComponent(a.slug)}" style="font-size:18px;font-weight:bold;color:#060638;text-decoration:none">${esc(a.title)}</a>` +
        (a.summary ? `<p style="margin:6px 0 0;color:#39425a">${esc(a.summary)}</p>` : "") + `</div>`).join("");
    const content = `${c.preheader ? `<div style="display:none;max-height:0;overflow:hidden">${esc(c.preheader)}</div>` : ""}${c.body_html}${list}`;
    let tpl = DEFAULT_TEMPLATE;
    if (c.template_id) {
        const { data } = await sb.from("newsletter_templates").select("html").eq("id", c.template_id).maybeSingle();
        if (data?.html) tpl = data.html as string;
    } else {
        const { data } = await sb.from("newsletter_templates").select("html").eq("is_default", true).limit(1).maybeSingle();
        if (data?.html) tpl = data.html as string;
    }
    return tpl.replaceAll("{{content}}", content).replaceAll("{{unsubscribe_url}}", unsubscribeUrl(token, c.lang));
}

/** Who gets a campaign: verified, active, same language; if the campaign has a category, people who chose no categories or chose that one. */
export async function queueCampaign(sb: SupabaseClient, c: Campaign): Promise<{ queued: number; error?: string }> {
    const { data: subs, error } = await sb.from("newsletter_subscribers").select("id,email")
        .eq("status", "active").eq("lang", c.lang).not("verified_at", "is", null).limit(50000);
    if (error) return { queued: 0, error: error.message };
    let ids = (subs ?? []) as { id: string; email: string }[];
    if (c.category_id && ids.length) {
        const { data: prefs } = await sb.from("newsletter_subscriber_categories").select("subscriber_id,category_id").limit(200000);
        const has = new Map<string, Set<string>>();
        for (const p of prefs ?? []) {
            const s = has.get(p.subscriber_id as string) ?? new Set<string>();
            s.add(p.category_id as string);
            has.set(p.subscriber_id as string, s);
        }
        ids = ids.filter((s) => !has.has(s.id) || has.get(s.id)!.has(c.category_id!));
    }
    for (let i = 0; i < ids.length; i += 500) {
        const chunk = ids.slice(i, i + 500).map((s) => ({ campaign_id: c.id, subscriber_id: s.id, email: s.email }));
        const { error: e2 } = await sb.from("newsletter_deliveries").upsert(chunk, { onConflict: "campaign_id,subscriber_id", ignoreDuplicates: true });
        if (e2) return { queued: i, error: e2.message };
    }
    const { error: e3 } = await sb.from("newsletter_campaigns").update({ status: "sending", started_at: new Date().toISOString() }).eq("id", c.id);
    if (e3) return { queued: ids.length, error: e3.message };
    return { queued: ids.length };
}

/** Sends up to `limit` queued emails of one campaign. Marks the campaign "sent" once nothing is queued. */
export async function sendChunk(sb: SupabaseClient, campaignId: string, limit = 40): Promise<{ sent: number; failed: number; left: number; error?: string }> {
    if (!mailerReady()) return { sent: 0, failed: 0, left: -1, error: "mailer-not-configured" };
    const { data: c } = await sb.from("newsletter_campaigns")
        .select("id,lang,subject,preheader,body_html,template_id,category_id,article_ids,status").eq("id", campaignId).maybeSingle();
    if (!c || c.status !== "sending") return { sent: 0, failed: 0, left: 0 };
    const { data: q } = await sb.from("newsletter_deliveries").select("subscriber_id,email,attempts")
        .eq("campaign_id", campaignId).eq("status", "queued").limit(limit);
    let sent = 0, failed = 0;
    const tplHtml = await renderCampaign(sb, c as Campaign, "{{token}}");
    for (const d of q ?? []) {
        const { data: sub } = await sb.from("newsletter_subscribers").select("confirm_token,status").eq("id", d.subscriber_id).maybeSingle();
        if (!sub || sub.status !== "active") {
            await sb.from("newsletter_deliveries").update({ status: "failed", error: "not-active" }).eq("campaign_id", campaignId).eq("subscriber_id", d.subscriber_id);
            failed++;
            continue;
        }
        const token = sub.confirm_token as string;
        const un = unsubscribeUrl(token, c.lang as string);
        const r = await sendMail({
            to: d.email as string, subject: c.subject as string, html: tplHtml.replaceAll("{{token}}", token),
            headers: { "List-Unsubscribe": `<${un}>, <${siteUrl}/api/newsletter/unsubscribe?t=${token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        });
        if (r.ok) {
            sent++;
            await sb.from("newsletter_deliveries").update({ status: "sent", sent_at: new Date().toISOString(), provider_id: r.id, attempts: (d.attempts as number) + 1, error: null })
                .eq("campaign_id", campaignId).eq("subscriber_id", d.subscriber_id);
        } else {
            failed++;
            await sb.from("newsletter_deliveries").update({ status: "failed", error: r.error, attempts: (d.attempts as number) + 1 })
                .eq("campaign_id", campaignId).eq("subscriber_id", d.subscriber_id);
        }
    }
    const { count } = await sb.from("newsletter_deliveries").select("subscriber_id", { count: "exact", head: true }).eq("campaign_id", campaignId).eq("status", "queued");
    if ((count ?? 0) === 0) await sb.from("newsletter_campaigns").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", campaignId);
    return { sent, failed, left: count ?? 0 };
}

/** Next run time (a Dhaka-time hour, UTC+6, no daylight saving). */
export function nextRun(freq: string, hour: number, weekday: number | null, everyHours: number | null, from = new Date()): Date {
    if (freq === "custom") return new Date(from.getTime() + (everyHours ?? 24) * 3600_000);
    const dhaka = new Date(from.getTime() + 6 * 3600_000);
    const t = new Date(Date.UTC(dhaka.getUTCFullYear(), dhaka.getUTCMonth(), dhaka.getUTCDate(), hour, 0, 0));
    if (freq === "weekly") {
        const diff = ((weekday ?? 0) - t.getUTCDay() + 7) % 7;
        t.setUTCDate(t.getUTCDate() + diff);
    }
    let out = new Date(t.getTime() - 6 * 3600_000);
    if (out <= from) out = new Date(out.getTime() + (freq === "weekly" ? 7 : 1) * 86400_000);
    return out;
}

/** Turns due automation schedules into campaigns from newly published stories (language-only). Returns how many campaigns were made. */
export async function runSchedules(sb: SupabaseClient, onlyId?: string, createdBy?: string | null): Promise<number> {
    let q = sb.from("newsletter_schedules").select("*").eq("is_active", true);
    q = onlyId ? q.eq("id", onlyId) : q.lte("next_run_at", new Date().toISOString());
    const { data: list } = await q;
    let made = 0;
    for (const s of list ?? []) {
        const since = (s.last_run_at as string | null) ?? new Date(Date.now() - 7 * 86400_000).toISOString();
        let aq = sb.from("article_translations").select("article_id,title,published_at,article:articles!inner(category_id)")
            .eq("lang", s.lang).in("status", ["published", "scheduled"]).gt("published_at", since).lte("published_at", new Date().toISOString())
            .order("published_at", { ascending: false }).limit(s.max_articles);
        if (s.category_id) aq = aq.eq("article.category_id", s.category_id);
        const { data: arts } = await aq;
        const next = nextRun(s.frequency, s.hour, s.weekday, s.every_hours);
        if (arts?.length) {
            const status = s.require_approval ? "pending_approval" : "scheduled";
            const { error } = await sb.from("newsletter_campaigns").insert({
                name: `${s.name} — ${new Date().toISOString().slice(0, 10)}`, lang: s.lang,
                subject: String(arts[0].title).slice(0, 200), body_html: "", category_id: s.category_id,
                article_ids: arts.map((a) => a.article_id), status, scheduled_at: new Date().toISOString(), auto_source: s.id, created_by: createdBy ?? s.created_by,
            });
            if (!error) made++;
        }
        await sb.from("newsletter_schedules").update({ last_run_at: new Date().toISOString(), next_run_at: next.toISOString() }).eq("id", s.id);
    }
    return made;
}

/** One pass of the whole engine (used by the cron route). */
export async function tick(sb: SupabaseClient) {
    const made = await runSchedules(sb);
    const { data: due } = await sb.from("newsletter_campaigns")
        .select("id,lang,subject,preheader,body_html,template_id,category_id,article_ids,status")
        .eq("status", "scheduled").lte("scheduled_at", new Date().toISOString()).limit(5);
    let started = 0;
    for (const c of due ?? []) { const r = await queueCampaign(sb, c as Campaign); if (!r.error) started++; }
    const { data: sending } = await sb.from("newsletter_campaigns").select("id").eq("status", "sending").limit(3);
    let sent = 0, failed = 0;
    for (const c of sending ?? []) { const r = await sendChunk(sb, c.id as string, 40); sent += r.sent; failed += r.failed; }
    return { automated: made, started, sent, failed };
}

export type { Campaign };
