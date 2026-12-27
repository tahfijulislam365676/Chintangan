"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";

import { getSavedState, toggleSaved } from "@/lib/actions/reader";

/** "Save story" button on article pages. Works for signed-in readers; others are sent to sign in. */
export default function SaveButton({ articleId, locale, labels }: {
    articleId: string; locale: string;
    labels: { save: string; saved: string; signIn: string };
}) {
    const [state, setState] = useState<boolean | null | undefined>(undefined); // undefined = still checking
    const [pending, start] = useTransition();

    useEffect(() => {
        let alive = true;
        // No Supabase login cookie means signed out: answer without calling the server.
        if (!/(^|;\s*)sb-[^=]*auth-token/.test(document.cookie)) {
            const id = setTimeout(() => setState(null), 0);
            return () => clearTimeout(id);
        }
        void getSavedState(articleId).then((v) => { if (alive) setState(v); }).catch(() => { if (alive) setState(null); });
        return () => { alive = false; };
    }, [articleId]);

    const cls = "water-hover rounded-lg border border-border px-3 py-1.5 text-sm font-semibold hover:text-cyan-700 dark:hover:text-[#00F6FF]";
    if (state === undefined) return <span className={`${cls} opacity-50`} aria-busy="true">{labels.save}</span>;
    if (state === null) return <Link href={`/${locale}/account`} className={cls}>{labels.signIn}</Link>;
    return (
        <button type="button" disabled={pending} aria-pressed={state} className={cls}
            onClick={() => start(async () => { const r = await toggleSaved(articleId); setState(r); })}>
            {state ? `★ ${labels.saved}` : `☆ ${labels.save}`}
        </button>
    );
}
