import { notFound } from "next/navigation";

import PageForm from "@/components/admin/page-form";
import { PageTitle } from "@/components/admin/ui";
import { requirePerm } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";
import { getT } from "@/lib/admin-t";

export default async function EditPage({ params }: { params: Promise<{ slug: string }> }) {
    const t = await getT();
    const { slug } = await params;
    await requirePerm("manage_pages");
    if (slug === "new") {
        return (
            <>
                <PageTitle title={t("নতুন পেজ")} />
                <PageForm isNew initial={{ slug: "", kind: "company", is_published: true, show_in_footer: true, sort_order: 50, translations: {} }} />
            </>
        );
    }
    const supabase = await createServerSupabase();
    const { data } = await supabase.from("pages").select("slug,kind,is_published,show_in_footer,sort_order,page_translations(lang,title,description,body)").eq("slug", slug).maybeSingle();
    if (!data) notFound();
    const translations: Record<string, { title: string; description: string; body: string }> = {};
    for (const tr of data.page_translations as { lang: string; title: string; description: string | null; body: string }[]) {
        translations[tr.lang] = { title: tr.title, description: tr.description ?? "", body: tr.body };
    }
    return (
        <>
            <PageTitle title={t("পেজ সম্পাদনা")} hint={`/${data.slug}`} />
            <PageForm isNew={false} initial={{ slug: data.slug, kind: data.kind, is_published: data.is_published, show_in_footer: data.show_in_footer, sort_order: data.sort_order, translations }} />
        </>
    );
}

export const instant = false;
