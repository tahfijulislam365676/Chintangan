import { redirect } from "next/navigation";

import { defaultLocale } from "@/lib/i18n";

// Normally "/" is redirected by proxy.ts (cookie / country / browser language).
// This is only a safe fallback if the proxy is not running.
export default function RootPage() {
    redirect(`/${defaultLocale}`);
}
