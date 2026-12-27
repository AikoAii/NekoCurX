"use client";

import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";
import type { BuiltThemeSummary } from "@/lib/nkx/types";
import { safeFolderName } from "@/lib/nkx/theme-builder";
import {
  INSTALL_TARGETS,
  buildQuickInstallCommand,
  getInstallTarget,
  type InstallTargetId,
} from "@/lib/install-guides";
import { cn } from "@/lib/utils";

interface ExportSuccessBannerProps {
  summary: BuiltThemeSummary;
  onCopied?: (message: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ExportSuccessBanner({
  summary,
  onCopied,
}: ExportSuccessBannerProps) {
  const [targetId, setTargetId] = useState<InstallTargetId>("hyprland");
  const [copied, setCopied] = useState(false);

  const safeTheme = safeFolderName(summary.themeName);
  const zipFileName = `${safeTheme}-Linux.zip`;
  const activeTarget = getInstallTarget(targetId);
  const installCommands = buildQuickInstallCommand(targetId, summary.themeName);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = INSTALL_TARGETS.findIndex((t) => t.id === targetId);
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setCopied(false);
      setTargetId(INSTALL_TARGETS[(idx + 1) % INSTALL_TARGETS.length].id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setCopied(false);
      setTargetId(
        INSTALL_TARGETS[
          (idx - 1 + INSTALL_TARGETS.length) % INSTALL_TARGETS.length
        ].id
      );
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(installCommands);
      setCopied(true);
      onCopied?.(`${activeTarget.shortLabel} install commands copied`);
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

      {/* Target switcher (wraps cleanly at 375px mobile & narrow desktop sidebar) */}
      <div
        role="tablist"
        aria-label="Quick install target"
        onKeyDown={handleTabKeyDown}
        className="mt-3 flex flex-wrap gap-1.5 pb-1 pr-1"
      >
        {INSTALL_TARGETS.map((target) => {
          const active = target.id === targetId;
          return (
            <button
              key={target.id}
              id={`quick-install-tab-${target.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`quick-install-panel-${target.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => {
                setCopied(false);
                setTargetId(target.id);
              }}
              className={cn(
                "h-8 flex-auto whitespace-nowrap rounded-[7px] px-2.5 text-[11.5px] font-semibold transition-colors duration-100",
                active
                  ? "neo-btn-sm bg-[var(--accent-note)] text-[#111318] hover:bg-[var(--accent-note-hover)]"
                  : "border-2 border-transparent text-[var(--ink-primary)]/80 hover:bg-black/5 hover:text-[var(--ink-primary)] dark:hover:bg-white/10"
              )}
            >
              {target.shortLabel}
            </button>
          );
        })}
      </div>

      <div
        id={`quick-install-panel-${activeTarget.id}`}
        role="tabpanel"
        aria-labelledby={`quick-install-tab-${activeTarget.id}`}
        className="mt-2 overflow-hidden rounded-md border-2"
        style={{
          backgroundColor: "var(--code-bg)",
          borderColor: "var(--border-color)",
        }}
      >
        <div className="flex items-center justify-between border-b border-white/15 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#cbd5e1]">
            <Terminal className="h-3.5 w-3.5 text-[#93c5fd]" />
            Quick Install ({activeTarget.shortLabel})
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="neo-btn-sm inline-flex items-center gap-1 !border-[#94a3b8] bg-[#2d333b] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#373e47]"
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
