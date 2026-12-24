"use client";

import { Github, Plus, Sparkles, Trash2 } from "lucide-react";
import { REPO_URL } from "@/lib/site";
import ThemeToggle from "./ThemeToggle";

interface StudioHeaderProps {
  hasItems: boolean;
  onAddFiles: () => void;
  onClearAll: () => void;
  onLoadDemo: () => void;
}

const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#install", label: "Install" },
  { href: "#faq", label: "FAQ" },
] as const;

export default function StudioHeader({
  hasItems,
  onAddFiles,
  onClearAll,
  onLoadDemo,
}: StudioHeaderProps) {
  const handleBrandClick = () => {
    if (hasItems) {
      onClearAll();
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <header
      className="sticky top-0 z-40 border-b-2 bg-[var(--bg-surface)]"
      style={{ borderColor: "var(--border-color)" }}
    >
      <div
        className={
          hasItems
            ? "page-container flex h-[64px] items-center justify-between gap-1.5 sm:gap-2"
            : "page-container flex h-[64px] items-center justify-between gap-2 md:grid md:grid-cols-[1fr_auto_1fr]"
        }
      >
        {/* Left: Accent Brand Button */}
        <button
          type="button"
          onClick={handleBrandClick}
          className="neo-btn-sm inline-flex h-9 shrink-0 items-center justify-self-start bg-[var(--accent-note)] px-2.5 text-sm font-bold tracking-normal text-[#14171c] hover:bg-[var(--accent-note-hover)] sm:px-3.5"
          title={hasItems ? "Back to home" : "NekoCurX"}
        >
          NekoCurX
        </button>

        {/* Center: Plain Anchor Links (landing only, mathematically centered) */}
        {!hasItems && (
          <nav
            aria-label="Primary"
            className="hidden items-center justify-self-center gap-8 md:flex"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm font-semibold tracking-normal text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--ink-primary)] hover:underline hover:decoration-2 hover:underline-offset-4"
              >
                {link.label}
              </a>
            ))}
          </nav>
        )}

        {/* Right: Actions */}
        <div className="flex shrink-0 items-center justify-self-end gap-1.5 sm:gap-2">
          {hasItems && (
            <>
              <button
                type="button"
                onClick={onAddFiles}
                className="neo-btn-sm inline-flex h-9 items-center gap-1 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] sm:gap-1.5 sm:px-3"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Add Files</span>
                <span className="sm:hidden">Add</span>
              </button>
              <button
                type="button"
                onClick={onClearAll}
                className="neo-btn-sm inline-flex h-9 items-center gap-1 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[#ffe4e6] hover:text-[#be123c] dark:hover:bg-[#3f1d24] dark:hover:text-[#fda4af] sm:gap-1.5 sm:px-3"
                aria-label="Clear loaded cursors"
                title="Clear loaded cursors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            </>
          )}

          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="NekoCurX on GitHub"
            title="View source on GitHub"
            className="neo-btn-sm hidden h-9 w-9 items-center justify-center bg-[var(--github-bg)] text-white hover:bg-[var(--github-hover)] sm:inline-flex"
          >
            <Github className="h-4 w-4 text-white" />
          </a>

          <ThemeToggle />

          <button
            type="button"
            onClick={onLoadDemo}
            className="neo-btn-sm inline-flex h-9 items-center gap-1 whitespace-nowrap bg-[#2563eb] px-2.5 text-xs font-semibold text-white hover:bg-[#1d4ed8] sm:gap-1.5 sm:px-3.5"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Demo Theme</span>
            <span className="sm:hidden">Demo</span>
          </button>
        </div>
      </div>
    </header>
  );
}
