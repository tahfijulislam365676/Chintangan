import { btnDanger, btnPrimary, Card, Field, inputCls, Notice, PageTitle } from "@/components/admin/ui";
import { deleteCategory, saveCategory } from "@/lib/actions/manage";
import { adminLanguages, type AdminLanguage } from "@/lib/admin-data";
import { getAdminLang, getT } from "@/lib/admin-t";
import type { TFn } from "@/lib/admin-i18n";
import { can, requireStaff } from "@/lib/auth";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

type Cat = { id: string; slug: string; parent_id: string | null; sort_order: number; is_active: boolean; show_in_nav: boolean; category_translations: { lang: string; name: string; description: string | null }[] };
const nameOf = (c: Cat, uiLang: string) => c.category_translations.find((x) => x.lang === uiLang)?.name || c.category_translations.find((x) => x.lang === "bn")?.name || c.category_translations[0]?.name || c.slug;

function CategoryForm({ cat, t, cats, langs, uiLang }: { uiLang: string; cat?: Cat; t: TFn; cats: Cat[]; langs: AdminLanguage[] }) {
    const tr = (l: string) => cat?.category_translations.find((x) => x.lang === l);
    return (
        <form action={saveCategory} className="space-y-4">
            {cat && <input type="hidden" name="id" value={cat.id} />}
            <div className="grid gap-4 sm:grid-cols-4">
                <Field label={t("ঠিকানা (slug)")} hint={cat ? t("তৈরির পর বদলানো যায় না।") : t("ইংরেজি ছোট হাতের অক্ষর, সংখ্যা ও - (যেমন: health)")}>
                    <input name="slug" defaultValue={cat?.slug} readOnly={!!cat} required pattern="[a-z0-9][a-z0-9\-]*" dir="ltr" className={inputCls} />
                </Field>
                <Field label={t("প্যারেন্ট ক্যাটাগরি")} hint={t("খালি = সবার উপরের ক্যাটাগরি")}>
                    <select name="parent_id" defaultValue={cat?.parent_id ?? ""} className={inputCls}>
                        <option value="">—</option>
                        {cats.filter((c) => c.id !== cat?.id).map((c) => <option key={c.id} value={c.id}>{nameOf(c, uiLang)}</option>)}
                    </select>
                </Field>
                <Field label={t("ক্রম (ছোট সংখ্যা আগে)")}><input name="sort_order" type="number" min={0} max={999} defaultValue={cat?.sort_order ?? 50} className={inputCls} /></Field>
                <div className="flex flex-col justify-end gap-2 pb-2 text-sm">
                    <label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked={cat?.is_active ?? true} />{t("সক্রিয় (সাইটে দেখা যাবে)")}</label>
                    <label className="flex items-center gap-2"><input type="checkbox" name="show_in_nav" defaultChecked={cat?.show_in_nav ?? true} />{t("মেনুতে দেখান")}</label>
                </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
                {langs.map((l) => (
                    <div key={l.code} className="space-y-2 rounded-xl border border-border p-3">
                        <p className="text-sm font-semibold">{l.native_name}</p>
                        <input name={`name_${l.code}`} defaultValue={tr(l.code)?.name} dir={l.dir} lang={l.code} maxLength={120} placeholder={t("নাম")} className={inputCls} />
                        <input name={`desc_${l.code}`} defaultValue={tr(l.code)?.description ?? ""} dir={l.dir} lang={l.code} maxLength={300} placeholder={t("সংক্ষিপ্ত বর্ণনা")} className={inputCls} />
                    </div>
                ))}
            </div>
            <button className={btnPrimary}>{cat ? t("সংরক্ষণ করুন") : t("ক্যাটাগরি যোগ করুন")}</button>
        </form>
    );
}

