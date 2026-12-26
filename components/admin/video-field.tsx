"use client";

import { useT } from "@/components/admin/i18n";
import { Field, inputCls } from "@/components/admin/ui";
import { parseVideoUrl } from "@/lib/video";

/**
 * Story video = a LINK (YouTube first; Vimeo or a direct .mp4/.webm link also work).
 * Video files are not stored in our database or storage; YouTube hosts them.
 */
export default function VideoField({ value, onChange }: { value: string; onChange: (url: string) => void }) {
    const t = useT();
    const parsed = parseVideoUrl(value);
    return (
        <div className="glossy-card space-y-3 rounded-2xl p-4">
            <p className="text-sm font-semibold">{t("ভিডিও (ঐচ্ছিক)")}</p>
            <Field label={t("ভিডিও লিংক")} hint={t("YouTube এ ভিডিও তুলে লিংক এখানে দিন। (Vimeo বা সরাসরি .mp4/.webm লিংকও চলবে)")}>
                <input value={value} onChange={(e) => onChange(e.target.value)} dir="ltr" placeholder="https://www.youtube.com/watch?v=…" className={inputCls} />
            </Field>
            {value && !parsed && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{t("এই লিংক ভিডিও হিসেবে চেনা যাচ্ছে না।")}</p>}
            {parsed && (
                <div className="relative aspect-video overflow-hidden rounded-xl bg-black">
                    {parsed.kind === "file"
                        ? <video controls preload="metadata" src={parsed.url} className="absolute inset-0 h-full w-full" />
                        : <iframe src={parsed.embed} title="video" loading="lazy" allowFullScreen className="absolute inset-0 h-full w-full border-0" />}
                </div>
            )}
            {value && <button type="button" onClick={() => onChange("")} className="text-sm text-red-700 dark:text-red-400">{t("ভিডিও সরান")}</button>}
        </div>
    );
}
