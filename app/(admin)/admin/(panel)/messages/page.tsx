import { Badge, btnDanger, btnGhost, Card, PageTitle } from "@/components/admin/ui";
import { deleteMessage, markMessage } from "@/lib/actions/manage";
import { can, requireStaff } from "@/lib/auth";
import { redirect } from "next/navigation";

async function requireInbox() {
    const s = await requireStaff();
    if (!can(s, "manage_settings") && !can(s, "manage_newsletter")) redirect("/admin?denied=1");
    return s;
}
import { formatDate } from "@/lib/format";
import { createServerSupabase } from "@/lib/supabase/server";
import { getAdminLang, getT } from "@/lib/admin-t";

export default async function MessagesPage() {
    const t = await getT();
    const lang = await getAdminLang();
    await requireInbox();
    const supabase = await createServerSupabase();
    const { data } = await supabase.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(100);
    return (
        <>
            <PageTitle title={t("যোগাযোগ বার্তা")} hint={t("পাঠকদের পাঠানো বার্তা ও ভুল জানানোর অনুরোধ।")} />
            <div className="space-y-3">
                {(data ?? []).length === 0 && <Card><p className="py-6 text-center text-muted-foreground">{t("কোনো বার্তা নেই।")}</p></Card>}
                {(data ?? []).map((m) => (
                    <Card key={m.id}>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="flex flex-wrap items-center gap-2 font-semibold">{m.name} <span dir="ltr" className="font-normal text-muted-foreground">{m.email}</span>{!m.is_read && <Badge color="amber">{t("নতুন")}</Badge>}</p>
                                {m.subject && <p className="mt-1 font-medium">{m.subject}</p>}
                                <p className="mt-2 whitespace-pre-line text-sm leading-7">{m.message}</p>
                                <p className="mt-2 text-xs text-muted-foreground">{formatDate(m.created_at, lang, true)}</p>
                            </div>
                            <div className="flex gap-2">
                                <a href={`mailto:${m.email}`} className={btnGhost}>{t("উত্তর দিন")}</a>
                                <form action={markMessage.bind(null, m.id, !m.is_read)}><button className={btnGhost}>{m.is_read ? t("অপঠিত করুন") : t("পঠিত করুন")}</button></form>
                                <form action={deleteMessage.bind(null, m.id)}><button className={btnDanger}>{t("মুছুন")}</button></form>
                            </div>
                        </div>
                    </Card>
                ))}
            </div>
        </>
    );
}

export const instant = false;
