import sanitizeHtml from "sanitize-html";

/** Clean rich text coming from the dashboard editor before it is stored and shown to readers. */
export function cleanHtml(html: string): string {
    return sanitizeHtml(html ?? "", {
        allowedTags: [
            "p", "br", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "blockquote",
            "a", "img", "figure", "figcaption", "hr", "table", "thead", "tbody", "tr", "th", "td", "iframe", "video",
        ],
        allowedAttributes: {
            a: ["href", "target", "rel"],
            img: ["src", "alt", "width", "height"],
            iframe: ["src", "width", "height", "allowfullscreen", "title", "loading"],
            video: ["src", "controls", "preload", "playsinline", "poster"],
            th: ["colspan", "rowspan"],
            td: ["colspan", "rowspan"],
        },
        allowedSchemes: ["http", "https", "mailto"],
        allowedSchemesByTag: { img: ["https"], iframe: ["https"], video: ["https"] },
        allowedIframeHostnames: ["www.youtube.com", "www.youtube-nocookie.com", "player.vimeo.com"],
        transformTags: {
            a: (tagName, attribs) => ({
                tagName,
                attribs: { ...attribs, rel: "noopener noreferrer", ...(attribs.href?.startsWith("http") ? { target: "_blank" } : {}) },
            }),
            img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: "lazy" } }),
            video: (tagName, attribs) => ({ tagName, attribs: { ...attribs, controls: "controls", preload: "metadata", playsinline: "playsinline" } }),
        },
    });
}

/** Plain-text summary from HTML. */
export function plainText(html: string, max = 200): string {
    const text = sanitizeHtml(html ?? "", { allowedTags: [], allowedAttributes: {} })
        .replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
        .replace(/\s+/g, " ").trim();
    return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function slugify(input: string): string {
    const s = (input ?? "")
        .normalize("NFC")
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80)
        .replace(/-+$/g, "");
    return s || "news";
}
