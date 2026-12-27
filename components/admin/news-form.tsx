"use client";

import { importImage } from "@/lib/actions/import-image";
import { useActionState, useEffect, useMemo, useState } from "react";

import { useT } from "@/components/admin/i18n";
import RichEditor from "@/components/admin/rich-editor";
import VideoField from "@/components/admin/video-field";
import { btnGhost, btnPrimary, Field, inputCls, STATUS_LABEL, TYPE_LABEL } from "@/components/admin/ui";
import { uploadImage } from "@/lib/actions/media";
import { saveArticle, type SaveState } from "@/lib/actions/news";

type Tr = { title: string; subtitle: string; summary: string; body: string; seo_title: string; seo_description: string };
const EMPTY: Tr = { title: "", subtitle: "", summary: "", body: "", seo_title: "", seo_description: "" };

export type NewsInitial = {
    id: string | null;
    content_type: string;
    category_id: string | null;
    cover_url: string | null;
    cover_alt: string;
    cover_credit: string;
    video_url: string;
    tags: string[];
    sources: string;
    is_featured: boolean;
    is_breaking: boolean;
    is_sponsored: boolean;
    scheduled_at: string | null;
    review_note: string | null;
    /** the version in the language being edited (empty for a new language) */
    translation: Tr | null;
};

/** Which buttons exist. Decided on the server from the person's permissions; the database enforces them again. */
export type FormActions = { edit: boolean; submit: boolean; publish: boolean; schedule: boolean; seoOnly: boolean };

type Props = {
    initial: NewsInitial;
    lang: string;
    dir: "ltr" | "rtl";
    status: string | null;
    actions: FormActions;
    categories: { id: string; name: string }[];
    canFlag: boolean;
    /** shared details (category, cover, tags…) may be changed */
    canShared: boolean;
};

const toLocalInput = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    const off = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - off).toISOString().slice(0, 16);
};

