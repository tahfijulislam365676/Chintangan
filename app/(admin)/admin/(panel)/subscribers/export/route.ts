import { getStaff } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";

// Guard against spreadsheet formula injection in exported cells.
const cell = (v: unknown) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
};

export async function GET() {
    const staff = await getStaff();
    if (!staff || !staff.permissions.includes("manage_newsletter") && staff.role !== "super_admin") return new Response("Forbidden", { status: 403 });
    const supabase = await createServerSupabase();
    const { data } = await supabase.from("newsletter_subscribers").select("email,lang,status,created_at").order("created_at", { ascending: false }).limit(50000);
    const rows = ["email,language,status,subscribed_at", ...(data ?? []).map((r) => [r.email, r.lang, r.status, r.created_at].map(cell).join(","))];
    return new Response("\uFEFF" + rows.join("\r\n"), {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="subscribers.csv"', "Cache-Control": "no-store" },
    });
}
