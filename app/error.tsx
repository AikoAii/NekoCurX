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
    <div className="flex min-h-screen items-center justify-center bg-[#f5f7fc] px-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-[#0b1226]">
          Something went wrong
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          {error.message ||
            "An unexpected client-side error occurred while processing cursor files."}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0b1226] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1677ff]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reload Studio
        </button>
      </div>
    </div>
  );
}
