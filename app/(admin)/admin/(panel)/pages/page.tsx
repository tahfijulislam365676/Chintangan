import Link from "next/link";

import { Badge, btnPrimary, Card, PageTitle } from "@/components/admin/ui";
import { bestName } from "@/lib/admin-data";
import { requirePerm } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";
import { getT } from "@/lib/admin-t";

export default async function PagesList() {
    const t = await getT();
    await requirePerm("manage_pages");
    const supabase = await createServerSupabase();
    const { data } = await supabase.from("pages").select("slug,kind,is_published,page_translations(lang,title,body)").order("kind").order("sort_order");
    return (
        <>
            <PageTitle title={t("পেজ ও নীতিমালা")} hint={t("আমাদের সম্পর্কে, যোগাযোগ, গোপনীয়তা নীতি ইত্যাদি। আইনি লেখা প্রকাশের আগে আইনজীবীকে দিয়ে দেখিয়ে নিন।")} action={<Link href="/admin/pages/new" className={btnPrimary}>{t("+ নতুন পেজ")}</Link>} />
            <div className="space-y-3">
                {(data ?? []).map((p) => {
                    const trs = p.page_translations as { lang: string; title: string; body: string }[];
                    return (
                        <Card key={p.slug} className="!p-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <Link href={`/admin/pages/${p.slug}`} className="text-lg font-semibold hover:text-cyan-700 dark:hover:text-[#00F6FF]">{bestName(trs, "title") || p.slug}</Link>
                                    <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                                        <span dir="ltr">/{p.slug}</span>
                                        <Badge color={p.kind === "policy" ? "blue" : "gray"}>{p.kind === "policy" ? t("নীতিমালা") : t("প্রতিষ্ঠান")}</Badge>
                                        {!p.is_published && <Badge color="red">{t("অপ্রকাশিত")}</Badge>}
                                        <span>{t("লেখা আছে")}: {trs.filter((x) => x.body?.trim()).map((x) => x.lang.toUpperCase()).join(", ") || t("নেই")}</span>
                                    </p>
                                </div>
                                <Link href={`/admin/pages/${p.slug}`} className="water-hover rounded-xl border border-border px-4 py-2 text-sm font-semibold">{t("সম্পাদনা")}</Link>
                            </div>
                        </Card>
                    );
                })}
            </div>
        </>
    );
}

export const instant = false;
