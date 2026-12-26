"use server";

import { createPublicClient } from "@/lib/supabase/public";
import { isLocale } from "@/lib/i18n";
import { mailerReady, sendMail } from "@/lib/mailer";
import { confirmUrl, esc } from "@/lib/newsletter";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { hasServiceKey } from "@/lib/supabase/env";

export type SubscribeResult = "ok" | "exists" | "invalid" | "error";

/**
 * Public newsletter signup (double opt-in). With the service key it stores the subscriber as "pending",
 * sends a confirmation email (Resend) and the person becomes active only after clicking the link.
 * Without the service key it falls back to the locked-down database function (stays pending, no email).
 */
export async function subscribeNewsletter(email: string, lang: string, categoryIds: string[] = []): Promise<SubscribeResult> {
    const mail = String(email ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail) || mail.length > 254) return "invalid";
    const lg = isLocale(lang) ? lang : "bn";
    if (!hasServiceKey()) {
        const sb = createPublicClient();
        if (!sb) return "error";
        const { data, error } = await sb.rpc("subscribe_newsletter", { p_email: mail, p_lang: lg });
        if (error) return "error";
        return data === "ok" || data === "exists" || data === "invalid" ? (data as SubscribeResult) : "error";
    }
    const sb = createAdminSupabase();
    const { data: cur } = await sb.from("newsletter_subscribers").select("id,status,confirm_token,confirm_sent_at").ilike("email", mail).maybeSingle();
    let token: string;
    if (cur) {
        if (cur.status === "active") return "exists";
        // pending or unsubscribed: (re)start confirmation, but not more often than once a minute
        if (cur.confirm_sent_at && Date.now() - new Date(cur.confirm_sent_at as string).getTime() < 60_000) return "ok";
        token = cur.confirm_token as string;
        await sb.from("newsletter_subscribers").update({ status: "pending", lang: lg, unsubscribed_at: null }).eq("id", cur.id);
    } else {
        const { data: ins, error } = await sb.from("newsletter_subscribers").insert({ email: mail, lang: lg, status: "pending", source: "website" }).select("id,confirm_token").single();
        if (error || !ins) return "error";
        token = ins.confirm_token as string;
        const ok = categoryIds.filter((c) => /^[0-9a-f-]{36}$/i.test(c)).slice(0, 50);
        if (ok.length) await sb.from("newsletter_subscriber_categories").insert(ok.map((category_id) => ({ subscriber_id: ins.id, category_id })));
    }
    if (mailerReady()) {
        const link = confirmUrl(token);
        const r = await sendMail({
            to: mail,
            subject: SUBJECT[lg] ?? SUBJECT.en,
            html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6"><p>${esc(BODY[lg] ?? BODY.en)}</p><p><a href="${link}" style="display:inline-block;background:#060638;color:#00F6FF;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">${esc(BTN[lg] ?? BTN.en)}</a></p><p style="font-size:12px;color:#667">${link}</p></div>`,
        });
        if (!r.ok) return "error";
        await sb.from("newsletter_subscribers").update({ confirm_sent_at: new Date().toISOString() }).ilike("email", mail);
    }
    return "ok";
}

const SUBJECT: Record<string, string> = { bn: "আপনার সাবস্ক্রিপশন নিশ্চিত করুন", en: "Confirm your subscription", ar: "أكّد اشتراكك", ur: "اپنی رکنیت کی تصدیق کریں" };
const BODY: Record<string, string> = { bn: "চিন্তাঙ্গনের নিউজলেটার পেতে নিচের বোতামে ক্লিক করে ইমেইল নিশ্চিত করুন। আপনি না চাইলে এই ইমেইল উপেক্ষা করুন।", en: "Click the button below to confirm your email and receive the Chintangan newsletter. If this wasn't you, ignore this email.", ar: "اضغط على الزر أدناه لتأكيد بريدك الإلكتروني. إذا لم تكن أنت، تجاهل هذه الرسالة.", ur: "نیچے دیے گئے بٹن پر کلک کر کے اپنا ای میل تصدیق کریں۔ اگر آپ نہیں تھے تو اسے نظر انداز کریں۔" };
const BTN: Record<string, string> = { bn: "ইমেইল নিশ্চিত করুন", en: "Confirm email", ar: "تأكيد البريد", ur: "ای میل کی تصدیق" };

/** Counts one view for a published article (called once per browser session). */
export async function recordView(articleId: string): Promise<void> {
    if (!/^[0-9a-f-]{36}$/i.test(articleId)) return;
    const sb = createPublicClient();
    if (!sb) return;
    await sb.rpc("increment_article_view", { p_article: articleId });
}
