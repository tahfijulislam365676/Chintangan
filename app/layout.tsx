
import type { Metadata } from "next";
import localFont from "next/font/local";

import Script from "next/script";
import ThemeProvider, { THEME_INIT_SCRIPT } from "@/components/providers/theme-provider";
import { siteUrl } from "@/lib/supabase/env";

import "./globals.css";

const inter = localFont({
    src: "../public/fonts/Inter-Variable.woff2",
    variable: "--font-inter-family",
    display: "swap",
    weight: "100 900",
    style: "normal",
});

const blackOpsOne = localFont({
    src: "../public/fonts/BlackOpsOne-Regular.woff2",
    variable: "--font-brand-family",
    display: "swap",
    weight: "400",
    style: "normal",
});

const arabic = localFont({
    src: "../public/fonts/KFGQPC-UthmanTaha-Naskh.woff2",
    variable: "--font-arabic-family",
    display: "swap",
    weight: "400",
    style: "normal",
    preload: false,
});

// Large font (~5 MB): it is only downloaded by browsers that actually show Urdu text.
const urdu = localFont({
    src: "../public/fonts/JameelNoori-Nastaleeq.woff2",
    variable: "--font-urdu-family",
    display: "swap",
    weight: "400",
    style: "normal",
    preload: false,
});

const kalpurush = localFont({
    src: "../public/fonts/Kalpurush.woff2",
    variable: "--font-bangla-family",
    display: "swap",
    weight: "400",
    style: "normal",
});

export const metadata: Metadata = {
    metadataBase: new URL(siteUrl),
    // "Chintangan" and "চিন্তাঙ্গন" both appear in the default title so Google connects the two spellings to this site.
    title: { default: "চিন্তাঙ্গন | Chintangan — Global Media", template: "%s" },
    description: "চিন্তাঙ্গন (Chintangan): শিরোনামের বাইরে, উপলব্ধির পথে। Beyond Headlines. Towards Understanding.",
    applicationName: "Chintangan",
    keywords: ["চিন্তাঙ্গন", "Chintangan", "Chintangan news", "চিন্তাঙ্গন সংবাদ", "বাংলা সংবাদ", "Bangladesh news"],
    authors: [{ name: "Chintangan" }],
    creator: "Chintangan",
    publisher: "Chintangan",
    openGraph: {
        type: "website",
        siteName: "Chintangan | চিন্তাঙ্গন",
        images: [{ url: "/images/og-chintangan.png", width: 1200, height: 630, alt: "Chintangan" }],
    },
    twitter: { card: "summary_large_image", images: ["/images/og-chintangan.png"] },
    // Google Search shows this next to the result: square, size a multiple of 48px. /favicon.ico comes from app/favicon.ico.
    icons: { icon: [{ url: "/images/chintangan-logo-192.png", sizes: "192x192", type: "image/png" }], apple: "/images/chintangan-logo-192.png" },
    alternates: { types: { "application/rss+xml": "/feed.xml" } },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
    // Paste the code Google Search Console gives you into NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION (see START-BN.md).
    verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } : undefined,
};

const LANG_AUTO_SCRIPT = `try{if(document.cookie.indexOf("lang_auto=1")>-1&&location.pathname==="/en"){document.cookie="lang_auto=;path=/;max-age=0";var z=Intl.DateTimeFormat().resolvedOptions().timeZone;if(z==="Asia/Dhaka"||z==="Asia/Dacca")location.replace("/bn"+location.search)}}catch(e){}`;

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html
            lang="en"
            data-scroll-behavior="smooth"
            suppressHydrationWarning
            className={`${inter.variable} ${blackOpsOne.variable} ${kalpurush.variable} ${arabic.variable} ${urdu.variable} h-full antialiased`}
        >
            <body className="flex min-h-full flex-col" cz-shortcut-listen="true">
                <div aria-hidden="true" className="bg-grid" />
                <div aria-hidden="true" className="bg-orb bg-orb-a" />
                <div aria-hidden="true" className="bg-orb bg-orb-b" />
                <Script id="theme-init" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
                {/* Sent from "/" to English by guess: a device on Bangladesh time gets Bengali instead. */}
                <Script id="lang-auto" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: LANG_AUTO_SCRIPT }} />
                <ThemeProvider>
                    {children}
                </ThemeProvider>
            </body>
        </html>
    );
}
