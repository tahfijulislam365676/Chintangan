import Link from "next/link";

import { Badge, btnDanger, btnGhost, Card, Notice, PageTitle } from "@/components/admin/ui";
import { deleteSubscriber, setSubscriberStatus } from "@/lib/actions/manage";
import { requirePerm } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { createServerSupabase } from "@/lib/supabase/server";
import { getAdminLang, getT } from "@/lib/admin-t";

const S = { pending: ["অপেক্ষমাণ", "amber"], active: ["সক্রিয়", "green"], unsubscribed: ["আনসাবস্ক্রাইব", "gray"] } as const;

export default async function SubscribersPage() {
    const t = await getT();
    const lang = await getAdminLang();
    await requirePerm("manage_newsletter");
    const supabase = await createServerSupabase();
    const { data, count } = await supabase.from("newsletter_subscribers").select("id,email,lang,status,created_at", { count: "exact" }).order("created_at", { ascending: false }).limit(200);
    return (
        <>
            <PageTitle title={t("নিউজলেটার সাবস্ক্রাইবার")} hint={`মোট ${count ?? 0} জন।`} action={<Link href="/admin/subscribers/export" className={btnGhost}>{t("CSV ডাউনলোড")}</Link>} />
            <Notice>{t("নিউজলেটার পাঠাতে ও রিপোর্ট দেখতে “নিউজলেটার” পেজে যান। শুধু ইমেইল নিশ্চিত করা (সক্রিয়) সাবস্ক্রাইবাররা ইমেইল পান।")}</Notice>
            <div className="space-y-2">
                {(data ?? []).length === 0 && <Card><p className="py-6 text-center text-muted-foreground">{t("এখনো কেউ সাবস্ক্রাইব করেননি।")}</p></Card>}
                {(data ?? []).map((s) => (
                    <Card key={s.id} className="!p-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="flex flex-wrap items-center gap-3">
                                <span dir="ltr" className="font-semibold">{s.email}</span>
                                <Badge color={S[s.status as keyof typeof S][1]}>{t(S[s.status as keyof typeof S][0])}</Badge>
                                <span className="text-sm text-muted-foreground">{String(s.lang).toUpperCase()} · {formatDate(s.created_at, lang)}</span>
                            </p>
                            <div className="flex gap-2">
                                {s.status !== "active" && <form action={setSubscriberStatus.bind(null, s.id, "active")}><button className={btnGhost}>{t("সক্রিয় করুন")}</button></form>}
                                {s.status !== "unsubscribed" && <form action={setSubscriberStatus.bind(null, s.id, "unsubscribed")}><button className={btnGhost}>{t("আনসাবস্ক্রাইব")}</button></form>}
                                <form action={deleteSubscriber.bind(null, s.id)}><button className={btnDanger}>{t("মুছুন")}</button></form>
                            </div>
                        </div>
                    </Card>
                ))}
            </div>
        </>
    );
}

export const instant = false;
