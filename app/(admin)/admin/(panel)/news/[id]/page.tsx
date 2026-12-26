import { notFound } from "next/navigation";

import NewsWorkspace from "@/components/admin/news-workspace";

export default async function EditNewsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string; done?: string; error?: string }> }) {
    const { id } = await params;
    const sp = await searchParams;
    if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
    return <NewsWorkspace id={id} langParam={sp.lang} done={sp.done} error={sp.error} />;
}

export const instant = false;
