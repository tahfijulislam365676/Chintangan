"use server";

import { randomBytes } from "node:crypto";

import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import { CONTENT_TYPES, RESERVED_SLUGS, isOwnMediaUrl, logActivity } from "@/lib/admin-util";
import { getT } from "@/lib/admin-t";
import { can, canCategory, canLang, canPublishIn, requireStaff, type Staff } from "@/lib/auth";
import { parseVideoUrl, isAllowedVideoUrl } from "@/lib/video";
import { cleanHtml, plainText, slugify } from "@/lib/sanitize";
import { createServerSupabase } from "@/lib/supabase/server";

export type SaveState = { error?: string };
type Sb = Awaited<ReturnType<typeof createServerSupabase>>;

/** Every version (language) of a story has its own status. */
const TR_STATUSES = ["draft", "submitted", "under_review", "revision_requested", "approved", "scheduled", "published", "rejected", "archived"] as const;
export type TrStatus = (typeof TR_STATUSES)[number];

const tr = z.object({
    title: z.string().max(300).default(""),
    subtitle: z.string().max(400).default(""),
    summary: z.string().max(700).default(""),
    body: z.string().max(300000).default(""),
    seo_title: z.string().max(200).default(""),
    seo_description: z.string().max(400).default(""),
});

const payloadSchema = z.object({
    id: z.string().uuid().nullable(),
    lang: z.string().regex(/^[a-z]{2,3}$/),
    /** save = keep the current status; the others move this language version forward. */
    intent: z.enum(["save", "submit", "publish", "schedule"]),
    content_type: z.enum(CONTENT_TYPES),
    category_id: z.string().uuid().nullable(),
    cover_url: z.string().max(800).nullable(),
    cover_alt: z.string().max(300).default(""),
    cover_credit: z.string().max(300).default(""),
    video_url: z.string().max(500).default(""),
    tags: z.array(z.string().max(60)).max(15).default([]),
    sources: z.string().max(5000).default(""),
    is_featured: z.boolean().default(false),
    is_breaking: z.boolean().default(false),
    is_sponsored: z.boolean().default(false),
    scheduled_at: z.string().nullable(),
    reason: z.string().max(300).default(""),
    translation: tr,
});

const rand = () => randomBytes(3).toString("hex");

async function reservedSlugs(supabase: Sb): Promise<Set<string>> {
    const [{ data: cats }, { data: pgs }] = await Promise.all([
        supabase.from("categories").select("slug"),
        supabase.from("pages").select("slug"),
    ]);
    return new Set([...RESERVED_SLUGS, ...(cats ?? []).map((c) => c.slug as string), ...(pgs ?? []).map((p) => p.slug as string)]);
}

async function makeSlug(supabase: Sb, lang: string, title: string, articleId: string | null, reserved: Set<string>): Promise<string> {
    const base = slugify(title);
    let candidate = reserved.has(base) ? `${base}-${rand()}` : base;
    for (let i = 0; i < 5; i++) {
        const { data } = await supabase.from("article_translations").select("article_id").eq("lang", lang).eq("slug", candidate).maybeSingle();
        if (!data || data.article_id === articleId) return candidate;
        candidate = `${base}-${rand()}`;
    }
    return `${base}-${rand()}${rand()}`;
}

