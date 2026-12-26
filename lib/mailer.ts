import "server-only";

/**
 * Email sending through Resend (https://resend.com). Needs RESEND_API_KEY and NEWSLETTER_FROM
 * (for example: Chintangan <news@chintangan.com>, on a domain verified in Resend).
 * Nothing is sent, and nothing is faked, when these are missing: mailerReady() says false.
 * RESEND_API_URL can point to a test server.
 */
export function mailerReady(): boolean {
    return Boolean(process.env.RESEND_API_KEY && process.env.NEWSLETTER_FROM);
}

export type Mail = {
    to: string;
    subject: string;
    html: string;
    text?: string;
    headers?: Record<string, string>;
};

export type SendResult = { ok: true; id: string | null } | { ok: false; error: string };

export async function sendMail(mail: Mail): Promise<SendResult> {
    if (!mailerReady()) return { ok: false, error: "mailer-not-configured" };
    const url = (process.env.RESEND_API_URL || "https://api.resend.com").replace(/\/$/, "") + "/emails";
    try {
        const res = await fetch(url, {
            method: "POST",
            headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({
                from: process.env.NEWSLETTER_FROM,
                to: [mail.to],
                subject: mail.subject,
                html: mail.html,
                ...(mail.text ? { text: mail.text } : {}),
                ...(mail.headers ? { headers: mail.headers } : {}),
            }),
            cache: "no-store",
            signal: AbortSignal.timeout(15000),
        });
        const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
        if (!res.ok) return { ok: false, error: String(body.message ?? `http-${res.status}`).slice(0, 300) };
        return { ok: true, id: body.id ?? null };
    } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message.slice(0, 300) : "network" };
    }
}
