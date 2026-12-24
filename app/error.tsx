"use client";

import { AlertCircle, RotateCcw } from "lucide-react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4">
      <div className="neo-panel w-full max-w-md p-8 text-center">
        <div
          className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg border-2 bg-[var(--accent-warn)] text-[var(--accent-danger)]"
          style={{ borderColor: "var(--border-color)" }}
        >
          <AlertCircle className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold tracking-[-0.01em] text-[var(--ink-primary)]">
          Something went wrong
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
          {error.message ||
            "An unexpected error occurred while processing cursor files."}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="neo-btn mt-6 inline-flex items-center gap-2 bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reload
        </button>
      </div>
    </div>
  );
}
