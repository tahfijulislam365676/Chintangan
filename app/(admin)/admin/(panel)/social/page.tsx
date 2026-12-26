import { btnDanger, btnPrimary, Card, Field, inputCls, Notice, PageTitle } from "@/components/admin/ui";
import { deleteSocial, saveSocial } from "@/lib/actions/social";
import { adminLanguages } from "@/lib/admin-data";
import { getT } from "@/lib/admin-t";
import { requirePerm } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";

type Link = { id: string; platform: string; name: string; url: string; icon_url: string | null; labels: Record<string, string>; sort_order: number; is_active: boolean; show_in_footer: boolean };
const PLATFORMS = ["facebook", "youtube", "instagram", "x", "linkedin", "tiktok", "telegram", "whatsapp", "pinterest", "custom"];

export default async function SocialPage({ searchParams }: { searchParams: Promise<{ error?: string; done?: string }> }) {
    const t = await getT();
    await requirePerm("manage_social");
    const sp = await searchParams;
    const supabase = await createServerSupabase();
    const [langs, { data }] = await Promise.all([adminLanguages(supabase), supabase.from("social_links").select("*").order("sort_order").order("created_at")]);
    const links = (data ?? []) as Link[];

    const form = (l?: Link) => (
        <form action={saveSocial} className="space-y-4">
            {l && <input type="hidden" name="id" value={l.id} />}
            <div className="grid gap-4 sm:grid-cols-4">
                <Field label={t("প্ল্যাটফর্ম")} hint={t("তালিকা থেকে বা নিজের ইংরেজি নাম (custom)")}>
                    <input name="platform" list="platforms" required defaultValue={l?.platform} dir="ltr" pattern="[a-zA-Z][a-zA-Z0-9_\-]{0,30}" className={inputCls} />
                </Field>
                <Field label={t("প্ল্যাটফর্মের নাম")}><input name="name" required maxLength={60} defaultValue={l?.name} className={inputCls} /></Field>
                <Field label={t("লিংক (https://…)")}><input name="url" required type="url" defaultValue={l?.url} dir="ltr" className={inputCls} /></Field>
                <Field label={t("আইকন ছবির লিংক (ঐচ্ছিক)")} hint={t("খালি থাকলে পরিচিত প্ল্যাটফর্মের নিজস্ব আইকন")}><input name="icon_url" type="url" defaultValue={l?.icon_url ?? ""} dir="ltr" className={inputCls} /></Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
                {langs.map((x) => (
                    <Field key={x.code} label={`${t("প্রদর্শন নাম")} — ${x.native_name}`}>
                        <input name={`label_${x.code}`} defaultValue={l?.labels?.[x.code] ?? ""} dir={x.dir} maxLength={60} className={inputCls} />
                    </Field>
                ))}
            </div>
            <div className="flex flex-wrap items-end gap-5 text-sm">
                <Field label={t("ক্রম")}><input name="sort_order" type="number" min={0} max={999} defaultValue={l?.sort_order ?? 50} className={`${inputCls} w-24`} /></Field>
                <label className="flex items-center gap-2 pb-2"><input type="checkbox" name="is_active" defaultChecked={l?.is_active ?? true} />{t("সক্রিয়")}</label>
                <label className="flex items-center gap-2 pb-2"><input type="checkbox" name="show_in_footer" defaultChecked={l?.show_in_footer ?? true} />{t("ফুটারে দেখান")}</label>
                <button className={btnPrimary}>{t("সংরক্ষণ")}</button>
            </div>
        </form>
    );

    return (
        <>
            <PageTitle title={t("সোশ্যাল লিংক")} hint={t("ফুটারের সোশ্যাল আইকন এখান থেকে নিয়ন্ত্রণ হয়। শুধু https:// বা http:// লিংক গ্রহণযোগ্য।")} />
            {sp.done && <Notice kind="ok">{t("সংরক্ষণ হয়েছে।")}</Notice>}
            {sp.error && <Notice kind="error">{t("সংরক্ষণ করা যায়নি। প্ল্যাটফর্ম, নাম ও সঠিক লিংক দিন।")}</Notice>}
            <datalist id="platforms">{PLATFORMS.map((p) => <option key={p} value={p} />)}</datalist>
            <Card className="mb-6"><h2 className="mb-4 text-lg">{t("নতুন লিংক")}</h2>{form()}</Card>
            <div className="space-y-4">
                {links.length === 0 && <Card><p className="py-6 text-center text-muted-foreground">{t("কোনো লিংক নেই। ফুটারে পুরোনো ডিফল্ট আইকন দেখানো হবে।")}</p></Card>}
                {links.map((l) => (
                    <Card key={l.id}>
                        <details>
                            <summary className="cursor-pointer text-lg font-semibold">{l.name} <span className="text-sm font-normal text-muted-foreground" dir="ltr">{l.url}</span>{!l.is_active && <span className="ms-3 text-sm text-amber-600">({t("বন্ধ")})</span>}</summary>
                            <div className="mt-4 space-y-4">{form(l)}<form action={deleteSocial.bind(null, l.id)}><button className={btnDanger}>{t("মুছুন")}</button></form></div>
                        </details>
                    </Card>
                ))}
            </div>
        </>
    );
}

export const instant = false;
