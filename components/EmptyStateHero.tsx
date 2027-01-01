"use client";

import Image from "next/image";
import { FolderOpen, Plus, Sparkles, Upload } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import logoImg from "@/public/nekocurx-logo.svg";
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
  const { t } = useI18n();
  return (
    <section
      id="converter"
      className="scroll-mt-20 bg-[var(--bg-hero)]"
    >
      <div className="page-container pb-9 pt-5 text-center sm:pb-11 sm:pt-7">
        <div className="mx-auto max-w-3xl">
          {/* Centered large sticker logo */}
          <div className="mx-auto flex justify-center">
            <Image
              src={logoImg}
              alt="NekoCurX"
              width={380}
              height={154}
              priority
              className="h-auto w-[260px] object-contain drop-shadow-[0_0_1px_#111318] drop-shadow-[4px_4px_0_#111318] dark:drop-shadow-[0_0_1px_#05070b] dark:drop-shadow-[4px_4px_0_#000000] sm:w-[320px] lg:w-[380px]"
            />
          </div>

          {/* Single <h1> */}
          <h1 className="mt-3.5 text-balance text-2xl font-extrabold tracking-[-0.02em] text-[var(--ink-primary)] sm:mt-4 sm:text-3xl lg:text-[2rem] lg:leading-[1.15]">
            {t("hero.title")}
          </h1>

          <p className="mx-auto mt-2.5 max-w-xl text-[15px] leading-relaxed text-[var(--ink-secondary)] sm:text-base">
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
            cursor packs into XCursor 1.0 themes for X11, Wayland, Hyprland, and Niri.
          </p>

          {/* Static Neo-Brutalist Dropzone */}
          <div
            className={cn(
              "neo-panel mt-5 px-5 py-5 transition-colors duration-150 sm:mt-6 sm:px-8 sm:py-6",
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
              {isDragging ? t("hero.release") : t("hero.dropPrompt")}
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
                {t("hero.selectFolder")}
              </button>

              <button
                type="button"
                onClick={onSelectFiles}
                className="neo-btn inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <Plus className="h-4 w-4" />
                {t("hero.selectFiles")}
              </button>

              <button
                type="button"
                onClick={onLoadDemo}
                className="neo-btn inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap bg-[var(--accent-note)] px-5 text-sm font-semibold text-[#111318] hover:bg-[var(--accent-note-hover)]"
              >
                <Sparkles className="h-4 w-4" />
                {t("hero.tryDemo")}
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
