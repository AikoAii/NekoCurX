"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  FileText,
  FolderOpen,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { LoadedCursorItem } from "@/lib/nkx/types";
import type { FilterMode } from "@/hooks/useCursorTheme";
import type { PipelineProgress } from "@/lib/nkx/protocol";
import { linuxCursorRoles, sanitizeExtraName } from "@/lib/nkx/detector";
import CursorCanvas from "./CursorCanvas";
import { cn } from "@/lib/utils";

interface CursorListPaneProps {
  items: LoadedCursorItem[];
  selectedId: string | null;
  filterMode: FilterMode;
  counts: {
    total: number;
    parsed: number;
    mapped: number;
    extras: number;
    errors: number;
  };
  infFileName: string | null;
  isLoading: boolean;
  decodeProgress: PipelineProgress | null;
  onFilterChange: (mode: FilterMode) => void;
  onSelectItem: (id: string) => void;
  onRoleChange: (id: string, role: string) => void;
  onRemoveItem: (id: string) => void;
  onSelectFolder: () => void;
}

export default function CursorListPane({
  items,
  selectedId,
  filterMode,
  counts,
  infFileName,
  isLoading,
  decodeProgress,
  onFilterChange,
  onSelectItem,
  onRoleChange,
  onRemoveItem,
  onSelectFolder,
}: CursorListPaneProps) {
  const [query, setQuery] = useState("");
  const showSearch = counts.total > 12;

  const visibleItems = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!showSearch || !trimmed) return items;
    return items.filter(
      (i) =>
        i.fileName.toLowerCase().includes(trimmed) ||
        i.assignedRole.toLowerCase().includes(trimmed)
    );
  }, [items, query, showSearch]);

  const progressRatio =
    decodeProgress && decodeProgress.total > 0
      ? Math.max(0, Math.min(1, decodeProgress.current / decodeProgress.total))
      : 0;

  return (
    <section
      className="flex flex-col overflow-hidden rounded-2xl border bg-[var(--bg-surface)]"
      style={{
        borderColor: "var(--border-hairline)",
        boxShadow: "var(--shadow-cloud)",
      }}
      aria-label="Loaded cursor files"
    >
      {/* Top Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 border-b px-4 py-3"
        style={{ borderColor: "var(--border-hairline)" }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex items-center gap-0.5 rounded-xl bg-[var(--bg-subtle)] p-1"
            role="group"
            aria-label="Filter cursors"
          >
            {(
              [
                { id: "all", label: "All", count: counts.total },
                { id: "mapped", label: "Mapped", count: counts.mapped },
                { id: "extras", label: "Extras", count: counts.extras },
              ] as const
            ).map((tab) => {
              const active = filterMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onFilterChange(tab.id)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-all duration-150 ease-out active:scale-[0.98]",
                    active
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(18,32,51,0.08)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "font-mono text-[11px] tabular-nums",
                      active
                        ? "text-[var(--accent-ink)]"
                        : "text-[var(--ink-secondary)]"
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {infFileName && (
            <span
              className="inline-flex items-center gap-1 text-xs text-[var(--ink-secondary)]"
              title={`Mappings loaded from ${infFileName}`}
            >
              <FileText className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
              <span className="max-w-[140px] truncate font-mono text-[11px] text-[var(--ink-primary)]">
                {infFileName}
              </span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onSelectFolder}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] active:scale-[0.98]"
        >
          <FolderOpen className="h-3.5 w-3.5" />
          Folder
        </button>
      </div>

      {/* Quick Search (appears automatically when > 12 cursors loaded) */}
      {showSearch && (
        <div
          className="border-b px-4 py-2"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div className="flex items-center gap-2 rounded-lg bg-[var(--bg-subtle)]/70 px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by filename or role…"
              aria-label="Filter cursor list"
              className="w-full bg-transparent text-xs text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-secondary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="rounded p-0.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Compositor-only Web Worker Decode Progress */}
      {isLoading && (
        <div
          className="border-b bg-[#f4f8fd] px-4 py-2.5 text-xs text-[var(--accent-ink)]"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-medium">
              {decodeProgress?.label ?? "Decoding binary cursor files…"}
            </span>
            {decodeProgress && decodeProgress.total > 0 && (
              <span className="font-mono text-[11px] font-semibold tabular-nums">
                {Math.round(progressRatio * 100)}%
              </span>
            )}
          </div>
          {decodeProgress && decodeProgress.total > 0 && (
            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[var(--accent)]/15">
              <div
                className="h-full w-full origin-left rounded-full bg-[var(--accent-solid)] transition-transform duration-150 ease-out"
                style={{ transform: `scaleX(${progressRatio})` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Scrollable Cursor Rows */}
      <div className="cloud-scroll lg:max-h-[calc(100vh-11.5rem)] lg:overflow-y-auto">
        {visibleItems.map((item) => {
          const isSelected = selectedId === item.id;
          const primarySize = item.animation?.sizes
            ? item.animation.sizes[item.animation.sizes.length - 1]
            : null;
          const frameCount = primarySize?.frames.length ?? 0;
          const isAnimated = frameCount > 1;

          return (
            <div
              key={item.id}
              onClick={() => onSelectItem(item.id)}
              className={cn(
                "group relative flex cursor-pointer items-center gap-3 border-b px-4 py-2.5 transition-colors duration-150 last:border-b-0",
                isSelected
                  ? "bg-[var(--bg-subtle)]/90"
                  : "hover:bg-[var(--bg-subtle)]/45"
              )}
              style={{ borderColor: "var(--border-hairline)" }}
            >
              {/* Thumbnail on subtle mist surface (no outer border box) */}
              <div
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-150",
                  isSelected ? "bg-white/90" : "bg-[var(--bg-subtle)]"
                )}
              >
                {item.status === "parsed" && primarySize ? (
                  <CursorCanvas
                    frames={primarySize.frames}
                    isPlaying={isAnimated}
                    displaySize={34}
                  />
                ) : (
                  <AlertCircle className="h-5 w-5 text-rose-600" />
                )}
              </div>

              {/* Metadata + Role Control */}
              <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                      {item.fileName}
                    </span>
                    {item.matchSource === "inf" && (
                      <span
                        title="Matched via install.inf"
                        className="inline-flex shrink-0 items-center text-[var(--accent-ink)]"
                        aria-label="Matched via install.inf"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>

                  {item.status === "parsed" && item.rawSizes ? (
                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                      <span className="truncate">
                        {item.rawSizes.map((s) => `${s}px`).join(", ")}
                      </span>
                      {isAnimated && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0 font-semibold text-[var(--accent-ink)]">
                            {frameCount}f
                          </span>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="mt-0.5 truncate text-[11px] text-rose-700">
                      {item.errorMessage}
                    </div>
                  )}
                </div>

                {/* Subtle Role Select & Delete */}
                {item.status === "parsed" && (
                  <div
                    className="flex shrink-0 items-center justify-between gap-1 sm:justify-end"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      aria-label={`Linux XCursor role for ${item.fileName}`}
                      value={item.isExtra ? "extras" : item.assignedRole}
                      onChange={(e) => onRoleChange(item.id, e.target.value)}
                      className={cn(
                        "w-full max-w-[180px] truncate rounded-lg border border-transparent px-2 py-1 font-mono text-xs font-medium outline-none transition-colors duration-150 sm:w-[164px] sm:py-1.5",
                        item.isExtra
                          ? "bg-amber-50/90 text-amber-800 hover:border-amber-200 focus:border-amber-400 focus:bg-white"
                          : isSelected
                          ? "border-[var(--border-hairline)] bg-white text-[var(--ink-primary)] focus:border-[var(--accent)]"
                          : "bg-[var(--bg-subtle)]/50 text-[var(--ink-secondary)] sm:bg-transparent group-hover:border-[var(--border-hairline)] group-hover:bg-white group-hover:text-[var(--ink-primary)] focus:border-[var(--accent)] focus:bg-white focus:text-[var(--ink-primary)]"
                      )}
                    >
                      {linuxCursorRoles.map((role) => (
                        <option key={role} value={role}>
                          {role}
                        </option>
                      ))}
                      <option value="extras">
                        extras/{sanitizeExtraName(item.fileName)}
                      </option>
                    </select>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={`Remove ${item.fileName}`}
                      className="rounded-lg p-1.5 text-[var(--ink-secondary)] opacity-60 transition-all duration-150 hover:bg-rose-50 hover:text-rose-700 hover:opacity-100 group-hover:opacity-100 active:scale-[0.95]"
                      title="Remove cursor"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {visibleItems.length === 0 && (
          <div className="px-4 py-12 text-center text-xs text-[var(--ink-secondary)]">
            {query.trim()
              ? `No cursors match "${query.trim()}".`
              : "No cursors match this filter."}
          </div>
        )}
      </div>
    </section>
  );
}
