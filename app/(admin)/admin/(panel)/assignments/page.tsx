import { Badge, btnDanger, btnGhost, btnPrimary, Card, Field, inputCls, Notice, PageTitle } from "@/components/admin/ui";
import { createAssignment, deleteAssignment, setAssignmentStatus } from "@/lib/actions/newsroom";
import { adminCategories, adminLanguages } from "@/lib/admin-data";
import { getAdminLang, getT } from "@/lib/admin-t";
import { can, requireStaff } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { createServerSupabase } from "@/lib/supabase/server";

const ST: Record<string, [string, "gray" | "amber" | "blue" | "green" | "red"]> = {
    todo: ["করার বাকি", "gray"], in_progress: ["চলছে", "amber"], submitted: ["জমা দেওয়া হয়েছে", "blue"], done: ["সম্পন্ন", "green"], cancelled: ["বাতিল", "red"],
};
const ERR: Record<string, string> = { invalid: "তথ্য ঠিক নয়।", save: "সংরক্ষণ করা যায়নি।", denied: "এই কাজের অনুমতি আপনার নেই।" };

export default async function AssignmentsPage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string; show?: string }> }) {
    const t = await getT();
    const uiLang = await getAdminLang();
    const staff = await requireStaff();
    const sp = await searchParams;
    const mayAssign = can(staff, "assign_stories");
    const supabase = await createServerSupabase();
    const [{ data: rows }, langs, cats, people] = await Promise.all([
        supabase.from("assignments").select("id,title,brief,assignee_id,assigned_by,lang,category_id,due_at,status,created_at").order("created_at", { ascending: false }).limit(200),
        adminLanguages(supabase),
        adminCategories(supabase),
        mayAssign ? supabase.rpc("assignable_staff") : Promise.resolve({ data: [] as { id: string; full_name: string; role_label: string }[] }),
    ]);
    const staffList = (people.data ?? []) as { id: string; full_name: string; role_label: string }[];
    const name = new Map(staffList.map((p) => [p.id, p.full_name]));
    name.set(staff.id, staff.fullName || "—");
    const catName = new Map(cats.map((c) => [c.id, c.name]));
    const all = rows ?? [];
    const mine = all.filter((r) => r.assignee_id === staff.id);
    const others = mayAssign && sp.show !== "mine" ? all.filter((r) => r.assignee_id !== staff.id) : [];

    const card = (r: (typeof all)[number]) => {
        const isMine = r.assignee_id === staff.id;
        const mayClose = mayAssign || r.assigned_by === staff.id;
        return (
            <Card key={r.id} className="!p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-semibold">{r.title} <Badge color={ST[r.status][1]}>{t(ST[r.status][0])}</Badge></p>
                        {r.brief && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{r.brief}</p>}
                        <p className="mt-2 text-xs text-muted-foreground">
                            {t("দায়িত্বে")}: {isMine ? t("আমি") : name.get(r.assignee_id) ?? "—"}
                            {r.lang ? ` · ${r.lang.toUpperCase()}` : ""}{r.category_id && catName.get(r.category_id) ? ` · ${catName.get(r.category_id)}` : ""}
                            {r.due_at ? ` · ${t("শেষ সময়")}: ${formatDate(r.due_at, uiLang)}` : ""}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {isMine && r.status === "todo" && <form action={setAssignmentStatus.bind(null, r.id, "in_progress")}><button className={btnGhost}>{t("শুরু করলাম")}</button></form>}
                        {isMine && ["todo", "in_progress"].includes(r.status) && <form action={setAssignmentStatus.bind(null, r.id, "submitted")}><button className={btnPrimary}>{t("জমা দিলাম")}</button></form>}
                        {mayClose && !["done", "cancelled"].includes(r.status) && <form action={setAssignmentStatus.bind(null, r.id, "done")}><button className={btnGhost}>{t("সম্পন্ন করুন")}</button></form>}
                        {mayClose && !["done", "cancelled"].includes(r.status) && <form action={setAssignmentStatus.bind(null, r.id, "cancelled")}><button className={btnGhost}>{t("বাতিল")}</button></form>}
                        {mayClose && <form action={deleteAssignment.bind(null, r.id)}><button className={btnDanger}>{t("মুছুন")}</button></form>}
                    </div>
                </div>
            </Card>
        );
    };

    return (
        <>
            <PageTitle title={t("কাজ বণ্টন")} hint={t("সম্পাদকরা প্রতিবেদক/লেখক/অনুবাদককে কাজ দেন; যাঁকে দেওয়া হয় তিনি নিজের কাজের অবস্থা (শুরু/জমা) জানান। সব অনলাইনেই হয়।")} />
            {sp.done && <Notice kind="ok">{t("সম্পন্ন।")}</Notice>}
            {sp.error && <Notice kind="error">{t(ERR[sp.error] ?? ERR.save)}</Notice>}
            {mayAssign && (
                <Card className="mb-6">
                    <h2 className="mb-4 text-lg">{t("নতুন কাজ")}</h2>
                    <form action={createAssignment} className="grid gap-4 sm:grid-cols-4">
                        <div className="sm:col-span-2"><Field label={t("কাজের শিরোনাম")}><input name="title" required minLength={3} maxLength={200} className={inputCls} /></Field></div>
                        <Field label={t("কাকে")}>
                            <select name="assignee_id" required defaultValue="" className={inputCls}>
                                <option value="" disabled>{t("বেছে নিন")}</option>
                                {staffList.map((p) => <option key={p.id} value={p.id}>{p.full_name} — {p.role_label}</option>)}
                            </select>
                        </Field>
                        <Field label={t("শেষ সময়")}><input name="due_at" type="datetime-local" className={inputCls} /></Field>
                        <Field label={t("ভাষা")}><select name="lang" defaultValue="" className={inputCls}><option value="">{t("যেকোনো")}</option>{langs.map((l) => <option key={l.code} value={l.code}>{l.native_name}</option>)}</select></Field>
                        <Field label={t("ক্যাটাগরি")}><select name="category_id" defaultValue="" className={inputCls}><option value="">{t("যেকোনো")}</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
                        <div className="sm:col-span-4"><Field label={t("নির্দেশনা")}><textarea name="brief" rows={3} maxLength={3000} className={inputCls} /></Field></div>
                        <div className="sm:col-span-4"><button className={btnPrimary}>{t("কাজ দিন")}</button></div>
                    </form>
                </Card>
            )}
            <h2 className="mb-3 text-lg">{t("আমার কাজ")}</h2>
            <div className="mb-8 space-y-3">
                {mine.length === 0 && <Card><p className="py-4 text-center text-muted-foreground">{t("আপনাকে কোনো কাজ দেওয়া হয়নি।")}</p></Card>}
                {mine.map(card)}
            </div>
            {mayAssign && (
                <>
                    <h2 className="mb-3 text-lg">{t("অন্যদের কাজ")}</h2>
                    <div className="space-y-3">
                        {others.length === 0 && <Card><p className="py-4 text-center text-muted-foreground">{t("কোনো কাজ নেই।")}</p></Card>}
                        {others.map(card)}
                    </div>
                </>
            )}
        </>
    );
}

export const instant = false;
