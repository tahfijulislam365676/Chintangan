import Link from "next/link";
import { redirect } from "next/navigation";

import AuthShell from "@/components/admin/auth-shell";
import { SetupForm } from "@/components/admin/auth-forms";
import { ownerSetupOpen } from "@/lib/actions/auth";
import { hasServiceKey, hasSupabase } from "@/lib/supabase/env";

export default async function SetupPage() {
    const st = await ownerSetupOpen();
    if (hasSupabase() && hasServiceKey() && !st.open) redirect("/admin/login");
    return (
        <AuthShell title="মালিক অ্যাকাউন্ট খুলুন" subtitle="প্রথমবার একবারই লাগে। এই অ্যাকাউন্টই সুপার অ্যাডমিন হবে।">
            {(t) => st.open ? <SetupForm email={st.email} needsCode={!!process.env.SETUP_CODE} /> : (
                <div className="space-y-3 text-sm">
                    <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                        {t("সেটআপের জন্য .env.local ফাইলে NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY ও SUPABASE_SERVICE_ROLE_KEY বসিয়ে সার্ভার আবার চালু করুন।")}
                    </p>
                    <Link href="/admin/login" className="font-semibold text-cyan-700 hover:underline dark:text-[#00F6FF]">{t("লগইনে ফিরুন")}</Link>
                </div>
            )}
        </AuthShell>
    );
}

export const instant = false;
