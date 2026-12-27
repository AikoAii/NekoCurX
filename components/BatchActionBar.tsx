"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckSquare,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import {
  DEFAULT_PIXEL_EFFECTS,
  OUTLINE_DARK_COLOR,
  OUTLINE_LIGHT_COLOR,
  normalizePixelEffects,
} from "@/lib/nkx/pixel-effects";
import type {
  OutlineMode,
  PixelEffectSettings,
  ScalingOverride,
} from "@/lib/nkx/types";
import type { BatchScalingEffectPatch } from "@/lib/nkx/batch-actions";

interface BatchActionBarProps {
  selectedCount: number;
  visibleCount: number;
  selectedUnmappedCount: number;
  mirrorLeftHanded?: boolean;
  onSelectAllFiltered: () => void;
  onClearSelection: () => void;
  onNudgeHotspot: (dx: number, dy: number) => void;
  onRemoveUnmapped: () => void;
  onResetRoles: () => void;
  onApplyScalingEffect: (patch: BatchScalingEffectPatch) => void;
}

export default function BatchActionBar({
  selectedCount,
  visibleCount,
  selectedUnmappedCount,
  mirrorLeftHanded = false,
  onSelectAllFiltered,
  onClearSelection,
  onNudgeHotspot,
  onRemoveUnmapped,
  onResetRoles,
  onApplyScalingEffect,
}: BatchActionBarProps) {
  const [showApplyPanel, setShowApplyPanel] = useState(false);
  const [scalingChoice, setScalingChoice] = useState<"keep" | ScalingOverride>(
    "keep"
  );
  const [effectChoice, setEffectChoice] = useState<
    "keep" | "clear" | "invert" | "outline-light" | "outline-dark" | "invert-light"
  >("keep");

  const handleApplyBatch = () => {
    const patch: BatchScalingEffectPatch = {};
    if (scalingChoice !== "keep") {
      patch.scalingOverride = scalingChoice;
    }
    if (effectChoice !== "keep") {
      patch.applyPixelEffects = true;
      if (effectChoice === "clear") {
        patch.pixelEffects = undefined;
      } else {
        const next: PixelEffectSettings = normalizePixelEffects({
          ...DEFAULT_PIXEL_EFFECTS,
          invertRgb:
            effectChoice === "invert" || effectChoice === "invert-light",
          outlineMode: (effectChoice === "outline-light" ||
          effectChoice === "invert-light"
            ? "light"
            : effectChoice === "outline-dark"
            ? "dark"
            : "none") as OutlineMode,
          outlineColor:
            effectChoice === "outline-dark"
              ? OUTLINE_DARK_COLOR
              : OUTLINE_LIGHT_COLOR,
          outlineWidth: 1,
          outlineConnectivity: 8,
        });
        patch.pixelEffects = next;
      }
    }
    if (patch.scalingOverride === undefined && !patch.applyPixelEffects) return;
    onApplyScalingEffect(patch);
    setShowApplyPanel(false);
  };

  return (
    <div
      data-testid="batch-action-bar"
      className="space-y-2 border-b-[1.5px] bg-[var(--bg-subtle)] px-4 py-2.5 text-xs"
      style={{ borderColor: "var(--border-color)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[var(--ink-primary)] tabular-nums">
            <CheckSquare className="h-3.5 w-3.5 text-[var(--accent-link)]" />
            {selectedCount} selected
          </span>
          {selectedCount < visibleCount && (
            <button
              type="button"
              data-testid="batch-select-all"
              onClick={onSelectAllFiltered}
              className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent-link)] hover:bg-[var(--accent-soft)]"
            >
              Select all ({visibleCount})
            </button>
          )}
          <button
            type="button"
            data-testid="batch-clear-selection"
            onClick={onClearSelection}
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-3 w-3" />
            Clear
          </button>
        </div>

        <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
          {mirrorLeftHanded ? "Raw X/Y coordinates" : "1× Undo per action"}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {/* Nudge hotspot ±1px */}
        <div
          className="inline-flex items-center gap-0.5 rounded-md border-[1.5px] bg-[var(--bg-surface)] p-0.5"
          style={{ borderColor: "var(--border-color)" }}
          role="group"
          aria-label="Nudge raw hotspot 1px"
        >
          <span className="px-1.5 text-[10.5px] font-semibold text-[var(--ink-secondary)]">
            {mirrorLeftHanded ? "Raw" : "Hot"}
          </span>
          <button
            type="button"
            data-testid="batch-nudge-left"
            onClick={() => onNudgeHotspot(-1, 0)}
            aria-label="Nudge raw hotspot X -1px"
            title="Raw X -1px"
            className="rounded p-1 text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="batch-nudge-right"
            onClick={() => onNudgeHotspot(1, 0)}
            aria-label="Nudge raw hotspot X +1px"
            title="Raw X +1px"
            className="rounded p-1 text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="batch-nudge-up"
            onClick={() => onNudgeHotspot(0, -1)}
            aria-label="Nudge raw hotspot Y -1px"
            title="Raw Y -1px"
            className="rounded p-1 text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="batch-nudge-down"
            onClick={() => onNudgeHotspot(0, 1)}
            aria-label="Nudge raw hotspot Y +1px"
            title="Raw Y +1px"
            className="rounded p-1 text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          data-testid="batch-reset-roles"
          onClick={onResetRoles}
          className="neo-btn-sm inline-flex h-7 items-center gap-1 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
        >
          <RotateCcw className="h-3 w-3" />
          Reset roles
        </button>

        {selectedUnmappedCount > 0 && (
          <button
            type="button"
            data-testid="batch-remove-unmapped"
            onClick={onRemoveUnmapped}
            className="neo-btn-sm inline-flex h-7 items-center gap-1 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[#ffe4e6] hover:text-[#be123c] dark:hover:bg-[#3f1d24] dark:hover:text-[#fda4af]"
          >
            <Trash2 className="h-3 w-3" />
            Remove unmapped ({selectedUnmappedCount})
          </button>
        )}

        <button
          type="button"
          data-testid="batch-apply-toggle"
          aria-expanded={showApplyPanel}
          onClick={() => setShowApplyPanel((v) => !v)}
          className="neo-btn-sm inline-flex h-7 items-center gap-1 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
        >
          <SlidersHorizontal className="h-3 w-3" />
          Apply filter/effect
        </button>
      </div>

      {showApplyPanel && (
        <div
          className="flex flex-wrap items-center gap-2 rounded-md border-[1.5px] bg-[var(--bg-surface)] p-2"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <select
            aria-label="Batch scaling override"
            data-testid="batch-scaling-select"
            value={scalingChoice}
            onChange={(e) =>
              setScalingChoice(e.target.value as "keep" | ScalingOverride)
            }
            className="h-7 rounded border-[1.5px] bg-[var(--bg-canvas)] px-1.5 text-[11px] font-semibold text-[var(--ink-primary)]"
            style={{ borderColor: "var(--border-color)" }}
          >
            <option value="keep">Scaling: Keep</option>
            <option value="follow">Follow theme</option>
            <option value="nearest">Nearest</option>
            <option value="bilinear">Bilinear</option>
            <option value="bicubic">Bicubic</option>
            <option value="scale2x">Scale2x</option>
          </select>

          <select
            aria-label="Batch pixel effect"
            data-testid="batch-effect-select"
            value={effectChoice}
            onChange={(e) =>
              setEffectChoice(
                e.target.value as typeof effectChoice
              )
            }
            className="h-7 rounded border-[1.5px] bg-[var(--bg-canvas)] px-1.5 text-[11px] font-semibold text-[var(--ink-primary)]"
            style={{ borderColor: "var(--border-color)" }}
          >
            <option value="keep">Effect: Keep</option>
            <option value="clear">Clear effects</option>
            <option value="invert">Invert RGB</option>
            <option value="outline-light">Light Outline (1px)</option>
            <option value="outline-dark">Dark Outline (1px)</option>
            <option value="invert-light">Invert + Light Outline</option>
          </select>

          <button
            type="button"
            data-testid="batch-apply-confirm"
            disabled={scalingChoice === "keep" && effectChoice === "keep"}
            onClick={handleApplyBatch}
            className="neo-btn-sm ml-auto inline-flex h-7 items-center bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Apply to {selectedCount}
          </button>
        </div>
      )}
    </div>
  );
}
