"use client";

import { History, RotateCcw, Trash2 } from "lucide-react";
import {
  formatSessionUsageLabel,
  type PersistedSessionMeta,
} from "@/lib/nkx/session-store";

interface SessionRestoreBannerProps {
  meta: PersistedSessionMeta;
  isRestoring?: boolean;
  onRestore: () => void;
  onDiscard: () => void;
}

export default function SessionRestoreBanner({
  meta,
  isRestoring = false,
  onRestore,
  onDiscard,
}: SessionRestoreBannerProps) {
  const sizeLabel = formatSessionUsageLabel(meta.byteSize);
  const cursorLabel = `${meta.cursorCount} cursor${
    meta.cursorCount === 1 ? "" : "s"
  }`;

  return (
    <div className="page-container pt-4">
      <div
        role="region"
        aria-label="Saved local session available"
        data-testid="session-restore-banner"
        className="neo-card flex flex-col gap-3 bg-[var(--accent-soft)] px-4 py-3 text-[var(--ink-primary)] sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
          <History
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-link)] sm:mt-0"
            aria-hidden="true"
          />
          <p className="min-w-0 text-[13px] leading-snug font-semibold text-[var(--ink-primary)]">
            Saved session found
            <span className="mx-1.5 font-normal text-[var(--ink-secondary)]">
              &middot;
            </span>
            <span className="font-mono text-[12px] font-bold text-[var(--accent-link)] tabular-nums">
              {meta.themeName}
            </span>
            <span className="mx-1.5 font-normal text-[var(--ink-secondary)]">
              &middot;
            </span>
            <span className="tabular-nums">{cursorLabel}</span>
            <span className="mx-1.5 font-normal text-[var(--ink-secondary)]">
              &middot;
            </span>
            <span className="font-mono text-[12px] tabular-nums">
              {sizeLabel}
            </span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            data-testid="session-restore-btn"
            disabled={isRestoring}
            onClick={onRestore}
            className="neo-btn-sm inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap bg-[var(--accent)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {isRestoring ? "Restoring…" : "Restore"}
          </button>
          <button
            type="button"
            data-testid="session-discard-btn"
            disabled={isRestoring}
            onClick={onDiscard}
            className="neo-btn-sm inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[#ffe4e6] hover:text-[#be123c] disabled:opacity-60 dark:hover:bg-[#3f1d24] dark:hover:text-[#fda4af]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Discard
          </button>
        </div>
      </div>
    </div>
  );
}
