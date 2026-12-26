import { btnPrimary, Card, Field, inputCls, Notice, PageTitle } from "@/components/admin/ui";
import { saveMyProfile } from "@/lib/actions/newsroom";
import { getT } from "@/lib/admin-t";
import { requireStaff } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
    const t = await getT();
    const staff = await requireStaff();
    const sp = await searchParams;
    const supabase = await createServerSupabase();
    const { data: p } = await supabase.from("profiles").select("full_name,bio,avatar_url,public_title,show_public,handle").eq("id", staff.id).maybeSingle();
    return (
        <>
            <PageTitle title={t("আমার প্রোফাইল")} hint={t("এখানকার তথ্য আপনার লেখার নিচে বাইলাইনে এবং “আমাদের টিম” পেজে দেখা যায়, যদি আপনি “জনসমক্ষে দেখান” চালু করেন। ইমেইল কখনো দেখানো হয় না।")} />
            {sp.done && <Notice kind="ok">{t("সংরক্ষণ হয়েছে।")}</Notice>}
            {sp.error === "avatar" && <Notice kind="error">{t("ছবির লিংক https:// দিয়ে বা / দিয়ে শুরু হতে হবে।")}</Notice>}
            {sp.error === "save" && <Notice kind="error">{t("সংরক্ষণ করা যায়নি।")}</Notice>}
            <Card>
                <form action={saveMyProfile} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label={t("পূর্ণ নাম")}><input name="full_name" defaultValue={p?.full_name ?? ""} maxLength={120} className={inputCls} /></Field>
                        <Field label={t("পদবি (যেমন: সিনিয়র প্রতিবেদক)")} hint={t("খালি থাকলে ভূমিকার নাম দেখানো হবে")}><input name="public_title" defaultValue={p?.public_title ?? ""} maxLength={120} className={inputCls} /></Field>
                    </div>
                    <Field label={t("ছবির লিংক")} hint={t("মিডিয়া লাইব্রেরিতে ছবি আপলোড করে “লিংক কপি” করে এখানে বসান")}><input name="avatar_url" defaultValue={p?.avatar_url ?? ""} dir="ltr" className={inputCls} /></Field>
                    <Field label={t("পরিচিতি")}><textarea name="bio" rows={5} defaultValue={p?.bio ?? ""} maxLength={1200} className={inputCls} /></Field>
                    <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="show_public" defaultChecked={!!p?.show_public} />{t("জনসমক্ষে দেখান (আমাদের টিম পেজ ও লেখক পেজ)")}</label>
                    {p?.show_public && p?.handle && <p className="text-sm text-muted-foreground" dir="ltr">/bn/author/{p.handle}</p>}
                    <button className={btnPrimary}>{t("সংরক্ষণ")}</button>
                </form>
            </Card>
        </>
    );
}

export const instant = false;
