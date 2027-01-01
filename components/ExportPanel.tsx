"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Loader2,
  Save,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import {
  DEFAULT_TARGET_SIZES,
  TARGET_CURSOR_SIZES,
  type BuiltThemeSummary,
  type DownscaleAlgorithm,
  type FitMode,
  type LoadedCursorItem,
  type ScaleAlgorithm,
  type TargetCursorSize,
  type ThemeBuildOptions,
} from "@/lib/nkx/types";
import type { ImportSettingsOutcome } from "@/hooks/useCursorTheme";
import { runPreflightCheck } from "@/lib/nkx/preflight";
import { safeFolderName } from "@/lib/nkx/theme-builder";
import { XCURSOR_FORMAT_NOTE } from "@/lib/install-guides";
import type { PipelineProgress } from "@/lib/nkx/protocol";
import { buildThemeArchiveAsync } from "@/lib/nkx/worker-client";
import type { AutoFillStrategy } from "@/lib/nkx/auto-fill";
import type { PreviewSheetSurface } from "@/lib/nkx/preview-sheet";
import type { WebCursorSize } from "@/lib/nkx/web-cursor-pack";
import PreflightReportPanel from "./PreflightReportPanel";
import ExportSuccessBanner from "./ExportSuccessBanner";
import ExportToolsAccordion from "./ExportToolsAccordion";
import { cn } from "@/lib/utils";

interface ExportPanelProps {
  items: LoadedCursorItem[];
  options: ThemeBuildOptions;
  onOptionsChange: (patch: Partial<ThemeBuildOptions>) => void;
  builtSummary: BuiltThemeSummary | null;
  onBuilt: (summary: BuiltThemeSummary | null) => void;
  onExportSettings?: () => { ok: true; fileName: string };
  onImportSettings?: (file: File) => Promise<ImportSettingsOutcome>;
  onAutoFillMissingRoles?: (strategy: AutoFillStrategy) => void;
  onClearFallbackRoles?: () => void;
  onPreferAniDuplicates?: () => void;
  onRemoveStaticDuplicates?: () => void;
  onExportPreviewSheet?: (surface: PreviewSheetSurface) => Promise<void>;
  onExportWebCursorPack?: (sizePx: WebCursorSize) => Promise<void>;
  rememberSession?: boolean;
  sessionByteSize?: number;
  sessionWarning?: string | null;
  hasSavedSession?: boolean;
  onToggleRememberSession?: (enabled: boolean) => void;
  onClearSavedSession?: () => void;
  onNotify?: (message: string, tone?: "success" | "info") => void;
  mode?: "simple" | "advanced" | "appearance" | "diagnostics";
  onOpenAdvanced?: (
    section?:
      | "animation"
      | "appearance"
      | "organization"
      | "preview"
      | "diagnostics"
  ) => void;
}

type PreviewTab = "index" | "metadata" | "install" | "uninstall";

const DOWNSCALE_ALGORITHMS: Array<{
  id: DownscaleAlgorithm;
  label: string;
  hint: string;
}> = [
  { id: "bilinear", label: "Bilinear", hint: "Smooth anti-aliased scaling" },
  { id: "nearest", label: "Nearest", hint: "Hard pixel-art edges" },
  { id: "bicubic", label: "Bicubic", hint: "Sharper edge definition" },
];

const UPSCALE_ALGORITHMS: Array<{
  id: ScaleAlgorithm;
  label: string;
  hint: string;
}> = [
  {
    id: "scale2x",
    label: "Scale2x",
    hint: "EPX pixel-art 2×; non-2× sizes downscale after 2×",
  },
  { id: "nearest", label: "Nearest", hint: "Hard pixel-art edges" },
  { id: "bilinear", label: "Bilinear", hint: "Smooth anti-aliased scaling" },
  { id: "bicubic", label: "Bicubic", hint: "Sharper edge definition" },
];

const FIT_MODES: Array<{
  id: FitMode;
  label: string;
  hint: string;
}> = [
  { id: "pad", label: "Pad", hint: "Transparent square padding" },
  { id: "stretch", label: "Stretch", hint: "Fill square canvas" },
];

