"use client";

import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FolderOpen,
  Trash2,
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
  const progressPct =
    decodeProgress && decodeProgress.total > 0
      ? Math.round((decodeProgress.current / decodeProgress.total) * 100)
      : 0;

  return (
    <section className="space-y-4 lg:col-span-7">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `All (${counts.total})` },
              { id: "mapped", label: `Mapped (${counts.mapped})` },
              { id: "extras", label: `Extras (${counts.extras})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onFilterChange(tab.id)}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-semibold transition",
                filterMode === tab.id
                  ? "bg-[#0b1226] text-white"
                  : "text-slate-600 hover:bg-slate-100"
              )}
            >
              {tab.label}
            </button>
          ))}
          {infFileName && (
            <span className="ml-1 inline-flex items-center gap-1 rounded-md border border-[#1677ff]/25 bg-[#1677ff]/5 px-2 py-1 font-mono text-[10px] font-semibold text-[#1677ff]">
              <FileText className="h-3 w-3" />
              {infFileName}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onSelectFolder}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
        >
          <FolderOpen className="h-3.5 w-3.5" />
          Folder
        </button>
      </div>

      {isLoading && (
        <div className="rounded-xl border border-[#1677ff]/20 bg-[#1677ff]/5 px-4 py-2.5 text-xs font-medium text-[#1677ff]">
          <div className="flex items-center justify-between gap-2">
            <span>{decodeProgress?.label ?? "Decoding binary cursor files…"}</span>
            {decodeProgress && decodeProgress.total > 0 && (
              <span className="font-mono text-[11px]">{progressPct}%</span>
            )}
          </div>
          {decodeProgress && decodeProgress.total > 0 && (
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1677ff]/15">
              <div
                className="h-full rounded-full bg-[#1677ff] transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
        <div className="divide-y divide-slate-100">
          {items.map((item) => {
            const isSelected = selectedId === item.id;
            const primarySize = item.animation?.sizes
              ? item.animation.sizes[item.animation.sizes.length - 1]
              : null;
            const frameCount = primarySize?.frames.length ?? 0;

            return (
              <div
                key={item.id}
                onClick={() => onSelectItem(item.id)}
                className={cn(
                  "group flex cursor-pointer items-center gap-3 px-4 py-3 transition",
                  isSelected
                    ? "bg-[#1677ff]/[0.05] ring-1 ring-inset ring-[#1677ff]/30"
                    : "hover:bg-slate-50/80"
                )}
              >
                <div className="checkerboard-sm flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200/80">
                  {item.status === "parsed" && primarySize ? (
                    <CursorCanvas
                      frames={primarySize.frames}
                      isPlaying={frameCount > 1}
                      displaySize={38}
                    />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-rose-500" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-[#0b1226]">
                      {item.fileName}
                    </span>
                    {item.animation && (
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                          item.animation.sourceFormat === "ANI"
                            ? "bg-[#7c5cfc]/10 text-[#6039f2]"
                            : "bg-slate-100 text-slate-600"
                        )}
                      >
                        {item.animation.sourceFormat}
                      </span>
                    )}
                    {item.matchSource === "inf" && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        .inf
                      </span>
                    )}
                  </div>

                  {item.status === "parsed" && item.rawSizes ? (
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                      {item.rawSizes.map((s) => `${s}px`).join(", ")}
                      {frameCount > 1 ? ` · ${frameCount} frames` : " · static"}
                    </div>
                  ) : (
                    <div className="mt-0.5 text-[11px] text-rose-600">
                      {item.errorMessage}
                    </div>
                  )}
                </div>

                {item.status === "parsed" && (
                  <div
                    className="flex shrink-0 items-center gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      aria-label={`Linux XCursor role for ${item.fileName}`}
                      value={item.isExtra ? "extras" : item.assignedRole}
                      onChange={(e) => onRoleChange(item.id, e.target.value)}
                      className={cn(
                        "rounded-lg border px-2 py-1.5 font-mono text-xs font-medium outline-none transition",
                        item.isExtra
                          ? "border-amber-200 bg-amber-50/70 text-amber-800 focus:border-amber-400"
                          : "border-slate-200 bg-white text-[#0b1226] focus:border-[#1677ff]"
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
                      className="rounded-lg p-1.5 text-slate-400 opacity-60 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
                      title="Remove cursor"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {items.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-500">
              No cursors match this filter.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
