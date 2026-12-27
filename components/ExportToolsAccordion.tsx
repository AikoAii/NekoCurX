"use client";

import { useState } from "react";
import {
  ChevronDown,
  Database,
  Download,
  Image as ImageIcon,
  Loader2,
  Moon,
  Package,
  Sparkles,
  Sun,
  Trash2,
  Wrench,
} from "lucide-react";
import type { AutoFillStrategy } from "@/lib/nkx/auto-fill";
import type { PreviewSheetSurface } from "@/lib/nkx/preview-sheet";
import {
  MAX_SESSION_BYTES,
  formatSessionMb,
  formatSessionUsageLabel,
} from "@/lib/nkx/session-store";
import {
  DEFAULT_WEB_CURSOR_SIZE,
  WEB_CURSOR_SIZES,
  type WebCursorSize,
} from "@/lib/nkx/web-cursor-pack";
import { cn } from "@/lib/utils";

interface ExportToolsAccordionProps {
  missingStandardCount: number;
  fallbackCount: number;
  hasValidCursors: boolean;
  onAutoFill?: (strategy: AutoFillStrategy) => void;
  onClearFallback?: () => void;
  onExportPreviewSheet?: (surface: PreviewSheetSurface) => Promise<void>;
  onExportWebCursorPack?: (sizePx: WebCursorSize) => Promise<void>;
  rememberSession?: boolean;
  sessionByteSize?: number;
  sessionWarning?: string | null;
  hasSavedSession?: boolean;
  onToggleRememberSession?: (enabled: boolean) => void;
  onClearSavedSession?: () => void;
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
  onExportPreviewSheet,
  onExportWebCursorPack,
  rememberSession = false,
  sessionByteSize = 0,
  sessionWarning = null,
  hasSavedSession = false,
  onToggleRememberSession,
  onClearSavedSession,
}: ExportToolsAccordionProps) {
  const [open, setOpen] = useState(false);
  const [strategy, setStrategy] = useState<AutoFillStrategy>("smart");
  const [sheetSurface, setSheetSurface] =
    useState<PreviewSheetSurface>("light");
  const [isRenderingSheet, setIsRenderingSheet] = useState(false);
  const [webSize, setWebSize] = useState<WebCursorSize>(
    DEFAULT_WEB_CURSOR_SIZE
  );
  const [isBuildingWeb, setIsBuildingWeb] = useState(false);

  const activeHint = STRATEGIES.find((s) => s.id === strategy)?.hint ?? "";
  const maxMb = formatSessionMb(MAX_SESSION_BYTES);
  const usedLabel = formatSessionUsageLabel(sessionByteSize);
  const usagePct = Math.min(
    100,
    Math.max(
      sessionByteSize > 0 ? 2 : 0,
      Math.round((sessionByteSize / MAX_SESSION_BYTES) * 100)
    )
  );

  const handlePreviewSheetClick = async () => {
    if (!onExportPreviewSheet || isRenderingSheet) return;
    setIsRenderingSheet(true);
    try {
      await onExportPreviewSheet(sheetSurface);
    } finally {
      setIsRenderingSheet(false);
    }
  };

  const handleWebPackClick = async () => {
    if (!onExportWebCursorPack || isBuildingWeb) return;
    setIsBuildingWeb(true);
    try {
      await onExportWebCursorPack(webSize);
    } finally {
      setIsBuildingWeb(false);
    }
  };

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
              <span className="shrink-0 rounded border border-[#3730a3]/35 bg-[#e0e7ff] px-1.5 py-[1px] font-mono text-[10.5px] font-bold text-[#3730a3] dark:border-[#c7d2fe]/40 dark:bg-[#312e81] dark:text-[#c7d2fe]">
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
            className="space-y-3.5 border-t-[1.5px] bg-[var(--bg-surface)] p-3"
            style={{ borderColor: "var(--border-hairline)" }}
          >
            {/* 1. Opt-In Fill Missing Roles */}
            {(onAutoFill || onClearFallback) && (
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
                  {activeHint}. Leaves existing mapped cursors untouched and
                  keeps <span className="font-mono">Inherits</span> intact.
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="autofill-run-btn"
                    disabled={!hasValidCursors && strategy === "borrow"}
                    onClick={() => onAutoFill?.(strategy)}
                    className="neo-btn-sm inline-flex h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-link)]" />
                    Fill missing roles
                  </button>
                  {fallbackCount > 0 && (
                    <button
                      type="button"
                      data-testid="autofill-clear-btn"
                      onClick={() => onClearFallback?.()}
                      className="neo-btn-sm inline-flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[#ffe4e6] hover:text-[#be123c] dark:hover:bg-[#3f1d24] dark:hover:text-[#fda4af]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Clear fallback
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 2. Preview Sheet PNG */}
            {onExportPreviewSheet && (
              <div
                className="space-y-2 border-t-[1.5px] pt-3"
                style={{ borderColor: "var(--border-hairline)" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                    <ImageIcon
                      className="h-3.5 w-3.5 text-[var(--accent-link)]"
                      aria-hidden="true"
                    />
                    Preview Sheet (PNG)
                  </span>
                  <div
                    role="group"
                    aria-label="Preview sheet surface theme"
                    className="inline-flex rounded-md border-[1.5px] bg-[var(--bg-subtle)] p-0.5"
                    style={{ borderColor: "var(--border-color)" }}
                  >
                    {(
                      [
                        { id: "light", label: "Light", Icon: Sun },
                        { id: "dark", label: "Dark", Icon: Moon },
                      ] as const
                    ).map(({ id, label, Icon }) => {
                      const active = sheetSurface === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          data-testid={`preview-sheet-surface-${id}`}
                          aria-pressed={active}
                          onClick={() => setSheetSurface(id)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold transition-colors",
                            active
                              ? "bg-[var(--accent-note)] text-[#111318]"
                              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          )}
                        >
                          <Icon className="h-3 w-3" aria-hidden="true" />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="text-[11px] leading-snug text-[var(--ink-secondary)]">
                  15-role collage using your current pipeline edits, ready to
                  share.
                </p>
                <button
                  type="button"
                  data-testid="preview-sheet-download-btn"
                  disabled={!hasValidCursors || isRenderingSheet}
                  onClick={handlePreviewSheetClick}
                  className="neo-btn-sm inline-flex h-8 w-full items-center justify-center gap-1.5 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isRenderingSheet ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Rendering PNG…
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" />
                      Download Preview Sheet (.png)
                    </>
                  )}
                </button>
              </div>
            )}

            {/* 3. Web Cursor Pack ZIP */}
            {onExportWebCursorPack && (
              <div
                className="space-y-2 border-t-[1.5px] pt-3"
                style={{ borderColor: "var(--border-hairline)" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                    <Package
                      className="h-3.5 w-3.5 text-[var(--accent-link)]"
                      aria-hidden="true"
                    />
                    Web Cursor Pack (ZIP)
                  </span>
                  <span className="font-mono text-[11px] font-medium text-[var(--ink-secondary)] tabular-nums">
                    {webSize}px
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="Web cursor PNG size"
                  className="grid grid-cols-4 gap-1"
                >
                  {WEB_CURSOR_SIZES.map((sz) => {
                    const active = webSize === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        data-testid={`web-pack-size-${sz}`}
                        aria-pressed={active}
                        onClick={() => setWebSize(sz)}
                        className={cn(
                          "rounded-md border-[1.5px] px-1.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors",
                          active
                            ? "border-[var(--border-color)] bg-[var(--accent)] text-white"
                            : "border-[var(--border-color)]/45 bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
                        )}
                      >
                        {sz}px
                      </button>
                    );
                  })}
                </div>

                <p className="text-[11px] leading-snug text-[var(--ink-secondary)]">
                  Includes PNGs, <span className="font-mono">cursors.css</span>,{" "}
                  <span className="font-mono">cursors-animate.js</span>, and a
                  local <span className="font-mono">demo.html</span>.
                </p>

                <button
                  type="button"
                  data-testid="web-pack-download-btn"
                  disabled={!hasValidCursors || isBuildingWeb}
                  onClick={handleWebPackClick}
                  className="neo-btn-sm inline-flex h-8 w-full items-center justify-center gap-1.5 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isBuildingWeb ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Packing ZIP…
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" />
                      Download Web Pack (.zip)
                    </>
                  )}
                </button>
              </div>
            )}

            {/* 4. Opt-In IndexedDB Session Recovery (default OFF) */}
            {onToggleRememberSession && (
              <div
                className="space-y-2 border-t-[1.5px] pt-3"
                style={{ borderColor: "var(--border-hairline)" }}
              >
                <button
                  type="button"
                  role="switch"
                  data-testid="session-remember-toggle"
                  aria-checked={rememberSession}
                  onClick={() => onToggleRememberSession(!rememberSession)}
                  className="flex w-full items-start justify-between gap-3 text-left"
                >
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                      <Database
                        className="h-3.5 w-3.5 shrink-0 text-[var(--accent-link)]"
                        aria-hidden="true"
                      />
                      Remember session locally
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-secondary)]">
                      Stored only in this browser &mdash; never uploaded. Undo
                      history resets on reload.
                    </p>
                  </div>
                  <span
                    className={cn(
                      "mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-md border-[1.5px] p-0.5 transition-colors",
                      rememberSession
                        ? "bg-[var(--accent)]"
                        : "bg-[var(--bg-subtle)]"
                    )}
                    style={{ borderColor: "var(--border-color)" }}
                  >
                    <span
                      className={cn(
                        "h-3.5 w-3.5 rounded-sm border border-[#111318] bg-white transition-transform duration-150",
                        rememberSession ? "translate-x-4" : "translate-x-0"
                      )}
                    />
                  </span>
                </button>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[var(--ink-secondary)]">
                    <span>Local storage usage</span>
                    <span
                      data-testid="session-usage-text"
                      className="font-mono font-semibold text-[var(--ink-primary)] tabular-nums"
                    >
                      {usedLabel} / {Number(maxMb).toFixed(0)} MB
                    </span>
                  </div>
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full border bg-[var(--bg-subtle)]"
                    style={{ borderColor: "var(--border-hairline)" }}
                  >
                    <div
                      className={cn(
                        "h-full transition-all duration-150",
                        usagePct >= 90
                          ? "bg-[var(--accent-danger)]"
                          : "bg-[var(--accent)]"
                      )}
                      style={{ width: `${usagePct}%` }}
                    />
                  </div>
                </div>

                {sessionWarning && (
                  <p
                    role="alert"
                    data-testid="session-warning-text"
                    className="rounded-md border-[1.5px] bg-[var(--accent-warn)] px-2.5 py-1.5 text-[11px] font-medium leading-snug text-[var(--accent-warn-ink)]"
                    style={{ borderColor: "var(--border-hairline)" }}
                  >
                    {sessionWarning}
                  </p>
                )}

                {onClearSavedSession && (hasSavedSession || sessionByteSize > 0) && (
                  <button
                    type="button"
                    data-testid="session-clear-btn"
                    onClick={onClearSavedSession}
                    className="neo-btn-sm inline-flex h-8 w-full items-center justify-center gap-1.5 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[#ffe4e6] hover:text-[#be123c] dark:hover:bg-[#3f1d24] dark:hover:text-[#fda4af]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear saved session
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
