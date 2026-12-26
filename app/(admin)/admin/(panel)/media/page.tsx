import Link from "next/link";

import CopyButton from "@/components/admin/copy-button";
import MediaUploader from "@/components/admin/media-uploader";
import { btnDanger, btnGhost, Card, Notice, PageTitle } from "@/components/admin/ui";
import { deleteMediaBulk, deleteMediaForce, deleteMediaOne } from "@/lib/actions/media";
import { getAdminLang, getT } from "@/lib/admin-t";
import { can, requireStaff } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { mediaUsage } from "@/lib/media-usage";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { hasServiceKey } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function MediaPage({ searchParams }: { searchParams: Promise<{ deleted?: string; failed?: string; blocked?: string; none?: string }> }) {
    const sp = await searchParams;
    const t = await getT();
    const lang = await getAdminLang();
    const staff = await requireStaff();
    const supabase = await createServerSupabase();
    const { data } = await supabase.from("media").select("id,url,size_bytes,created_at,uploaded_by").order("created_at", { ascending: false }).limit(96);
    const all = can(staff, "manage_media");
    const mayDelete = (m: { uploaded_by: string | null }) => all || m.uploaded_by === staff.id;

    // Pictures the last delete refused: show exactly where each is still used.
    const blockedIds = (sp.blocked ?? "").split(",").filter((x) => /^[0-9a-f-]{36}$/i.test(x));
    const blocked = new Map<string, Awaited<ReturnType<typeof mediaUsage>>>();
    if (blockedIds.length) {
        const sb = hasServiceKey() ? createAdminSupabase() : supabase;
        for (const m of (data ?? []).filter((x) => blockedIds.includes(x.id))) blocked.set(m.id, await mediaUsage(sb, m.url));
    }
    const items = data ?? [];
    return (
        <>
            <PageTitle title={t("মিডিয়া লাইব্রেরি")} hint={t("JPG, PNG, WebP, GIF বা AVIF, প্রতিটি সর্বোচ্চ ৮ MB। নিউজ, পেজ বা সেটিংসে ব্যবহৃত ছবি মোছা যায় না; কোথায় ব্যবহৃত তা এখানে দেখানো হয়।")} action={<MediaUploader />} />
            {sp.deleted !== undefined && (
                <Notice kind={Number(sp.failed) > 0 || blockedIds.length ? "error" : "ok"}>
                    {t("{n}টি ছবি মোছা হয়েছে।", { n: Number(sp.deleted) || 0 })}
                    {blockedIds.length > 0 && <> {t("{n}টি ছবি এখনো ব্যবহৃত হচ্ছে, তাই মোছা হয়নি (নিচে কোথায় দেখুন)।", { n: blockedIds.length })}</>}
                    {Number(sp.failed) > 0 && <> {t("{n}টি মোছা যায়নি (অনুমতি নেই বা স্টোরেজে সমস্যা)।", { n: Number(sp.failed) })}</>}
                    {sp.none && <> {t("কোনো ছবি বাছা হয়নি।")}</>}
                </Notice>
            )}
            {items.length === 0 ? (
                <Card><p className="py-8 text-center text-muted-foreground">{t("এখনো কোনো ছবি আপলোড হয়নি।")}</p></Card>
            ) : (
                <form action={deleteMediaBulk}>
                    <div className="mb-3 flex flex-wrap items-center gap-3">
                        <button className={btnDanger} formNoValidate>{t("বাছাই করা ছবিগুলো মুছুন")}</button>
                        <span className="text-xs text-muted-foreground">{t("ছবির কোণের বাক্সে টিক দিয়ে একসাথে অনেক ছবি মোছা যায়।")}</span>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {items.map((m) => {
                            const uses = blocked.get(m.id);
                            return (
                                <Card key={m.id} className={`!p-3 ${uses ? "ring-2 ring-amber-400" : ""}`}>
                                    <div className="relative">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={m.url} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-xl object-cover" />
                                        {mayDelete(m) && (
                                            <input type="checkbox" name="ids" value={m.id} aria-label={t("বাছাই করুন")} className="absolute start-2 top-2 h-5 w-5 accent-cyan-600" />
                                        )}
                                    </div>
                                    <p className="mt-2 text-xs text-muted-foreground">{formatDate(m.created_at, lang)} · {Math.round((m.size_bytes ?? 0) / 1024)} KB</p>
                                    {uses && (
                                        <ul className="mt-2 space-y-1 text-xs text-amber-800 dark:text-amber-300">
                                            {uses.map((u, i) => (
                                                <li key={i}>{u.href ? <Link href={u.href} className="underline">{t(u.label.split(":")[0])}{u.label.includes(":") ? ":" + u.label.split(":").slice(1).join(":") : ""}</Link> : t(u.label)}</li>
                                            ))}
                                        </ul>
                                    )}
                                    {uses && mayDelete(m) && !uses.some((u) => u.kind === "setting") && (
                                        <div className="mt-2 rounded-lg border border-red-300/60 p-2 text-xs">
                                            <label className="flex items-start gap-2"><input type="checkbox" name={`confirm_${m.id}`} className="mt-0.5" />{t("বুঝেছি: কভার/লেখা থেকে ছবিটি সরে যাবে, তারপর মুছবে।")}</label>
                                            <button type="submit" formAction={deleteMediaForce.bind(null, m.id)} className={`${btnDanger} mt-2 !px-3 !py-1.5 !text-xs`}>{t("ব্যবহার সরিয়ে মুছুন")}</button>
                                        </div>
                                    )}
                                    <div className="mt-2 flex flex-wrap gap-2">
                                        <CopyButton text={m.url} />
                                        {mayDelete(m) && (
                                            <button type="submit" formAction={deleteMediaOne.bind(null, m.id)} formNoValidate className={`${btnGhost} !px-3 !py-1.5 !text-xs`}>{t("মুছুন")}</button>
                                        )}
                                    </div>
                                </Card>
                            );
                        })}
                    </div>
                </form>
            )}
        </>
    );
}

export const instant = false;
