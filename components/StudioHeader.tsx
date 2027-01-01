"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Github, Keyboard, Plus, Sparkles, Trash2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { REPO_URL } from "@/lib/site";
import { cn } from "@/lib/utils";
import ThemeToggle from "./ThemeToggle";

interface StudioHeaderProps {
  hasItems: boolean;
  onAddFiles: () => void;
  onClearAll: () => void;
  onLoadDemo: () => void;
  onOpenShortcuts?: () => void;
}

const NAV_LINKS = [
  { id: "converter", href: "#converter", labelKey: "nav.converter" },
  { id: "features", href: "#features", labelKey: "nav.features" },
  { id: "install", href: "#install", labelKey: "nav.install" },
  { id: "faq", href: "#faq", labelKey: "nav.faq" },
] as const;

export default function StudioHeader({
  hasItems,
  onAddFiles,
  onClearAll,
  onLoadDemo,
  onOpenShortcuts,
}: StudioHeaderProps) {
  const { locale, toggleLocale, t } = useI18n();
  const [activeId, setActiveId] = useState<string>("converter");

  useEffect(() => {
    if (hasItems || typeof IntersectionObserver === "undefined") return;

    const sectionIds = NAV_LINKS.map((l) => l.id);
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const ratios = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          ratios.set(entry.target.id, entry.intersectionRatio);
        }
        let bestId = "converter";
        let bestRatio = -1;
        for (const id of sectionIds) {
          const r = ratios.get(id) ?? 0;
          if (r > bestRatio) {
            bestRatio = r;
            bestId = id;
          }
        }
        if (bestRatio > 0) {
          setActiveId(bestId);
        }
      },
      {
        rootMargin: "-80px 0px -35% 0px",
        threshold: [0, 0.15, 0.35, 0.6, 0.9],
      }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [hasItems]);

  const handleBrandClick = () => {
    if (hasItems) {
      onClearAll();
    } else {
      setActiveId("converter");
      const hero = document.getElementById("converter");
      if (hero) {
        hero.scrollIntoView({ behavior: "smooth" });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  };

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    id: string
  ) => {
    e.preventDefault();
    setActiveId(id);
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <header
      className="sticky top-0 z-40 border-b-2 bg-[var(--bg-header)]"
      style={{ borderColor: "var(--border-color)" }}
    >
      <div
        className={
          hasItems
            ? "page-container flex h-[68px] items-center justify-between gap-1.5 sm:gap-2"
            : "page-container flex h-[68px] items-center justify-between gap-2 md:grid md:grid-cols-[1fr_auto_1fr]"
        }
      >
        {/* Left: Accent Brand Button (+ Converter return link in workspace mode) */}
        <div className="flex shrink-0 items-center justify-self-start gap-2.5 pr-1">
          <button
            type="button"
            onClick={handleBrandClick}
            className="neo-btn-sm inline-flex h-9 shrink-0 items-center bg-[var(--accent-note)] px-2.5 text-sm font-bold tracking-normal text-[#111318] hover:bg-[var(--accent-note-hover)] sm:px-3.5"
            title={hasItems ? "Back to Converter" : "NekoCurX"}
          >
            NekoCurX
          </button>

          {hasItems && (
            <button
              type="button"
              onClick={onClearAll}
              className="hidden items-center gap-1 whitespace-nowrap px-1 py-1 text-sm font-semibold text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)] hover:underline hover:decoration-2 hover:underline-offset-4 md:inline-flex"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Converter
            </button>
          )}
        </div>

        {/* Center: Plain Anchor Links (landing only, mathematically centered) */}
        {!hasItems && (
          <nav
            aria-label="Primary"
            className="hidden items-center justify-self-center gap-7 md:flex"
          >
            {NAV_LINKS.map((link) => {
              const isActive = activeId === link.id;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={(e) => handleNavClick(e, link.id)}
                  aria-current={isActive ? "location" : undefined}
                  className={cn(
                    "whitespace-nowrap text-sm font-semibold tracking-normal transition-colors duration-120 hover:text-[var(--ink-primary)] hover:underline hover:decoration-2 hover:underline-offset-4",
                    isActive
                      ? "text-[var(--ink-primary)] underline decoration-[var(--accent)] decoration-2 underline-offset-4"
                      : "text-[var(--ink-secondary)]"
                  )}
                >
                  {t(link.labelKey)}
                </a>
              );
            })}
          </nav>
        )}

        {/* Right: Actions */}
        <div className="flex shrink-0 items-center justify-self-end gap-2 pr-1">
          {hasItems && (
            <>
              <button
                type="button"
                onClick={onAddFiles}
                className="neo-btn-sm inline-flex h-9 items-center gap-1 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] sm:gap-1.5 sm:px-3"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("header.addFiles")}</span>
                <span className="sm:hidden">{t("header.add")}</span>
              </button>
              <button
                type="button"
                onClick={onClearAll}
                className="neo-btn-sm inline-flex h-9 items-center gap-1 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[#ffe4e6] hover:text-[#be123c] dark:hover:bg-[#3f1d24] dark:hover:text-[#fda4af] sm:gap-1.5 sm:px-3"
                aria-label={t("header.clear")}
                title={t("header.clear")}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("header.clear")}</span>
              </button>
            </>
          )}

          {hasItems && onOpenShortcuts && (
            <button
              type="button"
              data-testid="open-shortcuts-btn"
              onClick={onOpenShortcuts}
              aria-label={t("header.shortcuts")}
              title={`${t("header.shortcuts")} (?)`}
              className="neo-btn-sm hidden h-9 w-9 items-center justify-center bg-[var(--bg-btn-secondary)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] sm:inline-flex"
            >
              <Keyboard className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            data-testid="lang-toggle-btn"
            onClick={toggleLocale}
            aria-label={t("header.language")}
            title={t("header.language")}
            className="neo-btn-sm inline-flex h-9 min-w-[38px] items-center justify-center bg-[var(--bg-btn-secondary)] px-2 font-mono text-[11px] font-bold uppercase text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            {locale === "en" ? "EN" : "ID"}
          </button>

          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="NekoCurX on GitHub"
            title="View source on GitHub"
            className="neo-btn-sm neo-btn-github hidden h-9 w-9 items-center justify-center sm:inline-flex"
          >
            <Github className="h-4 w-4 text-white" />
          </a>

          <ThemeToggle />

          <button
            type="button"
            onClick={onLoadDemo}
            className="neo-btn-sm inline-flex h-9 items-center gap-1 whitespace-nowrap bg-[var(--accent)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] sm:gap-1.5 sm:px-3.5"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("header.demoTheme")}</span>
            <span className="sm:hidden">{t("header.demo")}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