/** Turns a database refusal into a short human sentence (the database is the real guard; this only explains it). */
function explain(message: string | undefined, t: (k: string) => string): string {
    const m = (message ?? "").toLowerCase();
    if (m.includes("language") && m.includes("disabled")) return t("এই ভাষাটি বন্ধ আছে। এতে নতুন নিউজ তৈরি করা যাবে না।");
    if (m.includes("not assigned to this language")) return t("এই ভাষায় কাজ করার অনুমতি আপনার নেই।");
    if (m.includes("publish permission")) return t("প্রকাশ করার অনুমতি আপনার নেই।");
    if (m.includes("approve permission")) return t("অনুমোদন করার অনুমতি আপনার নেই।");
    if (m.includes("request_revision") || m.includes("review permission")) return t("পর্যালোচনা বা ফেরত পাঠানোর অনুমতি আপনার নেই।");
    if (m.includes("unpublish permission")) return t("প্রকাশ বন্ধ করার অনুমতি আপনার নেই।");
    if (m.includes("cannot edit this version")) return t("এই অবস্থায় নিউজটি আপনি সম্পাদনা করতে পারবেন না। (জমা দেওয়া বা প্রকাশিত নিউজ লেখক নিজে বদলাতে পারেন না)");
    if (m.includes("category not allowed")) return t("এই ক্যাটাগরিতে কাজ করার অনুমতি আপনার নেই।");
    if (m.includes("featured/breaking")) return t("'বিশেষ' বা 'ব্রেকিং' চিহ্ন দেওয়ার অনুমতি আপনার নেই।");
    if (m.includes("delete permission")) return t("মোছার অনুমতি আপনার নেই।");
    if (m.includes("cannot assign")) return t("সম্পাদক নির্ধারণের অনুমতি আপনার নেই।");
    if (m.includes("cannot submit")) return t("এই অবস্থা থেকে জমা দেওয়া যায় না।");
    return t("সংরক্ষণ করা যায়নি। আপনার এই কাজের অনুমতি নাও থাকতে পারে।");
}

function videoMeta(url: string, staff: Staff, existing: string | null | undefined) {
    const v = parseVideoUrl(url);
    const same = (existing ?? "") === url;
    return {
        video_url: url || null,
        video_provider: v ? v.kind : null,
        video_id: v && "id" in v ? v.id : null,
        video_thumbnail_url: v?.kind === "youtube" ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : null,
        ...(url && !same ? { video_uploaded_by: staff.id, video_uploaded_at: new Date().toISOString() } : {}),
    };
}

