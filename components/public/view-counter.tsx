"use client";

import { useEffect } from "react";

import { recordView } from "@/lib/actions/newsletter";

/** Counts one view per article per browser session. No personal data is sent. */
export default function ViewCounter({ articleId }: { articleId: string }) {
    useEffect(() => {
        const key = `viewed:${articleId}`;
        try {
            if (sessionStorage.getItem(key)) return;
            sessionStorage.setItem(key, "1");
        } catch {
            /* storage blocked: still count once per page load */
        }
        void recordView(articleId);
    }, [articleId]);
    return null;
}
