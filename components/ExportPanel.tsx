"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  Loader2,
  Terminal,
} from "lucide-react";
import type {
  BuiltThemeSummary,
  LoadedCursorItem,
  ScaleAlgorithm,
  ThemeBuildOptions,
} from "@/lib/nkx/types";
import { runPreflightCheck } from "@/lib/nkx/preflight";
import type { PipelineProgress } from "@/lib/nkx/protocol";
import { buildThemeArchiveAsync } from "@/lib/nkx/worker-client";
import PreflightReportPanel from "./PreflightReportPanel";
import { cn } from "@/lib/utils";

interface ExportPanelProps {
  items: LoadedCursorItem[];
  options: ThemeBuildOptions;
  onOptionsChange: (patch: Partial<ThemeBuildOptions>) => void;
  builtSummary: BuiltThemeSummary | null;
  onBuilt: (summary: BuiltThemeSummary | null) => void;
}

type PreviewTab = "index" | "metadata" | "install";

const SCALE_ALGORITHMS: Array<{
  id: ScaleAlgorithm;
  label: string;
  hint: string;
}> = [
  { id: "bilinear", label: "Bilinear", hint: "Smooth premultiplied filtering" },
  { id: "nearest", label: "Nearest", hint: "Crisp pixel-art edges" },
  { id: "bicubic", label: "Bicubic", hint: "Sharp Catmull-Rom clamped" },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ExportPanel({
  items,
  options,
  onOptionsChange,
  builtSummary,
  onBuilt,
}: ExportPanelProps) {
  const [isBuilding, setIsBuilding] = useState(false);
  const [buildProgress, setBuildProgress] = useState<PipelineProgress | null>(
    null
  );
  const [buildError, setBuildError] = useState<string | null>(null);
  const [previewTab, setPreviewTab] = useState<PreviewTab>("index");
  const [copied, setCopied] = useState(false);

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

      const safeFile =
        (summary.themeName.trim() || "ConvertedTheme").replace(
          /[<>:"/\\|?*\x00-\x1f]/g,
          "-"
        ) + "-Linux.zip";
      const url = URL.createObjectURL(summary.zipBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = safeFile;
      a.click();
      URL.revokeObjectURL(url);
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
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  return (
    <div className="space-y-4 p-4">
      {/* Metadata Form */}
      <div className="space-y-3">
        <div>
          <label
            htmlFor="nkx-theme-name"
            className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]"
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
            className="w-full rounded-xl border bg-[#f8fbff] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none transition-colors duration-150 placeholder:text-[var(--ink-secondary)] focus:border-[var(--accent)] focus:bg-white"
            style={{ borderColor: "var(--border-hairline)" }}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="nkx-author"
              className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]"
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
              className="w-full rounded-xl border bg-[#f8fbff] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none transition-colors duration-150 placeholder:text-[var(--ink-secondary)] focus:border-[var(--accent)] focus:bg-white"
              style={{ borderColor: "var(--border-hairline)" }}
            />
          </div>
          <div>
            <label
              htmlFor="nkx-inherits"
              className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]"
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
              className="w-full rounded-xl border bg-[#f8fbff] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none transition-colors duration-150 placeholder:text-[var(--ink-secondary)] focus:border-[var(--accent)] focus:bg-white"
              style={{ borderColor: "var(--border-hairline)" }}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="nkx-comment"
            className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]"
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
            className="w-full rounded-xl border bg-[#f8fbff] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none transition-colors duration-150 placeholder:text-[var(--ink-secondary)] focus:border-[var(--accent)] focus:bg-white"
            style={{ borderColor: "var(--border-hairline)" }}
          />
        </div>
      </div>

      {/* Flat Scaling Options */}
      <div
        className="space-y-3 border-t pt-4"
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
            <div className="text-xs font-semibold text-[var(--ink-primary)]">
              Linux-Friendly Scaling
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Synthesizes missing 32, 48, and 64px sizes with proportional
              hotspots.
            </p>
          </div>
          <span
            className={cn(
              "mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150",
              options.linuxFriendly ? "bg-[var(--accent-solid)]" : "bg-slate-300"
            )}
          >
            <span
              className={cn(
                "h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150 ease-out",
                options.linuxFriendly ? "translate-x-4" : "translate-x-0"
              )}
            />
          </span>
        </button>

        {options.linuxFriendly && (
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink-primary)]">
                Scaling Filter
              </span>
              <span className="text-[11px] text-[var(--ink-secondary)]">
                {activeAlgorithmHint}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-subtle)] p-1">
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
                      "h-8 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-all duration-150 ease-out active:scale-[0.98]",
                      selected
                        ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(18,32,51,0.08)]"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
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

      {/* Pre-flight Check (flat hairline-divided list) */}
      <PreflightReportPanel report={preflight} />

      {buildError && (
        <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {buildError}
        </div>
      )}

      {/* Sole Solid Primary CTA (#122033) */}
      <button
        type="button"
        onClick={handleBuildAndDownload}
        disabled={validItems.length === 0 || isBuilding}
        className="inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[var(--ink-primary)] px-4 text-sm font-semibold text-white transition-all duration-150 ease-out hover:bg-[#1b2f4a] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
      >
        {isBuilding ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            {buildProgress?.label ?? "Encoding XCursor Theme…"}
          </>
        ) : (
          <>
            <Download className="h-4 w-4" />
            Build &amp; Download Theme (.zip)
          </>
        )}
      </button>

      {/* Flat Built Summary + Generated File Preview */}
      {builtSummary && (
        <div
          className="space-y-3 border-t pt-4"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
              <Check className="h-3.5 w-3.5 text-emerald-700" />
              Theme archive ready
            </span>
            <span className="font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
              {builtSummary.cursorCount} cursors · {builtSummary.extraCount}{" "}
              extras · {builtSummary.symlinkCount} links ·{" "}
              {formatBytes(builtSummary.totalBytes)}
            </span>
          </div>

          <div className="overflow-hidden rounded-xl bg-[var(--bg-canvas)]">
            <div
              className="flex items-center justify-between border-b px-2 py-1.5"
              style={{ borderColor: "var(--border-hairline)" }}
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
                      "rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors duration-150",
                      previewTab === tab.id
                        ? "bg-[var(--bg-surface)] text-[var(--accent-ink)] shadow-[0_1px_2px_rgba(18,32,51,0.06)]"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleCopyPreview}
                className="inline-flex w-[64px] shrink-0 items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] transition-colors hover:bg-white/70 hover:text-[var(--ink-primary)]"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-700" />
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
            <pre className="cloud-scroll max-h-44 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-[var(--ink-primary)]">
              {activePreviewText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
