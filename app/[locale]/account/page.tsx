import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import ArticleCard from "@/components/public/article-card";
import CardGrid from "@/components/public/card-grid";
import { AuthPanel, DeleteAccount, PasswordForm, ProfileForm } from "@/components/public/account-forms";
import PageShell from "@/components/layout/frontend/page-shell";
import { readerDeleteAccount, readerSignOut } from "@/lib/actions/reader";
import { TR_CARD_SELECT, toCard, type TrCardRow } from "@/lib/data/public";
import { getDictionary } from "@/lib/dictionary";
import { isLocale, locales } from "@/lib/i18n";
import { getReader } from "@/lib/reader";
import { hasServiceKey, hasSupabase } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export function generateStaticParams() {
    return locales.map((locale) => ({ locale }));
}

async function Content({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ mode?: string; link?: string }> }) {
    const { locale } = await params;
    if (!isLocale(locale)) notFound();
    const sp = await searchParams;
    const d = getDictionary(locale);

    if (!hasSupabase()) {
        return <PageShell title={d.account}><p className="text-muted-foreground">{d.accNotConfigured}</p></PageShell>;
    }

    const me = await getReader();
    if (!me) {
        return (
            <PageShell title={d.account}>
                {sp.link === "expired" && <p role="alert" className="mx-auto mb-5 max-w-md rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm">{d.accError}</p>}
                <AuthPanel d={d} locale={locale} />
            </PageShell>
        );
    }

    // Opened from a password-reset email: show only the new-password form first.
    if (sp.mode === "reset") {
        return (
            <PageShell title={d.accResetTitle}>
                <div className="glossy-card mx-auto max-w-md rounded-2xl p-6 sm:p-8"><PasswordForm d={d} /></div>
            </PageShell>
        );
    }

    const supabase = await createServerSupabase();
    const { data: marks } = await supabase.from("bookmarks").select("article_id,created_at").eq("user_id", me.id).order("created_at", { ascending: false }).limit(60);
    const ids = (marks ?? []).map((m) => m.article_id as string);
    let cards: ReturnType<typeof toCard>[] = [];
    if (ids.length) {
        // Only the versions written in the page's own language (published ones; the database hides the rest).
        const { data } = await supabase.from("article_translations").select(TR_CARD_SELECT).eq("lang", locale).in("article_id", ids).in("status", ["published", "scheduled"]);
        const byId = new Map(((data ?? []) as unknown as TrCardRow[]).map((r) => [r.article.id, r]));
        cards = ids.map((id) => byId.get(id)).filter((r): r is TrCardRow => !!r).map((r) => toCard(r, locale));
    }
    const isStaff = me.role !== "reader";

    return (
        <PageShell title={`${d.accWelcome}${me.name ? `, ${me.name}` : ""}`} description={me.email}>
            <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
                <section aria-label={d.accSaved}>
                    <h2 className="mb-5 border-b border-border pb-3 text-2xl">{d.accSaved}</h2>
                    {cards.length === 0 ? (
                        <p className="text-muted-foreground">{d.accSavedEmpty}</p>
                    ) : (
                        <CardGrid className="grid gap-5 sm:grid-cols-2">
                            {cards.map((c) => <ArticleCard key={c.id} article={c} locale={locale} />)}
                        </CardGrid>
                    )}
                </section>

                <aside className="space-y-6">
                    <div className="glossy-card rounded-2xl p-5">
                        <h2 className="mb-4 text-lg">{d.accProfile}</h2>
                        <ProfileForm d={d} name={me.name} />
                    </div>
                    <div className="glossy-card rounded-2xl p-5"><PasswordForm d={d} title={d.accChangePassword} /></div>
                    <div className="flex flex-wrap gap-3">
                        {isStaff && <Link href="/admin" className="rounded-lg border border-border px-4 py-2 text-sm font-semibold">{d.accStaffLink}</Link>}
                        <form action={readerSignOut}><input type="hidden" name="locale" value={locale} />
                            <button className="rounded-lg border border-border px-4 py-2 text-sm font-semibold">{d.accSignOut}</button></form>
                    </div>
                    {!isStaff && hasServiceKey() && (
                        <div className="glossy-card rounded-2xl p-5"><DeleteAccount d={d} locale={locale} action={readerDeleteAccount} /></div>
                    )}
                </aside>
            </div>
        </PageShell>
    );
}

export default function AccountPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ mode?: string; link?: string }> }) {
    return (
        <Suspense fallback={<div className="site-container py-14" aria-busy="true" />}>
            <Content params={params} searchParams={searchParams} />
        </Suspense>
    );
}

export const instant = false;
