import Link from "next/link";
import { notFound } from "next/navigation";

import NewsForm, { type NewsInitial } from "@/components/admin/news-form";
import { Badge, btnDanger, btnGhost, btnPrimary, Card, inputCls, Notice, PageTitle, STATUS_LABEL } from "@/components/admin/ui";
import { adminCategories, adminLanguages } from "@/lib/admin-data";
import { getAdminLang, getT } from "@/lib/admin-t";
import { addComment, assignEditor, restoreRevision, setTranslationStatus } from "@/lib/actions/news";
import { addCorrection, deleteCorrection } from "@/lib/actions/newsroom";
import { can, canLang, canCategory, getRoles, requireStaff } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { trActions } from "@/lib/news-rules";
import { createServerSupabase } from "@/lib/supabase/server";

type TrRow = Record<string, string | null> & { lang: string; status: string };

const DONE: Record<string, string> = {
    published: "এই ভাষার নিউজ প্রকাশ হয়েছে।", scheduled: "নির্ধারিত সময়ে প্রকাশের জন্য রাখা হয়েছে।", submitted: "রিভিউয়ের জন্য জমা হয়েছে।",
    draft: "সংরক্ষিত হয়েছে।", under_review: "রিভিউ শুরু হয়েছে।", revision_requested: "লেখকের কাছে সংশোধনের জন্য ফেরত গেছে।",
    approved: "অনুমোদিত হয়েছে।", corrected: "সংশোধনী/হালনাগাদ হালনাগাদ হয়েছে।", rejected: "বাতিল করা হয়েছে।", archived: "আর্কাইভ করা হয়েছে।", assigned: "দায়িত্বপ্রাপ্ত সম্পাদক ঠিক হয়েছে।", restored: "পুরোনো সংস্করণ ফেরানো হয়েছে।",
};

