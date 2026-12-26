import Link from "next/link";

import { btnPrimary, Card, Notice, PageTitle } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { formatNumber } from "@/lib/format";
import { createServerSupabase } from "@/lib/supabase/server";
import { getAdminLang, getT } from "@/lib/admin-t";

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
    const t = await getT();
    const uiLang = await getAdminLang();
    const sp = await searchParams;
    const staff = await requireStaff();
    const manager = staff.scopeAll;
    const supabase = await createServerSupabase();

    const count = async (table: string, f?: (q: ReturnType<typeof base>) => ReturnType<typeof base>) => {
        const q = f ? f(base(table)) : base(table);
        const { count: c } = await q;
        return c ?? 0;
    };
    function base(table: string) {
        return supabase.from(table).select("id", { count: "exact", head: true });
    }

    const [published, drafts, pending, scheduled, mine, categories, subs, unread] = await Promise.all([
        count("articles", (q) => q.eq("status", "published")),
        count("articles", (q) => q.eq("status", "draft")),
        count("articles", (q) => q.in("status", ["submitted", "under_review"])),
        count("articles", (q) => q.eq("status", "scheduled")),
        count("articles", (q) => q.eq("author_id", staff.id).neq("status", "trashed")),
        manager ? count("categories", (q) => q.eq("is_active", true)) : Promise.resolve(0),
        manager ? count("newsletter_subscribers", (q) => q.eq("status", "pending")) : Promise.resolve(0),
        manager ? count("contact_messages", (q) => q.eq("is_read", false)) : Promise.resolve(0),
    ]);

    const stats = [
        { label: t("প্রকাশিত"), value: published, href: "/admin/news?status=published" },
        { label: t("ড্রাফট"), value: drafts, href: "/admin/news?status=draft" },
        { label: t("রিভিউয়ের অপেক্ষায়"), value: pending, href: "/admin/news?status=review" },
        { label: t("নির্ধারিত"), value: scheduled, href: "/admin/news?status=scheduled" },
        { label: t("আমার লেখা"), value: mine, href: "/admin/news" },
        ...(manager
            ? [
                  { label: t("সক্রিয় ক্যাটাগরি"), value: categories, href: "/admin/categories" },
                  { label: t("নিউজলেটার সাবস্ক্রাইবার"), value: subs, href: "/admin/subscribers" },
                  { label: t("অপঠিত বার্তা"), value: unread, href: "/admin/messages" },
              ]
            : []),
    ];

    return (
        <>
            <PageTitle
                title={t("স্বাগতম, {name}", { name: staff.fullName || t("বন্ধু") })}
                hint={t("এখানে শুধু ডেটাবেজের আসল সংখ্যা দেখানো হয়।")}
                action={<Link href="/admin/news/new" className={btnPrimary}>{t("+ দ্রুত নিউজ দিন")}</Link>}
            />
            {sp.denied && <Notice kind="error">{t("এই পেজে প্রবেশের অনুমতি আপনার নেই।")}</Notice>}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {stats.map((s) => (
                    <Link key={s.label} href={s.href}>
                        <Card className="water-hover h-full">
                            <p className="text-3xl font-bold text-[#060638] dark:text-[#00F6FF]">{formatNumber(s.value, uiLang)}</p>
                            <p className="mt-1 text-sm text-muted-foreground">{s.label}</p>
                        </Card>
                    </Link>
                ))}
            </div>
        </>
    );
}

export const instant = false;
