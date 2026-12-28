import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import AdMedia, { isVideoLink } from "@/components/ad-media";
import { btnGhost, btnPrimary, Card, Field, inputCls, Notice, PageTitle } from "@/components/admin/ui";
import { importImage } from "@/lib/actions/import-image";
import { AD_SLOTS } from "@/lib/ad-slots";
import { requirePerm } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

const PLACES = Object.entries(AD_SLOTS).map(([key, s]) => [key, `${s.label} (${s.desktop.join("×")}, সর্বোচ্চ ${s.max}টি)`]);

type Row = { id: string; name: string; link_url: string; positions: string[]; pages: string; starts_on: string | null; ends_on: string | null; active: boolean };

function AdForm({ ad }: { ad?: Row }) {
    return (
        <form action={save} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={ad?.id ?? ""} />
            <Field label="বিজ্ঞাপনের নাম"><input name="name" required defaultValue={ad?.name} className={inputCls} /></Field>
            <Field label={ad ? "নতুন ছবি বা ভিডিওর লিংক (বদলাতে চাইলে)" : "ছবি বা ভিডিওর লিংক (YouTube, .mp4, .webm)"}><input name="image" type="url" required={!ad} dir="ltr" className={inputCls} /></Field>
            <Field label="ক্লিক করলে যেখানে যাবে"><input name="link" type="url" required dir="ltr" defaultValue={ad?.link_url} className={inputCls} /></Field>
            <Field label="কোন পাতায়">
                <select name="pages" defaultValue={ad?.pages ?? "all"} className={inputCls}><option value="all">সব পাতায়</option><option value="home">শুধু প্রথম পাতায়</option><option value="inner">প্রথম পাতা ছাড়া অন্যগুলোতে</option></select>
            </Field>
            <Field label="শুরুর তারিখ"><input name="starts" type="date" defaultValue={ad?.starts_on ?? ""} className={inputCls} /></Field>
            <Field label="শেষের তারিখ"><input name="ends" type="date" defaultValue={ad?.ends_on ?? ""} className={inputCls} /></Field>
            <div className="flex flex-wrap gap-4 text-sm sm:col-span-2">
                {PLACES.map(([key, label]) => (
                    <label key={key} className="flex items-center gap-1.5"><input type="checkbox" name="positions" value={key} defaultChecked={ad?.positions.includes(key)} />{label}</label>
                ))}
                <label className="flex items-center gap-1.5 font-semibold"><input type="checkbox" name="active" defaultChecked={ad?.active ?? true} />চালু</label>
            </div>
            <div className="flex gap-2">
                <button className={btnPrimary}>{ad ? "সংরক্ষণ" : "যোগ করুন"}</button>
                {ad && <button name="do" value="delete" formNoValidate className={btnGhost}>মুছুন</button>}
            </div>
        </form>
    );
}

async function save(fd: FormData) {
    "use server";
    await requirePerm("manage_settings");
    const db = await createServerSupabase();
    const id = String(fd.get("id") ?? "");
    let error: unknown;
    const action = String(fd.get("do") ?? "");
    if (action === "delete") {
        ({ error } = await db.from("ads").delete().eq("id", id));
    } else {
        const link = String(fd.get("link") ?? "").trim();
        const row = {
            name: String(fd.get("name") ?? "").slice(0, 120), link_url: link,
            positions: fd.getAll("positions").map(String), pages: String(fd.get("pages") ?? "all"),
            starts_on: String(fd.get("starts") ?? "") || null, ends_on: String(fd.get("ends") ?? "") || null,
            active: fd.get("active") === "on",
        };
        const image = String(fd.get("image") ?? "").trim();
        const img = image ? (isVideoLink(image) ? { url: image, error: undefined } : await importImage(image)) : { url: undefined, error: undefined };
        if (!/^https?:\/\//.test(link) || !row.positions.length || img.error || (!id && !img.url)) error = true;
        else {
            const values = img.url ? { ...row, image_url: img.url } : row;
            ({ error } = id ? await db.from("ads").update(values).eq("id", id) : await db.from("ads").insert({ ...row, image_url: img.url }));
        }
    }
    updateTag("content");
    redirect(error ? "/admin/ads?error=1" : "/admin/ads");
}

export default async function AdsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
    await requirePerm("manage_settings");
    const { data, error } = await (await createServerSupabase()).from("ads").select("*").order("created_at", { ascending: false });
    return (
        <>
            <PageTitle title="বিজ্ঞাপন" hint="কোথায়, কোন পাতায় ও কত দিন দেখাবে তা বেছে নিন। সংবাদের পাশে, মাঝখানে ও সম্পর্কিত খবরের আগে-পরের বিজ্ঞাপন শুধু সংবাদের পাতায় দেখায়। প্রধান খবরের পাশের জায়গাটি শুধু প্রথম পাতায়। বন্ধনীতে ছবির প্রস্তাবিত মাপ দেওয়া আছে।" />
            {((await searchParams).error || error) && <Notice kind="error">সংরক্ষণ করা যায়নি। লিংক দুটি ও ডেটাবেজের ads টেবিল যাচাই করুন।</Notice>}
            <Card><AdForm /></Card>
            {(data ?? []).map((a) => (
                <Card key={a.id} className="mt-3">
                    <div className="mb-3 max-w-xs"><AdMedia src={a.image_url} /></div>
                    <AdForm ad={a} />
                </Card>
            ))}
        </>
    );
}
