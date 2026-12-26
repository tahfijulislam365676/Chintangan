import { Card, PageTitle } from "@/components/admin/ui";
import { requirePerm } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { createServerSupabase } from "@/lib/supabase/server";
import { getAdminLang, getT } from "@/lib/admin-t";

export default async function ActivityPage() {
    const t = await getT();
    const lang = await getAdminLang();
    await requirePerm("view_activity");
    const supabase = await createServerSupabase();
    const { data } = await supabase
        .from("activity_logs")
        .select("id,action,entity,entity_id,detail,created_at,actor:profiles!actor_id(full_name,email)")
        .order("created_at", { ascending: false })
        .limit(150);
    const rows = (data ?? []) as unknown as { id: number; action: string; entity: string | null; entity_id: string | null; created_at: string; actor: { full_name: string | null; email: string | null } | null }[];
    return (
        <>
            <PageTitle title={t("অ্যাক্টিভিটি লগ")} hint={t("কে কখন কী করেছে, সর্বশেষ ১৫০টি।")} />
            <Card className="!p-0 overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                    <thead><tr className="border-b border-border text-start"><th className="p-3 text-start">{t("সময়")}</th><th className="p-3 text-start">{t("কে")}</th><th className="p-3 text-start">{t("কাজ")}</th><th className="p-3 text-start">{t("বিষয়")}</th></tr></thead>
                    <tbody>
                        {rows.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">{t("এখনো কিছু নেই।")}</td></tr>}
                        {rows.map((r) => (
                            <tr key={r.id} className="border-b border-border/60">
                                <td className="p-3 whitespace-nowrap">{formatDate(r.created_at, lang, true)}</td>
                                <td className="p-3">{r.actor?.full_name || r.actor?.email || "—"}</td>
                                <td className="p-3" dir="ltr">{r.action}</td>
                                <td className="p-3 text-muted-foreground" dir="ltr">{r.entity}{r.entity_id ? ` · ${r.entity_id.slice(0, 8)}` : ""}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Card>
        </>
    );
}

export const instant = false;
