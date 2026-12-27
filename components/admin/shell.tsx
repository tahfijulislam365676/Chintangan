"use client";

import { useState } from "react";
import { usePresence } from "@/lib/use-presence";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
    Activity, BarChart3, ClipboardList, FileText, FolderTree, Gauge, Globe, ImageIcon, LayoutDashboard, LogOut, Mail, Menu,
    Newspaper, PenSquare, Settings, Send, Share2, ShieldCheck, UserCircle, Users, X,
} from "lucide-react";

import { useAdminDir, useAdminLang, useT } from "@/components/admin/i18n";
import LangSwitcher from "@/components/admin/lang-switcher";
import LocaleShell from "@/components/providers/locale-shell";
import ThemeSwitcher from "@/components/layout/frontend/theme-switcher";
import { logout } from "@/lib/actions/auth";

type Item = { href: string; label: string; icon: React.ComponentType<{ size?: number }>; perm?: string | string[] };

// Labels are Bengali keys; they are translated when shown (see lib/admin-dict.ts).
const GROUPS: { title: string; items: Item[] }[] = [
    {
        title: "খবর",
        items: [
            { href: "/admin", label: "ওভারভিউ", icon: LayoutDashboard, },
            { href: "/admin/news/new", label: "দ্রুত নিউজ দিন", icon: PenSquare, },
            { href: "/admin/news", label: "সব নিউজ", icon: Newspaper, },
        ],
    },
    {
        title: "নিউজরুম",
        items: [
            { href: "/admin/assignments", label: "কাজ বণ্টন", icon: ClipboardList, perm: ["assign_stories", "create_articles"] },
            { href: "/admin/analytics", label: "অ্যানালিটিক্স", icon: BarChart3, perm: "view_analytics" },
            { href: "/admin/profile", label: "আমার প্রোফাইল", icon: UserCircle, },
        ],
    },
    {
        title: "সাইট কনটেন্ট",
        items: [
            { href: "/admin/categories", label: "ক্যাটাগরি", icon: FolderTree, perm: ["manage_categories", "delete_categories"] },
            { href: "/admin/pages", label: "পেজ ও নীতিমালা", icon: FileText, perm: "manage_pages" },
            { href: "/admin/media", label: "মিডিয়া লাইব্রেরি", icon: ImageIcon, },
        ],
    },
    {
        title: "পাঠক",
        items: [
            { href: "/admin/newsletter", label: "নিউজলেটার ক্যাম্পেইন", icon: Send, perm: "manage_newsletter" },
            { href: "/admin/subscribers", label: "নিউজলেটার সাবস্ক্রাইবার", icon: Mail, perm: "manage_newsletter" },
            { href: "/admin/messages", label: "যোগাযোগ বার্তা", icon: Globe, perm: ["manage_settings", "manage_newsletter"] },
        ],
    },
    {
        title: "প্রশাসন",
        items: [
            { href: "/admin/team", label: "টিম ও ভূমিকা", icon: Users, perm: ["manage_staff", "manage_permissions"] },
            { href: "/admin/roles", label: "ভূমিকা ও অনুমতি", icon: ShieldCheck, perm: "manage_roles" },
            { href: "/admin/languages", label: "ভাষা ব্যবস্থাপনা", icon: Globe, perm: "manage_languages" },
            { href: "/admin/ads", label: "বিজ্ঞাপন", icon: Share2, perm: "manage_settings" },
            { href: "/admin/social", label: "সোশ্যাল মিডিয়া লিংক", icon: Share2, perm: "manage_social" },
            { href: "/admin/settings", label: "সাইট সেটিংস", icon: Settings, perm: "manage_settings" },
            { href: "/admin/activity", label: "অ্যাক্টিভিটি লগ", icon: Activity, perm: "view_activity" },
            { href: "/admin/system", label: "সিস্টেম স্বাস্থ্য", icon: Gauge, perm: "view_activity" },
        ],
    },
];


