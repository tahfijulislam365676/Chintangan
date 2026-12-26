import Link from "next/link";

import LoginForm from "./login-form";
import AuthShell from "@/components/admin/auth-shell";
import { ownerSetupOpen } from "@/lib/actions/auth";
import { hasSupabase } from "@/lib/supabase/env";

const warn = "mb-4 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
    const sp = await searchParams;
    const setup = await ownerSetupOpen();
    return (
        <AuthShell title="চিন্তাঙ্গন ড্যাশবোর্ড" subtitle="শুধু অনুমোদিত স্টাফদের জন্য।">
            {(t) => (
                <>
                    {!hasSupabase() && <p className={warn}>{t("Supabase এখনো সংযুক্ত নয়। START-BN.md অনুযায়ী .env.local ফাইল তৈরি করুন।")}</p>}
                    {sp.reset && <p role="status" className="mb-4 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300">{t("পাসওয়ার্ড বদলানো হয়েছে। নতুন পাসওয়ার্ড দিয়ে প্রবেশ করুন।")}</p>}
                    {setup.open && (
                        <p className={warn}>
                            {t("এখনো কোনো মালিক অ্যাকাউন্ট নেই।")}{" "}
                            <Link href="/admin/setup" className="font-bold underline">{t("প্রথমবার সেটআপ করুন")}</Link>
                        </p>
                    )}
                    <LoginForm />
                </>
            )}
        </AuthShell>
    );
}

export const instant = false;
