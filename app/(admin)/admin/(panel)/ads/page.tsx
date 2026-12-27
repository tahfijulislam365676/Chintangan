import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { btnGhost, btnPrimary, Card, Field, inputCls, Notice, PageTitle } from "@/components/admin/ui";
import { importImage } from "@/lib/actions/import-image";
import { requirePerm } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

async function save(fd: FormData) {
    "use server";
    await requirePerm("manage_settings");
    const db = await createServerSupabase();
    const id = String(fd.get("id") ?? "");
    let error: unknown;
    if (id) {
        const q = db.from("ads");
        ({ error } = fd.get("do") === "delete" ? await q.delete().eq("id", id) : await q.update({ active: fd.get("do") === "on" }).eq("id", id));
    } else {
        const link = String(fd.get("link") ?? "").trim();
        const img = await importImage(String(fd.get("image") ?? ""));
        error = img.error || !/^https?:\/\//.test(link) || (await db.from("ads").insert({ image_url: img.url, link_url: link })).error;
    }
    updateTag("content");
    redirect(error ? "/admin/ads?error=1" : "/admin/ads");
}

export default async function AdsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
    await requirePerm("manage_settings");
    const { data, error } = await (await createServerSupabase()).from("ads").select("*").order("created_at", { ascending: false });
    return (
        <>
            <PageTitle title="বিজ্ঞাপন" hint="চালু বিজ্ঞাপন পাবলিক সাইটের প্রতিটি পাতার নিচের দিকে দেখাবে।" />
            {((await searchParams).error || error) && <Notice kind="error">সংরক্ষণ করা যায়নি। লিংক দুটি ও ডেটাবেজের ads টেবিল যাচাই করুন।</Notice>}
            <Card>
                <form action={save} className="grid gap-3">
                    <Field label="ছবির লিংক"><input name="image" type="url" required dir="ltr" className={inputCls} /></Field>
                    <Field label="ক্লিক করলে যেখানে যাবে"><input name="link" type="url" required dir="ltr" className={inputCls} /></Field>
                    <button className={btnPrimary}>যোগ করুন</button>
                </form>
            </Card>
            {(data ?? []).map((a) => (
                <Card key={a.id} className="mt-3">
                    <img src={a.image_url} alt="" className="max-h-32" />
                    <p dir="ltr" className="break-all text-sm">{a.link_url}</p>
                    <form action={save} className="mt-2 flex gap-2">
                        <input type="hidden" name="id" value={a.id} />
                        <button name="do" value={a.active ? "off" : "on"} className={btnGhost}>{a.active ? "বন্ধ করুন" : "চালু করুন"}</button>
                        <button name="do" value="delete" className={btnGhost}>মুছুন</button>
                    </form>
                </Card>
            ))}
        </>
    );
}
