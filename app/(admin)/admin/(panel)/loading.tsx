// Shown at once while the next dashboard page loads its data.
export default function Loading() {
    return (
        <div role="status" aria-busy="true" className="animate-pulse space-y-4">
            <span className="sr-only">…</span>
            <div className="h-8 w-48 rounded-lg bg-muted" />
            <div className="h-32 rounded-xl bg-muted" />
            <div className="h-64 rounded-xl bg-muted" />
        </div>
    );
}
