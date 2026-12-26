"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type Theme = "light" | "dark" | "system";
const KEY = "theme";

type Ctx = { theme: Theme; resolvedTheme: "light" | "dark"; setTheme: (t: Theme) => void };
const ThemeCtx = createContext<Ctx>({ theme: "system", resolvedTheme: "light", setTheme: () => {} });

/** Inline script (rendered by the root layout on the server) that sets the theme before the first paint. */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${KEY}")||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);var h=document.documentElement;h.classList.toggle("dark",d);h.style.colorScheme=d?"dark":"light"}catch(e){}})()`;

function read(): Theme {
    try {
        const v = localStorage.getItem(KEY);
        return v === "light" || v === "dark" ? v : "system";
    } catch {
        return "system";
    }
}
const systemDark = () => typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;

function apply(theme: Theme) {
    const dark = theme === "dark" || (theme === "system" && systemDark());
    const h = document.documentElement;
    // switch instantly, without every element animating from the old colours
    const style = document.createElement("style");
    style.textContent = "*,*::before,*::after{transition:none!important}";
    document.head.appendChild(style);
    h.classList.toggle("dark", dark);
    h.style.colorScheme = dark ? "dark" : "light";
    void getComputedStyle(h).opacity;
    setTimeout(() => style.remove(), 50);
    return dark;
}

/** Light / dark / system theme. (A small own version: the library's inline <script> caused a React console error.) */
export default function ThemeProvider({ children }: { children: React.ReactNode }) {
    const [theme, setThemeState] = useState<Theme>("system");
    const [dark, setDark] = useState(false);

    useEffect(() => {
        const t = read();
        const id = setTimeout(() => {
            setThemeState(t);
            setDark(document.documentElement.classList.contains("dark"));
        }, 0);
        const mq = matchMedia("(prefers-color-scheme: dark)");
        const onSystem = () => { if (read() === "system") setDark(apply("system")); };
        const onStorage = (e: StorageEvent) => { if (e.key === KEY) { const n = read(); setThemeState(n); setDark(apply(n)); } };
        mq.addEventListener("change", onSystem);
        window.addEventListener("storage", onStorage);
        return () => { clearTimeout(id); mq.removeEventListener("change", onSystem); window.removeEventListener("storage", onStorage); };
    }, []);

    const setTheme = useCallback((t: Theme) => {
        setThemeState(t);
        try { if (t === "system") localStorage.removeItem(KEY); else localStorage.setItem(KEY, t); } catch { /* private mode */ }
        setDark(apply(t));
    }, []);

    const value = useMemo<Ctx>(() => ({ theme, resolvedTheme: dark ? "dark" : "light", setTheme }), [theme, dark, setTheme]);
    return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);
