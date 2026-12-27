"use client";

import { ArrowUp, Github, Heart } from "lucide-react";
import { AUTHOR_URL, REPO_URL, TRAKTEER_URL } from "@/lib/site";
import type { InstallGuideTabId } from "./landing/InstallGuideSection";

interface SiteFooterProps {
  onLoadDemo: () => void;
  onSelectGuideTab: (tab: InstallGuideTabId) => void;
  onScrollToSection: (sectionId: string) => void;
}

export default function SiteFooter({
  onLoadDemo,
  onSelectGuideTab,
  onScrollToSection,
}: SiteFooterProps) {
  return (
    <footer
      className="border-t-2 bg-[var(--bg-footer)]"
      style={{ borderColor: "var(--border-color)" }}
    >
      <div className="page-container py-10 sm:py-12">
        <div className="grid grid-cols-1 items-start gap-8 sm:grid-cols-[minmax(0,1.45fr)_minmax(0,0.8fr)_minmax(0,0.85fr)] sm:gap-10">
          {/* Column 1: Brand & Actions */}
          <div className="space-y-3.5">
            <span className="inline-flex items-center rounded-[7px] border-2 border-[var(--border-color)] bg-[var(--accent-note)] px-3 py-1 text-sm font-bold tracking-normal text-[#111318] shadow-[2px_2px_0_var(--shadow-color)]">
              NekoCurX
            </span>
            <p className="max-w-sm text-[14px] leading-relaxed text-[var(--ink-secondary)]">
              Windows cursor pack converter for Linux XCursor themes.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="neo-btn-sm neo-btn-github inline-flex h-9 items-center gap-1.5 px-3 text-xs font-semibold"
              >
                <Github className="h-3.5 w-3.5 text-white" />
                GitHub
              </a>
              <a
                href={TRAKTEER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="neo-btn-sm inline-flex h-9 items-center gap-1.5 bg-[var(--support-bg)] px-3 text-xs font-semibold text-white hover:bg-[var(--support-hover)]"
              >
                <Heart className="h-3.5 w-3.5 fill-white text-white" />
                Support
              </a>
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                className="neo-btn-sm inline-flex h-9 items-center gap-1 bg-[var(--bg-btn-secondary)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                Top
              </button>
            </div>
          </div>

          {/* Column 2: SECTIONS */}
          <div className="flex flex-col items-start">
            <h2 className="font-mono text-xs font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-primary)]">
              Sections
            </h2>
            <ul className="mt-4 w-full space-y-2.5 text-left text-[14px] leading-snug text-[var(--ink-secondary)]">
              <li>
                <button
                  type="button"
                  onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                  className="block text-left font-medium transition-colors hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4"
                >
                  Converter
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onScrollToSection("features")}
                  className="block text-left font-medium transition-colors hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4"
                >
                  Features
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onScrollToSection("install")}
                  className="block text-left font-medium transition-colors hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4"
                >
                  Install Guide
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onScrollToSection("faq")}
                  className="block text-left font-medium transition-colors hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4"
                >
                  FAQ
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onLoadDemo}
                  className="block text-left font-medium transition-colors hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4"
                >
                  Demo Theme
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: GUIDES & INFO */}
          <div className="flex flex-col items-start">
            <h2 className="font-mono text-xs font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-primary)]">
              Guides &amp; Info
            </h2>
            <ul className="mt-4 w-full space-y-2.5 text-left text-[14px] leading-snug text-[var(--ink-secondary)]">
              <li>
                <button
                  type="button"
                  onClick={() => onSelectGuideTab("hyprland")}
                  className="block text-left font-medium transition-colors hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4"
                >
                  Hyprland / Wayland
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onSelectGuideTab("niri")}
                  className="block text-left font-medium transition-colors hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4"
                >
                  Niri / Wayland
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onSelectGuideTab("gnome")}
                  className="block text-left font-medium transition-colors hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4"
                >
                  GNOME / GTK
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onSelectGuideTab("kde")}
                  className="block text-left font-medium transition-colors hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4"
                >
                  KDE Plasma
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onSelectGuideTab("x11")}
                  className="block text-left font-medium transition-colors hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4"
                >
                  X11 / General
                </button>
              </li>
              <li>
                <a
                  href={`${REPO_URL}/issues`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-left font-medium transition-colors hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4"
                >
                  Report Issue
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div
        className="border-t-2 bg-[var(--bg-footer-bar)]"
        style={{ borderColor: "var(--border-color)" }}
      >
        <div className="page-container flex flex-wrap items-center justify-between gap-2 py-4 text-[13px] text-[var(--ink-secondary)]">
          <div className="flex items-center gap-2.5">
            <span>© 2026 NekoCurX</span>
            <span
              className="rounded border-[1.5px] bg-[var(--accent-note)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#111318] tabular-nums"
              style={{ borderColor: "var(--border-color)" }}
            >
              v1.3.0
            </span>
          </div>
          <div>
            Built by{" "}
            <a
              href={AUTHOR_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[var(--ink-primary)] underline decoration-2 underline-offset-2 hover:text-[var(--accent-link)]"
            >
              AikoAii
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
