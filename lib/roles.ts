/** Permission names (safe to import from client components). Rules are enforced on the server AND in the database. */

/** The separate permissions. Defaults per role live in the database (role_permissions); the dashboard can override per person. */
export const PERMISSIONS = [
    "view_articles", "create_articles", "edit_own_articles", "edit_assigned_articles", "review_articles",
    "request_revision", "approve_articles", "publish_articles", "unpublish_articles", "delete_articles",
    "manage_media", "manage_categories", "delete_categories", "manage_pages", "manage_settings", "manage_languages",
    "manage_newsletter", "manage_social", "view_activity", "manage_staff", "manage_permissions", "manage_roles",
    "assign_stories", "view_analytics", "add_corrections",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Bengali label (the key of the dashboard dictionary) for every permission. */
export const PERMISSION_LABEL: Record<Permission, string> = {
    view_articles: "অন্যদের নিউজ দেখা",
    create_articles: "নিউজ তৈরি",
    edit_own_articles: "নিজের নিউজ সম্পাদনা",
    edit_assigned_articles: "দায়িত্বপ্রাপ্ত নিউজ সম্পাদনা",
    review_articles: "নিউজ পর্যালোচনা",
    request_revision: "সংশোধনের জন্য ফেরত পাঠানো",
    approve_articles: "নিউজ অনুমোদন",
    publish_articles: "নিউজ প্রকাশ",
    unpublish_articles: "প্রকাশ বন্ধ (আনপাবলিশ)",
    delete_articles: "নিউজ মোছা",
    manage_media: "মিডিয়া ব্যবস্থাপনা (আপলোড ও মোছা)",
    manage_categories: "ক্যাটাগরি তৈরি ও সম্পাদনা",
    delete_categories: "ক্যাটাগরি ডিলিট",
    manage_pages: "পেজ ও নীতিমালা",
    manage_settings: "সাইট সেটিংস ও ওয়েবসাইট পরিচিতি",
    manage_languages: "ভাষা ব্যবস্থাপনা",
    manage_newsletter: "নিউজলেটার ও সাবস্ক্রাইবার",
    manage_social: "সোশ্যাল মিডিয়া লিংক",
    view_activity: "অ্যাক্টিভিটি লগ ও সিস্টেম দেখা",
    manage_staff: "কর্মী নিয়োগ ও ভূমিকা (নিজের নিচের পদে)",
    manage_permissions: "ব্যক্তিগত অনুমতি, ভাষা ও ক্যাটাগরি দেওয়া",
    manage_roles: "ভূমিকা তৈরি ও ভূমিকার অনুমতি বদল",
    assign_stories: "কাজ বণ্টন (সংবাদ অ্যাসাইনমেন্ট)",
    view_analytics: "অ্যানালিটিক্স দেখা",
    add_corrections: "সংশোধনী/হালনাগাদ যোগ (প্রকাশিত নিউজে)",
};

/** A role as stored in the database (table roles). */
export type RoleRow = {
    key: string; label_bn: string; label_en: string; rank: number;
    scope_all: boolean; needs_categories: boolean; is_staff: boolean; is_system: boolean;
};
