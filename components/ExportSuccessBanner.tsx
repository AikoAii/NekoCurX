"use client";

import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";
import type { BuiltThemeSummary } from "@/lib/nkx/types";

interface ExportSuccessBannerProps {
  summary: BuiltThemeSummary;
  onCopied?: (message: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function quoteShellArg(value: string): string {
  return `"${value.replace(/(["\\$`])/g, "\\$1")}"`;
}

export default function ExportSuccessBanner({
  summary,
  onCopied,
}: ExportSuccessBannerProps) {
  const [copied, setCopied] = useState(false);

  const safeTheme = (summary.themeName.trim() || "ConvertedTheme").replace(
    /[<>:"/\\|?*\x00-\x1f]/g,
    "-"
  );
  const zipFileName = `${safeTheme}-Linux.zip`;
  const installCommands = [
    `unzip ${quoteShellArg(zipFileName)} && cd ${quoteShellArg(safeTheme)}`,
    `bash ./install.sh`,
    `hyprctl setcursor ${quoteShellArg(safeTheme)} 32`,
  ].join("\n");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(installCommands);
      setCopied(true);
      onCopied?.("Install commands copied");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked
    }
  };

  return (
    <div
      className="rounded-lg border-2 bg-emerald-50 p-3.5 dark:bg-emerald-950/50"
      style={{ borderColor: "var(--border-color)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-bold text-emerald-900 dark:text-emerald-300">
          <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          Theme archive ready
        </span>
        <span className="font-mono text-[11px] font-semibold text-[var(--ink-primary)] tabular-nums">
          {formatBytes(summary.totalBytes)}
        </span>
      </div>

      <p className="mt-1 font-mono text-[12px] font-medium text-[var(--ink-secondary)] tabular-nums">
        {zipFileName} · {summary.cursorCount} cursors · {summary.extraCount}{" "}
        extras · {summary.symlinkCount} links
      </p>

      <div
        className="mt-3 overflow-hidden rounded-md border-2"
        style={{
          backgroundColor: "var(--code-bg)",
          borderColor: "var(--border-color)",
        }}
      >
        <div className="flex items-center justify-between border-b border-white/15 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#cbd5e1]">
            <Terminal className="h-3.5 w-3.5 text-[#93c5fd]" />
            Quick Install (Hyprland)
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="neo-btn-sm inline-flex items-center gap-1 !border-[#94a3b8] bg-[#3d444d] px-2.5 py-0.5 text-[11px] font-semibold text-white !shadow-[2px_2px_0_#07080b] hover:bg-[#4b5563]"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[#4ade80]" />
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
        <pre className="nb-scroll overflow-x-auto px-3 py-2.5 font-mono text-[12px] leading-relaxed text-[#f1f5f9]">
          {installCommands}
        </pre>
      </div>
    </div>
  );
}
