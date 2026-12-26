
"use client";

import { useEffect, useRef, useState } from "react";
import { usePresence } from "@/lib/use-presence";
import { useTheme, type Theme } from "@/components/providers/theme-provider";
import { Monitor, Moon, Sun } from "lucide-react";
import { usePathname } from "next/navigation";

import { localeFromPathname } from "@/lib/i18n";
import { useMounted } from "@/lib/use-mounted";

export default function ThemeSwitcher() {
    const { theme, setTheme } = useTheme();
    const pathname = usePathname();

    const mounted = useMounted();
    const [open, setOpen] = useState(false);
    const presence = usePresence(open, 140);

    const menuRef = useRef<HTMLDivElement>(null);

    const locale = localeFromPathname(pathname);
    const T = {
        bn: { light: "লাইট", dark: "ডার্ক", system: "সিস্টেম", change: "থিম পরিবর্তন করুন", appearance: "দেখানোর ধরন" },
        en: { light: "Light", dark: "Dark", system: "System", change: "Change appearance", appearance: "Appearance" },
        ar: { light: "فاتح", dark: "داكن", system: "النظام", change: "تغيير المظهر", appearance: "المظهر" },
        ur: { light: "لائٹ", dark: "ڈارک", system: "سسٹم", change: "ظاہری انداز بدلیں", appearance: "ظاہری انداز" },
    }[locale];

    useEffect(() => {
        if (!open) return;

        const handlePointerDown = (event: PointerEvent) => {
            if (
                menuRef.current &&
                event.target instanceof Node &&
                !menuRef.current.contains(event.target)
            ) {
                setOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setOpen(false);
            }
        };

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open]);

    const options = [
        {
            value: "light",
            label: T.light,
            icon: Sun,
        },
        {
            value: "dark",
            label: T.dark,
            icon: Moon,
        },
        {
            value: "system",
            label: T.system,
            icon: Monitor,
        },
    ];

    if (!mounted) {
        return (
            <div
                aria-hidden="true"
                className="h-10 w-10 rounded-xl border border-border bg-muted/50"
            />
        );
    }

    const CurrentIcon =
        options.find((item) => item.value === theme)?.icon ?? Monitor;

    return (
        <div ref={menuRef} className="relative w-fit">
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    onClick={() => setOpen((previous) => !previous)}
                    aria-label={T.change}
                    aria-expanded={open}
                    aria-haspopup="menu"
                    className="water-hover flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-white/60 text-[#060638] backdrop-blur-lg dark:bg-white/[0.06] dark:text-[#00f6ff]"
                >
                    <CurrentIcon size={19} />
                </button>

                {presence.mounted && (
                    <div
                        data-pop="menu"
                        data-state={presence.state}
                        role="menu"
                        aria-label={T.appearance}
                        className="flex items-center gap-1 rounded-xl border border-border bg-white/95 p-1 shadow-md backdrop-blur-xl dark:bg-[#0b0b35]/95"
                    >
                        {options.map(({ value, label, icon: Icon }) => (
                            <button
                                key={value}
                                type="button"
                                role="menuitemradio"
                                aria-label={label}
                                aria-checked={theme === value}
                                title={label}
                                onClick={() => {
                                    setTheme(value as Theme);
                                    setOpen(false);
                                }}
                                className={`water-hover flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${theme === value
                                        ? "bg-cyan-50 text-[#060638] dark:bg-[#00f6ff]/10 dark:text-[#00f6ff]"
                                        : "text-foreground hover:bg-muted"
                                    }`}
                            >
                                <Icon size={17} />
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
