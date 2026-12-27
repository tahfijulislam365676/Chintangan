"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";

import {
    ArrowUpRight,
    ArrowUp,
    Mail,
    ShieldCheck,
    ChevronRight,
} from "lucide-react";

import {
    FaFacebookF,
    FaInstagram,
    FaYoutube,
    FaXTwitter,
    FaLinkedinIn,
    FaTiktok,
    FaTelegram,
    FaWhatsapp,
    FaPinterestP,
    FaLink,
} from "react-icons/fa6";

import { getDictionary } from "@/lib/dictionary";
import { dirOf, type Locale } from "@/lib/i18n";
import { subscribeNewsletter } from "@/lib/actions/newsletter";

type FooterLink = { label: string; href: string };

type FooterProps = {
    language: Locale;
    links: { navigation: FooterLink[]; company: FooterLink[]; resources: FooterLink[] };
    social?: Partial<Record<"facebook" | "youtube" | "instagram" | "x", string>>;
    /** Links managed in the dashboard (Social links). When there are none, the four classic icons below are shown. */
    socialItems?: { platform: string; name: string; url: string; iconUrl: string | null; label: string }[];
    about?: string;
    tagline?: string;
    siteName?: string;
};

export default function Footer({ language, links, social, socialItems, about, tagline, siteName }: FooterProps) {
    const isBangla = language === "bn";
    const basePath = `/${language}`;
    const d = getDictionary(language);
    const textDir = dirOf(language);

    // Arabic text alignment only. Footer layout remains unchanged.
    const isRtl = textDir === "rtl";
    const textAlignClass = isRtl ? "text-right" : "";

    const currentYear = useSyncExternalStore(
        () => () => { },
        () => String(new Date().getFullYear()),
        () => "2026",
    );
    const [email, setEmail] = useState("");

    const text = {
        tagline: tagline || d.tagline,
        about: about || d.siteAbout,
        explore: d.explore,
        company: d.company,
        resources: d.resources,
        newsletter: d.newsletter,
        newsletterTitle: d.newsletterTitle,
        newsletterDescription: d.newsletterDescription,
        emailPlaceholder: d.emailPlaceholder,
        subscribe: d.subscribe,
        privacyMessage: d.privacyMessage,
        follow: d.follow,
        copyright: d.copyright,
        backToTop: d.backToTop,
    };

    const brandName = siteName || (isBangla ? "চিন্তাঙ্গন" : "Chintangan");
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
    const [pending, setPending] = useState(false);

    const { navigation: navigationLinks, company: companyLinks, resources: resourceLinks } = links;

    const socialLinks = [
        { name: "Facebook", href: social?.facebook ?? "https://www.facebook.com/chintangan.page/", icon: FaFacebookF },
        { name: "YouTube", href: social?.youtube ?? "https://www.youtube.com/@chintaangan", icon: FaYoutube },
        { name: "Instagram", href: social?.instagram ?? "https://www.instagram.com/official.chintangan/", icon: FaInstagram },
        { name: "X", href: social?.x ?? "https://x.com/chintaangan", icon: FaXTwitter },
    ].filter((item) => item.href);

    const ICONS: Record<string, typeof FaLink> = { facebook: FaFacebookF, youtube: FaYoutube, instagram: FaInstagram, x: FaXTwitter, twitter: FaXTwitter, linkedin: FaLinkedinIn, tiktok: FaTiktok, telegram: FaTelegram, whatsapp: FaWhatsapp, pinterest: FaPinterestP };
    const shownSocial = socialItems && socialItems.length
        ? socialItems.map((s) => ({ name: s.label, href: s.url, icon: ICONS[s.platform] ?? FaLink, iconUrl: s.iconUrl }))
        : socialLinks.map((s) => ({ ...s, iconUrl: null as string | null }));

    async function handleNewsletterSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setPending(true);
        setMessage(null);

        const result = await subscribeNewsletter(email, language);

        setPending(false);

        if (result === "ok") {
            setEmail("");
            setMessage({ ok: true, text: d.subOk });
        } else if (result === "exists") {
            setMessage({ ok: true, text: d.subExists });
        } else if (result === "invalid") {
            setMessage({ ok: false, text: d.subInvalid });
        } else {
            setMessage({ ok: false, text: d.subError });
        }
    }

    const linkClass =
        "water-hover group inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 -mx-3 text-sm leading-6 text-muted-foreground transition-colors duration-300 hover:bg-cyan-400/10 hover:text-cyan-700 dark:hover:text-[#00F6FF]";

    return (
        <footer dir="ltr" className="relative isolate mt-16 w-full overflow-hidden border-t border-cyan-400/20 bg-white/80 text-[#060638] backdrop-blur-xl dark:bg-[#050925]/95 dark:text-white">

            {/* Background Decoration */}
            <div className="pointer-events-none absolute -left-40 top-0 -z-10 h-80 w-80 rounded-full bg-cyan-400/[0.07] blur-[100px]" />

            <div className="pointer-events-none absolute -right-40 bottom-0 -z-10 h-80 w-80 rounded-full bg-blue-500/[0.07] blur-[100px]" />

            <div className="site-container">

                {/* Newsletter */}
                <section className="relative grid gap-6 overflow-hidden rounded-b-3xl border border-cyan-400/20 bg-linear-to-br from-cyan-50/90 via-white/80 to-blue-50/80 p-5 backdrop-blur-xl dark:from-[#0b1740]/90 dark:via-[#08112f]/95 dark:to-[#061b35]/90 sm:p-7 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-8 lg:p-8">

                    <div className="relative">
                        <div className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.15em] text-cyan-700 dark:text-[#00F6FF]">
                            <Mail size={16} />
                            <span dir={textDir} className={textAlignClass}>
                                {text.newsletter}
                            </span>
                        </div>

                        <h2
                            dir={textDir}
                            className={`${isBangla ? "font-bangla" : ""} ${textAlignClass} max-w-xl text-xl font-bold leading-tight tracking-tight sm:text-2xl lg:text-3xl`}
                        >
                            {text.newsletterTitle}
                        </h2>

                        <p
                            dir={textDir}
                            className={`${textAlignClass} mt-3 max-w-xl text-base leading-7 text-muted-foreground`}
                        >
                            {text.newsletterDescription}
                        </p>
                    </div>

                    <div className="relative">
                        <form
                            onSubmit={handleNewsletterSubmit}
                            className="flex flex-col gap-3 sm:flex-row"
                        >
                            <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-cyan-400/25 bg-white/80 px-4 py-3 backdrop-blur-lg transition-colors duration-300 focus-within:border-cyan-400 dark:bg-white/5">

                                <Mail
                                    size={18}
                                    className="shrink-0 text-cyan-600 dark:text-[#00F6FF]"
                                />

                                <input
                                    type="email"
                                    value={email}
                                    onChange={(event) =>
                                        setEmail(event.target.value)
                                    }
                                    required
                                    placeholder={text.emailPlaceholder}
                                    aria-label={text.emailPlaceholder}
                                    className="min-w-0 w-full bg-transparent text-base text-[#060638] outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={pending}
                                className="water-hover inline-flex shrink-0 disabled:opacity-60 items-center justify-center gap-2 rounded-xl bg-[#060638] px-5 py-3 text-sm font-semibold text-white transition-colors duration-300 hover:bg-cyan-700 dark:bg-[#00F6FF] dark:text-[#060638] dark:hover:bg-cyan-300"
                            >
                                {text.subscribe}
                                <ArrowUpRight size={17} className="rtl:-scale-x-100" />
                            </button>
                        </form>

                        {message && (
                            <p
                                role="status"
                                dir={textDir}
                                className={`mt-3 text-sm leading-6 ${textAlignClass} ${message.ok ? "text-cyan-700 dark:text-[#00F6FF]" : "text-red-600 dark:text-red-400"}`}
                            >
                                {message.text}
                            </p>
                        )}

                        <p className="mt-3 flex items-start gap-2 text-sm leading-6 text-muted-foreground">
                            <ShieldCheck
                                size={16}
                                className="mt-0.5 shrink-0 text-cyan-600 dark:text-[#00F6FF]"
                            />
                            <span dir={textDir} className={`flex-1 ${textAlignClass}`}>
                                {text.privacyMessage}
                            </span>
                        </p>
                    </div>
                </section>

                {/* Main Footer */}
                <div className="grid grid-cols-1 gap-9 py-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-7">

                    {/* Brand */}
                    <div className="lg:col-span-4">
                        <Link
                            href={basePath}
                            aria-label={d.homeAria}
                            className="water-hover inline-flex items-center gap-3 rounded-2xl px-2 py-1"
                        >
                            <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-cyan-400/30 bg-white/70 dark:bg-[#080d2c]/80">
                                <Image
                                    src="/images/chintangan-logo-192.png"
                                    alt="Chintangan Logo"
                                    width={48}
                                    height={48}
                                    className="h-full w-full rounded-full object-contain p-0.5"
                                />
                            </span>

                            <span
                                className={`${isBangla ? "font-bangla" : "font-brand"} text-2xl tracking-wide`}
                            >
                                {brandName}
                            </span>
                        </Link>

                        <p
                            dir={textDir}
                            className={`${isBangla ? "font-bangla" : ""} ${textAlignClass} mt-4 max-w-sm text-base leading-7 text-muted-foreground`}
                        >
                            {text.about}
                        </p>

                        <p
                            dir={textDir}
                            className={`${isBangla ? "font-bangla" : ""} ${textAlignClass} mt-3 text-base font-medium leading-7 text-cyan-700 dark:text-[#00F6FF]`}
                        >
                            {text.tagline}
                        </p>

                        <div className="mt-5">
                            <h3
                                dir={textDir}
                                className={`mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground ${textAlignClass}`}
                            >
                                {text.follow}
                            </h3>

                            <div className="flex items-center gap-3">
                                {shownSocial.map((social) => {
                                    const Icon = social.icon;

                                    return (
                                        <a
                                            key={social.name}
                                            href={social.href}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            aria-label={social.name}
                                            title={social.name}
                                            className="water-hover flex h-10 w-10 items-center justify-center rounded-full border border-cyan-400/20 bg-white/60 text-[#060638] transition-colors duration-300 hover:border-cyan-400/60 hover:bg-cyan-50 hover:text-cyan-700 dark:bg-white/4 dark:text-white dark:hover:bg-cyan-400/10 dark:hover:text-[#00F6FF]"
                                        >
                                            {social.iconUrl ? <Image src={social.iconUrl} alt="" width={17} height={17} unoptimized /> : <Icon size={17} />}
                                        </a>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Explore */}
                    <div className="lg:col-span-3">
                        <h3
                            dir={textDir}
                            className={`mb-4 text-base font-bold ${textAlignClass}`}
                        >
                            {text.explore}
                        </h3>

                        <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
                            {navigationLinks.map((item) => (
                                <li
                                    key={item.href}
                                    className={textAlignClass}
                                >
                                    <Link
                                        href={item.href}
                                        dir={textDir}
                                        className={linkClass}
                                    >
                                        {item.label}
                                        <ChevronRight
                                            size={14}
                                            className="shrink-0 -translate-x-1 opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100"
                                        />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Company */}
                    <div className="lg:col-span-2">
                        <h3
                            dir={textDir}
                            className={`mb-4 text-base font-bold ${textAlignClass}`}
                        >
                            {text.company}
                        </h3>

                        <ul className="space-y-2">
                            {companyLinks.map((item) => (
                                <li
                                    key={item.href}
                                    className={textAlignClass}
                                >
                                    <Link
                                        href={item.href}
                                        dir={textDir}
                                        className={linkClass}
                                    >
                                        {item.label}
                                        <ChevronRight
                                            size={14}
                                            className="shrink-0 -translate-x-1 opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100"
                                        />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Resources */}
                    <div className="lg:col-span-3">
                        <h3
                            dir={textDir}
                            className={`mb-4 text-base font-bold ${textAlignClass}`}
                        >
                            {text.resources}
                        </h3>

                        <ul className="space-y-2">
                            {resourceLinks.map((item) => (
                                <li
                                    key={item.href}
                                    className={textAlignClass}
                                >
                                    <Link
                                        href={item.href}
                                        dir={textDir}
                                        className={linkClass}
                                    >
                                        {item.label}
                                        <ChevronRight
                                            size={14}
                                            className="shrink-0 -translate-x-1 opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100"
                                        />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                {/* Bottom Bar */}
                <div className="flex flex-col items-center justify-between gap-3 border-t border-cyan-400/15 py-5 text-center sm:flex-row sm:text-left">

                    <p
                        dir={textDir}
                        className={`text-sm leading-6 text-muted-foreground ${textAlignClass} ${isRtl ? "sm:text-right" : ""}`}
                    >
                        © {currentYear}{" "}
                        {brandName}.{" "}
                        {text.copyright}
                    </p>

                    <button
                        type="button"
                        onClick={() => {
                            window.scrollTo({
                                top: 0,
                                behavior: "smooth",
                            });
                        }}
                        className="water-hover inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-muted-foreground transition-colors duration-300 hover:bg-cyan-400/10 hover:text-cyan-700 dark:hover:text-[#00F6FF]"
                    >
                        <span dir={textDir} className={textAlignClass}>
                            {text.backToTop}
                        </span>
                        <ArrowUp size={15} />
                    </button>
                </div>
            </div>
        </footer>
    );
}
