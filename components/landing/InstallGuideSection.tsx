"use client";

import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";
import { cn } from "@/lib/utils";

export type InstallGuideTabId = "hyprland" | "gnome" | "kde" | "x11";

interface InstallGuideSectionProps {
  activeTab: InstallGuideTabId;
  onTabChange: (tab: InstallGuideTabId) => void;
  onCopySuccess?: (msg: string) => void;
}

const GUIDE_TABS: Array<{
  id: InstallGuideTabId;
  label: string;
  steps: string[];
  code: string;
  note: string;
}> = [
  {
    id: "hyprland",
    label: "Hyprland / Wayland",
    steps: [
      "Extract the ZIP archive and run install.sh to copy files into ~/.local/share/icons/ with symlinks intact.",
      "Apply immediately with hyprctl setcursor, then save XCURSOR_THEME and XCURSOR_SIZE in hyprland.conf.",
      "Match the theme in nwg-look so GTK apps follow the same cursor.",
    ],
    code: `unzip "MyTheme-Linux.zip" && cd "MyTheme-Linux"
bash ./install.sh

# Apply immediately in the current session
hyprctl setcursor "MyTheme" 32

# Persist in ~/.config/hypr/hyprland.conf
env = XCURSOR_THEME,MyTheme
env = XCURSOR_SIZE,32`,
    note: "Note: Hyprland prioritizes HYPRCURSOR_THEME over XCURSOR_THEME. If another theme stays active, unset HYPRCURSOR_THEME or match the cursor size across GTK/Qt.",
  },
  {
    id: "gnome",
    label: "GNOME / GTK",
    steps: [
      "Extract the ZIP archive and run bash ./install.sh to preserve POSIX symlinks.",
      "Set the active theme via gsettings, GNOME Tweaks, or nwg-look.",
      "Log out and back in if open apps keep the previous cursor cached.",
    ],
    code: `unzip "MyTheme-Linux.zip" && cd "MyTheme-Linux"
bash ./install.sh

# Activate via gsettings
gsettings set org.gnome.desktop.interface cursor-theme 'MyTheme'
gsettings set org.gnome.desktop.interface cursor-size 32

# Optional: allow Flatpak apps to read user icons
flatpak override --user --filesystem=xdg-data/icons:ro`,
    note: "Note: For X11/XWayland fallback apps, also set Inherits=MyTheme inside ~/.icons/default/index.theme.",
  },
  {
    id: "kde",
    label: "KDE Plasma",
    steps: [
      "Extract the ZIP archive and execute bash ./install.sh.",
      "Select the theme under System Settings → Colors & Themes → Cursors.",
      "Or apply from a terminal with plasma-apply-cursortheme.",
    ],
    code: `unzip "MyTheme-Linux.zip" && cd "MyTheme-Linux"
bash ./install.sh

# Apply in KDE Plasma
plasma-apply-cursortheme "MyTheme" --size 32`,
    note: "Note: Set the Inherits field in the Export tab (for example Breeze or Adwaita) so missing shapes fall back cleanly.",
  },
  {
    id: "x11",
    label: "X11 / General",
    steps: [
      "Extract the ZIP archive and run bash ./install.sh to install into ${XDG_DATA_HOME:-$HOME/.local/share}/icons/.",
      "Configure ~/.icons/default/index.theme and ~/.Xresources.",
      "Reload resources with xrdb -merge ~/.Xresources, then log out and back in.",
    ],
    code: `unzip "MyTheme-Linux.zip" && cd "MyTheme-Linux"
bash ./install.sh

# ~/.Xresources
Xcursor.theme: MyTheme
Xcursor.size: 32

xrdb -merge ~/.Xresources`,
    note: "Note: You can validate any exported archive on Linux with ./scripts/verify-xcursor-native.sh \"MyTheme-Linux.zip\".",
  },
];

export default function InstallGuideSection({
  activeTab,
  onTabChange,
  onCopySuccess,
}: InstallGuideSectionProps) {
  const [copied, setCopied] = useState(false);

  const current = GUIDE_TABS.find((t) => t.id === activeTab) ?? GUIDE_TABS[0];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = GUIDE_TABS.findIndex((t) => t.id === activeTab);
    if (e.key === "ArrowRight") {
      e.preventDefault();
      onTabChange(GUIDE_TABS[(idx + 1) % GUIDE_TABS.length].id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      onTabChange(GUIDE_TABS[(idx - 1 + GUIDE_TABS.length) % GUIDE_TABS.length].id);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(current.code);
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
        <h2 className="text-2xl font-bold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-3xl">
          Install Guide
        </h2>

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
            className="nb-scroll flex gap-2 overflow-x-auto pb-2 pr-2 sm:grid sm:grid-cols-4 sm:overflow-visible sm:pb-1 sm:pr-1"
          >
            {GUIDE_TABS.map((tab) => {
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
                    "whitespace-nowrap rounded-[7px] px-3 py-2 text-[13px] font-semibold transition-colors duration-100",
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
                {current.code.split("\n").map((line, idx) => (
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
