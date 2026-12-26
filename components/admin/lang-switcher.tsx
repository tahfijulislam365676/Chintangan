"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Languages } from "lucide-react";

import { useAdminLang, useT } from "@/components/admin/i18n";
import { ADMIN_LANGS, ADMIN_LANG_META } from "@/lib/admin-i18n";
import { setAdminLang } from "@/lib/actions/prefs";

/** Dashboard language picker. Saved per person. */
export default function LangSwitcher({ className = "" }: { className?: string }) {
    const lang = useAdminLang();
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    return (
        <label className={`flex items-center gap-2 ${className}`}>
            <Languages size={16} className="shrink-0 text-cyan-700 dark:text-[#00F6FF]" aria-hidden="true" />
            <span className="sr-only">{t("ড্যাশবোর্ডের ভাষা")}</span>
            <select
                value={lang}
                disabled={pending}
                onChange={(e) => start(async () => { await setAdminLang(e.target.value); router.refresh(); })}
                className="w-full rounded-xl border border-border bg-white/70 px-2.5 py-2 text-sm font-semibold outline-none focus:border-cyan-400 dark:bg-white/[0.05]"
            >
                {ADMIN_LANGS.map((l) => <option key={l} value={l}>{ADMIN_LANG_META[l].label}</option>)}
            </select>
        </label>
    );
}
