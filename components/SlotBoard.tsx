"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, GripVertical, Plus, X } from "lucide-react";
import { resolveEffectiveCursorAnimation } from "@/lib/nkx/effective-pipeline";
import { getRoleLabel } from "@/lib/nkx/role-labels";
import {
  buildSlotBoardEntries,
  type SlotBoardEntry,
  type SlotBoardStatus,
} from "@/lib/nkx/slot-board";
import type {
  CursorFrame,
  DownscaleAlgorithm,
  FitMode,
  LoadedCursorItem,
  ScaleAlgorithm,
  TargetCursorSize,
} from "@/lib/nkx/types";
import CursorCanvas from "./CursorCanvas";
import { cn } from "@/lib/utils";

interface SlotBoardProps {
  items: LoadedCursorItem[];
  selectedId: string | null;
  primaryByRole?: Record<string, string>;
  linuxFriendly: boolean;
  scaleAlgorithm: ScaleAlgorithm;
  targetSizes?: TargetCursorSize[];
  fitMode?: FitMode;
  allowUpscaling?: boolean;
  upscaleAlgorithm?: ScaleAlgorithm;
  downscaleAlgorithm?: DownscaleAlgorithm;
  mirrorLeftHanded?: boolean;
  onSelectItem: (id: string) => void;
  onRoleChange: (id: string, role: string) => void;
  onSetPrimary?: (role: string, itemId: string) => void;
  onNotify?: (message: string, tone?: "success" | "info") => void;
}

const STATUS_BADGE_MAP: Record<
  SlotBoardStatus,
  { label: string; className: string }
> = {
  empty: {
    label: "Empty",
    className:
      "border-[var(--border-color)]/35 bg-[var(--bg-subtle)] text-[var(--ink-secondary)]",
  },
  auto: {
    label: "Auto",
    className:
      "border-[var(--accent-link)]/35 bg-[var(--accent-soft)] text-[var(--accent-link)]",
  },
  suggested: {
    label: "Suggested",
    className:
      "border-[#115e59]/35 bg-[#ccfbf1] text-[#115e59] dark:border-[#5eead4]/40 dark:bg-[#134e4a] dark:text-[#5eead4]",
  },
  manual: {
    label: "Manual",
    className:
      "border-[var(--border-color)]/35 bg-[var(--bg-subtle)] text-[var(--ink-primary)]",
  },
  fallback: {
    label: "Fallback",
    className:
      "border-[#3730a3]/35 bg-[#e0e7ff] text-[#3730a3] dark:border-[#c7d2fe]/40 dark:bg-[#312e81] dark:text-[#c7d2fe]",
  },
};

function getEffectiveFrameZero(
  item: LoadedCursorItem,
  options: {
    linuxFriendly: boolean;
    scaleAlgorithm: ScaleAlgorithm;
    targetSizes?: TargetCursorSize[];
    fitMode?: FitMode;
    allowUpscaling?: boolean;
    upscaleAlgorithm?: ScaleAlgorithm;
    downscaleAlgorithm?: DownscaleAlgorithm;
    mirrorLeftHanded?: boolean;
  }
): { frames: CursorFrame[]; pixelated: boolean } | null {
  if (!item.animation) return null;
  const effective = resolveEffectiveCursorAnimation(item, {
    themeName: "",
    comment: "",
    author: "",
    linuxFriendly: options.linuxFriendly,
    scaleAlgorithm: options.scaleAlgorithm,
    targetSizes: options.targetSizes,
    fitMode: options.fitMode,
    allowUpscaling: options.allowUpscaling,
    upscaleAlgorithm: options.upscaleAlgorithm,
    downscaleAlgorithm: options.downscaleAlgorithm,
    mirrorLeftHanded: options.mirrorLeftHanded,
  });
  if (!effective || effective.animation.sizes.length === 0) return null;
  const preferredSize =
    effective.animation.sizes.find((s) => s.nominalSize === 48) ??
    effective.animation.sizes.find((s) => s.nominalSize === 32) ??
    effective.animation.sizes[effective.animation.sizes.length - 1];
  const firstFrame = preferredSize?.frames[0];
  if (!firstFrame) return null;
  return {
    frames: [firstFrame],
    pixelated: effective.scaling.downscaleAlgorithm === "nearest",
  };
}

