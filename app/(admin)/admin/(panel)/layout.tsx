import { Suspense } from "react";
import { io } from "next/cache";

import { AdminI18nProvider } from "@/components/admin/i18n";
import AdminShell from "@/components/admin/shell";
import { isSuperAdmin, requireStaff } from "@/lib/auth";

// The dashboard is always rendered per request (it depends on who is signed in), never prebuilt.
export const instant = false;

async function Gate({ children }: { children: React.ReactNode }) {
    // Checking the login reads the clock (token expiry). Mark this as request-time work so Next.js
    // does not try to prerender it ("Blocking Route / Date.now()" error).
    await io();
    const staff = await requireStaff();
    return (
        <AdminI18nProvider lang={staff.uiLang}>
            <AdminShell name={staff.fullName || staff.email} roleLabel={staff.uiLang === "bn" ? staff.roleLabel : staff.roleLabelEn} permissions={staff.permissions} superAdmin={isSuperAdmin(staff.role)}>
                {children}
            </AdminShell>
        </AdminI18nProvider>
    );
}

export default function PanelLayout({ children }: { children: React.ReactNode }) {
    return (
        <Suspense fallback={<div className="p-10 text-muted-foreground" aria-busy="true" role="status">…</div>}>
            <Gate>{children}</Gate>
        </Suspense>
    );
}
