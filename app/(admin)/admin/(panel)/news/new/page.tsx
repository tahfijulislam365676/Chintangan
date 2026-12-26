import NewsWorkspace from "@/components/admin/news-workspace";

export default async function NewNewsPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
    const sp = await searchParams;
    return <NewsWorkspace id={null} langParam={sp.lang} />;
}

export const instant = false;
