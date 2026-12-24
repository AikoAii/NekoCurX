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
    <section
      id="converter"
      className="scroll-mt-20 bg-[var(--bg-hero)]"
    >
      <div className="page-container pb-10 pt-7 text-center sm:pb-12 sm:pt-10">
        <div className="mx-auto max-w-3xl">
          {/* Centered large logo */}
          <div className="mx-auto inline-flex items-center justify-center rounded-[12px] border-2 border-[var(--border-color)] bg-[#ffffff] px-5 py-2.5 shadow-[4px_4px_0_var(--shadow-color)] dark:border-[#525b6b] dark:bg-[#f3f5f8]">
            <Image
              src={logoImg}
              alt="NekoCurX"
              width={280}
              height={96}
              priority
              className="h-14 w-auto object-contain sm:h-20"
            />
          </div>

          {/* Single <h1> */}
          <h1 className="mt-5 text-balance text-3xl font-extrabold tracking-[-0.02em] text-[var(--ink-primary)] sm:mt-6 sm:text-5xl sm:leading-[1.12]">
            Windows to Linux cursor converter
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-[15.5px] leading-relaxed text-[var(--ink-secondary)] sm:text-base">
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
              "neo-panel mt-6 px-5 py-6 transition-colors duration-150 sm:mt-7 sm:px-8 sm:py-7",
              isDragging && "!border-[var(--accent)] !bg-[var(--accent-soft)]"
            )}
          >
            <div
              className={cn(
                "mx-auto flex h-12 w-12 items-center justify-center rounded-lg border-2",
                isDragging
                  ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                  : "border-[var(--border-color)] bg-[var(--accent-note)] text-[#111318]"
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

            <div className="mt-5 flex flex-col items-stretch justify-center gap-3 pb-1 pr-1 sm:flex-row sm:items-center sm:gap-3.5">
              <button
                type="button"
                onClick={onSelectFolder}
                className="neo-btn inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap bg-[var(--accent)] px-5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)]"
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
                className="neo-btn inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap bg-[var(--accent-note)] px-5 text-sm font-semibold text-[#111318] hover:bg-[var(--accent-note-hover)]"
              >
                <Sparkles className="h-4 w-4" />
                Try Demo
              </button>
            </div>

            <p className="mt-3 text-[12.5px] text-[var(--ink-muted)] sm:text-[13px]">
              Runs in your browser — files are never uploaded.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