export default function AdminShell({
    children, name, roleLabel, permissions, superAdmin,
}: { children: React.ReactNode; name: string; roleLabel: string; permissions: string[]; superAdmin: boolean }) {
    const pathname = usePathname();
    const [open, setOpen] = useState(false);
    const sheet = usePresence(open, 180);
    const t = useT();
    const lang = useAdminLang();
    const dir = useAdminDir();

    const isActive = (href: string) => {
        if (href === "/admin") return pathname === "/admin";
        if (href === "/admin/news") return pathname === "/admin/news" || /^\/admin\/news\/(?!new)/.test(pathname);
        return pathname === href || pathname.startsWith(href + "/");
    };

    const nav = (
        <nav aria-label={t("ড্যাশবোর্ড মেনু")} className="space-y-5">
            {GROUPS.map((g) => {
                const items = g.items.filter((i) => !i.perm || superAdmin || [i.perm].flat().some((p) => permissions.includes(p)));
                if (!items.length) return null;
                return (
                    <div key={g.title}>
                        <p className="admin-label mb-1.5 px-3 text-xs font-semibold text-muted-foreground">{t(g.title)}</p>
                        <ul className="space-y-0.5">
                            {items.map((i) => {
                                const Icon = i.icon;
                                const active = isActive(i.href);
                                return (
                                    <li key={i.href}>
                                        <Link
                                            href={i.href}
                                            onClick={() => setOpen(false)}
                                            aria-current={active ? "page" : undefined}
                                            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors ${active ? "bg-[#060638] text-white dark:bg-[#00F6FF] dark:text-[#060638]" : "text-foreground hover:bg-cyan-400/10"}`}
                                        >
                                            <Icon size={18} />
                                            <span className="admin-label">{t(i.label)}</span>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                );
            })}
        </nav>
    );

    // The page frame stays left-to-right (like the public site); only the text inside flows right-to-left for Arabic/Urdu.
    return (
      <LocaleShell locale={lang} dir="ltr">
        <div dir="ltr" className={`admin-root min-h-screen lg:flex ${dir === "rtl" ? "admin-rtl" : ""}`}>
            <aside dir="ltr" className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col gap-5 overflow-y-auto border-r border-border bg-white/80 p-4 backdrop-blur-xl dark:bg-[#050925]/95 lg:flex">
                <Brand />
                {nav}
                <Account name={name} roleLabel={roleLabel} />
            </aside>

            <div dir="ltr" className="sticky top-0 z-40 flex items-center justify-between border-b border-border bg-white/90 px-4 py-2.5 backdrop-blur-xl dark:bg-[#03031f]/90 lg:hidden">
                <Brand compact />
                <button type="button" aria-label={open ? t("মেনু বন্ধ করুন") : t("মেনু খুলুন")} aria-expanded={open} onClick={() => setOpen((v) => !v)} className="water-hover flex h-10 w-10 items-center justify-center rounded-xl border border-border">
                    {open ? <X size={20} /> : <Menu size={20} />}
                </button>
            </div>
            {sheet.mounted && (
                <div dir="ltr" data-pop="sheet" data-state={sheet.state} className="fixed inset-x-0 bottom-0 top-[57px] z-30 overflow-y-auto bg-white p-4 dark:bg-[#03031f] lg:hidden">
                    {nav}
                    <div className="mt-6"><Account name={name} roleLabel={roleLabel} /></div>
                </div>
            )}

            <div dir="ltr" className="min-w-0 flex-1">
                <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
            </div>
        </div>
      </LocaleShell>
    );
}

function Brand({ compact = false }: { compact?: boolean }) {
    return (
        <Link href="/admin" className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-cyan-400/30 bg-white/70 dark:bg-[#080d2c]/80">
                <Image src="/images/chintangan-logo-192.png" alt="" width={40} height={40} className="h-full w-full rounded-full object-contain p-0.5" />
            </span>
            <span className="font-brand text-lg tracking-wide text-[#060638] dark:text-white">Chintangan</span>
            {!compact && <ShieldCheck size={16} className="text-cyan-600 dark:text-[#00F6FF]" aria-hidden="true" />}
        </Link>
    );
}

function Account({ name, roleLabel }: { name: string; roleLabel: string }) {
    const t = useT();
    return (
        <div className="mt-auto space-y-3 border-t border-border pt-4">
            <div className="px-1 text-sm">
                <p className="font-semibold">{name}</p>
                <p className="text-muted-foreground">{roleLabel}</p>
            </div>
            <LangSwitcher />
            <div className="flex items-center gap-2">
                <ThemeSwitcher />
                <Link href="/bn" target="_blank" className="water-hover rounded-xl border border-border px-3 py-2 text-sm font-semibold">{t("সাইট দেখুন")}</Link>
                <form action={logout}>
                    <button type="submit" aria-label={t("লগআউট")} title={t("লগআউট")} className="water-hover flex h-10 w-10 items-center justify-center rounded-xl border border-border">
                        <LogOut size={17} />
                    </button>
                </form>
            </div>
        </div>
    );
}
