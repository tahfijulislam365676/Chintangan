"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { useT } from "@/components/admin/i18n";
import { btnGhost } from "@/components/admin/ui";
import { uploadImage } from "@/lib/actions/media";

export default function MediaUploader() {
    const t = useT();
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState("");

    async function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
        const files = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (!files.length) return;
        setBusy(true);
        setMsg("");
        let ok = 0;
        const errors: string[] = [];
        for (const f of files) {
            const fd = new FormData();
            fd.set("file", f);
            const r = await uploadImage(fd);
            if (r.url) ok++;
            else errors.push(`${f.name}: ${r.error}`);
        }
        setBusy(false);
        setMsg(t("{n}টি ছবি আপলোড হয়েছে।", { n: ok }) + (errors.length ? " " + t("সমস্যা") + ": " + errors.join("; ") : ""));
        router.refresh();
    }

    return (
        <div>
            <label className={`${btnGhost} cursor-pointer`}>
                {busy ? t("আপলোড হচ্ছে…") : t("ছবি আপলোড করুন (একাধিক বাছতে পারেন)")}
                <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,image/avif" className="sr-only" disabled={busy} onChange={onFiles} />
            </label>
            {msg && <p role="status" className="mt-2 text-sm text-muted-foreground">{msg}</p>}
        </div>
    );
}
