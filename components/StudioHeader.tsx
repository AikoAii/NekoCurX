"use client";

import Image from "next/image";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import logoWebp from "@/public/logo.webp";

interface StudioHeaderProps {
  hasItems: boolean;
  onAddFiles: () => void;
  onClearAll: () => void;
  onLoadDemo: () => void;
}

export default function StudioHeader({
  hasItems,
  onAddFiles,
  onClearAll,
  onLoadDemo,
}: StudioHeaderProps) {
  return (
    <header
      className="sticky top-0 z-20 border-b bg-white/90 backdrop-blur-md"
      style={{ borderColor: "var(--border-hairline)" }}
    >
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          {/* Phase 5C logo swap slot: header lockup (mobile h-7 w-[98px], desktop h-9 w-[132px]) */}
          <div className="relative h-7 w-[98px] shrink-0 sm:h-9 sm:w-[132px]">
            <Image
              src={logoWebp}
              alt="NekoCurX"
              fill
              priority
              sizes="(max-width: 639px) 98px, 132px"
              referrerPolicy="no-referrer"
              className="object-contain object-left"
            />
          </div>
          <span
            className="hidden h-4 w-px shrink-0 sm:block"
            style={{ backgroundColor: "var(--border-hairline)" }}
            aria-hidden="true"
          />
          <p className="hidden truncate text-xs text-[var(--ink-secondary)] sm:block">
            Windows{" "}
            <span className="font-mono text-[var(--ink-primary)]">.ani</span>
            {" / "}
            <span className="font-mono text-[var(--ink-primary)]">.cur</span>
            {" → Linux XCursor Converter"}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {hasItems && (
            <>
              <button
                type="button"
                onClick={onAddFiles}
                aria-label="Add Files"
                title="Add .ani, .cur, .ico, .inf, or .zip files"
                className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-all duration-150 ease-out hover:border-[var(--accent)]/40 hover:bg-[var(--bg-subtle)] active:scale-[0.98] sm:gap-1.5 sm:px-3"
                style={{ borderColor: "var(--border-hairline)" }}
              >
                <Plus className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                <span className="sm:hidden">Add</span>
                <span className="hidden sm:inline">Add Files</span>
              </button>
              <button
                type="button"
                onClick={onClearAll}
                aria-label="Clear all cursors"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-medium text-[var(--ink-secondary)] transition-all duration-150 ease-out hover:bg-rose-50 hover:text-rose-700 active:scale-[0.98] sm:px-2.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onLoadDemo}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#122033] px-3 text-xs font-semibold text-white transition-all duration-150 ease-out hover:bg-[#1b2f4a] active:scale-[0.98] sm:px-3.5"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Demo</span>
            <span className="hidden sm:inline">Demo Theme</span>
          </button>
        </div>
      </div>
    </header>
  );
}
