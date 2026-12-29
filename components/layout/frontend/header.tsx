
"use client";

import { useEffect, useRef, useState } from "react";
import { usePresence } from "@/lib/use-presence";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
    Search,
    Menu,
    X,
    ChevronDown,
    Globe,
} from "lucide-react";
import { FaRegCircleUser } from "react-icons/fa6";

import ThemeSwitcher from "@/components/layout/frontend/theme-switcher";
import { LOCALE_COOKIE, dirOf, localeFromPathname, stripLocale, type Locale } from "@/lib/i18n";
import { getDictionary } from "@/lib/dictionary";
import type { LangItem } from "@/lib/data/public";

function rememberLocale(locale: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

type HeaderProps = {
    navigation: { name: string; path: string }[];
    languages: LangItem[];
};

export default function Header({ navigation, languages }: HeaderProps) {
    const pathname = usePathname();

    const locale = localeFromPathname(pathname);
    const isBangla = locale === "bn";
    const basePath = `/${locale}`;

    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [languageOpen, setLanguageOpen] = useState(false);

    const languageMenuRef = useRef<HTMLDivElement>(null);
    const mobilePresence = usePresence(mobileMenuOpen);
    const langPresence = usePresence(languageOpen, 140);

    useEffect(() => {
        if (!languageOpen) return;

        const handlePointerDown = (event: PointerEvent) => {
            if (
                languageMenuRef.current &&
                event.target instanceof Node &&
                !languageMenuRef.current.contains(event.target)
            ) {
                setLanguageOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setLanguageOpen(false);
            }
        };

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [languageOpen]);

    const d = getDictionary(locale);
    const textDir = dirOf(locale);
    const labels = {
        search: d.search,
        searchPlaceholder: d.searchPlaceholder,
        mobileSearchPlaceholder: d.mobileSearchPlaceholder,
        account: d.account,
        navigation: d.navigation,
        mobileNavigation: d.mobileNavigation,
        appearance: d.appearance,
        language: d.language,
        changeNavigation: d.toggleNav,
        closeNavigation: d.closeNav,
    };

    const currentNavigation = navigation;
    const currentLanguage = languages.find((l) => l.code === locale);

    const languagePath = stripLocale(pathname);

    return (
        <header dir="ltr" className="sticky top-0 z-50 w-full border-b border-border bg-white/85 backdrop-blur-xl dark:bg-[#03031f]/85">
            <div className="site-container">

                {/* FIRST ROW */}
                <div className="grid h-[76px] grid-cols-[1fr_auto] items-center gap-2 sm:gap-4 md:grid-cols-[220px_minmax(0,1fr)_220px] md:gap-5">

                    {/* LOGO */}
                    <Link
                        href={basePath}
                        aria-label={d.homeAria}
                        className="water-hover group flex w-fit min-w-0 items-center gap-2 rounded-2xl py-1.5 sm:gap-3 sm:px-2"
                    >
                        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-cyan-400/30 bg-white/70 backdrop-blur-lg transition-colors duration-300 group-hover:border-cyan-400/60 dark:bg-[#080d2c]/80">
                            <Image
                                src="/images/chintangan-logo-192.png"
                                alt="Chintangan Logo"
                                width={48}
                                height={48}
                                priority
                                className="h-full w-full rounded-full object-contain p-0.5 transition-transform duration-500 group-hover:scale-[1.04]"
                            />
                        </span>

                        <span
                            className={`${isBangla ? "font-bangla" : "font-brand"} text-lg leading-none tracking-wide sm:text-xl text-[#060638] transition-colors duration-300 group-hover:text-cyan-700 dark:text-white dark:group-hover:text-[#00F6FF]`}
                        >
                            {isBangla ? "চিন্তাঙ্গন" : "Chintangan"}
                        </span>
                    </Link>

                    {/* DESKTOP SEARCH */}
                    <form
                        action={`${basePath}/search`}
                        method="GET"
                        className="hidden w-full md:block"
                    >
                        <div dir={textDir} className="group flex h-11 items-center gap-3 rounded-xl border border-slate-200 bg-slate-100/70 px-4 transition-colors duration-300 focus-within:border-cyan-400 focus-within:bg-white dark:border-white/10 dark:bg-white/[0.06] dark:focus-within:border-[#00f6ff]/50 dark:focus-within:bg-white/[0.09]">
                            <Search
                                size={19}
                                className="shrink-0 text-slate-500 dark:text-[#00f6ff]"
                            />

                            <input
                                type="search"
                                name="q"
                                placeholder={labels.searchPlaceholder}
                                aria-label={labels.search}
                                className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
                            />

                            <button
                                type="submit"
                                className="water-hover shrink-0 rounded-lg bg-[#060638] px-4 py-2 text-sm font-semibold text-[#00f6ff] dark:bg-[#00f6ff] dark:text-[#03031f]"
                            >
                                {labels.search}
                            </button>
                        </div>
                    </form>

                    {/* ACCOUNT + MOBILE MENU */}
                    <div className="flex items-center justify-end gap-2 sm:gap-3">
                        <Link
                            href={`${basePath}/account`}
                            aria-label={labels.account}
                            title={labels.account}
                            className="water-hover flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-white/70 text-[#060638] dark:bg-white/[0.06] dark:text-[#00f6ff]"
                        >
                            <FaRegCircleUser size={21} />
                        </Link>

                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen((value) => !value)}
                            aria-label={
                                mobileMenuOpen
                                    ? labels.closeNavigation
                                    : labels.changeNavigation
                            }
                            aria-expanded={mobileMenuOpen}
                            className="water-hover flex h-10 w-10 items-center justify-center rounded-xl border border-border text-foreground md:hidden"
                        >
                            {mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
                        </button>
                    </div>
                </div>

                {/* DESKTOP SECOND ROW */}
                <div className="hidden h-[58px] items-center justify-between gap-4 border-t border-border/70 md:flex">
                    <div className="shrink-0">
                        <ThemeSwitcher />
                    </div>

                    <nav
                        aria-label={labels.navigation}
                        className="flex min-w-0 flex-1 items-center gap-x-3 overflow-x-auto [scrollbar-width:none] [&>a:first-child]:ml-auto [&>a:last-child]:mr-auto [&::-webkit-scrollbar]:hidden"
                    >
                        {currentNavigation.map((item) => (
                            <Link
                                key={item.path || "home"}
                                href={`${basePath}${item.path}`}
                                className="water-hover shrink-0 whitespace-nowrap rounded-lg px-1 py-2 text-sm font-semibold text-slate-600 hover:text-[#00aabf] dark:text-slate-300 dark:hover:text-[#00f6ff]"
                            >
                                {item.name}
                            </Link>
                        ))}
                    </nav>

                    {/* DESKTOP LANGUAGE */}
                    <div ref={languageMenuRef} className="relative shrink-0">
                        <button
                            type="button"
                            onClick={() => setLanguageOpen((value) => !value)}
                            aria-expanded={languageOpen}
                            aria-haspopup="menu"
                            className="water-hover flex items-center gap-2 rounded-xl border border-border bg-white/60 px-3 py-2 text-sm font-semibold text-foreground dark:bg-white/[0.06]"
                        >
                            <Globe
                                size={16}
                                className="text-[#00aabf] dark:text-[#00f6ff]"
                            />
                            {locale === "en" ? "EN" : (currentLanguage?.native ?? locale.toUpperCase())}
                            <ChevronDown
                                size={14}
                                className={`transition-transform ${languageOpen ? "rotate-180" : ""}`}
                            />
                        </button>

                        {langPresence.mounted && (
                            <div
                                data-pop="menu"
                                data-state={langPresence.state}
                                role="menu"
                                className="absolute end-0 top-full z-[60] mt-2 w-36 rounded-xl border border-border bg-white/95 p-1 shadow-md backdrop-blur-xl dark:bg-[#0b0b35]/95"
                            >
                                {languages.map((lang) => (
                                    <Link
                                        key={lang.code}
                                        role="menuitem"
                                        href={`/${lang.code}${languagePath}`}
                                        onClick={() => {
                                            rememberLocale(lang.code);
                                            setLanguageOpen(false);
                                        }}
                                        className="block rounded-lg px-4 py-2.5 text-sm text-foreground transition-colors hover:bg-muted"
                                    >
                                        {lang.native}
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* MOBILE MENU */}
                {mobilePresence.mounted && (
                    <div data-pop="sheet" data-state={mobilePresence.state} className="border-t border-border py-4 md:hidden">

                        {/* MOBILE SEARCH */}
                        <form
                            action={`${basePath}/search`}
                            method="GET"
                            className="mb-4"
                        >
                            <div dir={textDir} className="flex h-11 items-center gap-3 rounded-xl border border-border bg-muted/60 px-4">
                                <Search
                                    size={18}
                                    className="text-[#00aabf] dark:text-[#00f6ff]"
                                />

                                <input
                                    type="search"
                                    name="q"
                                    placeholder={labels.mobileSearchPlaceholder}
                                    aria-label={labels.search}
                                    className="w-full bg-transparent text-sm outline-none"
                                />

                                <button type="submit" aria-label={labels.search}>
                                    <Search size={18} />
                                </button>
                            </div>
                        </form>

                        {/* MOBILE NAVIGATION */}
                        <nav
                            aria-label={labels.mobileNavigation}
                            className="grid grid-cols-2 gap-2"
                        >
                            {currentNavigation.map((item) => (
                                <Link
                                    key={item.path || "home"}
                                    href={`${basePath}${item.path}`}
                                    onClick={() => setMobileMenuOpen(false)}
                                    className="water-hover rounded-xl border border-border/60 px-4 py-3 text-sm font-semibold text-foreground hover:text-[#00aabf] dark:hover:text-[#00f6ff]"
                                >
                                    {item.name}
                                </Link>
                            ))}
                        </nav>

                        {/* MOBILE SETTINGS */}
                        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-4">

                            {/* APPEARANCE */}
                            <div className="min-w-0">
                                <p className="mb-2 text-sm font-semibold text-muted-foreground">
                                    {labels.appearance}
                                </p>

                                <ThemeSwitcher />
                            </div>

                            {/* LANGUAGE */}
                            <div className="min-w-0">
                                <p className="mb-2 text-sm font-semibold text-muted-foreground">
                                    {labels.language}
                                </p>

                                <div className="flex flex-wrap gap-2">
                                    {languages.map((lang) => (
                                        <Link
                                            key={lang.code}
                                            href={`/${lang.code}${languagePath}`}
                                            onClick={() => {
                                                rememberLocale(lang.code);
                                                setMobileMenuOpen(false);
                                            }}
                                            className="water-hover rounded-lg border border-border px-3 py-2 text-sm font-semibold"
                                        >
                                            {lang.native}
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </header>
    );
}