export default async function CategoriesPage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
    const t = await getT();
    const uiLang = await getAdminLang();
    const sp = await searchParams;
    const staff = await requireStaff();
    if (!can(staff, "manage_categories") && !can(staff, "delete_categories")) redirect("/admin?denied=1");
    const mayEdit = can(staff, "manage_categories");
    const mayDelete = can(staff, "delete_categories");
    const supabase = await createServerSupabase();
    const [{ data }, langs, { data: used }] = await Promise.all([
        supabase.from("categories").select("id,slug,parent_id,sort_order,is_active,show_in_nav,category_translations(lang,name,description)").order("sort_order"),
        adminLanguages(supabase),
        supabase.from("articles").select("category_id").not("category_id", "is", null).limit(50000),
    ]);
    const cats = (data ?? []) as Cat[];
    const count = new Map<string, number>();
    for (const r of used ?? []) count.set(r.category_id as string, (count.get(r.category_id as string) ?? 0) + 1);
    const kids = (id: string) => cats.filter((c) => c.parent_id === id).length;
    const err: Record<string, string> = {
        slug: t("ঠিকানা ঠিক নেই বা ব্যবহার করা যাবে না।"), name: t("অন্তত একটি ভাষায় নাম দিন।"), dup: t("এই ঠিকানা আগেই আছে।"), save: t("সংরক্ষণ করা যায়নি।"),
        loop: t("প্যারেন্ট নিজের নিচের ক্যাটাগরি হতে পারে না।"), inuse: t("এই ক্যাটাগরিতে নিউজ আছে। কোন ক্যাটাগরিতে সরাতে চান বেছে নিন।"), delete: t("ক্যাটাগরি মোছা যায়নি।"),
    };
    // Parents first, children right below them.
    const ordered: { c: Cat; depth: number }[] = [];
    const walk = (parent: string | null, depth: number) => cats.filter((c) => c.parent_id === parent).forEach((c) => { ordered.push({ c, depth }); if (depth < 4) walk(c.id, depth + 1); });
    walk(null, 0);
    for (const c of cats) if (!ordered.some((o) => o.c.id === c.id)) ordered.push({ c, depth: 0 });
    return (
        <>
            <PageTitle title={t("ক্যাটাগরি")} hint={t("এখানে বদলালে সাইটের মেনু ও ফুটারে সঙ্গে সঙ্গে বদলে যাবে। মুছতে না চাইলে 'সক্রিয়' বন্ধ করুন।")} />
            {sp.done && <Notice kind="ok">{t("সংরক্ষিত হয়েছে।")}</Notice>}
            {sp.error && <Notice kind="error">{err[sp.error] ?? err.save}</Notice>}
            {mayEdit && <Card className="mb-6"><h2 className="mb-4 text-lg">{t("নতুন ক্যাটাগরি")}</h2><CategoryForm uiLang={uiLang} t={t} cats={cats} langs={langs} /></Card>}
            <div className="space-y-4">
                {ordered.map(({ c, depth }) => {
                    const n = count.get(c.id) ?? 0;
                    return (
                        <div key={c.id} style={{ marginInlineStart: depth * 24 }}><Card>
                            <details>
                                <summary className="cursor-pointer text-lg font-semibold">
                                    {depth > 0 && "↳ "}{nameOf(c, uiLang)}
                                    <span className="ms-3 text-sm font-normal text-muted-foreground" dir="ltr">/{c.slug}</span>
                                    <span className="ms-3 text-sm font-normal text-muted-foreground">{t("নিউজ")}: {n}</span>
                                    {!c.is_active && <span className="ms-3 text-sm text-red-600">{t("নিষ্ক্রিয়")}</span>}
                                </summary>
                                {mayEdit && <div className="mt-4"><CategoryForm uiLang={uiLang} t={t} cat={c} cats={cats} langs={langs} /></div>}
                                {mayDelete && (
                                    <form action={deleteCategory.bind(null, c.id)} className="mt-4 space-y-2 border-t border-border pt-4">
                                        {n > 0 && (
                                            <>
                                                <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">{t("এই ক্যাটাগরিতে {n}টি নিউজ আছে। মোছার আগে সেগুলো অন্য ক্যাটাগরিতে সরাতে হবে।", { n })}</p>
                                                <Field label={t("নিউজগুলো যাবে")}>
                                                    <select name="move_to" required className={inputCls}>
                                                        <option value="">—</option>
                                                        {cats.filter((x) => x.id !== c.id).map((x) => <option key={x.id} value={x.id}>{nameOf(x, uiLang)}</option>)}
                                                    </select>
                                                </Field>
                                            </>
                                        )}
                                        {kids(c.id) > 0 && <p className="text-sm text-muted-foreground">{t("এর নিচের {n}টি উপ-ক্যাটাগরি থেকে যাবে (সরানো হলে নতুন ক্যাটাগরির নিচে, নইলে সবার উপরের স্তরে)।", { n: kids(c.id) })}</p>}
                                        <button className={btnDanger}>{t("ক্যাটাগরি মুছুন")}</button>
                                    </form>
                                )}
                            </details>
                        </Card></div>
                    );
                })}
            </div>
        </>
    );
}

export const instant = false;
