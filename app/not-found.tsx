import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4">
      <div
        className="w-full max-w-md rounded-2xl border bg-[var(--bg-surface)] p-8 text-center"
        style={{
          borderColor: "var(--border-hairline)",
          boxShadow: "var(--shadow-cloud)",
        }}
      >
        <p className="font-mono text-xs font-semibold tracking-wider text-[var(--accent-ink)] tabular-nums">
          404
        </p>
        <h1 className="mt-2 text-xl font-bold text-[var(--ink-primary)]">
          Page not found
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
          This route does not exist in NekoCurX Studio.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--ink-primary)] px-4 py-2 text-xs font-semibold text-white transition-transform duration-150 ease-out hover:bg-[#1b2f4a] active:scale-[0.98]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Studio
        </Link>
      </div>
    </div>
  );
}
