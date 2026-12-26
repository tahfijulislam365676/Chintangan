"use client";

import { useActionState, useMemo, useState } from "react";

import { useT } from "@/components/admin/i18n";
import RichEditor from "@/components/admin/rich-editor";
import { btnPrimary, Field, inputCls } from "@/components/admin/ui";
import { savePage, type PageState } from "@/lib/actions/manage";

type T = { title: string; description: string; body: string };
const LANGS = [
    { code: "bn", label: "বাংলা", dir: "ltr" }, { code: "en", label: "English", dir: "ltr" },
    { code: "ar", label: "العربية", dir: "rtl" }, { code: "ur", label: "اردو", dir: "rtl" },
] as const;

export default function PageForm({ initial, isNew }: {
    initial: { slug: string; kind: "company" | "policy"; is_published: boolean; show_in_footer: boolean; sort_order: number; translations: Record<string, T> };
    isNew: boolean;
}) {
    const t = useT();
    const [state, action, pending] = useActionState<PageState, FormData>(savePage, {});
    const [lang, setLang] = useState<"bn" | "en" | "ar" | "ur">("bn");
    const [slug, setSlug] = useState(initial.slug);
    const [kind, setKind] = useState(initial.kind);
    const [published, setPublished] = useState(initial.is_published);
    const [footer, setFooter] = useState(initial.show_in_footer);
    const [order, setOrder] = useState(initial.sort_order);
    const [tr, setTr] = useState<Record<string, T>>(() => {
        const o: Record<string, T> = {};
        for (const l of LANGS) o[l.code] = initial.translations[l.code] ?? { title: "", description: "", body: "" };
        return o;
    });
    const cur = tr[lang];
    const dir = LANGS.find((l) => l.code === lang)!.dir;
    const set = (p: Partial<T>) => setTr((s) => ({ ...s, [lang]: { ...s[lang], ...p } }));
    const payload = useMemo(() => JSON.stringify({ slug, kind, is_published: published, show_in_footer: footer, sort_order: order, translations: tr }), [slug, kind, published, footer, order, tr]);

    return (
        <form action={action} className="space-y-5">
            <input type="hidden" name="payload" value={payload} />
            {state.error && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">{state.error}</p>}
            {state.ok && <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300">{t("সংরক্ষিত হয়েছে। সাইটে সঙ্গে সঙ্গে দেখা যাবে।")}</p>}

            <div className="grid gap-4 sm:grid-cols-4">
                <Field label={t("ঠিকানা (slug)")} hint={isNew ? t("যেমন: our-story") : t("বদলাবেন না")}>
                    <input value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} readOnly={!isNew} dir="ltr" className={inputCls} />
                </Field>
                <Field label={t("ধরন")}>
                    <select value={kind} onChange={(e) => setKind(e.target.value as "company" | "policy")} className={inputCls}>
                        <option value="company">{t("প্রতিষ্ঠান (ফুটারের মাঝের কলাম)")}</option>
                        <option value="policy">{t("নীতিমালা (ফুটারের শেষ কলাম)")}</option>
                    </select>
                </Field>
                <Field label={t("ক্রম")}><input type="number" min={0} max={999} value={order} onChange={(e) => setOrder(parseInt(e.target.value, 10) || 0)} className={inputCls} /></Field>
                <div className="flex flex-col justify-end gap-2 pb-2 text-sm">
                    <label className="flex items-center gap-2"><input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />{t("প্রকাশিত")}</label>
                    <label className="flex items-center gap-2"><input type="checkbox" checked={footer} onChange={(e) => setFooter(e.target.checked)} />{t("ফুটারে দেখান")}</label>
                </div>
            </div>

            <div role="tablist" className="flex flex-wrap gap-2">
                {LANGS.map((l) => (
                    <button key={l.code} type="button" role="tab" aria-selected={lang === l.code} onClick={() => setLang(l.code)}
                        className={`water-hover rounded-xl border px-4 py-2 text-sm font-semibold ${lang === l.code ? "border-transparent bg-[#060638] text-white dark:bg-[#00F6FF] dark:text-[#060638]" : "border-border"}`}>
                        {l.label} {tr[l.code].title.trim() && "●"}
                    </button>
                ))}
            </div>
            <Field label={t("শিরোনাম")}><input value={cur.title} onChange={(e) => set({ title: e.target.value })} dir={dir} lang={lang} maxLength={200} className={inputCls} /></Field>
            <Field label={t("সংক্ষিপ্ত বর্ণনা")}><input value={cur.description} onChange={(e) => set({ description: e.target.value })} dir={dir} lang={lang} maxLength={400} className={inputCls} /></Field>
            <div key={lang}>
                <span className="mb-1.5 block text-sm font-semibold">{t("পেজের লেখা")}</span>
                <RichEditor value={cur.body} onChange={(html) => set({ body: html })} dir={dir} lang={lang} placeholder={t("এখানে লিখুন…")} />
                {lang !== "en" && !cur.body.trim() && <p className="mt-1 text-xs text-muted-foreground">{t("লেখা না দিলে পাঠক ইংরেজি সংস্করণ দেখবেন।")}</p>}
            </div>
            <button type="submit" disabled={pending} className={btnPrimary}>{pending ? t("অপেক্ষা করুন…") : t("সংরক্ষণ করুন")}</button>
        </form>
    );
}
