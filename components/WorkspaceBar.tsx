"use client";

import {
  ArrowLeft,
  Files,
  FolderArchive,
  FolderOpen,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Undo2,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";

export type InputSourceKind = "ZIP Archive" | "Folder" | "Files" | "Demo" | null;

interface WorkspaceBarProps {
  themeName: string;
  inputSource: InputSourceKind;
  counts: {
    total: number;
    mapped: number;
    extras: number;
    errors: number;
  };
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  hasSavedWorkspace?: boolean;
  onRestoreWorkspace?: () => void;
  workspaceMode?: "simple" | "advanced";
  onToggleWorkspaceMode?: () => void;
  onBackHome: () => void;
}

export default function WorkspaceBar({
  themeName,
  inputSource,
  counts,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  hasSavedWorkspace = false,
  onRestoreWorkspace,
  workspaceMode = "simple",
  onToggleWorkspaceMode,
  onBackHome,
}: WorkspaceBarProps) {
  const { t } = useI18n();
  const SourceIcon =
    inputSource === "ZIP Archive"
      ? FolderArchive
      : inputSource === "Folder"
      ? FolderOpen
      : inputSource === "Demo"
      ? Sparkles
      : Files;

  return (
    <div className="neo-panel mb-4 flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 sm:px-4">
      <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="neo-btn-sm inline-flex h-8 shrink-0 items-center gap-1.5 bg-[var(--bg-btn-secondary)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t("bar.back")}
        </button>

        {onUndo && onRedo && (
          <div
            className="inline-flex shrink-0 items-center gap-1.5"
            role="group"
            aria-label="Edit history"
          >
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Undo last edit"
              title="Undo (Ctrl/Cmd+Z)"
              className="neo-btn-sm inline-flex h-8 shrink-0 items-center gap-1 bg-[var(--bg-btn-secondary)] px-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t("bar.undo")}</span>
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="Redo edit"
              title="Redo (Ctrl/Cmd+Shift+Z or Ctrl+Y)"
              className="neo-btn-sm inline-flex h-8 shrink-0 items-center gap-1 bg-[var(--bg-btn-secondary)] px-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Redo2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t("bar.redo")}</span>
            </button>
          </div>
        )}

        {hasSavedWorkspace && onRestoreWorkspace && (
          <button
            type="button"
            onClick={onRestoreWorkspace}
            className="neo-btn-sm inline-flex h-8 shrink-0 items-center gap-1.5 bg-[var(--accent-note)] px-2.5 text-xs font-semibold text-[#111318] hover:bg-[var(--accent-note-hover)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t("bar.restoreWorkspace")}
          </button>
        )}

        <span
          className="hidden h-4 w-[1.5px] shrink-0 sm:block"
          style={{ backgroundColor: "var(--border-hairline)" }}
          aria-hidden="true"
        />

        <span className="truncate text-[15px] font-bold tracking-normal text-[var(--ink-primary)]">
          {themeName || "ConvertedTheme"}
        </span>

        {inputSource && (
          <span
            className="inline-flex shrink-0 items-center gap-1 rounded border-[1.5px] bg-[var(--accent-note)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#111318]"
            style={{ borderColor: "var(--border-color)" }}
          >
            <SourceIcon className="h-3 w-3" />
            {inputSource}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 font-mono text-[12.5px] font-medium text-[var(--ink-secondary)] tabular-nums">
          <span>
            <strong className="font-semibold text-[var(--ink-primary)]">
              {counts.total}
            </strong>{" "}
            {counts.total === 1 ? t("bar.cursor") : t("bar.cursors")}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-emerald-700 dark:text-emerald-400">
              {counts.mapped}
            </strong>{" "}
            {t("bar.mapped")}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--accent-warn-ink)]">
              {counts.extras}
            </strong>{" "}
            {t("bar.extras")}
          </span>
          {counts.errors > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[var(--accent-warn-ink)]">
                {counts.errors} {t("bar.skip")}
              </span>
            </>
          )}
        </div>

        {onToggleWorkspaceMode && (
          <button
            type="button"
            data-testid="workspace-mode-toggle"
            onClick={onToggleWorkspaceMode}
            className="neo-btn-sm inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-note)] hover:text-[#111318]"
          >
            {workspaceMode === "advanced" ? (
              <>
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Converter
              </>
            ) : (
              <>
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Advanced Tools
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
