import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

export default async function AdSlot() {
    "use cache";
    cacheTag("content");
    cacheLife("minutes");
    const db = createPublicClient();
    const { data } = db ? await db.from("ads").select("id,image_url,link_url").eq("active", true).limit(3) : { data: null };
    if (!data?.length) return null;
    return (
        <aside aria-label="Advertisement" className="mx-auto my-6 flex max-w-5xl flex-col items-center gap-3 px-4">
            {data.map((a) => (
                <a key={a.id} href={a.link_url} target="_blank" rel="sponsored noopener noreferrer"><img src={a.image_url} alt="Advertisement" loading="lazy" className="max-h-60 max-w-full rounded-lg" /></a>
            ))}
        </aside>
    );
}