/** The edit page of one story, one language at a time. `id === null` = a new story. */
export default async function NewsWorkspace({ id, langParam, done, error }: { id: string | null; langParam?: string; done?: string; error?: string }) {
    const staff = await requireStaff();
    const t = await getT();
    const adminLang = await getAdminLang();
    const supabase = await createServerSupabase();

    const [languages, allCats] = await Promise.all([adminLanguages(supabase), adminCategories(supabase)]);
    const categories = staff.categoryLimited ? allCats.filter((c) => staff.categoryIds.includes(c.id)) : allCats;

    let art: Record<string, unknown> | null = null;
    let trs: TrRow[] = [];
    if (id) {
        const { data } = await supabase.from("articles").select("*, article_translations(*)").eq("id", id).maybeSingle();
        if (!data) notFound();
        art = data;
        trs = (data.article_translations ?? []) as TrRow[];
    }
    const artView = { authorId: (art?.author_id as string | null) ?? staff.id, categoryId: (art?.category_id as string | null) ?? null, trashed: !!art?.deleted_at };

    // Tabs: the languages this person may use (enabled ones), plus any version that already exists and that they may see.
    const tabs = languages.filter((l) => canLang(staff, l.code) && (l.enabled || trs.some((x) => x.lang === l.code) || staff.scopeAll));
    const created = new Set(trs.map((x) => x.lang));
    if (tabs.length === 0) {
        return (
            <>
                <PageTitle title={t("নিউজ")} />
                <Notice kind="error">{t("কোনো ভাষায় কাজ করার অনুমতি আপনাকে দেওয়া হয়নি। সুপার অ্যাডমিনকে বলুন।")}</Notice>
            </>
        );
    }
    const lang = tabs.find((l) => l.code === langParam)?.code ?? tabs.find((l) => created.has(l.code))?.code ?? tabs[0].code;
    const meta = tabs.find((l) => l.code === lang)!;
    const row = trs.find((x) => x.lang === lang) ?? null;
    const status = row?.status ?? null;
    const A = trActions(staff, artView, { status, assignedEditor: row?.assigned_editor ?? null });
    // A person who is not allowed to create stories cannot open the "new" page.
    if (!id && !can(staff, "create_articles")) {
        return (<><PageTitle title={t("নতুন নিউজ")} /><Notice kind="error">{t("নিউজ তৈরির অনুমতি আপনার নেই।")}</Notice></>);
    }

    const initial: NewsInitial = {
        id,
        content_type: (art?.content_type as string) ?? "article",
        category_id: (art?.category_id as string | null) ?? (categories.length === 1 && staff.categoryLimited ? categories[0].id : null),
        cover_url: (art?.cover_image_url as string | null) ?? null,
        cover_alt: (art?.cover_image_alt as string) ?? "",
        cover_credit: (art?.cover_image_credit as string) ?? "",
        video_url: (art?.video_url as string) ?? "",
        tags: (art?.tags as string[]) ?? [],
        sources: (art?.sources as string) ?? "",
        is_featured: !!art?.is_featured, is_breaking: !!art?.is_breaking, is_sponsored: !!art?.is_sponsored,
        scheduled_at: row?.scheduled_at ?? null,
        review_note: row?.status === "revision_requested" || row?.status === "rejected" ? row.review_note ?? null : null,
        translation: row ? {
            title: row.title ?? "", subtitle: row.subtitle ?? "", summary: row.summary ?? "", body: row.body ?? "",
            seo_title: row.seo_title ?? "", seo_description: row.seo_description ?? "",
        } : null,
    };
    // Shared details: the story's author, or someone allowed to edit/publish it. New stories: anyone creating.
    const canShared = !id || (A.edit && !A.seoOnly) || A.publish;

    const base = id ? `/admin/news/${id}` : "/admin/news/new";
    let comments: { id: number; author_id: string | null; kind: string; body: string; created_at: string }[] = [];
    let revisions: { id: number; editor_id: string | null; reason: string | null; created_at: string; snapshot: { before?: { title?: string } } | null }[] = [];
    const names = new Map<string, string>();
    let editors: { id: string; name: string }[] = [];
    if (id) {
        const [c, r] = await Promise.all([
            supabase.from("editorial_comments").select("id,author_id,kind,body,created_at").eq("article_id", id).eq("lang", lang).order("created_at", { ascending: false }).limit(50),
            supabase.from("article_revisions").select("id,editor_id,reason,created_at,snapshot").eq("article_id", id).eq("lang", lang).order("created_at", { ascending: false }).limit(20),
        ]);
        comments = (c.data ?? []) as typeof comments;
        revisions = (r.data ?? []) as typeof revisions;
        const ids = [...new Set([...comments.map((x) => x.author_id), ...revisions.map((x) => x.editor_id), row?.assigned_editor, artView.authorId].filter(Boolean) as string[])];
        if (ids.length) {
            const { data } = await supabase.from("profiles").select("id,full_name,email").in("id", ids);
            for (const p of data ?? []) names.set(p.id as string, (p.full_name as string) || (p.email as string) || "—");
        }
        if (A.assign) {
            const roleKeys = (await getRoles()).filter((r) => r.is_staff && r.rank >= 30).map((r) => r.key);
            const { data } = await supabase.from("profiles").select("id,full_name,email,role").eq("status", "active").in("role", roleKeys).limit(200);
            editors = (data ?? []).map((p) => ({ id: p.id as string, name: ((p.full_name as string) || (p.email as string)) })).sort((a, b) => a.name.localeCompare(b.name));
        }
    }
    void canCategory;
    let corrections: { id: number; kind: string; note: string; created_at: string }[] = [];
    if (id) {
        const { data } = await supabase.from("article_corrections").select("id,kind,note,created_at").eq("article_id", id).eq("lang", lang).order("created_at", { ascending: false }).limit(30);
        corrections = (data ?? []) as typeof corrections;
    }
    const mayCorrect = !!id && can(staff, "add_corrections") && ["published", "scheduled"].includes(status ?? "");
    const CK: Record<string, string> = { correction: "সংশোধনী", update: "হালনাগাদ", clarification: "স্পষ্টীকরণ" };

    const st = status ? STATUS_LABEL[status] : null;
    const who = (u: string | null) => (u ? names.get(u) ?? "—" : "—");
    const KIND: Record<string, string> = { comment: "মন্তব্য", revision_request: "সংশোধনের অনুরোধ", rejection: "বাতিলের কারণ", approval: "অনুমোদন" };

    return (
        <>
            <PageTitle
                title={id ? t("নিউজ সম্পাদনা") : t("নতুন নিউজ")}
                hint={!id ? t("প্রতিটি ভাষার নিউজ আলাদা। যে ভাষা বাছবেন, নিউজ শুধু সেই ভাষার সাইটে যাবে।") : undefined}
                action={st && <Badge color={st.color}>{t(st.label)}</Badge>}
            />
            {done && DONE[done] && <Notice kind="ok">{t(DONE[done])}</Notice>}
            {error && <Notice kind="error">{error}</Notice>}

            <div role="tablist" aria-label={t("ভাষা")} className="mb-5 flex flex-wrap gap-2">
                {tabs.map((l) => {
                    const s = trs.find((x) => x.lang === l.code)?.status;
                    const sl = s ? STATUS_LABEL[s] : null;
                    return (
                        <Link key={l.code} href={`${base}?lang=${l.code}`} role="tab" aria-selected={lang === l.code} scroll={false}
                            className={`water-hover rounded-xl border px-4 py-2 text-sm font-semibold ${lang === l.code ? "border-transparent bg-[#060638] text-white dark:bg-[#00F6FF] dark:text-[#060638]" : "border-border"}`}>
                            {l.native_name} {sl ? <span className="ms-1 text-xs opacity-80">· {t(sl.label)}</span> : <span className="ms-1 text-xs opacity-70">· {t("নেই")}</span>}
                            {!l.enabled && <span className="ms-1 text-xs opacity-70">({t("বন্ধ")})</span>}
                        </Link>
                    );
                })}
            </div>
            {id && (
                <p className="-mt-2 mb-4 text-xs text-muted-foreground">
                    {t("লেখক")}: {who(artView.authorId)}
                    {row?.assigned_editor ? <> · {t("দায়িত্বপ্রাপ্ত সম্পাদক")}: {who(row.assigned_editor)}</> : null}
                    {row?.submitted_at ? <> · {t("জমা")}: {formatDate(row.submitted_at, adminLang, true)}</> : null}
                    {row?.approved_at ? <> · {t("অনুমোদন")}: {formatDate(row.approved_at, adminLang, true)}</> : null}
                    {row?.published_at ? <> · {t("প্রকাশ")}: {formatDate(row.published_at, adminLang, true)}</> : null}
                </p>
            )}
            {id && !row && <Notice>{t("এই ভাষায় এখনো কোনো সংস্করণ নেই। লিখে সংরক্ষণ করলে এই ভাষার আলাদা নিউজ তৈরি হবে। অন্য ভাষার নিউজ অপরিবর্তিত থাকবে।")}</Notice>}

            <NewsForm
                key={`${id ?? "new"}-${lang}-${row?.updated_at ?? ""}`}
                initial={initial}
                lang={lang}
                dir={meta.dir}
                status={status}
                actions={{ edit: A.edit, submit: A.submit, publish: A.publish, schedule: A.schedule, seoOnly: A.seoOnly }}
                categories={categories}
                canFlag={can(staff, "publish_articles")}
                canShared={canShared}
            />

            {id && row && (
                <div className="mt-8 grid gap-5 lg:grid-cols-2">
                    <Card>
                        <h2 className="mb-3 text-lg">{t("সম্পাদকীয় সিদ্ধান্ত")} ({meta.native_name})</h2>
                        <div className="space-y-3">
                            {A.review && (
                                <form action={setTranslationStatus.bind(null, id, lang, "under_review")}><button className={btnGhost}>{t("রিভিউ শুরু করুন")}</button></form>
                            )}
                            {(A.requestRevision) && (
                                <form action={setTranslationStatus.bind(null, id, lang, "revision_requested")} className="flex flex-wrap gap-2">
                                    <input name="note" required maxLength={1500} placeholder={t("কী সংশোধন করতে হবে লিখুন")} className={`${inputCls} flex-1`} />
                                    <button className={btnGhost}>{t("সংশোধন চান")}</button>
                                    <button formAction={setTranslationStatus.bind(null, id, lang, "rejected")} className={btnDanger}>{t("বাতিল")}</button>
                                </form>
                            )}
                            {A.approve && (
                                <form action={setTranslationStatus.bind(null, id, lang, "approved")} className="flex flex-wrap gap-2">
                                    <input name="note" maxLength={1500} placeholder={t("মন্তব্য (ঐচ্ছিক)")} className={`${inputCls} flex-1`} />
                                    <button className={btnGhost}>{t("অনুমোদন দিন")}</button>
                                </form>
                            )}
                            {A.publish && status !== "published" && status !== "scheduled" && ["approved", "submitted", "under_review"].includes(status!) && (
                                <form action={setTranslationStatus.bind(null, id, lang, "published")}><button className={btnPrimary}>{t("প্রকাশ করুন")}</button></form>
                            )}
                            {A.unpublish && (
                                <form action={setTranslationStatus.bind(null, id, lang, "draft")}><button className={btnGhost}>{t("প্রকাশ বন্ধ করুন (ড্রাফটে ফেরান)")}</button></form>
                            )}
                            {A.archive && (
                                <form action={setTranslationStatus.bind(null, id, lang, "archived")}><button className={btnGhost}>{t("আর্কাইভ")}</button></form>
                            )}
                            {A.assign && (
                                <form action={assignEditor.bind(null, id, lang)} className="flex flex-wrap items-center gap-2">
                                    <label className="text-sm font-semibold" htmlFor="editor">{t("দায়িত্বপ্রাপ্ত সম্পাদক")}</label>
                                    <select id="editor" name="editor" defaultValue={row.assigned_editor ?? ""} className={`${inputCls} !w-auto`}>
                                        <option value="">—</option>
                                        {editors.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                                    </select>
                                    <button className={btnGhost}>{t("ঠিক করুন")}</button>
                                </form>
                            )}
                            {!A.review && !A.requestRevision && !A.approve && !A.unpublish && !A.archive && !A.assign && !(A.publish && status !== "published") && (
                                <p className="text-sm text-muted-foreground">{t("এই অবস্থায় আপনার কোনো সম্পাদকীয় সিদ্ধান্ত নেওয়ার নেই।")}</p>
                            )}
                        </div>
                    </Card>

                    <Card>
                        <h2 className="mb-3 text-lg">{t("সম্পাদকীয় মন্তব্য")}</h2>
                        <form action={addComment.bind(null, id, lang)} className="mb-3 flex gap-2">
                            <input name="body" required maxLength={1500} placeholder={t("মন্তব্য লিখুন")} className={`${inputCls} flex-1`} />
                            <button className={btnGhost}>{t("পাঠান")}</button>
                        </form>
                        {comments.length === 0 ? <p className="text-sm text-muted-foreground">{t("এখনো কোনো মন্তব্য নেই।")}</p> : (
                            <ul className="space-y-2 text-sm">
                                {comments.map((c) => (
                                    <li key={c.id} className="rounded-xl border border-border p-2.5">
                                        <p className="text-xs text-muted-foreground">{who(c.author_id)} · {formatDate(c.created_at, adminLang, true)} · {t(KIND[c.kind] ?? "মন্তব্য")}</p>
                                        <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>

                    {id && (mayCorrect || corrections.length > 0) && (
                        <Card>
                            <h2 className="mb-3 text-lg">{t("সংশোধনী ও হালনাগাদ (পাঠকের সামনে দেখা যায়)")}</h2>
                            <ul className="mb-3 space-y-2 text-sm">
                                {corrections.map((c) => (
                                    <li key={c.id} className="flex items-start justify-between gap-3 rounded-lg border border-border p-2.5">
                                        <span><Badge color="amber">{t(CK[c.kind] ?? c.kind)}</Badge> <span className="ms-1">{c.note}</span> <span className="block text-xs text-muted-foreground">{formatDate(c.created_at, adminLang)}</span></span>
                                        {can(staff, "add_corrections") && <form action={deleteCorrection.bind(null, c.id, id, lang)}><button className={btnDanger}>{t("মুছুন")}</button></form>}
                                    </li>
                                ))}
                            </ul>
                            {mayCorrect && (
                                <form action={addCorrection.bind(null, id, lang)} className="space-y-2">
                                    <select name="kind" className={inputCls} defaultValue="correction"><option value="correction">{t("সংশোধনী")}</option><option value="update">{t("হালনাগাদ")}</option><option value="clarification">{t("স্পষ্টীকরণ")}</option></select>
                                    <textarea name="note" required minLength={3} maxLength={2000} rows={3} placeholder={t("কী সংশোধন বা হালনাগাদ হলো লিখুন")} className={inputCls} />
                                    <button className={btnPrimary}>{t("প্রকাশ করুন")}</button>
                                </form>
                            )}
                        </Card>
                    )}

                    <Card className="lg:col-span-2">
                        <h2 className="mb-3 text-lg">{t("সংস্করণের ইতিহাস")} ({meta.native_name})</h2>
                        {revisions.length === 0 ? <p className="text-sm text-muted-foreground">{t("এখনো কোনো পুরোনো সংস্করণ নেই।")}</p> : (
                            <ul className="divide-y divide-border text-sm">
                                {revisions.map((r) => (
                                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                                        <span className="min-w-0">
                                            <span className="font-semibold">{r.snapshot?.before?.title || t("(শিরোনাম নেই)")}</span>
                                            <span className="block text-xs text-muted-foreground">{who(r.editor_id)} · {formatDate(r.created_at, adminLang, true)}{r.reason ? ` · ${r.reason}` : ""}</span>
                                        </span>
                                        {A.edit && !A.seoOnly && (
                                            <form action={restoreRevision.bind(null, id, r.id)}><button className={btnGhost}>{t("এটি ফেরান")}</button></form>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                </div>
            )}
        </>
    );
}