export async function saveArticle(_prev: SaveState, formData: FormData): Promise<SaveState> {
    const staff = await requireStaff();
    const t = await getT();

    let raw: unknown;
    try {
        raw = { ...JSON.parse(String(formData.get("payload") ?? "{}")), intent: String(formData.get("intent") ?? "save") };
    } catch {
        return { error: t("ফর্মের তথ্য পড়া যায়নি। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।") };
    }
    const parsed = payloadSchema.safeParse(raw);
    if (!parsed.success) return { error: t("কিছু ঘর ঠিক নেই। শিরোনাম, ক্যাটাগরি ও তারিখ দেখে নিন।") };
    const p = parsed.data;
    const lang = p.lang;
    const trn = p.translation;

    if (!canLang(staff, lang)) return { error: t("এই ভাষায় কাজ করার অনুমতি আপনার নেই।") };
    if (!canCategory(staff, p.category_id) || (staff.categoryLimited && !p.category_id)) {
        return { error: t("আপনি শুধু আপনার নির্ধারিত ক্যাটাগরিতে কাজ করতে পারেন। ক্যাটাগরি বাছাই করুন।") };
    }
    if ((p.intent === "publish" || p.intent === "schedule") && !canPublishIn(staff, p.category_id)) {
        return { error: t("প্রকাশ করার অনুমতি আপনার নেই। 'রিভিউয়ের জন্য জমা দিন' চাপুন।") };
    }
    if (p.cover_url && !isOwnMediaUrl(p.cover_url)) return { error: t("কভার ছবি মিডিয়া লাইব্রেরি থেকে আপলোড করা হতে হবে।") };
    if (p.video_url && !isAllowedVideoUrl(p.video_url)) return { error: t("ভিডিও লিংক ঠিক নয়। YouTube, Vimeo বা সরাসরি .mp4/.webm লিংক (https://) দিন।") };
    if (!trn.title.trim()) return { error: t("এই ভাষায় শিরোনাম লিখুন।") };
    if (p.intent !== "save") {
        const empty = plainText(trn.body, 5).length === 0 && !/<(img|iframe|video)/.test(trn.body);
        if (empty) return { error: t("প্রকাশ বা জমা দিতে হলে লেখাও থাকতে হবে।") };
    }

    let scheduledAt: string | null = null;
    if (p.intent === "schedule") {
        const when = p.scheduled_at ? Date.parse(p.scheduled_at) : NaN;
        if (Number.isNaN(when) || when < Date.now() + 60_000) return { error: t("প্রকাশের সময় ভবিষ্যতের হতে হবে।") };
        scheduledAt = new Date(when).toISOString();
    }

    const supabase = await createServerSupabase();

    // Disabled language: no brand-new stories (existing ones stay editable).
    const { data: langRow } = await supabase.from("languages").select("enabled").eq("code", lang).maybeSingle();
    if (!langRow) return { error: t("এই ভাষাটি সাইটে নেই।") };

    let articleId = p.id;
    type ExistingArticle = { video_url: string | null; is_featured: boolean; is_breaking: boolean; category_id: string | null };
    let existingArticle = null as ExistingArticle | null;
    let existingTr: Record<string, unknown> | null = null;

    if (articleId) {
        const { data: a } = await supabase.from("articles").select("video_url,is_featured,is_breaking,category_id").eq("id", articleId).maybeSingle();
        if (!a) return { error: t("নিউজটি পাওয়া যায়নি বা এটি দেখার অনুমতি আপনার নেই।") };
        existingArticle = a as ExistingArticle;
        const { data: x } = await supabase.from("article_translations").select("*").eq("article_id", articleId).eq("lang", lang).maybeSingle();
        existingTr = x as Record<string, unknown> | null;
    } else if (!can(staff, "create_articles")) {
        return { error: t("নিউজ তৈরির অনুমতি আপনার নেই।") };
    }
    if (!existingTr && !langRow.enabled && !staff.scopeAll) {
        return { error: t("এই ভাষাটি বন্ধ আছে। এতে নতুন নিউজ তৈরি করা যাবে না।") };
    }

    const canFlag = can(staff, "publish_articles");
    // An SEO editor changes only the SEO title and description of an existing version.
    const seoOnly = ["seo_editor", "seo_manager"].includes(staff.role) && !!existingTr;
    if (seoOnly && p.intent !== "save") return { error: t("SEO সম্পাদক শুধু SEO শিরোনাম ও বর্ণনা বদলাতে পারেন।") };
    const meta = {
        content_type: p.content_type,
        category_id: p.category_id,
        cover_image_url: p.cover_url,
        cover_image_alt: p.cover_alt || null,
        cover_image_credit: p.cover_credit || null,
        ...videoMeta(p.video_url, staff, existingArticle?.video_url),
        tags: p.tags.map((x) => x.trim()).filter(Boolean),
        sources: p.sources || null,
        is_featured: canFlag ? p.is_featured : (existingArticle?.is_featured ?? false),
        is_breaking: canFlag ? p.is_breaking : (existingArticle?.is_breaking ?? false),
        is_sponsored: p.is_sponsored || p.content_type === "sponsored",
    };

    if (!articleId) {
        const { data, error } = await supabase.from("articles").insert({ ...meta, author_id: staff.id }).select("id").single();
        if (error || !data) return { error: explain(error?.message, t) };
        articleId = data.id as string;
    } else {
        // Shared details (category, cover, tags…). People who may only work on one language version may not have this right; that is fine.
        if (!seoOnly) await supabase.from("articles").update(meta).eq("id", articleId);
    }

    // The language version
    const body = cleanHtml(trn.body);
    const oldStatus = (existingTr?.status as TrStatus | undefined) ?? null;
    let newStatus: TrStatus;
    if (p.intent === "publish") newStatus = "published";
    else if (p.intent === "schedule") newStatus = "scheduled";
    else if (p.intent === "submit") newStatus = oldStatus && !["draft", "revision_requested"].includes(oldStatus) ? oldStatus : "submitted";
    else newStatus = oldStatus ?? "draft";

    const record = {
        title: trn.title.trim(),
        subtitle: trn.subtitle.trim() || null,
        summary: trn.summary.trim() || plainText(body, 180),
        body,
        seo_title: trn.seo_title.trim() || null,
        seo_description: trn.seo_description.trim() || null,
    };
    const reserved = await reservedSlugs(supabase);

    if (existingTr) {
        await supabase.from("article_revisions").insert({
            article_id: articleId, editor_id: staff.id, lang, reason: p.reason || null, snapshot: { before: existingTr },
        });
        const patch: Record<string, unknown> = seoOnly ? { seo_title: record.seo_title, seo_description: record.seo_description } : { ...record };
        if (!seoOnly && newStatus !== oldStatus) patch.status = newStatus;
        if (newStatus === "scheduled") patch.scheduled_at = scheduledAt;
        if (newStatus === "revision_requested" && p.intent === "save") patch.status = "revision_requested";
        const { data, error } = await supabase.from("article_translations").update(patch).eq("article_id", articleId).eq("lang", lang).select("article_id").maybeSingle();
        if (error || !data) return { error: explain(error?.message, t) };
    } else {
        let slug = await makeSlug(supabase, lang, trn.title, articleId, reserved);
        let lastErr: string | undefined;
        for (let i = 0; i < 3; i++) {
            const { error } = await supabase.from("article_translations").insert({
                ...record, article_id: articleId, lang, slug, status: newStatus,
                ...(newStatus === "scheduled" ? { scheduled_at: scheduledAt } : {}),
            });
            if (!error) { lastErr = undefined; break; }
            lastErr = error.message;
            if (error.code === "23505") slug = `${slugify(trn.title)}-${rand()}`; else break;
        }
        if (lastErr) return { error: explain(lastErr, t) };
    }

    await logActivity(supabase, staff, existingTr ? "article.update" : "article.create", "article", articleId, { lang, status: newStatus });
    updateTag("content");
    revalidatePath("/admin/news");
    redirect(`/admin/news/${articleId}?lang=${lang}&done=${newStatus}`);
}

