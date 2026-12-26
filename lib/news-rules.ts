/**
 * What may this person do with ONE language version of a story?
 * This only decides which buttons the page shows. The real guard is the database
 * (trigger `tr_workflow` + RLS) and the server actions; hiding a button is never the protection.
 * The rules below mirror `tr_workflow` in migration 20261221000007.
 */
import { can, canCategory, canLang, type Staff } from "@/lib/auth";

export type TrView = { status: string | null; assignedEditor?: string | null };
export type ArtView = { authorId: string | null; categoryId: string | null; trashed?: boolean };

export type TrActions = {
    /** version exists */
    exists: boolean;
    edit: boolean;
    submit: boolean;
    publish: boolean;
    schedule: boolean;
    review: boolean;
    requestRevision: boolean;
    approve: boolean;
    unpublish: boolean;
    archive: boolean;
    assign: boolean;
    seoOnly: boolean;
    /** may open the page at all for this language */
    view: boolean;
};

export function trActions(staff: Staff, art: ArtView, tr: TrView): TrActions {
    const s = tr.status;
    const manager = staff.scopeAll;
    const isAuthor = art.authorId === staff.id;
    const inLang = (l: string) => canLang(staff, l);
    void inLang;
    const catOk = canCategory(staff, art.categoryId);
    const none: TrActions = { exists: !!s, edit: false, submit: false, publish: false, schedule: false, review: false, requestRevision: false, approve: false, unpublish: false, archive: false, assign: false, seoOnly: false, view: true };
    if (art.trashed) return none;

    const publishP = can(staff, "publish_articles") && catOk;
    const edit =
        manager ||
        (isAuthor && can(staff, "edit_own_articles") && (s === null || s === "draft" || s === "revision_requested")) ||
        (can(staff, "edit_assigned_articles") && catOk && !["published", "scheduled", "approved"].includes(s ?? "draft")) ||
        publishP ||
        (s === null && isAuthor && can(staff, "create_articles"));
    const seoOnly = ["seo_editor", "seo_manager"].includes(staff.role) && !!s;
    const draftish = s === null || s === "draft" || s === "revision_requested";

    return {
        exists: !!s,
        edit,
        seoOnly,
        submit: edit && !seoOnly && draftish && (isAuthor || can(staff, "edit_assigned_articles") || manager),
        publish: publishP && !seoOnly,
        schedule: publishP && !seoOnly && s !== "published",
        review: can(staff, "review_articles") && catOk && s === "submitted",
        requestRevision: can(staff, "request_revision") && catOk && !!s && ["submitted", "under_review", "approved"].includes(s),
        approve: can(staff, "approve_articles") && catOk && !!s && ["submitted", "under_review"].includes(s),
        unpublish: can(staff, "unpublish_articles") && catOk && (s === "published" || s === "scheduled"),
        archive: (can(staff, "unpublish_articles") || can(staff, "publish_articles")) && catOk && s === "published",
        assign: (manager || can(staff, "review_articles")) && !!s,
        view: true,
    };
}

/** Does this person get an "Edit" button for the story (in any language they may work in)? */
export function canEditAnyLanguage(staff: Staff, art: ArtView, trs: { lang: string; status: string }[], enabledLangs: string[]): boolean {
    if (art.trashed) return false;
    for (const tr of trs) if (canLang(staff, tr.lang) && trActions(staff, art, { status: tr.status }).edit) return true;
    // a brand-new language version
    return enabledLangs.some((l) => canLang(staff, l) && !trs.some((x) => x.lang === l) && trActions(staff, art, { status: null }).edit);
}
