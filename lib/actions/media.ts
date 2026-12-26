"use server";

import { randomUUID } from "node:crypto";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { getT } from "@/lib/admin-t";
import { isOwnMediaUrl, logActivity } from "@/lib/admin-util";
import { can, requireStaff } from "@/lib/auth";
import { mediaUsage } from "@/lib/media-usage";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { hasServiceKey } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

const MAX = 8 * 1024 * 1024;

/** Identify the real image type from the first bytes (the browser's claimed type is not trusted). */
function sniff(b: Uint8Array): { ext: string; mime: string } | null {
    const hex = (n: number) => Array.from(b.slice(0, n)).map((x) => x.toString(16).padStart(2, "0")).join("");
    const ascii = (s: number, e: number) => String.fromCharCode(...Array.from(b.slice(s, e)));
    if (hex(3) === "ffd8ff") return { ext: "jpg", mime: "image/jpeg" };
    if (hex(8) === "89504e470d0a1a0a") return { ext: "png", mime: "image/png" };
    if (ascii(0, 4) === "GIF8") return { ext: "gif", mime: "image/gif" };
    if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
    if (ascii(4, 8) === "ftyp" && /avif|avis/.test(ascii(8, 12))) return { ext: "avif", mime: "image/avif" };
    return null;
}

export type UploadResult = { url?: string; error?: string };

export async function uploadImage(formData: FormData): Promise<UploadResult> {
    const staff = await requireStaff();
    const t = await getT();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: t("কোনো ফাইল পাওয়া যায়নি।") };
    if (file.size > MAX) return { error: t("ছবি ৮ MB এর বেশি হতে পারবে না।") };

    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = sniff(bytes);
    if (!kind) return { error: t("শুধু JPG, PNG, WebP, GIF বা AVIF ছবি দেওয়া যাবে।") };

    const d = new Date();
    const path = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${kind.ext}`;
    const supabase = await createServerSupabase();
    const { error } = await supabase.storage.from("media").upload(path, bytes, {
        contentType: kind.mime,
        cacheControl: "31536000",
        upsert: false,
    });
    if (error) return { error: t("আপলোড করা যায়নি। স্টোরেজ সেটআপ ঠিক আছে কি না 'সিস্টেম স্বাস্থ্য' পেজে দেখুন।") };

    const { data: pub } = supabase.storage.from("media").getPublicUrl(path);
    const alt = String(formData.get("alt") ?? "").slice(0, 300) || null;
    await supabase.from("media").insert({
        path, url: pub.publicUrl, mime_type: kind.mime, size_bytes: file.size, alt_text: alt, uploaded_by: staff.id,
    });
    await logActivity(supabase, staff, "media.upload", "media", path);
    revalidatePath("/admin/media");
    return { url: pub.publicUrl };
}

export type DeleteOutcome = { deleted: number; blocked: string[]; failed: number };

/**
 * One reliable delete path for a single picture or many at once.
 *  1. permission: manage_media, or the picture is the person's own upload
 *  2. refuse (and say where) if a story, page, category or setting still shows it
 *  3. remove the file from storage FIRST and stop if storage reports an error (so no orphan file is left)
 *  4. only then remove the database row
 * Works with the service key when it exists, so a row-level-security quirk can never make a delete silently do nothing.
 */
async function removeMedia(ids: string[], force = false): Promise<DeleteOutcome> {
    const staff = await requireStaff();
    const out: DeleteOutcome = { deleted: 0, blocked: [], failed: 0 };
    const user = await createServerSupabase();
    const sb = hasServiceKey() ? createAdminSupabase() : user;
    const uuid = /^[0-9a-f-]{36}$/i;
    for (const id of ids.filter((x) => uuid.test(x)).slice(0, 200)) {
        const { data: m } = await sb.from("media").select("id,path,url,uploaded_by").eq("id", id).maybeSingle();
        if (!m) continue;
        if (!(can(staff, "manage_media") || m.uploaded_by === staff.id)) { out.failed++; continue; }
        const uses = await mediaUsage(sb, m.url as string);
        if (uses.length > 0) {
            // Settings usage is never detached automatically: change it in Settings first.
            if (!force || uses.some((u) => u.kind === "setting")) { out.blocked.push(id); continue; }
            if (!(await detach(sb, m.url as string))) { out.failed++; continue; }
        }
        // The file lives in our bucket when the address points there; a picture added by link has no file to remove.
        if (isOwnMediaUrl(m.url as string) || !/^https?:/.test(String(m.path))) {
            const { error } = await sb.storage.from("media").remove([m.path as string]);
            if (error) { out.failed++; continue; }
        }
        const del = await sb.from("media").delete().eq("id", id).select("id");
        if (del.error || !del.data?.length) { out.failed++; continue; }
        out.deleted++;
        await logActivity(user, staff, "media.delete", "media", id);
    }
    revalidatePath("/admin/media");
    return out;
}

/** Takes the picture out of covers, category/profile images and story/page text, so it can be deleted. */
async function detach(sb: ReturnType<typeof createAdminSupabase>, url: string): Promise<boolean> {
    const esc = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const img = new RegExp(`<img[^>]*${esc}[^>]*>`, "gi");
    const r = await Promise.all([
        sb.from("articles").update({ cover_image_url: null }).eq("cover_image_url", url),
        sb.from("categories").update({ image_url: null }).eq("image_url", url),
        sb.from("profiles").update({ avatar_url: null }).eq("avatar_url", url),
    ]);
    if (r.some((x) => x.error)) return false;
    const like = `%${url.replace(/[%_]/g, (c) => `\\${c}`)}%`;
    for (const [table, key] of [["article_translations", "article_id"], ["page_translations", "page_id"]] as const) {
        const { data } = await sb.from(table).select(`${key},lang,body`).ilike("body", like);
        for (const row of (data ?? []) as unknown as Record<string, string>[]) {
            const { error } = await sb.from(table).update({ body: row.body.replace(img, "") }).eq(key, row[key]).eq("lang", row.lang);
            if (error) return false;
        }
    }
    return true;
}

const back = (o: DeleteOutcome) =>
    `/admin/media?deleted=${o.deleted}&failed=${o.failed}${o.blocked.length ? `&blocked=${o.blocked.join(",")}` : ""}`;

export async function deleteMediaOne(id: string): Promise<void> {
    redirect(back(await removeMedia([id])));
}

/** Delete every ticked picture. */
export async function deleteMediaBulk(formData: FormData): Promise<void> {
    const ids = formData.getAll("ids").map(String);
    if (!ids.length) redirect("/admin/media?deleted=0&failed=0&none=1");
    redirect(back(await removeMedia(ids)));
}

/** Delete a picture that is still used, after the person ticked the confirmation: it is first removed from those places. */
export async function deleteMediaForce(id: string, formData: FormData): Promise<void> {
    if (formData.get(`confirm_${id}`) !== "on") redirect(`/admin/media?deleted=0&failed=0&blocked=${id}`);
    redirect(back(await removeMedia([id], true)));
}
