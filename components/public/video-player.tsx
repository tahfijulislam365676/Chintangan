import { parseVideoUrl } from "@/lib/video";

/** Shows a story's video: YouTube/Vimeo embed, or a direct .mp4/.webm file. Renders nothing for an invalid link. */
export default function VideoPlayer({ url, title }: { url: string | null | undefined; title: string }) {
    const v = parseVideoUrl(url);
    if (!v) return null;
    return (
        <div className="relative mb-8 aspect-video overflow-hidden rounded-2xl bg-black">
            {v.kind === "file" ? (
                <video controls preload="metadata" playsInline src={v.url} className="absolute inset-0 h-full w-full" />
            ) : (
                <iframe
                    src={v.embed}
                    title={title}
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="absolute inset-0 h-full w-full border-0"
                />
            )}
        </div>
    );
}
