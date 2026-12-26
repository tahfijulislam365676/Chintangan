import AuthShell from "@/components/admin/auth-shell";
import { ForgotForm } from "@/components/admin/auth-forms";

export default async function ForgotPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
    const sp = await searchParams;
    return (
        <AuthShell title="পাসওয়ার্ড ভুলে গেছেন?" subtitle="ইমেইল দিন, বদলানোর লিংক পাঠানো হবে।">
            {(t) => (
                <>
                    {sp.expired && <p className="mb-4 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">{t("লিংকের মেয়াদ শেষ বা ব্যবহার হয়ে গেছে। নতুন লিংক নিন।")}</p>}
                    <ForgotForm />
                </>
            )}
        </AuthShell>
    );
}

export const instant = false;