export default function ExportPanel({
  items,
  options,
  onOptionsChange,
  builtSummary,
  onBuilt,
  onExportSettings,
  onImportSettings,
  onAutoFillMissingRoles,
  onClearFallbackRoles,
  onPreferAniDuplicates,
  onRemoveStaticDuplicates,
  onExportPreviewSheet,
  onExportWebCursorPack,
  rememberSession,
  sessionByteSize,
  sessionWarning,
  hasSavedSession,
  onToggleRememberSession,
  onClearSavedSession,
  onNotify,
  mode = "simple",
  onOpenAdvanced,
}: ExportPanelProps) {
  const showMetadataName = mode === "simple" || mode === "advanced";
  const showMetadataExtra = mode === "appearance" || mode === "advanced";
  const showScalingToggle =
    mode === "simple" || mode === "appearance" || mode === "advanced";
  const showAdvancedScaling = mode === "appearance" || mode === "advanced";
  const showSimplePreflight = mode === "simple";
  const showFullPreflightDirect =
    mode === "diagnostics" || mode === "advanced";
  const showToolsAccordion = mode === "diagnostics" || mode === "advanced";
  const showSettingsJson = mode === "diagnostics" || mode === "advanced";
  const showPrimaryExport = mode === "simple" || mode === "advanced";

  const [isBuilding, setIsBuilding] = useState(false);
  const [buildProgress, setBuildProgress] = useState<PipelineProgress | null>(
    null
  );
  const [buildError, setBuildError] = useState<string | null>(null);
  const [showFullPreflight, setShowFullPreflight] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    tone: "ok" | "error";
    message: string;
  } | null>(null);
  const [previewTab, setPreviewTab] = useState<PreviewTab>("index");
  const [copied, setCopied] = useState(false);
  const settingsInputRef = useRef<HTMLInputElement | null>(null);

  const validItems = useMemo(
    () => items.filter((i) => i.status === "parsed" && i.animation),
    [items]
  );
  const failedItems = useMemo(
    () => items.filter((i) => i.status === "error"),
    [items]
  );
  const activeTargetSizes: TargetCursorSize[] =
    options.targetSizes ?? DEFAULT_TARGET_SIZES;
  const activeFitMode: FitMode = options.fitMode ?? "pad";
  const allowUpscaling = Boolean(options.allowUpscaling);
  const mirrorLeftHanded = Boolean(options.mirrorLeftHanded);
  const activeDownscaleAlgo: DownscaleAlgorithm =
    options.downscaleAlgorithm ??
    (options.scaleAlgorithm === "nearest" ||
    options.scaleAlgorithm === "bicubic" ||
    options.scaleAlgorithm === "bilinear"
      ? options.scaleAlgorithm
      : "bilinear");
  const activeUpscaleAlgo: ScaleAlgorithm =
    options.upscaleAlgorithm ??
    options.scaleAlgorithm ??
    "scale2x";
  const activeDownscaleHint =
    DOWNSCALE_ALGORITHMS.find((a) => a.id === activeDownscaleAlgo)?.hint ?? "";
  const activeUpscaleHint =
    UPSCALE_ALGORITHMS.find((a) => a.id === activeUpscaleAlgo)?.hint ?? "";
  const activeFitHint =
    FIT_MODES.find((m) => m.id === activeFitMode)?.hint ?? "";

  const toggleTargetSize = (size: TargetCursorSize) => {
    const exists = activeTargetSizes.includes(size);
    const next = exists
      ? activeTargetSizes.filter((s) => s !== size)
      : [...activeTargetSizes, size].sort((a, b) => a - b);
    onOptionsChange({ targetSizes: next });
    onBuilt(null);
  };

  const preflight = useMemo(
    () => runPreflightCheck(items, options),
    [items, options]
  );

  const handleBuildAndDownload = async () => {
    if (validItems.length === 0) return;
    setIsBuilding(true);
    setBuildProgress(null);
    setBuildError(null);
    try {
      const summary = await buildThemeArchiveAsync(
        validItems,
        options,
        setBuildProgress
      );
      onBuilt(summary);

      const safeFile = `${safeFolderName(summary.themeName)}-Linux.zip`;
      const url = URL.createObjectURL(summary.zipBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = safeFile;
      a.click();
      URL.revokeObjectURL(url);
      onNotify?.(`Exported ${safeFile}`, "success");
    } catch (err) {
      setBuildError(
        err instanceof Error ? err.message : "Failed to build XCursor theme ZIP"
      );
    } finally {
      setIsBuilding(false);
      setBuildProgress(null);
    }
  };

  const activePreviewText = builtSummary
    ? previewTab === "index"
      ? builtSummary.indexThemeContent
      : previewTab === "metadata"
      ? builtSummary.metadataJsonContent
      : previewTab === "uninstall"
      ? builtSummary.uninstallScriptContent ?? ""
      : builtSummary.installScriptContent
    : "";

  const handleCopyPreview = async () => {
    if (!activePreviewText) return;
    try {
      await navigator.clipboard.writeText(activePreviewText);
      setCopied(true);
      onNotify?.(
        `Copied ${
          previewTab === "index"
            ? "index.theme"
            : previewTab === "metadata"
            ? "metadata.json"
            : previewTab === "uninstall"
            ? "uninstall.sh"
            : "install.sh"
        }`,
        "success"
      );
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked
    }
  };

  const handleSaveSettingsClick = () => {
    if (!onExportSettings) return;
    const res = onExportSettings();
    const msg = `Saved ${res.fileName}`;
    setSettingsFeedback({ tone: "ok", message: msg });
    onNotify?.(msg, "success");
  };

  const handleSettingsFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onImportSettings) return;

    const result = await onImportSettings(file);
    if (!result.ok) {
      setSettingsFeedback({ tone: "error", message: result.error });
      return;
    }

    const details: string[] = [`${result.appliedCount} applied`];
    if (result.unmatchedCount > 0) {
      details.push(`${result.unmatchedCount} unmatched`);
    }
    if (result.clampedCount > 0) {
      details.push(`${result.clampedCount} clamped`);
    }
    if (result.ignoredAmbiguousCount > 0) {
      details.push(`${result.ignoredAmbiguousCount} ambiguous skipped`);
    }
    if (
      result.migratedFromVersion === 1 ||
      result.migratedFromVersion === 2
    ) {
      details.push(`migrated from v${result.migratedFromVersion}`);
    }
    const msg = `Settings loaded (${details.join(", ")}).`;
    setSettingsFeedback({ tone: "ok", message: msg });
    onNotify?.(msg, "info");
  };

  return (
    <div className="space-y-4 p-4">
      {/* Metadata Form */}
      {(showMetadataName || showMetadataExtra) && (
      <div className="space-y-3">
        {showMetadataName && (
        <div>
          <label
            htmlFor="nkx-theme-name"
            className="mb-1 block text-xs font-bold text-[var(--ink-primary)]"
          >
            Theme Name
          </label>
          <input
            id="nkx-theme-name"
            type="text"
            value={options.themeName}
            onChange={(e) => {
              onOptionsChange({ themeName: e.target.value });
              onBuilt(null);
            }}
            placeholder="ConvertedTheme"
            className="w-full rounded-[7px] border-[1.5px] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-secondary)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)]"
            style={{ borderColor: "var(--border-color)" }}
          />
          {options.themeName.trim() !== safeFolderName(options.themeName) && (
            <p
              data-testid="theme-folder-id-hint"
              className="mt-1 truncate text-[11.5px] font-medium text-[var(--ink-secondary)]"
            >
              Folder / CLI ID:{" "}
              <code className="font-mono font-semibold text-[var(--ink-primary)]">
                {safeFolderName(options.themeName)}
              </code>
            </p>
          )}
        </div>
        )}

        {showMetadataExtra && (
        <>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="nkx-author"
              className="mb-1 block text-xs font-bold text-[var(--ink-primary)]"
            >
              Author
            </label>
            <input
              id="nkx-author"
              type="text"
              value={options.author}
              onChange={(e) => {
                onOptionsChange({ author: e.target.value });
                onBuilt(null);
              }}
              placeholder="Optional"
              className="w-full rounded-[7px] border-[1.5px] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-secondary)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)]"
              style={{ borderColor: "var(--border-color)" }}
            />
          </div>
          <div>
            <label
              htmlFor="nkx-inherits"
              className="mb-1 block text-xs font-bold text-[var(--ink-primary)]"
            >
              Inherits
            </label>
            <input
              id="nkx-inherits"
              type="text"
              value={options.inherits ?? ""}
              onChange={(e) => {
                onOptionsChange({ inherits: e.target.value });
                onBuilt(null);
              }}
              placeholder="e.g. Adwaita"
              className="w-full rounded-[7px] border-[1.5px] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-secondary)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)]"
              style={{ borderColor: "var(--border-color)" }}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="nkx-comment"
            className="mb-1 block text-xs font-bold text-[var(--ink-primary)]"
          >
            Comment
          </label>
          <input
            id="nkx-comment"
            type="text"
            value={options.comment}
            onChange={(e) => {
              onOptionsChange({ comment: e.target.value });
              onBuilt(null);
            }}
            placeholder="Converted using NekoCurX"
            className="w-full rounded-[7px] border-[1.5px] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-secondary)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)]"
            style={{ borderColor: "var(--border-color)" }}
          />
        </div>
        </>
        )}
      </div>
      )}

      {/* Scaling & Transform Options */}
      {showScalingToggle && (
      <div
        className={cn(
          "space-y-3",
          (showMetadataName || showMetadataExtra) &&
            "border-t-[1.5px] pt-4"
        )}
        style={{ borderColor: "var(--border-hairline)" }}
      >
        <button
          type="button"
          role="switch"
          aria-checked={options.linuxFriendly}
          onClick={() => {
            onOptionsChange({ linuxFriendly: !options.linuxFriendly });
            onBuilt(null);
          }}
          className="flex w-full items-start justify-between gap-4 text-left"
        >
          <div>
            <div className="text-[12.5px] font-bold text-[var(--ink-primary)]">
              Linux-Friendly Scaling
            </div>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
              Generates selected cursor sizes with proportional hotspots.
            </p>
          </div>
          <span
            className={cn(
              "mt-0.5 inline-flex h-6 w-10 shrink-0 items-center rounded-md border-[1.5px] p-0.5 transition-colors",
              options.linuxFriendly ? "bg-[var(--accent)]" : "bg-[var(--bg-subtle)]"
            )}
            style={{ borderColor: "var(--border-color)" }}
          >
            <span
              className={cn(
                "h-4 w-4 rounded-sm border border-[#111318] bg-white transition-transform duration-150",
                options.linuxFriendly ? "translate-x-4" : "translate-x-0"
              )}
            />
          </span>
        </button>

        {options.linuxFriendly && (
          <div className="space-y-3">
            {/* Target Sizes */}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                  Target Sizes
                </span>
                <span className="font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                  {activeTargetSizes.length > 0
                    ? activeTargetSizes.map((s) => `${s}px`).join(" · ")
                    : "Source only"}
                </span>
              </div>
              <div
                role="group"
                aria-label="Target sizes"
                className="grid grid-cols-5 gap-1.5 rounded-lg border-[1.5px] bg-[var(--bg-subtle)] p-1.5 pb-2 pr-2"
                style={{ borderColor: "var(--border-color)" }}
              >
                {TARGET_CURSOR_SIZES.map((sz) => {
                  const selected = activeTargetSizes.includes(sz);
                  return (
                    <button
                      key={sz}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleTargetSize(sz)}
                      className={cn(
                        "h-8 min-w-0 whitespace-nowrap rounded-[7px] px-1 font-mono text-xs font-semibold tabular-nums transition-colors",
                        selected
                          ? "neo-btn-sm bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]"
                          : "border-2 border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/70 hover:text-[var(--ink-primary)]"
                      )}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Allow Upscaling */}
            {showAdvancedScaling && (
            <>
            <button
              type="button"
              role="switch"
              aria-checked={allowUpscaling}
              onClick={() => {
                onOptionsChange({ allowUpscaling: !allowUpscaling });
                onBuilt(null);
              }}
              className="flex w-full items-start justify-between gap-4 text-left"
            >
              <div>
                <div className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                  Allow Upscaling
                </div>
                <p className="mt-0.5 text-[12px] leading-snug text-[var(--ink-secondary)]">
                  Synthesize sizes larger than the source (e.g. 32px → 48/64px).
                </p>
              </div>
              <span
                className={cn(
                  "mt-0.5 inline-flex h-6 w-10 shrink-0 items-center rounded-md border-[1.5px] p-0.5 transition-colors",
                  allowUpscaling ? "bg-[var(--accent)]" : "bg-[var(--bg-subtle)]"
                )}
                style={{ borderColor: "var(--border-color)" }}
              >
                <span
                  className={cn(
                    "h-4 w-4 rounded-sm border border-[#111318] bg-white transition-transform duration-150",
                    allowUpscaling ? "translate-x-4" : "translate-x-0"
                  )}
                />
              </span>
            </button>

            {/* Fit Mode */}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                  Fit Mode
                </span>
                <span className="text-[11.5px] text-[var(--ink-secondary)]">
                  {activeFitHint}
                </span>
              </div>
              <div
                role="group"
                aria-label="Fit mode"
                className="grid grid-cols-2 gap-2 rounded-lg border-[1.5px] bg-[var(--bg-subtle)] p-1.5 pb-2 pr-2"
                style={{ borderColor: "var(--border-color)" }}
              >
                {FIT_MODES.map((mode) => {
                  const selected = activeFitMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={selected}
                      title={mode.hint}
                      onClick={() => {
                        onOptionsChange({ fitMode: mode.id });
                        onBuilt(null);
                      }}
                      className={cn(
                        "h-8 min-w-0 whitespace-nowrap rounded-[7px] px-2 text-xs font-semibold transition-colors",
                        selected
                          ? "neo-btn-sm bg-[var(--accent-note)] text-[#111318] hover:bg-[var(--accent-note-hover)]"
                          : "border-2 border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/70 hover:text-[var(--ink-primary)]"
                      )}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scaling Filters (1 control when upscaling off; split when on) */}
            {!allowUpscaling ? (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                    Scaling Filter
                  </span>
                  <span className="text-[11.5px] text-[var(--ink-secondary)]">
                    {activeDownscaleHint}
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="Scaling Filter"
                  className="grid grid-cols-3 gap-2 rounded-lg border-[1.5px] bg-[var(--bg-subtle)] p-2 pb-2.5 pr-2.5"
                  style={{ borderColor: "var(--border-color)" }}
                >
                  {DOWNSCALE_ALGORITHMS.map((algo) => {
                    const selected = activeDownscaleAlgo === algo.id;
                    return (
                      <button
                        key={algo.id}
                        type="button"
                        aria-pressed={selected}
                        title={algo.hint}
                        onClick={() => {
                          onOptionsChange({
                            scaleAlgorithm: algo.id,
                            downscaleAlgorithm: algo.id,
                          });
                          onBuilt(null);
                        }}
                        className={cn(
                          "h-8 min-w-0 whitespace-nowrap rounded-[7px] px-2 text-xs font-semibold transition-colors",
                          selected
                            ? "neo-btn-sm bg-[var(--accent-note)] text-[#111318] hover:bg-[var(--accent-note-hover)]"
                            : "border-2 border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/70 hover:text-[var(--ink-primary)]"
                        )}
                      >
                        {algo.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                      Upscale Filter
                    </span>
                    <span className="text-right text-[11px] text-[var(--ink-secondary)]">
                      {activeUpscaleAlgo === "scale2x"
                        ? "EPX 2×"
                        : activeUpscaleHint}
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Upscale Filter"
                    className="grid grid-cols-2 gap-1.5 rounded-lg border-[1.5px] bg-[var(--bg-subtle)] p-1.5 pb-2 pr-2 sm:grid-cols-4"
                    style={{ borderColor: "var(--border-color)" }}
                  >
                    {UPSCALE_ALGORITHMS.map((algo) => {
                      const selected = activeUpscaleAlgo === algo.id;
                      return (
                        <button
                          key={algo.id}
                          type="button"
                          aria-pressed={selected}
                          title={algo.hint}
                          onClick={() => {
                            onOptionsChange({ upscaleAlgorithm: algo.id });
                            onBuilt(null);
                          }}
                          className={cn(
                            "h-8 min-w-0 whitespace-nowrap rounded-[7px] px-1.5 text-xs font-semibold transition-colors",
                            selected
                              ? "neo-btn-sm bg-[var(--accent-note)] text-[#111318] hover:bg-[var(--accent-note-hover)]"
                              : "border-2 border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/70 hover:text-[var(--ink-primary)]"
                          )}
                        >
                          {algo.label}
                        </button>
                      );
                    })}
                  </div>
                  {activeUpscaleAlgo === "scale2x" && (
                    <p className="mt-1 text-[11px] leading-snug text-[var(--ink-secondary)]">
                      Non-2× targets (e.g. 32→48, 32→96) iterate 2× passes then
                      downscale using the Downscale Filter.
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                      Downscale Filter
                    </span>
                    <span className="text-[11.5px] text-[var(--ink-secondary)]">
                      {activeDownscaleHint}
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Downscale Filter"
                    className="grid grid-cols-3 gap-2 rounded-lg border-[1.5px] bg-[var(--bg-subtle)] p-2 pb-2.5 pr-2.5"
                    style={{ borderColor: "var(--border-color)" }}
                  >
                    {DOWNSCALE_ALGORITHMS.map((algo) => {
                      const selected = activeDownscaleAlgo === algo.id;
                      return (
                        <button
                          key={algo.id}
                          type="button"
                          aria-pressed={selected}
                          title={algo.hint}
                          onClick={() => {
                            onOptionsChange({
                              scaleAlgorithm: algo.id,
                              downscaleAlgorithm: algo.id,
                            });
                            onBuilt(null);
                          }}
                          className={cn(
                            "h-8 min-w-0 whitespace-nowrap rounded-[7px] px-2 text-xs font-semibold transition-colors",
                            selected
                              ? "neo-btn-sm bg-[var(--accent-note)] text-[#111318] hover:bg-[var(--accent-note-hover)]"
                              : "border-2 border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/70 hover:text-[var(--ink-primary)]"
                          )}
                        >
                          {algo.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
            </>
            )}
          </div>
        )}

        {/* Left-Handed Mirror Toggle (independent of Linux-Friendly Scaling) */}
        {showAdvancedScaling && (
        <button
          type="button"
          role="switch"
          aria-checked={mirrorLeftHanded}
          onClick={() => {
            onOptionsChange({ mirrorLeftHanded: !mirrorLeftHanded });
            onBuilt(null);
          }}
          className="flex w-full items-start justify-between gap-4 border-t-[1.5px] pt-3 text-left"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div>
            <div className="text-[12.5px] font-bold text-[var(--ink-primary)]">
              Left-Handed (Mirror)
            </div>
            <p className="mt-0.5 text-[12px] leading-snug text-[var(--ink-secondary)]">
              Flips cursors horizontally and swaps{" "}
              <span className="font-mono text-[11px]">fd_double_arrow</span>{" "}
              &harr;{" "}
              <span className="font-mono text-[11px]">bd_double_arrow</span>.
            </p>
          </div>
          <span
            className={cn(
              "mt-0.5 inline-flex h-6 w-10 shrink-0 items-center rounded-md border-[1.5px] p-0.5 transition-colors",
              mirrorLeftHanded ? "bg-[var(--accent)]" : "bg-[var(--bg-subtle)]"
            )}
            style={{ borderColor: "var(--border-color)" }}
          >
            <span
              className={cn(
                "h-4 w-4 rounded-sm border border-[#111318] bg-white transition-transform duration-150",
                mirrorLeftHanded ? "translate-x-4" : "translate-x-0"
              )}
            />
          </span>
        </button>
        )}
      </div>
      )}

      {/* Pre-flight Check (Compact summary in simple mode, full in diagnostics/advanced) */}
      {showSimplePreflight && (
        <div
          data-testid="preflight-summary"
          className="rounded-lg border-[1.5px] bg-[var(--bg-subtle)]/70"
          style={{
            borderColor:
              preflight.errorCount > 0
                ? "var(--accent-danger)"
                : preflight.warningCount > 0
                ? "var(--border-color)"
                : "var(--border-hairline)",
          }}
        >
          <button
            type="button"
            aria-expanded={showFullPreflight}
            onClick={() => setShowFullPreflight((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
          >
            <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
              {preflight.errorCount > 0 || preflight.warningCount > 0 ? (
                <AlertTriangle
                  className={cn(
                    "h-3.5 w-3.5 shrink-0",
                    preflight.errorCount > 0
                      ? "text-[var(--accent-danger)]"
                      : "text-[var(--accent-warn-ink)]"
                  )}
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              )}
              <span className="truncate">
                {preflight.errorCount > 0
                  ? `${preflight.errorCount} error${preflight.errorCount === 1 ? "" : "s"} found`
                  : preflight.warningCount > 0
                  ? `Ready with ${preflight.warningCount} warning${preflight.warningCount === 1 ? "" : "s"}`
                  : `Ready to export (${preflight.mappedCount} mapped)`}
              </span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[var(--ink-secondary)]">
              {showFullPreflight ? "Hide" : "Details"}
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 transition-transform duration-150",
                  showFullPreflight && "rotate-180"
                )}
                aria-hidden="true"
              />
            </span>
          </button>
          {showFullPreflight && (
            <div
              className="border-t-[1.5px] p-2.5"
              style={{ borderColor: "var(--border-hairline)" }}
            >
              <PreflightReportPanel
                report={preflight}
                failedItems={failedItems}
                onCopied={(msg) => onNotify?.(msg, "info")}
                onPreferAni={onPreferAniDuplicates}
                onRemoveStaticDuplicates={onRemoveStaticDuplicates}
              />
            </div>
          )}
        </div>
      )}

      {showFullPreflightDirect && (
        <PreflightReportPanel
          report={preflight}
          failedItems={failedItems}
          onCopied={(msg) => onNotify?.(msg, "info")}
          onPreferAni={onPreferAniDuplicates}
          onRemoveStaticDuplicates={onRemoveStaticDuplicates}
        />
      )}

      {/* Opt-In Tools & Share Accordion (shown in Diagnostics / Advanced) */}
      {showToolsAccordion &&
        (onAutoFillMissingRoles ||
          onClearFallbackRoles ||
          onExportPreviewSheet ||
          onExportWebCursorPack ||
          onToggleRememberSession) && (
        <ExportToolsAccordion
          missingStandardCount={preflight.missingCoreRoles.length}
          fallbackCount={preflight.fallbackCount}
          hasValidCursors={preflight.validCount > 0}
          onAutoFill={onAutoFillMissingRoles}
          onClearFallback={onClearFallbackRoles}
          onExportPreviewSheet={onExportPreviewSheet}
          onExportWebCursorPack={onExportWebCursorPack}
          rememberSession={rememberSession}
          sessionByteSize={sessionByteSize}
          sessionWarning={sessionWarning}
          hasSavedSession={hasSavedSession}
          onToggleRememberSession={onToggleRememberSession}
          onClearSavedSession={onClearSavedSession}
        />
      )}

      {showPrimaryExport && buildError && (
        <div
          className="rounded-lg border-2 bg-[var(--accent-warn)] px-3 py-2 text-xs font-medium text-[var(--accent-danger)]"
          style={{ borderColor: "var(--accent-danger)" }}
        >
          {buildError}
        </div>
      )}

      {/* Primary Export CTA */}
      {showPrimaryExport && (
      <div className="space-y-2">
        {preflight.extraCount > 0 && (
          <p className="rounded-md border-[1.5px] bg-[var(--accent-warn)] px-3 py-2 text-xs leading-snug text-[var(--accent-warn-ink)]" style={{ borderColor: "var(--border-hairline)" }}>
            Unmapped cursors are saved in extras/ inside the ZIP and are not
            assigned to standard Linux roles automatically.
          </p>
        )}
        {preflight.failedCount > 0 && preflight.validCount > 0 && (
          <p className="text-center text-xs font-medium text-[var(--accent-warn-ink)]">
            {preflight.failedCount} unreadable file
            {preflight.failedCount === 1 ? "" : "s"} will be skipped. Export
            includes {preflight.validCount} valid cursor
            {preflight.validCount === 1 ? "" : "s"}.
          </p>
        )}
        <button
          type="button"
          onClick={handleBuildAndDownload}
          disabled={validItems.length === 0 || isBuilding}
          className="neo-btn inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)]"
        >
          {isBuilding ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {buildProgress?.label ?? "Encoding XCursor Theme..."}
            </>
          ) : preflight.failedCount > 0 && preflight.validCount > 0 ? (
            <>
              <Download className="h-4 w-4" />
              Build &amp; Download Valid ({validItems.length})
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Build &amp; Download Theme (.zip)
            </>
          )}
        </button>
        <p className="text-center text-[11.5px] text-[var(--ink-secondary)]">
          {XCURSOR_FORMAT_NOTE}
        </p>

        {mode === "simple" && onOpenAdvanced && (
          <button
            type="button"
            data-testid="export-open-advanced-btn"
            onClick={() => onOpenAdvanced("appearance")}
            className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-[7px] px-3 py-2 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            More Export &amp; Scaling Options
          </button>
        )}
      </div>
      )}

      {showSettingsJson && (onExportSettings || onImportSettings) && (
        <div
          className="space-y-2 border-t-[1.5px] pt-3"
            style={{ borderColor: "var(--border-hairline)" }}
          >
            <input
              ref={settingsInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              aria-label="Import project settings JSON"
              onChange={handleSettingsFileChange}
            />
            <div className="grid grid-cols-2 gap-2.5 pb-1 pr-1">
              <button
                type="button"
                onClick={handleSaveSettingsClick}
                disabled={!onExportSettings}
                className="neo-btn-sm inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <Save className="h-3.5 w-3.5" />
                Save Settings
              </button>
              <button
                type="button"
                onClick={() => settingsInputRef.current?.click()}
                disabled={!onImportSettings}
                className="neo-btn-sm inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <Upload className="h-3.5 w-3.5" />
                Load Settings
              </button>
            </div>
            {settingsFeedback && (
              <p
                role={settingsFeedback.tone === "error" ? "alert" : "status"}
                className={cn(
                  "rounded-md border-[1.5px] px-3 py-2 text-xs leading-snug font-medium",
                  settingsFeedback.tone === "error"
                    ? "bg-[var(--accent-warn)] text-[var(--accent-danger)]"
                    : "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                )}
                style={{
                  borderColor:
                    settingsFeedback.tone === "error"
                      ? "var(--accent-danger)"
                      : "var(--border-hairline)",
                }}
              >
                {settingsFeedback.message}
              </p>
            )}
          </div>
      )}

      {/* Post-Export Success Banner + File Preview */}
      {showPrimaryExport && builtSummary && (
        <div
          className="space-y-3 border-t-[1.5px] pt-4"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <ExportSuccessBanner
            summary={builtSummary}
            onCopied={(msg) => onNotify?.(msg, "success")}
          />

          <div
            className="overflow-hidden rounded-lg border-2 bg-[var(--bg-canvas)]"
            style={{ borderColor: "var(--border-color)" }}
          >
            <div
              className="flex items-center justify-between border-b-[1.5px] bg-[var(--bg-subtle)] px-2 py-1.5"
              style={{ borderColor: "var(--border-color)" }}
            >
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: "index", label: "index.theme" },
                    { id: "metadata", label: "metadata.json" },
                    { id: "install", label: "install.sh" },
                    ...(builtSummary.uninstallScriptContent
                      ? ([{ id: "uninstall", label: "uninstall.sh" }] as const)
                      : []),
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewTab(tab.id)}
                    className={cn(
                      "rounded px-2 py-1 font-mono text-[11px] font-semibold transition-colors",
                      previewTab === tab.id
                        ? "border-[1.5px] border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
                        : "border-[1.5px] border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleCopyPreview}
                className="neo-btn-sm inline-flex w-[74px] shrink-0 items-center justify-center gap-1 bg-[var(--bg-btn-secondary)] px-2 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)]"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="nb-scroll max-h-44 overflow-auto overscroll-contain p-3 font-mono text-[11px] leading-relaxed text-[var(--ink-primary)]">
              {activePreviewText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