/** Move ONE language version to another status (review, ask for changes, approve, publish, unpublish…). */
export async function setTranslationStatus(articleId: string, lang: string, status: TrStatus, formData?: FormData): Promise<void> {
    const staff = await requireStaff();
    if (!z.string().uuid().safeParse(articleId).success || !TR_STATUSES.includes(status) || !/^[a-z]{2,3}$/.test(lang)) return;
    const t = await getT();
    const note = formData ? String(formData.get("note") ?? "").trim().slice(0, 1500) : "";
    const when = formData ? String(formData.get("scheduled_at") ?? "") : "";
    const back = (q: string) => `/admin/news/${articleId}?lang=${lang}&${q}`;

    if ((status === "revision_requested" || status === "rejected") && !note) redirect(back("error=" + encodeURIComponent(t("কী সংশোধন করতে হবে বা কেন বাতিল তা লিখুন।"))));

    const supabase = await createServerSupabase();
    const patch: Record<string, unknown> = { status };
    if (status === "revision_requested" || status === "rejected") patch.review_note = note;
    if (status === "scheduled") {
        const ms = Date.parse(when);
        if (Number.isNaN(ms) || ms < Date.now() + 60_000) redirect(back("error=" + encodeURIComponent(t("প্রকাশের সময় ভবিষ্যতের হতে হবে।"))));
        patch.scheduled_at = new Date(ms).toISOString();
    }
    if (status === "draft" || status === "submitted") patch.review_note = null;

    const { data, error } = await supabase.from("article_translations").update(patch).eq("article_id", articleId).eq("lang", lang).select("article_id").maybeSingle();
    if (error || !data) redirect(back("error=" + encodeURIComponent(explain(error?.message, t))));

    if (note && ["revision_requested", "rejected", "approved"].includes(status)) {
        await supabase.from("editorial_comments").insert({
            article_id: articleId, lang, author_id: staff.id, body: note,
            kind: status === "revision_requested" ? "revision_request" : status === "rejected" ? "rejection" : "approval",
        });
    }
    await logActivity(supabase, staff, `article.${status}`, "article", articleId, { lang, ...(note ? { note } : {}) });
    updateTag("content");
    revalidatePath("/admin/news");
    revalidatePath("/admin");
    redirect(back(`done=${status}`));
}

export async function addComment(articleId: string, lang: string, formData: FormData): Promise<void> {
    const staff = await requireStaff();
    const body = String(formData.get("body") ?? "").trim().slice(0, 1500);
    if (!body || !z.string().uuid().safeParse(articleId).success) return;
    const supabase = await createServerSupabase();
    await supabase.from("editorial_comments").insert({ article_id: articleId, lang, author_id: staff.id, body, kind: "comment" });
    revalidatePath(`/admin/news/${articleId}`);
    redirect(`/admin/news/${articleId}?lang=${lang}`);
}

