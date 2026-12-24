"use client";

import { motion } from "motion/react";
import { FolderOpen, Plus, Sparkles, Upload } from "lucide-react";

interface EmptyStateHeroProps {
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
    desc: "Reads install.inf [Strings] mappings and Windows filename aliases with full XCursor symlinks.",
  },
  {
    title: "High-DPI Normalization",
    desc: "Synthesizes missing standard XCursor sizes (32, 48, 64px) with proportional hotspots.",
  },
];

export default function EmptyStateHero({
  onSelectFolder,
  onSelectFiles,
  onLoadDemo,
}: EmptyStateHeroProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="mx-auto max-w-3xl"
    >
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-[#0b1226] sm:text-5xl">
          Convert Windows cursors to{" "}
          <span className="bg-gradient-to-r from-[#1677ff] to-[#7c5cfc] bg-clip-text text-transparent">
            Linux XCursor
          </span>
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
          Drop a Windows cursor theme folder with{" "}
          <span className="font-mono text-[#0b1226]">.ani</span>,{" "}
          <span className="font-mono text-[#0b1226]">.cur</span>, and{" "}
          <span className="font-mono text-[#0b1226]">install.inf</span>. Inspect
          animations, normalize High-DPI sizes, and export a ready-to-install
          Linux theme ZIP entirely in your browser.
        </p>
      </div>

      <div className="rounded-3xl border-2 border-dashed border-slate-300 bg-white p-8 text-center shadow-sm transition hover:border-[#1677ff]/60 sm:p-12">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1677ff]/10 to-[#7c5cfc]/15 text-[#1677ff]">
          <Upload className="h-8 w-8" />
        </div>
        <h2 className="text-lg font-bold text-[#0b1226]">
          Drop your cursor folder or files
        </h2>
        <p className="mt-1.5 text-sm text-slate-500">
          100% client-side binary parsing and XCursor encoding — nothing is
          uploaded to a server.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onSelectFolder}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#1677ff] to-[#7c5cfc] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95"
          >
            <FolderOpen className="h-4 w-4" />
            Select Theme Folder
          </button>
          <button
            type="button"
            onClick={onSelectFiles}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-[#0b1226] transition hover:border-slate-300 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
            Choose Files
          </button>
          <button
            type="button"
            onClick={onLoadDemo}
            className="inline-flex items-center gap-2 rounded-xl border border-[#7c5cfc]/30 bg-[#7c5cfc]/5 px-5 py-2.5 text-sm font-semibold text-[#6039f2] transition hover:bg-[#7c5cfc]/10"
          >
            <Sparkles className="h-4 w-4" />
            Try Demo Theme
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {CAPABILITIES.map((feat) => (
          <div
            key={feat.title}
            className="rounded-2xl border border-slate-200/80 bg-white p-4"
          >
            <h3 className="text-xs font-bold text-[#0b1226]">{feat.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {feat.desc}
            </p>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
