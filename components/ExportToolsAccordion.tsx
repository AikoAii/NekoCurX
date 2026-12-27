"use client";

import { useState } from "react";
import { ChevronDown, Sparkles, Trash2, Wrench } from "lucide-react";
import type { AutoFillStrategy } from "@/lib/nkx/auto-fill";
import { cn } from "@/lib/utils";

interface ExportToolsAccordionProps {
  missingStandardCount: number;
  fallbackCount: number;
  hasValidCursors: boolean;
  onAutoFill: (strategy: AutoFillStrategy) => void;
  onClearFallback: () => void;
}

const STRATEGIES: ReadonlyArray<{
  id: AutoFillStrategy;
  label: string;
  hint: string;
}> = [
  {
    id: "smart",
    label: "Smart",
    hint: "Borrow matching theme cursors first, then procedural 32×32 fallbacks",
  },
  {
    id: "borrow",
    label: "Borrow",
    hint: "Borrow only from similar roles already in this theme",
  },
  {
    id: "geometric",
    label: "Geometric",
    hint: "Use minimal high-contrast procedural 32×32 fallbacks for missing roles",
  },
];

export default function ExportToolsAccordion({
  missingStandardCount,
  fallbackCount,
  hasValidCursors,
  onAutoFill,
  onClearFallback,
}: ExportToolsAccordionProps) {
  const [open, setOpen] = useState(false);
  const [strategy, setStrategy] = useState<AutoFillStrategy>("smart");

  const activeHint = STRATEGIES.find((s) => s.id === strategy)?.hint ?? "";

  return (
    <div
      className="border-t-[1.5px] pt-4"
      style={{ borderColor: "var(--border-hairline)" }}
    >
      <div
        className="overflow-hidden rounded-lg border-[1.5px] bg-[var(--bg-subtle)]"
        style={{ borderColor: "var(--border-color)" }}
      >
        <button
          type="button"
          data-testid="export-tools-accordion-toggle"
          aria-expanded={open}
          aria-controls="export-tools-accordion-panel"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-bold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-canvas)]"
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Wrench
              className="h-3.5 w-3.5 shrink-0 text-[var(--accent-link)]"
              aria-hidden="true"
            />
            <span className="truncate">Tools &amp; Share</span>
            {fallbackCount > 0 && (
              <span
                className="shrink-0 rounded border border-[#3730a3]/35 bg-[#e0e7ff] px-1.5 py-[1px] font-mono text-[10.5px] font-bold text-[#3730a3] dark:border-[#c7d2fe]/40 dark:bg-[#312e81] dark:text-[#c7d2fe]"
              >
                {fallbackCount} fallback
              </span>
            )}
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-[var(--ink-secondary)] transition-transform duration-150",
              open && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>

        {open && (
          <div
            id="export-tools-accordion-panel"
            data-testid="export-tools-accordion-panel"
            className="space-y-3 border-t-[1.5px] bg-[var(--bg-surface)] p-3"
            style={{ borderColor: "var(--border-hairline)" }}
          >
            {/* Opt-In Fill Missing Roles */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--ink-primary)]">
                  Fill missing roles
                </span>
                <span className="font-mono text-[11px] font-medium text-[var(--ink-secondary)] tabular-nums">
                  {missingStandardCount} core missing
                </span>
              </div>

              <div
                role="group"
                aria-label="Fallback fill strategy"
                className="grid grid-cols-3 gap-1"
              >
                {STRATEGIES.map((opt) => {
                  const active = strategy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`autofill-strategy-${opt.id}`}
                      aria-pressed={active}
                      title={opt.hint}
                      onClick={() => setStrategy(opt.id)}
                      className={cn(
                        "rounded-md border-[1.5px] px-2 py-1 text-[11px] font-semibold transition-colors",
                        active
                          ? "border-[var(--border-color)] bg-[var(--accent)] text-white"
                          : "border-[var(--border-color)]/45 bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] leading-snug text-[var(--ink-secondary)]">
                {activeHint}. Leaves existing mapped cursors untouched and keeps{" "}
                <span className="font-mono">Inherits</span> intact.
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="autofill-run-btn"
                  disabled={!hasValidCursors && strategy === "borrow"}
                  onClick={() => onAutoFill(strategy)}
                  className="neo-btn-sm inline-flex h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-link)]" />
                  Fill missing roles
                </button>
                {fallbackCount > 0 && (
                  <button
                    type="button"
                    data-testid="autofill-clear-btn"
                    onClick={onClearFallback}
                    className="neo-btn-sm inline-flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[#ffe4e6] hover:text-[#be123c] dark:hover:bg-[#3f1d24] dark:hover:text-[#fda4af]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear fallback
                  </button>
                )}
              </div>
            </div>

            {/* Reserved slot for PR v1.2-D: Preview Sheet PNG & Web Cursor Pack */}
          </div>
        )}
      </div>
    </div>
  );
}