export default function NewsForm({ initial, lang, dir, status, actions, categories, canFlag, canShared }: Props) {
    const t = useT();
    const [state, action, pending] = useActionState<SaveState, FormData>(saveArticle, {});
    const [tr, setTr] = useState<Tr>(() => ({ ...EMPTY, ...(initial.translation ?? {}) }));
    const dirty = JSON.stringify(tr) !== JSON.stringify({ ...EMPTY, ...(initial.translation ?? {}) });
    const [type, setType] = useState(initial.content_type);
    const [category, setCategory] = useState(initial.category_id ?? "");
    const [cover, setCover] = useState(initial.cover_url);
    const [coverAlt, setCoverAlt] = useState(initial.cover_alt);
    const [coverCredit, setCoverCredit] = useState(initial.cover_credit);
    const [video, setVideo] = useState(initial.video_url);
    const [tags, setTags] = useState(initial.tags.join(", "));
    const [sources, setSources] = useState(initial.sources);
    const [featured, setFeatured] = useState(initial.is_featured);
    const [breaking, setBreaking] = useState(initial.is_breaking);
    const [sponsored, setSponsored] = useState(initial.is_sponsored);
    const [schedule, setSchedule] = useState(toLocalInput(initial.scheduled_at));
    const [more, setMore] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [uploadErr, setUploadErr] = useState("");
    const [recover, setRecover] = useState(false);

    const draftKey = `chintangan:news-draft:${initial.id ?? "new"}:${lang}`;
    const set = (patch: Partial<Tr>) => setTr((prev) => ({ ...prev, ...patch }));
    const cur = tr;
    const ro = !actions.edit; // read-only view (no permission to edit this version)
    const lockText = ro || actions.seoOnly;

    // Draft recovery: keep a copy in this browser so a closed tab or lost connection never loses the story.
    useEffect(() => {
        try {
            const saved = localStorage.getItem(draftKey);
            // eslint-disable-next-line react-hooks/set-state-in-effect
            if (saved && !initial.translation?.title && !ro) setRecover(true);
        } catch { /* storage unavailable */ }
    }, [draftKey, initial.translation, ro]);
    useEffect(() => {
        const t = setTimeout(() => {
            try {
                if (!ro && dirty && tr.title.trim()) localStorage.setItem(draftKey, JSON.stringify(tr));
            } catch { /* ignore */ }
        }, 1200);
        return () => clearTimeout(t);
    }, [tr, draftKey, ro, dirty]);
    useEffect(() => {
        if (state.error === undefined) return;
        window.scrollTo({ top: 0, behavior: "smooth" });
    }, [state]);

    const payload = useMemo(
        () =>
            JSON.stringify({
                id: initial.id,
                lang,
                content_type: type,
                category_id: category || null,
                cover_url: cover,
                cover_alt: coverAlt,
                cover_credit: coverCredit,
                video_url: video,
                tags: tags.split(/[,،]/).map((t) => t.trim()).filter(Boolean),
                sources,
                is_featured: featured,
                is_breaking: breaking,
                is_sponsored: sponsored,
                scheduled_at: schedule ? new Date(schedule).toISOString() : null,
                reason: "",
                translation: tr,
            }),
        [initial.id, lang, type, category, cover, coverAlt, coverCredit, video, tags, sources, featured, breaking, sponsored, schedule, tr],
    );

    async function onCover(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setUploading(true);
        setUploadErr("");
        const fd = new FormData();
        fd.set("file", file);
        const res = await uploadImage(fd);
        setUploading(false);
        if (res.url) setCover(res.url);
        else setUploadErr(res.error ?? t("আপলোড ব্যর্থ।"));
    }


    return (
        <form action={action} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <input type="hidden" name="payload" value={payload} />

            <div className="min-w-0 space-y-5">
                {state.error && (
                    <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
                        {state.error}
                    </p>
                )}
                {initial.review_note && (
                    <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                        <strong>{t("সম্পাদকের মন্তব্য:")}</strong> {initial.review_note}
                    </p>
                )}
                {recover && (
                    <p className="flex flex-wrap items-center gap-3 rounded-xl border border-cyan-300 bg-cyan-50 px-4 py-3 text-sm text-cyan-900 dark:border-[#00f6ff]/30 dark:bg-[#00f6ff]/10 dark:text-cyan-100">
                        {t("এই ব্রাউজারে একটি অসম্পূর্ণ খসড়া পাওয়া গেছে।")}
                        <button type="button" className={btnGhost} onClick={() => {
                            try { const s = localStorage.getItem(draftKey); if (s) setTr(JSON.parse(s)); } catch { /* ignore */ }
                            setRecover(false);
                        }}>{t("পুনরুদ্ধার করুন")}</button>
                        <button type="button" className={btnGhost} onClick={() => { try { localStorage.removeItem(draftKey); } catch { /* ignore */ } setRecover(false); }}>{t("বাদ দিন")}</button>
                    </p>
                )}

                {ro && (
                    <p className="rounded-xl border border-border bg-slate-50 px-4 py-3 text-sm dark:bg-white/[0.04]">
                        {t("এই নিউজ আপনি শুধু দেখতে পারেন। এই অবস্থায় বা এই ভাষায় সম্পাদনার অনুমতি আপনার নেই।")}
                    </p>
                )}
                {actions.seoOnly && !ro && (
                    <p className="rounded-xl border border-border bg-slate-50 px-4 py-3 text-sm dark:bg-white/[0.04]">{t("আপনি শুধু SEO শিরোনাম ও SEO বর্ণনা বদলাতে পারেন।")}</p>
                )}
                {dirty && !ro && <p className="text-xs text-amber-700 dark:text-amber-300">● {t("সংরক্ষণ করা হয়নি")}</p>}

                <Field label={t("শিরোনাম")}>
                    <input
                        value={cur.title}
                        disabled={lockText}
                        onChange={(e) => set({ title: e.target.value })}
                        dir={dir}
                        lang={lang}
                        maxLength={300}
                        placeholder={t("নিউজের শিরোনাম")}
                        className={`${inputCls} text-xl`}
                    />
                </Field>

                <div key={lang} className={lockText ? "pointer-events-none opacity-70" : ""} inert={lockText}>
                    <span className="mb-1.5 block text-sm font-semibold">{t("নিউজের লেখা")}</span>
                    <RichEditor value={cur.body} onChange={(html) => set({ body: html })} dir={dir} lang={lang} placeholder={t("এখানে লিখুন বা কপি-পেস্ট করুন…")} />
                </div>

                <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="text-sm font-semibold text-cyan-700 dark:text-[#00F6FF]">
                    {more ? "▾" : "▸"} {t("উপশিরোনাম, সারসংক্ষেপ ও SEO (ঐচ্ছিক)")}
                </button>
                {more && (
                    <div className="space-y-4 rounded-2xl border border-border p-4">
                        <Field label={t("উপশিরোনাম")}><input value={cur.subtitle} disabled={lockText} onChange={(e) => set({ subtitle: e.target.value })} dir={dir} lang={lang} className={inputCls} /></Field>
                        <Field label={t("সারসংক্ষেপ")} hint={t("খালি রাখলে লেখার শুরু থেকে নিজে তৈরি হবে।")}>
                            <textarea value={cur.summary} disabled={lockText} onChange={(e) => set({ summary: e.target.value })} dir={dir} lang={lang} rows={3} maxLength={700} className={inputCls} />
                        </Field>
                        <Field label={t("SEO শিরোনাম")} hint={t("খালি রাখলে শিরোনামই ব্যবহার হবে।")}><input value={cur.seo_title} onChange={(e) => set({ seo_title: e.target.value })} dir={dir} lang={lang} maxLength={200} className={inputCls} /></Field>
                        <Field label={t("SEO বর্ণনা")}><textarea value={cur.seo_description} onChange={(e) => set({ seo_description: e.target.value })} dir={dir} lang={lang} rows={2} maxLength={400} className={inputCls} /></Field>
                        <Field label={t("সূত্র / রেফারেন্স")} hint={t("প্রতি লাইনে একটি। সব ভাষায় একই থাকবে।")}>
                            <textarea value={sources} disabled={!canShared} onChange={(e) => setSources(e.target.value)} rows={3} className={inputCls} />
                        </Field>
                    </div>
                )}
            </div>

            <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
                <div className="glossy-card space-y-3 rounded-2xl p-4">
                    <p className="text-xs text-muted-foreground">{t("ভাষা")}: <strong>{lang.toUpperCase()}</strong>{status ? <> · {t(STATUS_LABEL[status]?.label ?? status)}</> : <> · {t("নতুন সংস্করণ")}</>}</p>
                    {ro ? (
                        <p className="text-sm text-muted-foreground">{t("কোনো সম্পাদনা বাটন নেই: অনুমতি নেই।")}</p>
                    ) : (
                        <>
                            {actions.publish && (
                                <button type="submit" name="intent" value="publish" disabled={pending} className={`${btnPrimary} w-full`}>
                                    {pending ? t("অপেক্ষা করুন…") : status === "published" ? t("হালনাগাদ করুন") : t("এখনই প্রকাশ করুন")}
                                </button>
                            )}
                            {actions.submit && (
                                <button type="submit" name="intent" value="submit" disabled={pending} className={`${actions.publish ? btnGhost : btnPrimary} w-full`}>
                                    {pending ? t("অপেক্ষা করুন…") : t("রিভিউয়ের জন্য জমা দিন")}
                                </button>
                            )}
                            <div className="flex gap-2">
                                <button type="submit" name="intent" value="save" disabled={pending} className={`${btnGhost} flex-1`}>{status && status !== "draft" ? t("সংরক্ষণ") : t("ড্রাফট সংরক্ষণ")}</button>
                                {actions.schedule && (
                                    <button type="submit" name="intent" value="schedule" disabled={pending || !schedule} className={`${btnGhost} flex-1`} title={schedule ? "" : t("আগে নিচে সময় বেছে নিন")}>{t("নির্ধারিত")}</button>
                                )}
                            </div>
                            {actions.schedule && (
                                <Field label={t("প্রকাশের সময় (ঐচ্ছিক)")} hint={t("সময় বেছে 'নির্ধারিত' চাপলে ঠিক সেই সময়ে নিজে থেকে প্রকাশ হবে।")}>
                                    <input type="datetime-local" value={schedule} onChange={(e) => setSchedule(e.target.value)} className={inputCls} dir="ltr" />
                                </Field>
                            )}
                        </>
                    )}
                </div>

                <fieldset disabled={!canShared} className="min-w-0 space-y-4 border-0 p-0">
                <div className="glossy-card space-y-4 rounded-2xl p-4">
                    <Field label={t("ক্যাটাগরি")}>
                        <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
                            <option value="">{t("— বাছাই করুন —")}</option>
                            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                    </Field>
                    <Field label={t("ধরন")}>
                        <select value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
                            {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                    </Field>
                    <Field label={t("ট্যাগ")} hint={t("কমা দিয়ে আলাদা করুন।")}><input value={tags} onChange={(e) => setTags(e.target.value)} className={inputCls} /></Field>
                </div>

                <div className="glossy-card space-y-3 rounded-2xl p-4">
                    <p className="text-sm font-semibold">{t("কভার ছবি")}</p>
                    {cover && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={cover} alt={coverAlt || t("কভার ছবি")} className="aspect-[16/9] w-full rounded-xl object-cover" />
                    )}
                    <label className={`${btnGhost} w-full cursor-pointer`}>
                        {uploading ? t("আপলোড হচ্ছে…") : cover ? t("ছবি বদলান") : t("ছবি আপলোড করুন")}
                        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" className="sr-only" onChange={onCover} disabled={uploading} />
                    </label>
                    <input type="url" dir="ltr" placeholder="ছবির লিংক দিয়ে Enter চাপুন" className={inputCls} onKeyDown={async (e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        const box = e.currentTarget;
                        const res = await importImage(box.value);
                        if (res.url) { setCover(res.url); box.value = ""; } else alert(res.error);
                    }} />
                    {cover && <button type="button" onClick={() => setCover(null)} className="text-sm text-red-700 dark:text-red-400">{t("ছবি সরান")}</button>}
                    {uploadErr && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{uploadErr}</p>}
                    <Field label={t("ছবির বিবরণ (alt)")}><input value={coverAlt} onChange={(e) => setCoverAlt(e.target.value)} maxLength={300} className={inputCls} /></Field>
                    <Field label={t("ছবির কৃতজ্ঞতা")}><input value={coverCredit} onChange={(e) => setCoverCredit(e.target.value)} maxLength={300} placeholder={t("ছবি: …")} className={inputCls} /></Field>
                </div>

                <VideoField value={video} onChange={setVideo} />

                <div className="glossy-card space-y-2 rounded-2xl p-4 text-sm">
                    {canFlag && (
                        <>
                            <label className="flex items-center gap-2"><input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />{t("হোমপেজে বিশেষ (Featured)")}</label>
                            <label className="flex items-center gap-2"><input type="checkbox" checked={breaking} onChange={(e) => setBreaking(e.target.checked)} />{t("ব্রেকিং নিউজ")}</label>
                        </>
                    )}
                    <label className="flex items-center gap-2"><input type="checkbox" checked={sponsored} onChange={(e) => setSponsored(e.target.checked)} />{t("স্পনসর্ড (পাঠক “স্পনসর্ড” লেবেল দেখবেন)")}</label>
                </div>
                </fieldset>
            </aside>
        </form>
    );
}
