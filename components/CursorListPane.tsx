"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  FileText,
  FolderOpen,
  Info,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { LoadedCursorItem, ScaleAlgorithm } from "@/lib/nkx/types";
import type { FilterMode } from "@/hooks/useCursorTheme";
import type { PipelineProgress } from "@/lib/nkx/protocol";
import { linuxCursorRoles, sanitizeExtraName } from "@/lib/nkx/detector";
import { resolvePrimaryItemsByRole } from "@/lib/nkx/role-matcher";
import {
  formatRoleOptionLabel,
  getRoleDescription,
  matchesRoleQuery,
} from "@/lib/nkx/role-labels";
import type { BatchScalingEffectPatch } from "@/lib/nkx/batch-actions";
import BatchActionBar from "./BatchActionBar";
import CursorCanvas from "./CursorCanvas";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface CursorListPaneProps {
  items: LoadedCursorItem[];
  allItems?: LoadedCursorItem[];
  selectedId: string | null;
  filterMode: FilterMode;
  counts: {
    total: number;
    parsed: number;
    mapped: number;
    extras: number;
    errors: number;
    duplicates?: number;
    suggested?: number;
    fallback?: number;
  };
  duplicateRoles?: ReadonlySet<string>;
  primaryByRole?: Record<string, string>;
  infFileName: string | null;
  isLoading: boolean;
  statusMessage?: string | null;
  decodeProgress: PipelineProgress | null;
  scaleAlgorithm?: ScaleAlgorithm;
  mirrorLeftHanded?: boolean;
  onFilterChange: (mode: FilterMode) => void;
  onSelectItem: (id: string) => void;
  onFocusItem?: (id: string) => void;
  onRoleChange: (id: string, role: string) => void;
  onSetPrimary?: (role: string, itemId: string) => void;
  onRemoveItem: (id: string) => void;
  onBatchNudgeHotspots?: (selectedIds: ReadonlySet<string>, dx: number, dy: number) => void;
  onBatchRemoveUnmapped?: (selectedIds: ReadonlySet<string>, count: number) => void;
  onBatchResetRoles?: (selectedIds: ReadonlySet<string>, count: number) => void;
  onBatchApplyScalingEffect?: (
    selectedIds: ReadonlySet<string>,
    patch: BatchScalingEffectPatch
  ) => void;
  onSelectFolder: () => void;
  onCancelImport?: () => void;
}

const EXTRAS_EXPLANATION =
  "Unmapped cursors are saved in extras/ inside the ZIP and are not assigned to standard Linux roles automatically.";

function getMappingBadge(item: LoadedCursorItem): {
  label: "Auto" | "Suggested" | "Manual" | "Fallback" | "Unmapped";
  title: string;
  className: string;
} {
  if (item.isExtra || item.assignedRole === "extras") {
    return {
      label: "Unmapped",
      title: "Unmapped — saved in extras/ inside the ZIP",
      className:
        "border-[var(--accent-warn-ink)]/35 bg-[var(--accent-warn)] text-[var(--accent-warn-ink)]",
    };
  }
  if (item.matchSource === "manual") {
    return {
      label: "Manual",
      title: "Manually assigned role",
      className:
        "border-[var(--border-color)]/35 bg-[var(--bg-subtle)] text-[var(--ink-primary)]",
    };
  }
  if (item.matchSource === "inf") {
    return {
      label: "Auto",
      title: "Mapped via install.inf",
      className:
        "border-[var(--accent-link)]/35 bg-[var(--accent-soft)] text-[var(--accent-link)]",
    };
  }
  if (item.matchSource === "filename") {
    return {
      label: "Auto",
      title: "Matched from filename",
      className:
        "border-[var(--accent-link)]/35 bg-[var(--accent-soft)] text-[var(--accent-link)]",
    };
  }
  if (item.matchSource === "suggested") {
    return {
      label: "Suggested",
      title: item.matchReason
        ? `Suggested: ${item.matchReason} — review before export`
        : "Suggested from filename keywords — review before export",
      className:
        "border-[#115e59]/35 bg-[#ccfbf1] text-[#115e59] dark:border-[#5eead4]/40 dark:bg-[#134e4a] dark:text-[#5eead4]",
    };
  }
  if (item.matchSource === "fallback") {
    return {
      label: "Fallback",
      title: item.fallbackSourceLabel
        ? `Fallback: ${item.fallbackSourceLabel}`
        : item.matchReason ?? "Opt-in fallback cursor for missing role",
      className:
        "border-[#3730a3]/35 bg-[#e0e7ff] text-[#3730a3] dark:border-[#c7d2fe]/40 dark:bg-[#312e81] dark:text-[#c7d2fe]",
    };
  }
  return {
    label: "Unmapped",
    title: "Unmapped — saved in extras/ inside the ZIP",
    className:
      "border-[var(--accent-warn-ink)]/35 bg-[var(--accent-warn)] text-[var(--accent-warn-ink)]",
  };
}

