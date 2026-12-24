"use client";

import Image from "next/image";
import { FolderOpen, Plus, Sparkles, Upload } from "lucide-react";
import logoImg from "@/public/logo.webp";
import { cn } from "@/lib/utils";

interface EmptyStateHeroProps {
  isDragging: boolean;
  onSelectFolder: () => void;
  onSelectFiles: () => void;
  onLoadDemo: () => void;
}

export default function EmptyStateHero({
  isDragging,
  onSelectFolder,
  onSelectFiles,
  onLoadDemo,
}: EmptyStateHeroProps) {
  return (
    <section className="page-container pb-12 pt-10 text-center sm:pb-16 sm:pt-14">
      <div className="mx-auto max-w-3xl">
        {/* Centered large logo (subtle light backing plate in dark mode so dark lettering stays crisp) */}
        <div className="mx-auto inline-flex items-center justify-center dark:rounded-[10px] dark:border-2 dark:border-[#4b5563] dark:bg-[#f3f4f6] dark:px-5 dark:py-2.5 dark:shadow-[3px_3px_0_#07080b]">
          <Image
            src={logoImg}
            alt="NekoCurX"
            width={280}
            height={96}
            priority
            className="h-16 w-auto object-contain sm:h-20"
          />
        </div>

        {/* Single <h1> */}
        <h1 className="mt-6 text-balance text-3xl font-extrabold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-5xl sm:leading-[1.12]">
          Windows to Linux cursor converter
        </h1>

        <p className="mx-auto mt-4 max-w-xl text-[15.5px] leading-relaxed text-[var(--ink-secondary)] sm:text-base">
          Convert Windows{" "}
          <code className="font-mono text-[0.92em] font-semibold text-[var(--ink-primary)]">
            .ani
          </code>
          ,{" "}
          <code className="font-mono text-[0.92em] font-semibold text-[var(--ink-primary)]">
            .cur
          </code>
          ,{" "}
          <code className="font-mono text-[0.92em] font-semibold text-[var(--ink-primary)]">
            .ico
          </code>
          , and{" "}
          <code className="font-mono text-[0.92em] font-semibold text-[var(--ink-primary)]">
            .zip
          </code>{" "}
          cursor packs into XCursor 1.0 themes for X11, Wayland, and Hyprland.
        </p>

        {/* Static Neo-Brutalist Dropzone */}
        <div
          className={cn(
            "neo-panel mt-8 px-5 py-8 transition-colors duration-150 sm:mt-10 sm:px-8 sm:py-10",
            isDragging && "!border-[#2563eb] !bg-[var(--accent-soft)]"
          )}
        >
          <div
            className={cn(
              "mx-auto flex h-12 w-12 items-center justify-center rounded-lg border-[1.5px]",
              isDragging
                ? "border-[#2563eb] bg-[#2563eb] text-white"
                : "border-[var(--border-color)] bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
            )}
          >
            <Upload className="h-5 w-5" />
          </div>

          <p className="mt-4 text-base font-bold tracking-normal text-[var(--ink-primary)] sm:text-lg">
            {isDragging
              ? "Release to load files"
              : "Drop a folder, .zip, or cursor files"}
          </p>

          <p className="mt-1.5 text-[14px] text-[var(--ink-secondary)]">
            Supports{" "}
            <span className="font-mono font-semibold text-[var(--ink-primary)]">
              .ani
            </span>
            ,{" "}
            <span className="font-mono font-semibold text-[var(--ink-primary)]">
              .cur
            </span>
            ,{" "}
            <span className="font-mono font-semibold text-[var(--ink-primary)]">
              .ico
            </span>
            ,{" "}
            <span className="font-mono font-semibold text-[var(--ink-primary)]">
              .inf
            </span>
            , and{" "}
            <span className="font-mono font-semibold text-[var(--ink-primary)]">
              .zip
            </span>{" "}
            archives.
          </p>

          <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={onSelectFolder}
              className="neo-btn inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap bg-[#2563eb] px-5 text-sm font-semibold text-white hover:bg-[#1d4ed8]"
            >
              <FolderOpen className="h-4 w-4" />
              Select Folder
            </button>

            <button
              type="button"
              onClick={onSelectFiles}
              className="neo-btn inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <Plus className="h-4 w-4" />
              Choose Files / ZIP
            </button>

            <button
              type="button"
              onClick={onLoadDemo}
              className="neo-btn inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap bg-[var(--accent-note)] px-5 text-sm font-semibold text-[#14171c] hover:bg-[var(--accent-note-hover)]"
            >
              <Sparkles className="h-4 w-4" />
              Try Demo
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
