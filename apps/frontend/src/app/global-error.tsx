'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-svh flex-col items-center justify-center bg-neutral-50 px-6 text-center text-neutral-900">
        <div className="max-w-md space-y-4">
          <h1 className="text-2xl font-semibold tracking-tight">Application Error</h1>
          <p className="text-sm text-neutral-600">
            Souvenir encountered a critical error while loading. You can attempt to recover below.
          </p>
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-9 items-center justify-center rounded-md bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-800"
          >
            Reload view
          </button>
        </div>
      </body>
    </html>
  );
}
