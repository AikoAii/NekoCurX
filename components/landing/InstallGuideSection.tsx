"use client";

import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";
import {
  INSTALL_TARGETS,
  XCURSOR_FORMAT_NOTE,
  getInstallTarget,
  type InstallTargetId,
} from "@/lib/install-guides";
import { cn } from "@/lib/utils";

export type InstallGuideTabId = InstallTargetId;

interface InstallGuideSectionProps {
  activeTab: InstallGuideTabId;
  onTabChange: (tab: InstallGuideTabId) => void;
  onCopySuccess?: (msg: string) => void;
}

const EXAMPLE_THEME_NAME = "MyTheme";

export default function InstallGuideSection({
  activeTab,
  onTabChange,
  onCopySuccess,
}: InstallGuideSectionProps) {
  const [copied, setCopied] = useState(false);

  const current = getInstallTarget(activeTab);
  const currentCode = current.buildGuideCode(EXAMPLE_THEME_NAME);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = INSTALL_TARGETS.findIndex((t) => t.id === activeTab);
    if (e.key === "ArrowRight") {
      e.preventDefault();
      onTabChange(INSTALL_TARGETS[(idx + 1) % INSTALL_TARGETS.length].id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      onTabChange(
        INSTALL_TARGETS[
          (idx - 1 + INSTALL_TARGETS.length) % INSTALL_TARGETS.length
        ].id
      );
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopied(true);
      onCopySuccess?.(`${current.label} commands copied`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked
    }
  };

  return (
    <section
      id="install"
      className="scroll-mt-20 border-b-2 border-[var(--border-color)] bg-[var(--bg-install)]"
    >
      <div className="page-container py-12 sm:py-16">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between">
          <h2 className="text-2xl font-bold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-3xl">
            Install Guide
          </h2>
          <p className="text-[13px] font-medium text-[var(--ink-secondary)]">
            {XCURSOR_FORMAT_NOTE}
          </p>
        </div>

      <div className="neo-panel mt-6 overflow-hidden">
        {/* Tab Bar */}
        <div
          className="border-b-2 bg-[var(--bg-subtle)] p-2.5 sm:p-3"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div
            role="tablist"
            aria-label="Linux desktop install guides"
            onKeyDown={handleKeyDown}
            className="nb-scroll flex items-center gap-2 overflow-x-auto pb-2 pr-2 sm:flex-wrap sm:overflow-visible sm:pb-1 sm:pr-1"
          >
            {INSTALL_TARGETS.map((tab) => {
              const selected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  id={`guide-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`guide-panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => {
                    setCopied(false);
                    onTabChange(tab.id);
                  }}
                  className={cn(
                    "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-[7px] px-3 py-2 text-center text-[13px] font-semibold transition-colors duration-100 sm:flex-auto",
                    selected
                      ? "neo-btn-sm bg-[var(--accent-note)] text-[#111318] hover:bg-[var(--accent-note-hover)]"
                      : "border-2 border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/75 hover:text-[var(--ink-primary)]"
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Panel */}
        <div
          id={`guide-panel-${current.id}`}
          role="tabpanel"
          aria-labelledby={`guide-tab-${current.id}`}
          className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-12 lg:p-6"
        >
          <div className="flex flex-col justify-between gap-4 lg:col-span-5">
            <ol className="space-y-3.5">
              {current.steps.map((step, i) => (
                <li
                  key={step}
                  className="flex items-start gap-3 text-[14px] leading-[1.6] text-[var(--ink-secondary)]"
                >
                  <span
                    className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border-[1.5px] bg-[var(--accent-note)] font-mono text-[11px] font-semibold text-[#111318] tabular-nums"
                    style={{ borderColor: "var(--border-color)" }}
                  >
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            <p
              className="rounded-lg border-[1.5px] bg-[var(--accent-warn)] px-3.5 py-3 text-[14px] leading-[1.6] text-[#111318] dark:text-[#ffe08a]"
              style={{ borderColor: "var(--border-color)" }}
            >
              {current.note}
            </p>
          </div>

          <div className="lg:col-span-7">
            <div
              className="overflow-hidden rounded-lg border-2"
              style={{
                backgroundColor: "var(--code-bg)",
                borderColor: "var(--border-color)",
              }}
            >
              <div className="flex items-center justify-between border-b border-white/15 px-3.5 py-2.5">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#cbd5e1]">
                  <Terminal className="h-3.5 w-3.5 text-[#93c5fd]" />
                  bash
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="neo-btn-sm inline-flex items-center gap-1.5 !border-[#94a3b8] bg-[#2d333b] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#373e47]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#4ade80]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="nb-scroll overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-[#f1f5f9]">
                {currentCode.split("\n").map((line, idx) => (
                  <span
                    key={idx}
                    className={
                      line.trimStart().startsWith("#")
                        ? "block text-[#94a3b8]"
                        : "block"
                    }
                  >
                    {line || " "}
                  </span>
                ))}
              </pre>
            </div>
          </div>
        </div>
        </div>
      </div>
    </section>
  );
}
