import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4">
      <div className="neo-panel w-full max-w-md p-8 text-center">
        <span
          className="inline-block rounded-md border-[1.5px] bg-[var(--accent-note)] px-2 py-0.5 font-mono text-xs font-semibold text-[#14171c] tabular-nums"
          style={{ borderColor: "var(--border-color)" }}
        >
          404
        </span>
        <h1 className="mt-3 text-xl font-bold tracking-[-0.01em] text-[var(--ink-primary)]">
          Page not found
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
          This route does not exist in NekoCurX.
        </p>
        <Link
          href="/"
          className="neo-btn mt-6 inline-flex items-center gap-2 bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Converter
        </Link>
      </div>
    </div>
  );
}
