"use client";

import { useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  Loader2,
  Save,
  Terminal,
  Upload,
} from "lucide-react";
import type {
  BuiltThemeSummary,
  LoadedCursorItem,
  ScaleAlgorithm,
  ThemeBuildOptions,
} from "@/lib/nkx/types";
import type { ImportSettingsOutcome } from "@/hooks/useCursorTheme";
import { runPreflightCheck } from "@/lib/nkx/preflight";
import { safeFolderName } from "@/lib/nkx/theme-builder";
import { XCURSOR_FORMAT_NOTE } from "@/lib/install-guides";
import type { PipelineProgress } from "@/lib/nkx/protocol";
import { buildThemeArchiveAsync } from "@/lib/nkx/worker-client";
import PreflightReportPanel from "./PreflightReportPanel";
import ExportSuccessBanner from "./ExportSuccessBanner";
import { cn } from "@/lib/utils";

interface ExportPanelProps {
  items: LoadedCursorItem[];
  options: ThemeBuildOptions;
  onOptionsChange: (patch: Partial<ThemeBuildOptions>) => void;
  builtSummary: BuiltThemeSummary | null;
  onBuilt: (summary: BuiltThemeSummary | null) => void;
  onExportSettings?: () => { ok: true; fileName: string };
  onImportSettings?: (file: File) => Promise<ImportSettingsOutcome>;
  onNotify?: (message: string, tone?: "success" | "info") => void;
}

type PreviewTab = "index" | "metadata" | "install";

const SCALE_ALGORITHMS: Array<{
  id: ScaleAlgorithm;
  label: string;
  hint: string;
}> = [
  { id: "bilinear", label: "Bilinear", hint: "Smooth anti-aliased scaling" },
  { id: "nearest", label: "Nearest", hint: "Hard pixel-art edges" },
  { id: "bicubic", label: "Bicubic", hint: "Sharper edge definition" },
];

export default function ExportPanel({
  items,
  options,
  onOptionsChange,
  builtSummary,
  onBuilt,
  onExportSettings,
  onImportSettings,
  onNotify,
}: ExportPanelProps) {
  const [isBuilding, setIsBuilding] = useState(false);
  const [buildProgress, setBuildProgress] = useState<PipelineProgress | null>(
    null
  );
  const [buildError, setBuildError] = useState<string | null>(null);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    tone: "ok" | "error";
    message: string;
  } | null>(null);
  const [previewTab, setPreviewTab] = useState<PreviewTab>("index");
  const [copied, setCopied] = useState(false);
  const settingsInputRef = useRef<HTMLInputElement | null>(null);

  const validItems = items.filter((i) => i.status === "parsed" && i.animation);
  const activeAlgorithm: ScaleAlgorithm = options.scaleAlgorithm ?? "bilinear";
  const activeAlgorithmHint =
    SCALE_ALGORITHMS.find((a) => a.id === activeAlgorithm)?.hint ?? "";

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
    const msg = `Settings loaded (${details.join(", ")}).`;
    setSettingsFeedback({ tone: "ok", message: msg });
    onNotify?.(msg, "info");
  };

  return (
    <div className="space-y-4 p-4">
      {/* Metadata Form */}
      <div className="space-y-3">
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
        </div>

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
      </div>

      {/* Scaling Options */}
      <div
        className="space-y-3 border-t-[1.5px] pt-4"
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
              Generates missing 32, 48, and 64px sizes with proportional
              hotspots.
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
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                Scaling Filter
              </span>
              <span className="text-[12px] text-[var(--ink-secondary)]">
                {activeAlgorithmHint}
              </span>
            </div>
            <div
              className="grid grid-cols-3 gap-2 rounded-lg border-[1.5px] bg-[var(--bg-subtle)] p-2 pb-2.5 pr-2.5"
              style={{ borderColor: "var(--border-color)" }}
            >
              {SCALE_ALGORITHMS.map((algo) => {
                const selected = activeAlgorithm === algo.id;
                return (
                  <button
                    key={algo.id}
                    type="button"
                    aria-pressed={selected}
                    title={algo.hint}
                    onClick={() => {
                      onOptionsChange({ scaleAlgorithm: algo.id });
                      onBuilt(null);
                    }}
                    className={cn(
                      "h-8 whitespace-nowrap rounded-[7px] px-2 text-xs font-semibold transition-colors",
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
        )}
      </div>

      {/* Pre-flight Check */}
      <PreflightReportPanel report={preflight} />

      {buildError && (
        <div
          className="rounded-lg border-2 bg-[var(--accent-warn)] px-3 py-2 text-xs font-medium text-[var(--accent-danger)]"
          style={{ borderColor: "var(--accent-danger)" }}
        >
          {buildError}
        </div>
      )}

      {/* Primary Export CTA */}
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

        {(onExportSettings || onImportSettings) && (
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
      </div>

      {/* Post-Export Success Banner + File Preview */}
      {builtSummary && (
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
              <div className="flex gap-1">
                {(
                  [
                    { id: "index", label: "index.theme", icon: FileCode2 },
                    { id: "metadata", label: "metadata.json", icon: FileCode2 },
                    { id: "install", label: "install.sh", icon: Terminal },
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
            <pre className="nb-scroll max-h-44 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-[var(--ink-primary)]">
              {activePreviewText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
