"use client";

import { useEffect, useState } from "react";

/**
 * Keeps a popup in the page for a short moment after it is closed so its exit animation can play.
 * Use: const p = usePresence(open); {p.mounted && <div data-pop data-state={p.state}>…</div>}
 */
export function usePresence(open: boolean, ms = 160) {
    const [prev, setPrev] = useState(open);
    const [leaving, setLeaving] = useState(false);
    if (prev !== open) {
        setPrev(open);
        setLeaving(!open);
    }
    useEffect(() => {
        if (!leaving) return;
        const id = setTimeout(() => setLeaving(false), ms);
        return () => clearTimeout(id);
    }, [leaving, ms]);
    return { mounted: open || leaving, state: open ? ("open" as const) : ("closed" as const) };
}