export async function assignEditor(articleId: string, lang: string, formData: FormData): Promise<void> {
    const staff = await requireStaff();
    const t = await getT();
    const editor = String(formData.get("editor") ?? "");
    if (!z.string().uuid().safeParse(articleId).success) return;
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("article_translations")
        .update({ assigned_editor: z.string().uuid().safeParse(editor).success ? editor : null })
        .eq("article_id", articleId).eq("lang", lang).select("article_id").maybeSingle();
    if (error || !data) redirect(`/admin/news/${articleId}?lang=${lang}&error=${encodeURIComponent(explain(error?.message, t))}`);
    await logActivity(supabase, staff, "article.assign", "article", articleId, { lang, editor });
    redirect(`/admin/news/${articleId}?lang=${lang}&done=assigned`);
}

/** Bring back an older version of a language version (a new revision is kept first, so nothing is ever lost). */
export async function restoreRevision(articleId: string, revisionId: number): Promise<void> {
    const staff = await requireStaff();
    const t = await getT();
    const supabase = await createServerSupabase();
    const { data: rev } = await supabase.from("article_revisions").select("lang,snapshot").eq("id", revisionId).eq("article_id", articleId).maybeSingle();
    const before = (rev?.snapshot as { before?: Record<string, string | null> } | null)?.before;
    const lang = rev?.lang as string | undefined;
    if (!before || !lang) redirect(`/admin/news/${articleId}?error=${encodeURIComponent(t("এই সংস্করণ ফেরানো যায় না।"))}`);
    const { data: current } = await supabase.from("article_translations").select("*").eq("article_id", articleId).eq("lang", lang).maybeSingle();
    if (!current) redirect(`/admin/news/${articleId}?error=${encodeURIComponent(t("এই সংস্করণ ফেরানো যায় না।"))}`);
    await supabase.from("article_revisions").insert({ article_id: articleId, editor_id: staff.id, lang, reason: t("পুরোনো সংস্করণ ফেরানোর আগের অবস্থা"), snapshot: { before: current } });
    const { data, error } = await supabase.from("article_translations").update({
        title: before.title, subtitle: before.subtitle, summary: before.summary, body: before.body ?? "",
        seo_title: before.seo_title, seo_description: before.seo_description,
    }).eq("article_id", articleId).eq("lang", lang).select("article_id").maybeSingle();
    if (error || !data) redirect(`/admin/news/${articleId}?lang=${lang}&error=${encodeURIComponent(explain(error?.message, t))}`);
    await logActivity(supabase, staff, "article.restore_revision", "article", articleId, { lang, revisionId });
    updateTag("content");
    redirect(`/admin/news/${articleId}?lang=${lang}&done=restored`);
}

/** Move a whole story (all languages) to the trash, or bring it back. Needs the delete permission. */
export async function trashArticle(id: string, restore = false): Promise<void> {
    const staff = await requireStaff();
    if (!z.string().uuid().safeParse(id).success) return;
    const supabase = await createServerSupabase();
    const { data } = await supabase.from("articles").update({ deleted_at: restore ? null : new Date().toISOString() }).eq("id", id).select("id").maybeSingle();
    if (data) {
        await logActivity(supabase, staff, restore ? "article.restore" : "article.trash", "article", id);
        updateTag("content");
    }
    revalidatePath("/admin/news");
    revalidatePath("/admin");
}

/** Permanently delete a trashed story (database allows only managers, or people with the delete permission, for trashed stories). */
export async function deleteArticleForever(id: string): Promise<void> {
    const staff = await requireStaff();
    if (!can(staff, "delete_articles")) return;
    const supabase = await createServerSupabase();
    const { data } = await supabase.from("articles").select("status").eq("id", id).maybeSingle();
    if (data?.status !== "trashed") return;
    await supabase.from("articles").delete().eq("id", id);
    await logActivity(supabase, staff, "article.delete", "article", id);
    updateTag("content");
    revalidatePath("/admin/news");
}
