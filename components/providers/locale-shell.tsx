"use client";

import { useEffect } from "react";

/** Keeps <html lang dir> in sync with the page language (the page itself also carries lang/dir on its wrapper). */
export default function LocaleShell({ locale, dir, children }: { locale: string; dir: "ltr" | "rtl"; children: React.ReactNode }) {
    useEffect(() => {
        document.documentElement.lang = locale;
        document.documentElement.dir = dir;
    }, [locale, dir]);

    return (
        <div lang={locale} dir={dir} className="contents">
            {children}
        </div>
    );
}
