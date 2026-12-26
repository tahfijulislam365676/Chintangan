import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { mailerReady } from "@/lib/mailer";
import { tick } from "@/lib/newsletter";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { hasServiceKey } from "@/lib/supabase/env";

/**
 * Called every few minutes by a Hostinger cron job (see START-BN.md):
 *   curl -s -H "Authorization: Bearer $CRON_SECRET" https://chintangan.com/api/cron/newsletter
 * Runs automation schedules, starts due campaigns and sends the next batch.
 */
async function run(req: NextRequest) {
    const secret = process.env.CRON_SECRET ?? "";
    const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const a = Buffer.from(got), b = Buffer.from(secret);
    if (secret.length < 16 || a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    if (!hasServiceKey()) return NextResponse.json({ error: "service-key-missing" }, { status: 503 });
    if (!mailerReady()) return NextResponse.json({ error: "mailer-not-configured" }, { status: 503 });
    return NextResponse.json(await tick(createAdminSupabase()));
}
export const GET = run;
export const POST = run;
