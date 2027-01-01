"use client";

import { useEffect, useState } from "react";
import { ArrowUp, Github, Heart } from "lucide-react";
import { AUTHOR_URL, REPO_URL, TRAKTEER_URL } from "@/lib/site";
import type { InstallGuideTabId } from "./landing/InstallGuideSection";

interface SiteFooterProps {
  onLoadDemo?: () => void;
  onSelectGuideTab?: (tab: InstallGuideTabId) => void;
  onScrollToSection: (sectionId: string) => void;
}

export default function SiteFooter({ onScrollToSection }: SiteFooterProps) {
  // Set dynamically after mount so static export never hardcodes a year or triggers hydration mismatch
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  return (
    <footer
      className="border-t-2 bg-[var(--bg-footer)]"
      style={{ borderColor: "var(--border-color)" }}
    >
      <div className="page-container py-9 sm:py-11">
        <div className="grid grid-cols-1 items-start gap-8 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,0.75fr)_minmax(0,0.75fr)] sm:gap-10">
          {/* Brand */}
          <div className="space-y-3">
            <span className="inline-flex items-center rounded-[7px] border-2 border-[var(--border-color)] bg-[var(--accent-note)] px-3 py-1 text-sm font-bold tracking-normal text-[#111318] shadow-[2px_2px_0_var(--shadow-color)]">
              NekoCurX
            </span>
            <p className="max-w-sm text-[14px] leading-relaxed text-[var(--ink-secondary)]">
              Convert Windows cursor packs into Linux XCursor themes, right in
              your browser.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 pb-0.5 pr-0.5">
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="footer-github-btn"
                className="neo-btn-sm neo-btn-github inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold"
              >
                <Github className="h-3.5 w-3.5" aria-hidden="true" />
                <span>GitHub</span>
              </a>
              <a
                href={TRAKTEER_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="footer-support-btn"
                className="neo-btn-sm inline-flex h-8 items-center gap-1.5 bg-[var(--support-bg)] px-3 text-xs font-semibold text-white hover:bg-[var(--support-hover)]"
              >
                <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Support</span>
              </a>
              <button
                type="button"
                data-testid="footer-top-btn"
                aria-label="Back to top"
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                className="neo-btn-sm inline-flex h-8 items-center gap-1.5 bg-[var(--bg-btn-secondary)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Top</span>
              </button>
            </div>
          </div>

          {/* Explore */}
          <div className="flex flex-col items-start">
            <h2 className="font-mono text-xs font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-primary)]">
              Explore
            </h2>
            <ul className="mt-3.5 space-y-2 text-left text-[14px] leading-snug text-[var(--ink-secondary)]">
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
            </ul>
          </div>

          {/* Project */}
          <div className="flex flex-col items-start">
            <h2 className="font-mono text-xs font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-primary)]">
              Project
            </h2>
            <ul className="mt-3.5 space-y-2 text-left text-[14px] leading-snug text-[var(--ink-secondary)]">
              <li>
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-left font-medium transition-colors hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4"
                >
                  GitHub
                </a>
              </li>
              <li>
                <a
                  href={TRAKTEER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-left font-medium transition-colors hover:text-[var(--ink-primary)] hover:underline hover:underline-offset-4"
                >
                  Support
                </a>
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
        <div className="page-container flex flex-wrap items-center justify-between gap-2 py-3.5 text-[13px] text-[var(--ink-secondary)]">
          <div className="flex items-center gap-2">
            <span data-testid="footer-copyright">
              © {year ? `${year} ` : ""}NekoCurX · v1.3.0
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
