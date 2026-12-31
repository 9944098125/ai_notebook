export default function Loading() {
  return (
    <div
      className="flex min-h-svh items-center justify-center px-6"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <div
          className="size-6 animate-spin rounded-full border-2 border-border border-t-primary"
          aria-hidden="true"
        />
        <span className="text-sm">Loading Souvenir…</span>
      </div>
    </div>
  );
}
