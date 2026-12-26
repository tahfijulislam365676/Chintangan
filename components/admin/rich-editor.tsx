"use client";

import { useEffect, useRef, useState } from "react";
import { Bold, Heading2, Image as ImageIcon, Italic, Link2, List, ListOrdered, Quote, RemoveFormatting, Video } from "lucide-react";

import { useT } from "@/components/admin/i18n";
import { uploadImage } from "@/lib/actions/media";
import { parseVideoUrl } from "@/lib/video";

type Props = {
    value: string;
    onChange: (html: string) => void;
    dir?: "ltr" | "rtl";
    lang?: string;
    placeholder?: string;
    minHeight?: string;
};

function Tool({ label, icon, onClick }: { label: string; icon: React.ReactNode; onClick: () => void }) {
    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onClick}
            className="water-hover flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-white/60 dark:bg-white/[0.05]"
        >
            {icon}
        </button>
    );
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A light rich-text editor: type or paste, format with the buttons. Pasted text becomes clean paragraphs. */
export default function RichEditor({ value, onChange, dir = "ltr", lang, placeholder, minHeight = "18rem" }: Props) {
    const t = useT();
    const ref = useRef<HTMLDivElement>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");

    // Set the initial content once. (The parent re-mounts this editor with a new key when the language changes.)
    useEffect(() => {
        if (ref.current) ref.current.innerHTML = value;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const emit = () => ref.current && onChange(ref.current.innerHTML);
    const run = (cmd: string, arg?: string) => {
        ref.current?.focus();
        document.execCommand(cmd, false, arg);
        emit();
    };

    function addLink() {
        const url = window.prompt(t("লিংকের ঠিকানা (https://...)"));
        if (!url) return;
        if (!/^https?:\/\//i.test(url)) return setErr(t("লিংক http:// বা https:// দিয়ে শুরু হতে হবে।"));
        setErr("");
        run("createLink", url);
    }

    function addVideo() {
        const url = window.prompt(t("ভিডিওর লিংক (YouTube, Vimeo বা .mp4/.webm)"));
        if (!url) return;
        const v = parseVideoUrl(url);
        if (!v) return setErr(t("এটি বৈধ ভিডিও লিংক নয়।"));
        setErr("");
        if (v.kind === "file") run("insertHTML", `<p><video controls preload="metadata" src="${v.url.replace(/"/g, "&quot;")}"></video></p>`);
        else run("insertHTML", `<p><iframe src="${v.embed}" width="560" height="315" allowfullscreen title="video"></iframe></p>`);
    }

    async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setBusy(true);
        setErr("");
        const fd = new FormData();
        fd.set("file", file);
        const res = await uploadImage(fd);
        setBusy(false);
        if (res.error || !res.url) return setErr(res.error ?? t("আপলোড ব্যর্থ।"));
        run("insertImage", res.url);
    }

    function onPaste(e: React.ClipboardEvent<HTMLDivElement>) {
        e.preventDefault();
        const text = e.clipboardData.getData("text/plain");
        if (!text) return;
        const html = text.split(/\r?\n+/).map((l) => l.trim()).filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join("");
        document.execCommand("insertHTML", false, html);
        emit();
    }

    return (
        <div>
            <div className="mb-2 flex flex-wrap gap-1.5" role="toolbar" aria-label={t("লেখার টুল")}>
                <Tool label={t("বোল্ড")} icon={<Bold size={16} />} onClick={() => run("bold")} />
                <Tool label={t("ইটালিক")} icon={<Italic size={16} />} onClick={() => run("italic")} />
                <Tool label={t("উপশিরোনাম")} icon={<Heading2 size={16} />} onClick={() => run("formatBlock", "h2")} />
                <Tool label={t("উদ্ধৃতি")} icon={<Quote size={16} />} onClick={() => run("formatBlock", "blockquote")} />
                <Tool label={t("তালিকা")} icon={<List size={16} />} onClick={() => run("insertUnorderedList")} />
                <Tool label={t("ক্রমিক তালিকা")} icon={<ListOrdered size={16} />} onClick={() => run("insertOrderedList")} />
                <Tool label={t("লিংক")} icon={<Link2 size={16} />} onClick={addLink} />
                <Tool label={t("ছবি যোগ")} icon={<ImageIcon size={16} />} onClick={() => fileRef.current?.click()} />
                <Tool label={t("ভিডিও")} icon={<Video size={16} />} onClick={addVideo} />
                <Tool label={t("ফরম্যাট মুছুন")} icon={<RemoveFormatting size={16} />} onClick={() => { run("removeFormat"); run("formatBlock", "p"); }} />
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" className="hidden" onChange={onFile} />
                {busy && <span className="self-center text-xs text-muted-foreground">{t("ছবি আপলোড হচ্ছে…")}</span>}
            </div>
            <div
                ref={ref}
                contentEditable
                suppressContentEditableWarning
                role="textbox"
                aria-multiline="true"
                aria-label={placeholder}
                data-placeholder={placeholder}
                data-content dir={dir}
                lang={lang}
                onInput={emit}
                onBlur={emit}
                onPaste={onPaste}
                style={{ minHeight }}
                className="article-body w-full rounded-xl border border-border bg-white/80 px-4 py-3 outline-none focus:border-cyan-400 dark:bg-white/[0.05] dark:focus:border-[#00f6ff]/60 empty:before:text-slate-400 empty:before:content-[attr(data-placeholder)]"
            />
            {err && <p role="alert" className="mt-1.5 text-sm text-red-600 dark:text-red-400">{err}</p>}
        </div>
    );
}
