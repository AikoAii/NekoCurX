"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FolderArchive,
  Loader2,
  Sparkles,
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
  { id: "bilinear", label: "Bilinear", hint: "Smooth premultiplied" },
  { id: "nearest", label: "Nearest", hint: "Crisp pixel-art" },
  { id: "bicubic", label: "Bicubic", hint: "Sharp Catmull-Rom" },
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
  const [buildProgress, setBuildProgress] = useState<PipelineProgress | null>(null);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [previewTab, setPreviewTab] = useState<PreviewTab>("index");
  const [copied, setCopied] = useState(false);

  const validItems = items.filter((i) => i.status === "parsed" && i.animation);
  const activeAlgorithm: ScaleAlgorithm = options.scaleAlgorithm ?? "bilinear";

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
    <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <FolderArchive className="h-4 w-4 text-[#1677ff]" />
          <h3 className="text-sm font-bold text-[#0b1226]">
            Export Linux Theme
          </h3>
        </div>
        <p className="mt-0.5 text-xs text-slate-500">
          Packages XCursor binaries, compatibility symlinks,{" "}
          <span className="font-mono">index.theme</span>,{" "}
          <span className="font-mono">metadata.json</span>, and{" "}
          <span className="font-mono">install.sh</span>.
        </p>
      </div>

      <div className="space-y-3.5 p-4">
        {/* Theme Metadata Form */}
        <div>
          <label
            htmlFor="nkx-theme-name"
            className="mb-1 block text-xs font-semibold text-slate-700"
          >
            Theme Name <span className="font-mono text-[10px] font-normal text-slate-400">--theme</span>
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
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-[#0b1226] outline-none transition placeholder:text-slate-400 focus:border-[#1677ff] focus:bg-white focus:ring-2 focus:ring-[#1677ff]/15"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="nkx-author"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Author <span className="font-mono text-[10px] font-normal text-slate-400">--author</span>
            </label>
            <input
              id="nkx-author"
              type="text"
              value={options.author}
              onChange={(e) => {
                onOptionsChange({ author: e.target.value });
                onBuilt(null);
              }}
              placeholder="Unknown"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-[#0b1226] outline-none transition placeholder:text-slate-400 focus:border-[#1677ff] focus:bg-white focus:ring-2 focus:ring-[#1677ff]/15"
            />
          </div>
          <div>
            <label
              htmlFor="nkx-comment"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Comment <span className="font-mono text-[10px] font-normal text-slate-400">--comment</span>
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
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-[#0b1226] outline-none transition placeholder:text-slate-400 focus:border-[#1677ff] focus:bg-white focus:ring-2 focus:ring-[#1677ff]/15"
            />
          </div>
        </div>

        {/* Linux-Friendly Toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={options.linuxFriendly}
          onClick={() => {
            onOptionsChange({ linuxFriendly: !options.linuxFriendly });
            onBuilt(null);
          }}
          className={cn(
            "flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left transition",
            options.linuxFriendly
              ? "border-[#7c5cfc]/40 bg-[#7c5cfc]/5"
              : "border-slate-200 bg-slate-50/60 hover:bg-slate-50"
          )}
        >
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0b1226]">
              <Sparkles
                className={cn(
                  "h-3.5 w-3.5",
                  options.linuxFriendly ? "text-[#7c5cfc]" : "text-slate-400"
                )}
              />
              Linux-Friendly Scaling
              <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500 ring-1 ring-slate-200">
                --linux-friendly
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Synthesizes missing standard XCursor sizes (32, 48, 64px) with
              proportional hotspots.
            </p>
          </div>
          <span
            className={cn(
              "mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors",
              options.linuxFriendly ? "bg-[#7c5cfc]" : "bg-slate-300"
            )}
          >
            <span
              className={cn(
                "h-4 w-4 rounded-full bg-white shadow-sm transition-transform",
                options.linuxFriendly ? "translate-x-4" : "translate-x-0"
              )}
            />
          </span>
        </button>

        {/* Scaling Algorithm Selector */}
        {options.linuxFriendly && (
          <div>
            <div className="mb-1.5 text-[11px] font-semibold text-slate-700">
              Scaling Filter
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {SCALE_ALGORITHMS.map((algo) => {
                const selected = activeAlgorithm === algo.id;
                return (
                  <button
                    key={algo.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      onOptionsChange({ scaleAlgorithm: algo.id });
                      onBuilt(null);
                    }}
                    className={cn(
                      "rounded-xl border px-2 py-2 text-center transition",
                      selected
                        ? "border-[#1677ff] bg-[#1677ff]/[0.06] text-[#1677ff]"
                        : "border-slate-200 bg-slate-50/70 text-slate-600 hover:border-slate-300 hover:bg-white"
                    )}
                  >
                    <div className="text-xs font-bold">{algo.label}</div>
                    <div className="text-[10px] opacity-75">{algo.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Pre-flight Validation Report */}
        <PreflightReportPanel report={preflight} />

        {buildError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {buildError}
          </div>
        )}

        {/* Primary Build CTA */}
        <button
          type="button"
          onClick={handleBuildAndDownload}
          disabled={validItems.length === 0 || isBuilding}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0b1226] via-[#1677ff] to-[#7c5cfc] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isBuilding ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {buildProgress?.label ?? "Encoding XCursor Theme…"}
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Build & Download Theme (.zip)
            </>
          )}
        </button>

        {/* Built Summary + Generated File Inspector */}
        {builtSummary && (
          <div className="space-y-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
                <Check className="h-3.5 w-3.5" />
                Theme archive ready
              </span>
              <span className="font-mono text-[11px] text-emerald-700">
                {builtSummary.cursorCount} cursors · {builtSummary.extraCount}{" "}
                extras · {builtSummary.symlinkCount} symlinks ·{" "}
                {formatBytes(builtSummary.totalBytes)}
              </span>
            </div>

            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-2 py-1.5">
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
                        "rounded-md px-2 py-1 font-mono text-[10px] font-semibold transition",
                        previewTab === tab.id
                          ? "bg-white text-[#1677ff] shadow-xs ring-1 ring-slate-200"
                          : "text-slate-500 hover:text-slate-700"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCopyPreview}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 hover:bg-slate-200/70 hover:text-slate-700"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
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
              <pre className="max-h-44 overflow-auto p-2.5 font-mono text-[10px] leading-relaxed text-slate-700">
                {activePreviewText}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
