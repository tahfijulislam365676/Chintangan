/** Video links used by stories: YouTube (preferred), Vimeo, or a direct .mp4/.webm link. Video files are not stored by us. */

export type VideoSource =
    | { kind: "youtube"; id: string; embed: string }
    | { kind: "vimeo"; id: string; embed: string }
    | { kind: "file"; url: string };

export function parseVideoUrl(raw: string | null | undefined): VideoSource | null {
    const url = (raw ?? "").trim();
    if (!/^https:\/\//i.test(url) || url.length > 500) return null;
    const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
    if (yt) return { kind: "youtube", id: yt[1], embed: `https://www.youtube-nocookie.com/embed/${yt[1]}` };
    const vm = url.match(/^https:\/\/(?:www\.)?vimeo\.com\/(?:video\/)?(\d{6,12})/) ?? url.match(/^https:\/\/player\.vimeo\.com\/video\/(\d{6,12})/);
    if (vm) return { kind: "vimeo", id: vm[1], embed: `https://player.vimeo.com/video/${vm[1]}` };
    try {
        const u = new URL(url);
        if (/\.(mp4|webm)$/i.test(u.pathname)) return { kind: "file", url };
    } catch {
        return null;
    }
    return null;
}

export const isAllowedVideoUrl = (u: string) => parseVideoUrl(u) !== null;
