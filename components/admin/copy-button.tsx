"use client";

import { useState } from "react";

import { useT } from "@/components/admin/i18n";

export default function CopyButton({ text, label }: { text: string; label?: string }) {
    const t = useT();
    const [done, setDone] = useState(false);
    return (
        <button
            type="button"
            className="water-hover rounded-lg border border-border px-3 py-1.5 text-xs font-semibold"
            onClick={async () => {
                try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { window.prompt(t("কপি করুন:"), text); }
            }}
        >
            {done ? t("কপি হয়েছে ✓") : (label ?? t("লিংক কপি"))}
        </button>
    );
}
