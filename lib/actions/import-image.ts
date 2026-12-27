"use server";
import { lookup } from "node:dns/promises";
import { uploadImage, type UploadResult } from "@/lib/actions/media";
import { requireStaff } from "@/lib/auth";

async function safeFetch(link: string) {
    let url = new URL(link);
    for (let i = 0; i < 4; i++) {
        const { address } = await lookup(url.hostname, { family: 4 });
        if (url.protocol !== "https:" || /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(address)) throw new Error("blocked");
        const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10000), headers: { "User-Agent": "facebookexternalhit/1.1" } });
        const next = res.headers.get("location");
        if (!next) return res;
        url = new URL(next, url);
    }
    throw new Error("redirects");
}

/** Copy a picture from an image link, or from a public post's preview image, into the media library. */
export async function importImage(link: string): Promise<UploadResult> {
    await requireStaff();
    try {
        let res = await safeFetch(link.trim());
        if (res.headers.get("content-type")?.includes("text/html")) {
            const html = await res.text();
            const og = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)/i) ?? html.match(/content=["']([^"']+)["'][^>]*property=["']og:image/i);
            if (!og) throw new Error("no image");
            res = await safeFetch(og[1].replace(/&amp;/g, "&"));
        }
        if (!res.ok || Number(res.headers.get("content-length") ?? 0) > 8 * 1024 * 1024) throw new Error("bad");
        const form = new FormData();
        form.set("file", new File([await res.arrayBuffer()], "linked"));
        return await uploadImage(form);
    } catch {
        return { error: "এই লিংক থেকে ছবি আনা যায়নি। ছবিটি ডাউনলোড করে আপলোড করুন।" };
    }
}
