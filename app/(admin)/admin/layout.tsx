import type { Metadata } from "next";

export const metadata: Metadata = {
    title: "Dashboard | Chintangan",
    robots: { index: false, follow: false },
};

// The dashboard never uses prebuilt (static) pages: everything depends on who is signed in.
export const instant = false;

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
    return <div className="contents">{children}</div>;
}
