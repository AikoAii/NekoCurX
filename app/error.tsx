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
      <div
        className="w-full max-w-md rounded-2xl border bg-[var(--bg-surface)] p-8 text-center"
        style={{
          borderColor: "var(--border-hairline)",
          boxShadow: "var(--shadow-cloud)",
        }}
      >
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-[var(--ink-primary)]">
          Something went wrong
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
          {error.message ||
            "An unexpected client-side error occurred while processing cursor files."}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--ink-primary)] px-4 py-2 text-xs font-semibold text-white transition-transform duration-150 ease-out hover:bg-[#1b2f4a] active:scale-[0.98]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reload Studio
        </button>
      </div>
    </div>
  );
}
