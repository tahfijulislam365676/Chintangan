import type { ReactNode } from "react";

type PageShellProps = {
    title: string;
    description?: string;
    eyebrow?: string;
    children?: ReactNode;
};

/** Standard inner-page wrapper: uses the shared site container and brand tokens. */
export default function PageShell({
    title,
    description,
    eyebrow,
    children,
}: PageShellProps) {
    return (
        <div className="site-container py-10 sm:py-14">
            <header className="mb-8 border-b border-border pb-6">
                {eyebrow && (
                    <p className="mb-2 text-sm font-semibold uppercase tracking-[0.15em] text-cyan-700 dark:text-[#00F6FF]">
                        {eyebrow}
                    </p>
                )}

                <h1 className="text-3xl leading-tight text-[#060638] dark:text-white sm:text-4xl">
                    {title}
                </h1>

                {description && (
                    <p className="mt-3 max-w-2xl text-base leading-7 text-muted-foreground">
                        {description}
                    </p>
                )}
            </header>

            {children}
        </div>
    );
}

export function EmptyState({ title, text }: { title: string; text: string }) {
    return (
        <div className="glossy-card rounded-2xl p-8 text-center sm:p-12">
            <h2 className="text-xl text-[#060638] dark:text-white">{title}</h2>
            <p className="mx-auto mt-3 max-w-md text-base leading-7 text-muted-foreground">
                {text}
            </p>
        </div>
    );
}
