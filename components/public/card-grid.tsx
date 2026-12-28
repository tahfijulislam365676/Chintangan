"use client";

import { useEffect, useRef } from "react";

/**
 * Story card grid without empty holes: each card takes only its own height and the next one
 * moves up into the free space. Cards keep their left-to-right order. Without JavaScript it is
 * an ordinary grid.
 */
export default function CardGrid({ className, children }: { className: string; children: React.ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const grid = ref.current;
        if (!grid) return;
        const ROW = 4; // px, height of one hidden grid row
        const GAP = 20; // px, same as gap-5
        grid.style.gridAutoRows = `${ROW}px`;
        grid.style.rowGap = "0px";
        const fit = (card: HTMLElement) => {
            card.style.gridRowEnd = `span ${Math.ceil((card.offsetHeight + GAP) / ROW)}`;
        };
        const observer = new ResizeObserver((entries) => entries.forEach((e) => fit(e.target as HTMLElement)));
        const cards = Array.from(grid.children) as HTMLElement[];
        cards.forEach((card) => {
            fit(card);
            observer.observe(card);
        });
        return () => {
            observer.disconnect();
            grid.style.gridAutoRows = "";
            grid.style.rowGap = "";
            cards.forEach((card) => (card.style.gridRowEnd = ""));
        };
    }, [children]);

    return (
        <div ref={ref} className={className}>
            {children}
        </div>
    );
}