export default function CursorListPane({
  items,
  allItems,
  selectedId,
  filterMode,
  counts,
  duplicateRoles,
  primaryByRole,
  infFileName,
  isLoading,
  statusMessage,
  decodeProgress,
  scaleAlgorithm = "bilinear",
  mirrorLeftHanded = false,
  onFilterChange,
  onSelectItem,
  onFocusItem,
  onRoleChange,
  onSetPrimary,
  onRemoveItem,
  onBatchNudgeHotspots,
  onBatchRemoveUnmapped,
  onBatchResetRoles,
  onBatchApplyScalingEffect,
  onSelectFolder,
  onCancelImport,
}: CursorListPaneProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const selectBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const sourceItems = allItems ?? items;
  const hasBatchSupport = Boolean(
    onBatchNudgeHotspots ||
      onBatchRemoveUnmapped ||
      onBatchResetRoles ||
      onBatchApplyScalingEffect
  );

  // Prune selection automatically whenever items are deleted, cleared, or undone
  const validItemIdKey = useMemo(
    () =>
      sourceItems
        .filter((i) => i.status === "parsed")
        .map((i) => i.id)
        .join("\0"),
    [sourceItems]
  );
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const validSet = new Set(validItemIdKey ? validItemIdKey.split("\0") : []);
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validSet.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [validItemIdKey]);

  const dupResolution = useMemo(
    () => resolvePrimaryItemsByRole(sourceItems, primaryByRole),
    [sourceItems, primaryByRole]
  );

  const visibleItems = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return items;
    return items.filter((i) => {
      if (i.fileName.toLowerCase().includes(trimmed)) return true;
      if (i.isExtra) {
        return (
          "extras".includes(trimmed) ||
          "unmapped".includes(trimmed) ||
          sanitizeExtraName(i.fileName).toLowerCase().includes(trimmed)
        );
      }
      return matchesRoleQuery(i.assignedRole, trimmed);
    });
  }, [items, query]);

  const visibleParsedIds = useMemo(
    () => visibleItems.filter((i) => i.status === "parsed").map((i) => i.id),
    [visibleItems]
  );

  const selectedUnmappedCount = useMemo(() => {
    if (selectedIds.size === 0) return 0;
    let count = 0;
    for (const item of sourceItems) {
      if (
        selectedIds.has(item.id) &&
        (item.isExtra || item.assignedRole === "extras")
      ) {
        count++;
      }
    }
    return count;
  }, [selectedIds, sourceItems]);

  const toggleItemChecked = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const progressRatio =
    decodeProgress && decodeProgress.total > 0
      ? Math.max(0, Math.min(1, decodeProgress.current / decodeProgress.total))
      : 0;

  const moveSelection = (targetIndex: number) => {
    const target = visibleItems[targetIndex];
    if (!target) return;
    if (onFocusItem) {
      onFocusItem(target.id);
    } else {
      onSelectItem(target.id);
    }
    const btn = selectBtnRefs.current.get(target.id);
    btn?.focus();
  };

  const handleListKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName?.toLowerCase();
    if (tag === "select" || tag === "input" || tag === "textarea") {
      return;
    }

    if (visibleItems.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveSelection((index + 1) % visibleItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveSelection((index - 1 + visibleItems.length) % visibleItems.length);
    } else if (e.key === "Home") {
      e.preventDefault();
      moveSelection(0);
    } else if (e.key === "End") {
      e.preventDefault();
      moveSelection(visibleItems.length - 1);
    }
  };

  const showExtrasNote = counts.extras > 0 || filterMode === "extras";

  return (
    <section
      className="neo-panel flex flex-col overflow-hidden"
      aria-label="Loaded cursor files"
    >
      {/* Top Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 border-b-2 bg-[var(--bg-subtle)] px-4 py-2.5"
        style={{ borderColor: "var(--border-color)" }}
      >
        <div className="flex flex-wrap items-center gap-2.5 pb-0.5 pr-0.5">
          <div
            className="inline-flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter cursors"
          >
            {(
              [
                { id: "all", label: t("filter.all"), count: counts.total, alwaysShow: true },
                { id: "mapped", label: t("filter.mapped"), count: counts.mapped, alwaysShow: true },
                { id: "extras", label: t("filter.extras"), count: counts.extras, alwaysShow: true },
                {
                  id: "duplicates",
                  label: t("filter.duplicates"),
                  count: counts.duplicates ?? 0,
                  alwaysShow: false,
                },
                {
                  id: "suggested",
                  label: t("filter.suggested"),
                  count: counts.suggested ?? 0,
                  alwaysShow: false,
                },
                {
                  id: "fallback",
                  label: t("filter.fallback"),
                  count: counts.fallback ?? 0,
                  alwaysShow: false,
                },
              ] as const
            )
              .filter(
                (tab) =>
                  tab.alwaysShow || tab.count > 0 || filterMode === tab.id
              )
              .map((tab) => {
                const active = filterMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`filter-tab-${tab.id}`}
                    onClick={() => onFilterChange(tab.id)}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[7px] px-2.5 text-[12.5px] font-semibold transition-colors duration-100",
                      active
                        ? "neo-btn-sm bg-[var(--accent-note)] text-[#111318] hover:bg-[var(--accent-note-hover)]"
                        : "border-2 border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/80 hover:text-[var(--ink-primary)]"
                    )}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono text-[11px] tabular-nums">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
          </div>

          {infFileName && (
            <span
              className="inline-flex items-center gap-1 text-[12.5px] text-[var(--ink-secondary)]"
              title={`Mappings loaded from ${infFileName}`}
            >
              <FileText className="h-3.5 w-3.5 text-[var(--accent-link)]" />
              <span className="max-w-[140px] truncate font-mono text-[12px] font-semibold text-[var(--ink-primary)]">
                {infFileName}
              </span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onSelectFolder}
          className="neo-btn-sm inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)]"
        >
          <FolderOpen className="h-3.5 w-3.5" />
          Folder
        </button>
      </div>

      {/* Quick Search (always visible) */}
      <div
        className="border-b-[1.5px] px-4 py-2"
        style={{ borderColor: "var(--border-hairline)" }}
      >
        <div
          className="flex items-center gap-2 rounded-[7px] border-[1.5px] bg-[var(--bg-canvas)] px-2.5 py-1.5"
          style={{ borderColor: "var(--border-color)" }}
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by filename or role (e.g. Link Pointer)..."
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

      {/* Extras Explanation Note */}
      {showExtrasNote && (
        <p
          className="flex items-start gap-2 border-b-[1.5px] bg-[var(--accent-warn)] px-4 py-2 text-xs leading-snug text-[var(--accent-warn-ink)]"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{EXTRAS_EXPLANATION}</span>
        </p>
      )}

      {/* Batch Action Bar (visible when 1+ rows checked) */}
      {hasBatchSupport && selectedIds.size > 0 && (
        <BatchActionBar
          selectedCount={selectedIds.size}
          visibleCount={visibleParsedIds.length}
          selectedUnmappedCount={selectedUnmappedCount}
          mirrorLeftHanded={mirrorLeftHanded}
          onSelectAllFiltered={() => setSelectedIds(new Set(visibleParsedIds))}
          onClearSelection={() => setSelectedIds(new Set())}
          onNudgeHotspot={(dx, dy) => onBatchNudgeHotspots?.(selectedIds, dx, dy)}
          onRemoveUnmapped={() =>
            onBatchRemoveUnmapped?.(new Set(selectedIds), selectedUnmappedCount)
          }
          onResetRoles={() =>
            onBatchResetRoles?.(new Set(selectedIds), selectedIds.size)
          }
          onApplyScalingEffect={(patch) =>
            onBatchApplyScalingEffect?.(selectedIds, patch)
          }
        />
      )}

      {/* Read / Decode Progress + Cancel */}
      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="border-b-[1.5px] bg-[var(--accent-soft)] px-4 py-2.5 text-xs text-[var(--ink-primary)]"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate font-semibold">
              {decodeProgress?.label ?? statusMessage ?? "Decoding cursor files..."}
            </span>
            <div className="flex shrink-0 items-center gap-2">
              {decodeProgress && decodeProgress.total > 0 && (
                <span className="font-mono text-[11px] font-semibold tabular-nums">
                  {Math.round(progressRatio * 100)}%
                </span>
              )}
              {onCancelImport && (
                <button
                  type="button"
                  onClick={onCancelImport}
                  className="neo-btn-sm inline-flex h-7 items-center gap-1 bg-[var(--bg-btn-secondary)] px-2 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[#ffe4e6] hover:text-[#be123c] dark:hover:bg-[#3f1d24] dark:hover:text-[#fda4af]"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
          {decodeProgress && decodeProgress.total > 0 && (
            <div
              className="mt-1.5 h-2 w-full overflow-hidden rounded-sm border-[1.5px] bg-[var(--bg-surface)]"
              style={{ borderColor: "var(--border-color)" }}
            >
              <div
                className="h-full w-full origin-left bg-[var(--accent)] transition-transform duration-150 ease-out"
                style={{ transform: `scaleX(${progressRatio})` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Flat semantic list with sibling select button & controls (no nested interactive elements) */}
      <div className="nb-scroll overscroll-contain lg:max-h-[calc(100vh-11.5rem)] lg:overflow-y-auto">
        {visibleItems.length > 0 ? (
          <ul role="list" aria-label="Loaded cursor files" className="divide-y">
            {visibleItems.map((item, idx) => {
              const isSelected = selectedId === item.id;
              const primarySize = item.animation?.sizes
                ? item.animation.sizes[item.animation.sizes.length - 1]
                : null;
              const frameCount = primarySize?.frames.length ?? 0;
              const isAnimated = frameCount > 1;
              const badge =
                item.status === "parsed" ? getMappingBadge(item) : null;
              const isDuplicate =
                item.status === "parsed" &&
                !item.isExtra &&
                item.assignedRole !== "extras" &&
                Boolean(
                  duplicateRoles?.has(item.assignedRole) ||
                    dupResolution.duplicateRoles.has(item.assignedRole)
                );
              const isPrimaryWinner =
                isDuplicate &&
                dupResolution.primaryItemIdByRole.get(item.assignedRole) ===
                  item.id;

              return (
                <li
                  key={item.id}
                  data-cursor-row="true"
                  className={cn(
                    "group relative flex flex-col gap-2 px-4 py-2.5 transition-colors duration-100 sm:flex-row sm:items-center sm:justify-between sm:gap-3",
                    isSelected
                      ? "bg-[var(--accent-soft)]"
                      : "hover:bg-[var(--bg-subtle)]/70"
                  )}
                  style={{ borderColor: "var(--border-hairline)" }}
                >
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 w-1 bg-[var(--accent)]"
                    />
                  )}

                  {/* Checkbox + Select cursor button (siblings in DOM so ArrowUp/Down/Home/End stay intact) */}
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {hasBatchSupport && item.status === "parsed" && (
                      <input
                        type="checkbox"
                        data-cursor-checkbox="true"
                        aria-label={`Select ${item.fileName}`}
                        checked={selectedIds.has(item.id)}
                        onChange={() => toggleItemChecked(item.id)}
                        className="h-4 w-4 shrink-0 cursor-pointer rounded border-[1.5px] border-[var(--border-color)] accent-[var(--accent)]"
                      />
                    )}
                    <button
                      ref={(el) => {
                        if (el) {
                          selectBtnRefs.current.set(item.id, el);
                        } else {
                          selectBtnRefs.current.delete(item.id);
                        }
                      }}
                      type="button"
                      data-cursor-select="true"
                      aria-current={isSelected ? "true" : undefined}
                      onClick={() => onSelectItem(item.id)}
                      onKeyDown={(e) => handleListKeyDown(e, idx)}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]"
                    >
                    {/* Thumbnail */}
                    <span
                      className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-[1.5px]",
                        isSelected
                          ? "border-[var(--border-color)] bg-[var(--bg-surface)]"
                          : "border-transparent bg-[var(--bg-subtle)]"
                      )}
                    >
                      {item.status === "parsed" && primarySize ? (
                        <CursorCanvas
                          frames={primarySize.frames}
                          activeFrameIndex={0}
                          isPlaying={false}
                          displaySize={34}
                          pixelated={scaleAlgorithm === "nearest"}
                        />
                      ) : (
                        <AlertCircle className="h-5 w-5 text-[var(--accent-danger)]" />
                      )}
                    </span>

                    {/* Metadata */}
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="max-w-full truncate text-sm font-bold text-[var(--ink-primary)]">
                          {item.fileName}
                        </span>
                        {badge && (
                          <span
                            title={badge.title}
                            className={cn(
                              "inline-flex shrink-0 items-center rounded border px-1.5 py-[1px] text-[10.5px] font-bold leading-tight",
                              badge.className
                            )}
                          >
                            {badge.label}
                          </span>
                        )}
                        {isDuplicate &&
                          (isPrimaryWinner ? (
                            <span
                              title="Primary cursor exported for this role"
                              className="inline-flex shrink-0 items-center rounded border border-[#166534]/35 bg-[#dcfce7] px-1.5 py-[1px] text-[10.5px] font-bold leading-tight text-[#166534] dark:border-[#86efac]/40 dark:bg-[#14532d] dark:text-[#86efac]"
                            >
                              Primary
                            </span>
                          ) : (
                            <span
                              title="Multiple files share this role; duplicates move to extras/ on export"
                              className="inline-flex shrink-0 items-center rounded border border-[#9f1239]/35 bg-[#ffe4e6] px-1.5 py-[1px] text-[10.5px] font-bold leading-tight text-[#9f1239] dark:border-[#fda4af]/40 dark:bg-[#3f1d24] dark:text-[#fda4af]"
                            >
                              Duplicate
                            </span>
                          ))}
                      </span>

                      {item.status === "parsed" && item.rawSizes ? (
                        <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[12px] font-medium text-[var(--ink-secondary)] tabular-nums">
                          <span className="truncate">
                            {item.rawSizes.map((s) => `${s}px`).join(", ")}
                          </span>
                          {isAnimated && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="shrink-0 font-semibold text-[var(--accent-link)]">
                                {frameCount}f
                              </span>
                            </>
                          )}
                        </span>
                      ) : (
                        <span className="mt-0.5 block truncate text-[12.5px] font-medium text-[var(--accent-danger)]">
                          {item.errorMessage}
                        </span>
                      )}
                    </span>
                    </button>
                  </div>

                  {/* Controls (outside the select button in the DOM) */}
                  {item.status === "parsed" && (
                    <div className="flex min-w-0 w-full flex-col gap-1.5 sm:w-auto sm:shrink-0 sm:flex-row sm:items-center sm:justify-end">
                      <div className="flex min-w-0 w-full items-center gap-1.5 sm:w-auto">
                        <select
                          aria-label={`Linux XCursor role for ${item.fileName}`}
                          title={getRoleDescription(
                            item.isExtra ? "extras" : item.assignedRole
                          )}
                          value={item.isExtra ? "extras" : item.assignedRole}
                          onChange={(e) => onRoleChange(item.id, e.target.value)}
                          className={cn(
                            "min-w-0 flex-1 truncate rounded-[7px] border-[1.5px] px-2.5 py-1.5 text-xs font-semibold outline-none transition-colors duration-100 sm:w-[196px] sm:flex-none sm:px-2",
                            item.isExtra
                              ? "border-[var(--border-color)] bg-[var(--accent-warn)] text-[var(--accent-warn-ink)]"
                              : isSelected
                              ? "border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
                              : "border-transparent bg-transparent text-[var(--ink-secondary)] hover:border-[var(--border-color)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)] focus:border-[var(--border-color)] focus:bg-[var(--bg-surface)] focus:text-[var(--ink-primary)]"
                          )}
                        >
                          {linuxCursorRoles.map((role) => (
                            <option key={role} value={role}>
                              {formatRoleOptionLabel(role)}
                            </option>
                          ))}
                          <option value="extras">
                            Extra — extras/{sanitizeExtraName(item.fileName)}
                          </option>
                        </select>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Remove ${item.fileName}`}
                          className="shrink-0 rounded-md p-1.5 text-[var(--ink-secondary)] opacity-75 transition-colors hover:bg-[#ffe4e6] hover:text-[#be123c] hover:opacity-100 group-hover:opacity-100 dark:hover:bg-[#3f1d24] dark:hover:text-[#fda4af]"
                          title="Remove cursor"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {isDuplicate && !isPrimaryWinner && onSetPrimary && (
                        <button
                          type="button"
                          onClick={() =>
                            onSetPrimary(item.assignedRole, item.id)
                          }
                          aria-label={`Set ${item.fileName} as primary for ${item.assignedRole}`}
                          title={`Export ${item.fileName} as the primary cursor for ${item.assignedRole}`}
                          className="inline-flex h-7 w-full shrink-0 items-center justify-center whitespace-nowrap rounded-[7px] border-[1.5px] border-[var(--border-color)] bg-[var(--bg-btn-secondary)] px-2.5 text-[11px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--accent-note)] hover:text-[#111318] sm:order-first sm:w-auto"
                        >
                          Set as primary
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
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