export default function SlotBoard({
  items,
  selectedId,
  primaryByRole,
  linuxFriendly,
  scaleAlgorithm,
  targetSizes,
  fitMode = "pad",
  allowUpscaling = false,
  upscaleAlgorithm,
  downscaleAlgorithm,
  mirrorLeftHanded = false,
  onSelectItem,
  onRoleChange,
  onSetPrimary,
  onNotify,
}: SlotBoardProps) {
  const [dragOverRole, setDragOverRole] = useState<string | null>(null);
  const [pickerRole, setPickerRole] = useState<string | null>(null);
  const [showAllChips, setShowAllChips] = useState(false);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const pickerTriggerRef = useRef<HTMLButtonElement | null>(null);

  const entries = useMemo(
    () => buildSlotBoardEntries(items, primaryByRole, mirrorLeftHanded),
    [items, primaryByRole, mirrorLeftHanded]
  );

  const parsedItems = useMemo(
    () => items.filter((item) => item.status === "parsed" && Boolean(item.animation)),
    [items]
  );

  const extraItems = useMemo(
    () => parsedItems.filter((item) => item.isExtra || item.assignedRole === "extras"),
    [parsedItems]
  );

  const trayItems = showAllChips || extraItems.length === 0 ? parsedItems : extraItems;

  const filledCount = useMemo(
    () => entries.filter((e) => e.primaryItem !== null).length,
    [entries]
  );
  const emptyCount = entries.length - filledCount;
  const conflictCount = useMemo(
    () => entries.filter((e) => e.hasConflict).length,
    [entries]
  );

  const pipelineOpts = useMemo(
    () => ({
      linuxFriendly,
      scaleAlgorithm,
      targetSizes,
      fitMode,
      allowUpscaling,
      upscaleAlgorithm,
      downscaleAlgorithm,
      mirrorLeftHanded,
    }),
    [
      linuxFriendly,
      scaleAlgorithm,
      targetSizes,
      fitMode,
      allowUpscaling,
      upscaleAlgorithm,
      downscaleAlgorithm,
      mirrorLeftHanded,
    ]
  );

  // Memoize static frame-0 thumbnails for filled slots (zero animation timers)
  const thumbByRole = useMemo(() => {
    const map = new Map<string, { frames: CursorFrame[]; pixelated: boolean } | null>();
    for (const entry of entries) {
      if (entry.primaryItem) {
        map.set(entry.role, getEffectiveFrameZero(entry.primaryItem, pipelineOpts));
      }
    }
    return map;
  }, [entries, pipelineOpts]);

  const chipThumbById = useMemo(() => {
    const map = new Map<string, { frames: CursorFrame[]; pixelated: boolean } | null>();
    for (const item of trayItems) {
      const sz = item.animation?.sizes;
      const preferred = sz ? sz[sz.length - 1] : null;
      const f0 = preferred?.frames[0];
      map.set(
        item.id,
        f0 ? { frames: [f0], pixelated: scaleAlgorithm === "nearest" } : null
      );
    }
    return map;
  }, [trayItems, scaleAlgorithm]);

  const activePickerEntry: SlotBoardEntry | null = useMemo(
    () => (pickerRole ? entries.find((e) => e.role === pickerRole) ?? null : null),
    [entries, pickerRole]
  );

  // Close picker on Escape and return focus to its trigger button
  useEffect(() => {
    if (!pickerRole) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setPickerRole(null);
        pickerTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [pickerRole]);

  const handleAssignToRole = (itemId: string, role: string) => {
    const targetItem = parsedItems.find((i) => i.id === itemId);
    if (!targetItem) return;
    onRoleChange(itemId, role);
    onNotify?.(`Assigned ${targetItem.fileName} to ${getRoleLabel(role)}`, "success");
    setPickerRole(null);
  };

  const handleClearSlot = (entry: SlotBoardEntry) => {
    if (!entry.primaryItem) return;
    onRoleChange(entry.primaryItem.id, "extras");
    onNotify?.(`Moved ${entry.primaryItem.fileName} to extras/`, "info");
    setPickerRole(null);
  };

  return (
    <section
      data-testid="slot-board"
      aria-label="Core 15 role slot board"
      className="neo-panel flex flex-col overflow-hidden"
    >
      {/* Summary Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b-2 bg-[var(--bg-subtle)] px-4 py-2.5"
        style={{ borderColor: "var(--border-color)" }}
      >
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-[var(--ink-primary)] tabular-nums">
            {filledCount}/{entries.length} roles filled
          </span>
          {emptyCount > 0 && (
            <span className="inline-flex items-center rounded border border-[var(--border-color)]/35 bg-[var(--bg-surface)] px-1.5 py-[1px] text-[10.5px] font-bold text-[var(--ink-secondary)] tabular-nums">
              {emptyCount} empty
            </span>
          )}
          {conflictCount > 0 && (
            <span className="inline-flex items-center rounded border border-[#9f1239]/35 bg-[#ffe4e6] px-1.5 py-[1px] text-[10.5px] font-bold text-[#9f1239] tabular-nums dark:border-[#fda4af]/40 dark:bg-[#3f1d24] dark:text-[#fda4af]">
              {conflictCount} conflict{conflictCount === 1 ? "" : "s"}
            </span>
          )}
        </div>
        <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
          Drag a chip or click Assign
        </span>
      </div>

      {/* Draggable Item Chip Tray */}
      {parsedItems.length > 0 && (
        <div
          className="border-b-[1.5px] bg-[var(--bg-canvas)]/60 px-4 py-2.5"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[var(--ink-secondary)]">
              {showAllChips || extraItems.length === 0
                ? `All cursors (${parsedItems.length})`
                : `Unmapped extras (${extraItems.length})`}
            </span>
            {extraItems.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAllChips((prev) => !prev)}
                className="text-[11px] font-semibold text-[var(--accent-link)] underline-offset-2 hover:underline"
              >
                {showAllChips ? "Show extras only" : `Show all (${parsedItems.length})`}
              </button>
            )}
          </div>
          <div className="nb-scroll flex gap-1.5 overflow-x-auto overscroll-contain pb-1">
            {trayItems.map((item) => {
              const chipThumb = chipThumbById.get(item.id);
              return (
                <div
                  key={item.id}
                  draggable
                  data-slot-chip={item.id}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", item.id);
                  }}
                  title={`Drag ${item.fileName} onto any role card`}
                  className="inline-flex shrink-0 cursor-grab items-center gap-1.5 rounded-[7px] border-[1.5px] border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 text-[11.5px] font-semibold text-[var(--ink-primary)] active:cursor-grabbing"
                >
                  <GripVertical
                    className="h-3 w-3 shrink-0 text-[var(--ink-secondary)]"
                    aria-hidden="true"
                  />
                  {chipThumb && (
                    <CursorCanvas
                      frames={chipThumb.frames}
                      activeFrameIndex={0}
                      isPlaying={false}
                      displaySize={18}
                      pixelated={chipThumb.pixelated}
                    />
                  )}
                  <span className="max-w-[116px] truncate">{item.fileName}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 15 Core Roles Grid */}
      <div className="nb-scroll overscroll-contain p-3.5 lg:max-h-[calc(100vh-15rem)] lg:overflow-y-auto">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
          {entries.map((entry) => {
            const badge = STATUS_BADGE_MAP[entry.status];
            const thumb = thumbByRole.get(entry.role);
            const isSelected = Boolean(
              entry.primaryItem && selectedId === entry.primaryItem.id
            );
            const isDragTarget = dragOverRole === entry.role;
            const nonPrimaryDuplicates = entry.hasConflict
              ? entry.candidates.filter((c) => c.id !== entry.primaryItem?.id)
              : [];

            return (
              <div
                key={entry.role}
                data-slot-card="true"
                data-slot-role={entry.role}
                data-slot-status={entry.status}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOverRole !== entry.role) {
                    setDragOverRole(entry.role);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverRole === entry.role) {
                    setDragOverRole(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverRole(null);
                  const droppedId = e.dataTransfer.getData("text/plain");
                  if (droppedId) {
                    handleAssignToRole(droppedId, entry.role);
                  }
                }}
                className={cn(
                  "flex min-w-0 flex-col rounded-[9px] border-[1.5px] p-2.5 transition-colors",
                  isDragTarget
                    ? "border-dashed border-[var(--accent)] bg-[var(--accent-soft)]"
                    : isSelected
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]/70"
                    : entry.status === "empty"
                    ? "border-dashed border-[var(--border-color)]/50 bg-[var(--bg-canvas)]"
                    : "border-[var(--border-color)] bg-[var(--bg-surface)]"
                )}
              >
                {/* Header: Role Label + Status Badge */}
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-bold leading-tight text-[var(--ink-primary)]">
                      {entry.label}
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[10.5px] text-[var(--ink-secondary)]">
                      {entry.role}
                    </div>
                  </div>
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center rounded border px-1.5 py-[1px] text-[10px] font-bold leading-tight",
                      badge.className
                    )}
                  >
                    {badge.label}
                  </span>
                </div>

                {/* Swap Hint for Left-Handed Diagonal Mirrors */}
                {entry.swapHint && (
                  <div className="mt-1 inline-flex items-center gap-1 rounded border border-[var(--border-color)]/25 bg-[var(--accent-warn)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-warn-ink)]">
                    <ArrowLeftRight className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{entry.swapHint}</span>
                  </div>
                )}

                {/* Thumbnail / Empty Placeholder */}
                <div className="mt-2.5 flex-1">
                  {entry.primaryItem && thumb ? (
                    <button
                      type="button"
                      data-slot-select="true"
                      onClick={() => onSelectItem(entry.primaryItem!.id)}
                      className="flex w-full min-w-0 items-center gap-2 rounded-[7px] border-[1.5px] border-transparent bg-[var(--bg-subtle)]/80 p-1.5 text-left transition-colors hover:border-[var(--border-color)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--border-color)]/25 bg-[var(--bg-surface)]">
                        <CursorCanvas
                          frames={thumb.frames}
                          activeFrameIndex={0}
                          isPlaying={false}
                          displaySize={32}
                          pixelated={thumb.pixelated}
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11.5px] font-semibold text-[var(--ink-primary)]">
                          {entry.primaryItem.fileName}
                        </span>
                        {entry.hasConflict && (
                          <span className="mt-0.5 inline-flex items-center rounded border border-[#9f1239]/35 bg-[#ffe4e6] px-1 py-[0.5px] text-[9.5px] font-bold text-[#9f1239] dark:border-[#fda4af]/40 dark:bg-[#3f1d24] dark:text-[#fda4af]">
                            Duplicate ({entry.candidates.length})
                          </span>
                        )}
                      </span>
                    </button>
                  ) : (
                    <div className="flex h-[54px] items-center justify-center rounded-[7px] border border-dashed border-[var(--border-color)]/35 bg-[var(--bg-subtle)]/40 text-[11px] font-medium text-[var(--ink-secondary)]">
                      No cursor assigned
                    </div>
                  )}
                </div>

                {/* Duplicate Conflict Quick Primary Controls */}
                {nonPrimaryDuplicates.length > 0 && onSetPrimary && (
                  <div className="mt-2 space-y-1">
                    {nonPrimaryDuplicates.map((dup) => (
                      <div
                        key={dup.id}
                        className="flex flex-col gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1.5 text-[10.5px]"
                      >
                        <span className="truncate font-medium text-[var(--ink-primary)]">
                          {dup.fileName}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSetPrimary(entry.role, dup.id)}
                          aria-label={`Set ${dup.fileName} as primary for ${entry.role}`}
                          className="inline-flex h-6 w-full items-center justify-center whitespace-nowrap rounded border border-[var(--border-color)] bg-[var(--bg-btn-secondary)] px-1.5 text-[10px] font-bold text-[var(--ink-primary)] hover:bg-[var(--accent-note)] hover:text-[#111318]"
                        >
                          Set as primary
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Bottom Action */}
                <button
                  type="button"
                  data-slot-assign={entry.role}
                  aria-label={`${entry.primaryItem ? "Change" : "Assign"} cursor for ${entry.label} (${entry.role})`}
                  onClick={(e) => {
                    pickerTriggerRef.current = e.currentTarget;
                    setPickerRole(entry.role);
                  }}
                  className="mt-2 inline-flex h-7 w-full items-center justify-center gap-1 rounded-[6px] border-[1.5px] border-[var(--border-color)] bg-[var(--bg-btn-secondary)] px-2 text-[11px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                >
                  {entry.primaryItem ? (
                    <span>Reassign</span>
                  ) : (
                    <>
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      <span>Assign</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Click-to-Assign Accessible Picker Modal */}
      {activePickerEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111318]/60 p-4"
          onClick={() => {
            setPickerRole(null);
            pickerTriggerRef.current?.focus();
          }}
        >
          <div
            ref={pickerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="slot-picker-title"
            onClick={(e) => e.stopPropagation()}
            className="neo-panel flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden"
          >
            <div
              className="flex items-start justify-between gap-2 border-b-2 bg-[var(--bg-subtle)] px-4 py-3"
              style={{ borderColor: "var(--border-color)" }}
            >
              <div className="min-w-0">
                <h3
                  id="slot-picker-title"
                  className="truncate text-sm font-bold text-[var(--ink-primary)]"
                >
                  Assign to {activePickerEntry.label}
                </h3>
                <p className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  {activePickerEntry.role}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPickerRole(null);
                  pickerTriggerRef.current?.focus();
                }}
                aria-label="Close slot picker"
                className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="nb-scroll flex-1 overflow-y-auto overscroll-contain p-3">
              {activePickerEntry.primaryItem && (
                <button
                  type="button"
                  onClick={() => handleClearSlot(activePickerEntry)}
                  className="mb-2 flex w-full items-center justify-between rounded-[7px] border-[1.5px] border-dashed border-[var(--border-color)]/60 bg-[var(--bg-canvas)] px-3 py-2 text-left text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--accent-warn)] hover:text-[var(--accent-warn-ink)]"
                >
                  <span>Unassign current cursor (move to extras/)</span>
                  <X className="h-3.5 w-3.5 shrink-0" />
                </button>
              )}

              <ul className="space-y-1.5">
                {parsedItems.map((item) => {
                  const isCurrent = activePickerEntry.primaryItem?.id === item.id;
                  const sz = item.animation?.sizes;
                  const lastSize = sz ? sz[sz.length - 1] : null;
                  const f0 = lastSize?.frames[0];
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        data-slot-picker-item={item.id}
                        onClick={() => handleAssignToRole(item.id, activePickerEntry.role)}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-[7px] border-[1.5px] px-2.5 py-2 text-left transition-colors",
                          isCurrent
                            ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                            : "border-[var(--border-color)]/40 bg-[var(--bg-surface)] hover:border-[var(--border-color)] hover:bg-[var(--bg-subtle)]"
                        )}
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[var(--border-color)]/25 bg-[var(--bg-subtle)]">
                          {f0 && (
                            <CursorCanvas
                              frames={[f0]}
                              activeFrameIndex={0}
                              isPlaying={false}
                              displaySize={24}
                              pixelated={scaleAlgorithm === "nearest"}
                            />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-bold text-[var(--ink-primary)]">
                            {item.fileName}
                          </span>
                          <span className="block truncate font-mono text-[10.5px] text-[var(--ink-secondary)]">
                            {item.isExtra ? "extras/" : item.assignedRole}
                          </span>
                        </span>
                        {isCurrent && (
                          <span className="shrink-0 rounded border border-[var(--accent-link)]/40 bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-link)]">
                            Current
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
