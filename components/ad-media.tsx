export const youtubeId = (u: string) => u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([\w-]{11})/)?.[1];
export const isVideoLink = (u: string) => !!youtubeId(u) || /^https:\/\/\S+\.(mp4|webm)(\?\S*)?$/i.test(u);

export default function AdMedia({ src, className }: { src: string; className?: string }) {
    const yt = youtubeId(src);
    if (yt) return <iframe src={`https://www.youtube-nocookie.com/embed/${yt}`} title="Advertisement" loading="lazy" allowFullScreen className={className ?? "aspect-video w-full max-w-md rounded-lg"} />;
    if (isVideoLink(src)) return <video src={src} muted autoPlay loop playsInline controls preload="metadata" className={className ?? "h-auto max-h-64 max-w-full rounded-lg"} />;
    return <img src={src} alt="Advertisement" loading="lazy" className={className ?? "h-auto max-h-64 max-w-full rounded-lg object-contain"} />;
}
