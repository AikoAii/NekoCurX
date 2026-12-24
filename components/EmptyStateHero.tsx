"use client";

import { motion } from "motion/react";
import { FolderOpen, Plus, Sparkles, Upload } from "lucide-react";

interface EmptyStateHeroProps {
  isDragging?: boolean;
  onSelectFolder: () => void;
  onSelectFiles: () => void;
  onLoadDemo: () => void;
}

const CAPABILITIES = [
  {
    title: "ANI & CUR Parsing",
    desc: "RIFF/ACON sequences, jiffy frame delays, BMP 32/24/8/4/1-bit & PNG frames.",
  },
  {
    title: "Auto Role Detection",
    desc: "Reads install.inf [Strings] mappings and Windows filename aliases with XCursor symlinks.",
  },
  {
    title: "High-DPI Normalization",
    desc: "Synthesizes missing 32, 48, and 64px sizes via premultiplied scaling and proportional hotspots.",
  },
];

export default function EmptyStateHero({
  isDragging = false,
  onSelectFolder,
  onSelectFiles,
  onLoadDemo,
}: EmptyStateHeroProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-3xl py-3 sm:py-2"
    >
      {/* Open-canvas Hero Headline (no card, no duplicate logo) */}
      <div className="mb-5 text-center">
        <h1 className="mx-auto max-w-2xl text-3xl font-extrabold tracking-[-0.025em] text-[var(--ink-primary)] [text-wrap:balance] sm:text-[2.75rem] sm:leading-[1.08]">
          Convert Windows cursors to{" "}
          <span className="text-[#2563eb]">Linux XCursor</span>
        </h1>
        <p className="mx-auto mt-2.5 max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-[15px]">
          Drop a Windows cursor theme folder with{" "}
          <span className="font-mono text-[13px] text-[var(--ink-primary)]">
            .ani
          </span>
          ,{" "}
          <span className="font-mono text-[13px] text-[var(--ink-primary)]">
            .cur
          </span>
          , and{" "}
          <span className="font-mono text-[13px] text-[var(--ink-primary)]">
            install.inf
          </span>
          . Inspect animations, tune hotspots, and export a ready-to-install
          Linux theme ZIP directly in your browser.
        </p>
      </div>

      {/* Wide Horizontal Dropzone */}
      <div
        className={`rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors duration-150 ease-out sm:px-10 sm:py-7 ${
          isDragging ? "bg-[#f5faff]" : "bg-[var(--bg-surface)]"
        }`}
        style={{
          borderColor: isDragging ? "var(--accent)" : "rgba(18, 32, 51, 0.14)",
          boxShadow: "var(--shadow-cloud)",
        }}
      >
        <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-subtle)] text-[#2563eb]">
          <Upload className="h-6 w-6" />
        </div>

        <h2 className="text-lg font-bold text-[var(--ink-primary)]">
          Drop your cursor folder, .zip, or files
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-[var(--ink-secondary)]">
          100% client-side binary parsing and XCursor encoding — nothing is
          uploaded to a server.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onSelectFolder}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-[#2563eb] px-5 text-sm font-semibold text-white transition-all duration-150 ease-out hover:bg-[#1d4ed8] active:scale-[0.98]"
          >
            <FolderOpen className="h-4 w-4" />
            Select Theme Folder
          </button>

          <button
            type="button"
            onClick={onSelectFiles}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--ink-primary)] transition-all duration-150 ease-out hover:border-[var(--accent)]/40 hover:bg-[var(--bg-subtle)]/60 active:scale-[0.98]"
            style={{ borderColor: "var(--border-hairline)" }}
          >
            <Plus className="h-4 w-4 text-[var(--ink-secondary)]" />
            Choose Files / ZIP
          </button>

          <button
            type="button"
            onClick={onLoadDemo}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-subtle)] px-5 text-sm font-semibold text-[var(--accent-ink)] transition-all duration-150 ease-out hover:bg-[#dae7f6] active:scale-[0.98]"
          >
            <Sparkles className="h-4 w-4" />
            Try Demo Theme
          </button>
        </div>
      </div>

      {/* Flat Borderless 3-Column Capability Strip */}
      <div
        className="mt-5 grid grid-cols-1 gap-5 border-t pt-4 sm:grid-cols-3 sm:gap-8"
        style={{ borderColor: "var(--border-hairline)" }}
      >
        {CAPABILITIES.map((feat) => (
          <div key={feat.title}>
            <h3 className="text-xs font-bold text-[var(--ink-primary)]">
              {feat.title}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              {feat.desc}
            </p>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
