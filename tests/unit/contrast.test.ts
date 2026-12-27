import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const GLOBALS_CSS_PATH = path.resolve(process.cwd(), "app/globals.css");

function parseCssBlockVars(css: string, selectorRegex: RegExp): Record<string, string> {
  const match = css.match(selectorRegex);
  if (!match || !match[1]) {
    throw new Error(`Could not find CSS block matching ${selectorRegex}`);
  }
  const vars: Record<string, string> = {};
  for (const m of match[1].matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    vars[m[1]] = m[2].toLowerCase();
  }
  return vars;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) {
    throw new Error(`Expected 6-digit hex color, got "${hex}"`);
  }
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function blendHex(fgHex: string, bgHex: string, alpha: number): string {
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(bgHex);
  const channel = (i: number) => Math.round(alpha * fg[i] + (1 - alpha) * bg[i]);
  return (
    "#" +
    [channel(0), channel(1), channel(2)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
}

function relativeLuminance(hex: string): number {
  const linear = hexToRgb(hex).map((value) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe("WCAG AA contrast tokens (app/globals.css)", () => {
  const css = fs.readFileSync(GLOBALS_CSS_PATH, "utf8");
  const light = parseCssBlockVars(css, /:root\s*\{([\s\S]*?)\}/);
  const dark = parseCssBlockVars(css, /\.dark\s*\{([\s\S]*?)\}/);

  it("passes WCAG AA (>= 4.5:1) for all critical Light Mode tokens and status badges", () => {
    const pairs: Array<[string, string, string]> = [
      ["--accent / #ffffff", light["--accent"], "#ffffff"],
      ["--accent-hover / #ffffff", light["--accent-hover"], "#ffffff"],
      ["--accent-link / --bg-subtle", light["--accent-link"], light["--bg-subtle"]],
      ["--accent-link / --accent-soft (Auto badge)", light["--accent-link"], light["--accent-soft"]],
      ["--ink-primary / --bg-surface", light["--ink-primary"], light["--bg-surface"]],
      ["--ink-primary / --bg-subtle (Manual badge)", light["--ink-primary"], light["--bg-subtle"]],
      ["--ink-secondary / --bg-features", light["--ink-secondary"], light["--bg-features"]],
      ["--ink-secondary / --bg-subtle (Preflight labels)", light["--ink-secondary"], light["--bg-subtle"]],
      ["--ink-secondary / --bg-btn-secondary (Orig/Gen inactive)", light["--ink-secondary"], light["--bg-btn-secondary"]],
      ["--ink-muted / --bg-hero", light["--ink-muted"], light["--bg-hero"]],
      ["--ink-muted / --bg-features", light["--ink-muted"], light["--bg-features"]],
      ["--ink-muted / --bg-subtle (Size hint)", light["--ink-muted"], light["--bg-subtle"]],
      ["--accent-warn-ink / --accent-warn (Unmapped badge)", light["--accent-warn-ink"], light["--accent-warn"]],
      ["--accent-warn-ink / --bg-subtle (Large payload warn)", light["--accent-warn-ink"], light["--bg-subtle"]],
      ["--ink-primary / --bg-btn-secondary (Copy report button)", light["--ink-primary"], light["--bg-btn-secondary"]],
      ["--accent-danger / --accent-warn", light["--accent-danger"], light["--accent-warn"]],
      ["--accent-danger / --bg-surface", light["--accent-danger"], light["--bg-surface"]],
      ["--accent-danger / --bg-subtle (Preflight errors)", light["--accent-danger"], light["--bg-subtle"]],
      [
        "--accent-danger / #e11d48@15% on --bg-surface (Crosshair toggle)",
        light["--accent-danger"],
        blendHex("#e11d48", light["--bg-surface"], 0.15),
      ],
      ["Duplicate badge (#9f1239 / #ffe4e6)", "#9f1239", "#ffe4e6"],
      ["Suggested badge (#115e59 / #ccfbf1)", "#115e59", "#ccfbf1"],
      ["Primary badge (#166534 / #dcfce7)", "#166534", "#dcfce7"],
      ["Fallback badge (#3730a3 / #e0e7ff)", "#3730a3", "#e0e7ff"],
      ["Batch Action Bar (--ink-primary / --bg-subtle)", light["--ink-primary"], light["--bg-subtle"]],
      ["Batch Action Bar hint (--ink-secondary / --bg-subtle)", light["--ink-secondary"], light["--bg-subtle"]],
      ["Tools & Share header (--ink-primary / --bg-subtle)", light["--ink-primary"], light["--bg-subtle"]],
      ["Set as primary button (--ink-primary / --bg-btn-secondary)", light["--ink-primary"], light["--bg-btn-secondary"]],
      ["Set as primary hover (#111318 / --accent-note)", "#111318", light["--accent-note"]],
      ["Undo/Redo button (--ink-primary / --bg-btn-secondary)", light["--ink-primary"], light["--bg-btn-secondary"]],
      ["Undo/Redo hover (--ink-primary / --bg-subtle)", light["--ink-primary"], light["--bg-subtle"]],
      ["--accent-note ink / --accent-note", "#111318", light["--accent-note"]],
      ["--support-bg / #ffffff", light["--support-bg"], "#ffffff"],
      ["--btn-github / #ffffff", light["--btn-github"], "#ffffff"],
      ["--code-comment / --code-bg", light["--code-comment"], light["--code-bg"]],
      ["Edit hotspot active (#e11d48 / #ffffff)", "#e11d48", "#ffffff"],
      ["SlotBoard Empty badge (--ink-secondary / --bg-subtle)", light["--ink-secondary"], light["--bg-subtle"]],
      ["SlotBoard swap hint (--accent-warn-ink / --accent-warn)", light["--accent-warn-ink"], light["--accent-warn"]],
      ["DesktopSim Light HUD primary (#111318 / #f8fafc)", "#111318", "#f8fafc"],
      ["DesktopSim Light HUD secondary (#334155 / #f8fafc)", "#334155", "#f8fafc"],
      ["DesktopSim Light wallpaper secondary (#334155 / #eef2f7)", "#334155", "#eef2f7"],
      ["DesktopSim Light window secondary (#334155 / #ffffff)", "#334155", "#ffffff"],
      ["DesktopSim Light mirrored pill (#78350f / #fef3c7)", "#78350f", "#fef3c7"],
      ["DesktopSim Light forbidden pill (#9f1239 / #ffe4e6)", "#9f1239", "#ffe4e6"],
      ["Toast dismiss button (--ink-primary / --bg-surface)", light["--ink-primary"], light["--bg-surface"]],
      ["Preview Sheet Light title (#111318 / #f8fafc)", "#111318", "#f8fafc"],
      ["Preview Sheet Light label (#334155 / #ffffff)", "#334155", "#ffffff"],
      ["Preview Sheet Light thumb muted (#334155 / #f1f5f9)", "#334155", "#f1f5f9"],
      ["Preview Sheet Light fallback badge (#3730a3 / #e0e7ff)", "#3730a3", "#e0e7ff"],
      ["Preview Sheet Light suggested badge (#115e59 / #ccfbf1)", "#115e59", "#ccfbf1"],
      ["Preview Sheet Light missing badge (#9f1239 / #ffe4e6)", "#9f1239", "#ffe4e6"],
      ["SessionRestoreBanner text (--ink-primary / --accent-soft)", light["--ink-primary"], light["--accent-soft"]],
      ["SessionRestoreBanner theme (--accent-link / --accent-soft)", light["--accent-link"], light["--accent-soft"]],
      ["SessionRestoreBanner discard (--ink-primary / --bg-btn-secondary)", light["--ink-primary"], light["--bg-btn-secondary"]],
      ["PipPreview card filename (--ink-primary / --bg-surface)", light["--ink-primary"], light["--bg-surface"]],
      ["PipPreview meta label (--ink-secondary / --bg-surface)", light["--ink-secondary"], light["--bg-surface"]],
      ["PipPreview play/pause button (--accent / #ffffff)", light["--accent"], "#ffffff"],
      ["PipPreview play/pause hover (--accent-hover / #ffffff)", light["--accent-hover"], "#ffffff"],
      ["PipPreview scroll-back button (--ink-primary / --bg-btn-secondary)", light["--ink-primary"], light["--bg-btn-secondary"]],
      ["PipPreview scroll-back hover (--ink-primary / --bg-subtle)", light["--ink-primary"], light["--bg-subtle"]],
      ["PipPreview dismiss button (--ink-secondary / --bg-surface)", light["--ink-secondary"], light["--bg-surface"]],
      ["PipPreview dismiss hover (--ink-primary / --bg-subtle)", light["--ink-primary"], light["--bg-subtle"]],
      ["Compare RAW badge (#111318 / --accent-note)", "#111318", light["--accent-note"]],
      ["Effects contrast hint text (--accent-warn-ink / --accent-warn)", light["--accent-warn-ink"], light["--accent-warn"]],
      ["Effects contrast fix btn (--ink-primary / --bg-btn-secondary)", light["--ink-primary"], light["--bg-btn-secondary"]],
      ["Preflight Prefer .ani btn (--accent / #ffffff)", light["--accent"], "#ffffff"],
      ["Preflight Remove dup btn (--ink-primary / --bg-btn-secondary)", light["--ink-primary"], light["--bg-btn-secondary"]],
      ["InspectorSection header (--ink-primary / --bg-subtle)", light["--ink-primary"], light["--bg-subtle"]],
      ["DesktopSim active size btn (--accent / #ffffff)", light["--accent"], "#ffffff"],
      ["DesktopSim active mirror btn (#111318 / --accent-note)", "#111318", light["--accent-note"]],
    ];

    for (const [label, fg, bg] of pairs) {
      expect(fg, `Missing fg for ${label}`).toBeTruthy();
      expect(bg, `Missing bg for ${label}`).toBeTruthy();
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `Light ${label} (${fg} / ${bg}) = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("passes WCAG AA (>= 4.5:1) for all critical Dark Mode tokens and status badges", () => {
    const pairs: Array<[string, string, string]> = [
      ["--accent / #ffffff", dark["--accent"], "#ffffff"],
      ["--accent-hover / #ffffff", dark["--accent-hover"], "#ffffff"],
      ["--accent-link / --accent-soft (Auto badge)", dark["--accent-link"], dark["--accent-soft"]],
      ["--accent-link / --bg-subtle", dark["--accent-link"], dark["--bg-subtle"]],
      ["--ink-primary / --bg-surface", dark["--ink-primary"], dark["--bg-surface"]],
      ["--ink-primary / --bg-hero", dark["--ink-primary"], dark["--bg-hero"]],
      ["--ink-primary / --bg-subtle (Manual badge)", dark["--ink-primary"], dark["--bg-subtle"]],
      ["--ink-secondary / --bg-features", dark["--ink-secondary"], dark["--bg-features"]],
      ["--ink-secondary / --bg-subtle (Preflight labels)", dark["--ink-secondary"], dark["--bg-subtle"]],
      ["--ink-secondary / --bg-btn-secondary (Orig/Gen inactive)", dark["--ink-secondary"], dark["--bg-btn-secondary"]],
      ["--ink-muted / --bg-subtle", dark["--ink-muted"], dark["--bg-subtle"]],
      ["--ink-muted / --bg-hero", dark["--ink-muted"], dark["--bg-hero"]],
      ["--accent-warn-ink / --accent-warn (Unmapped badge)", dark["--accent-warn-ink"], dark["--accent-warn"]],
      ["--accent-warn-ink / --bg-subtle (Large payload warn)", dark["--accent-warn-ink"], dark["--bg-subtle"]],
      ["--ink-primary / --bg-btn-secondary (Copy report button)", dark["--ink-primary"], dark["--bg-btn-secondary"]],
      ["--accent-danger / --accent-warn", dark["--accent-danger"], dark["--accent-warn"]],
      ["--accent-danger / --bg-subtle (Preflight errors)", dark["--accent-danger"], dark["--bg-subtle"]],
      [
        "--accent-danger / #e11d48@15% on --bg-surface (Crosshair toggle)",
        dark["--accent-danger"],
        blendHex("#e11d48", dark["--bg-surface"], 0.15),
      ],
      ["Duplicate badge (#fda4af / #3f1d24)", "#fda4af", "#3f1d24"],
      ["Suggested badge (#5eead4 / #134e4a)", "#5eead4", "#134e4a"],
      ["Primary badge (#86efac / #14532d)", "#86efac", "#14532d"],
      ["Fallback badge (#c7d2fe / #312e81)", "#c7d2fe", "#312e81"],
      ["Batch Action Bar (--ink-primary / --bg-subtle)", dark["--ink-primary"], dark["--bg-subtle"]],
      ["Batch Action Bar hint (--ink-secondary / --bg-subtle)", dark["--ink-secondary"], dark["--bg-subtle"]],
      ["Tools & Share header (--ink-primary / --bg-subtle)", dark["--ink-primary"], dark["--bg-subtle"]],
      ["Set as primary button (--ink-primary / --bg-btn-secondary)", dark["--ink-primary"], dark["--bg-btn-secondary"]],
      ["Set as primary hover (#111318 / --accent-note)", "#111318", dark["--accent-note"]],
      ["Undo/Redo button (--ink-primary / --bg-btn-secondary)", dark["--ink-primary"], dark["--bg-btn-secondary"]],
      ["Undo/Redo hover (--ink-primary / --bg-subtle)", dark["--ink-primary"], dark["--bg-subtle"]],
      ["--accent-note ink / --accent-note", "#111318", dark["--accent-note"]],
      ["--support-bg / #ffffff", dark["--support-bg"], "#ffffff"],
      ["--btn-github / #ffffff", dark["--btn-github"], "#ffffff"],
      ["--code-comment / --code-bg", dark["--code-comment"], dark["--code-bg"]],
      ["SlotBoard Empty badge (--ink-secondary / --bg-subtle)", dark["--ink-secondary"], dark["--bg-subtle"]],
      ["SlotBoard swap hint (--accent-warn-ink / --accent-warn)", dark["--accent-warn-ink"], dark["--accent-warn"]],
      ["DesktopSim Dark HUD primary (#f3f5f8 / #1e2532)", "#f3f5f8", "#1e2532"],
      ["DesktopSim Dark HUD secondary (#cbd5e1 / #1e2532)", "#cbd5e1", "#1e2532"],
      ["DesktopSim Dark wallpaper secondary (#cbd5e1 / #161b24)", "#cbd5e1", "#161b24"],
      ["DesktopSim Dark window secondary (#cbd5e1 / #1f2633)", "#cbd5e1", "#1f2633"],
      ["DesktopSim Dark window header (#cbd5e1 / #273040)", "#cbd5e1", "#273040"],
      ["DesktopSim Dark mirrored pill (#fde68a / #451a03)", "#fde68a", "#451a03"],
      ["DesktopSim Dark forbidden pill (#fda4af / #3f1d24)", "#fda4af", "#3f1d24"],
      ["Toast dismiss button (--ink-primary / --bg-surface)", dark["--ink-primary"], dark["--bg-surface"]],
      ["Preview Sheet Dark title (#f3f5f8 / #161b24)", "#f3f5f8", "#161b24"],
      ["Preview Sheet Dark label (#cbd5e1 / #1f2633)", "#cbd5e1", "#1f2633"],
      ["Preview Sheet Dark thumb muted (#cbd5e1 / #273040)", "#cbd5e1", "#273040"],
      ["Preview Sheet Dark fallback badge (#c7d2fe / #312e81)", "#c7d2fe", "#312e81"],
      ["Preview Sheet Dark suggested badge (#5eead4 / #134e4a)", "#5eead4", "#134e4a"],
      ["Preview Sheet Dark missing badge (#fecdd3 / #4c0519)", "#fecdd3", "#4c0519"],
      ["SessionRestoreBanner text (--ink-primary / --accent-soft)", dark["--ink-primary"], dark["--accent-soft"]],
      ["SessionRestoreBanner theme (--accent-link / --accent-soft)", dark["--accent-link"], dark["--accent-soft"]],
      ["SessionRestoreBanner discard (--ink-primary / --bg-btn-secondary)", dark["--ink-primary"], dark["--bg-btn-secondary"]],
      ["PipPreview card filename (--ink-primary / --bg-surface)", dark["--ink-primary"], dark["--bg-surface"]],
      ["PipPreview meta label (--ink-secondary / --bg-surface)", dark["--ink-secondary"], dark["--bg-surface"]],
      ["PipPreview play/pause button (--accent / #ffffff)", dark["--accent"], "#ffffff"],
      ["PipPreview play/pause hover (--accent-hover / #ffffff)", dark["--accent-hover"], "#ffffff"],
      ["PipPreview scroll-back button (--ink-primary / --bg-btn-secondary)", dark["--ink-primary"], dark["--bg-btn-secondary"]],
      ["PipPreview scroll-back hover (--ink-primary / --bg-subtle)", dark["--ink-primary"], dark["--bg-subtle"]],
      ["PipPreview dismiss button (--ink-secondary / --bg-surface)", dark["--ink-secondary"], dark["--bg-surface"]],
      ["PipPreview dismiss hover (--ink-primary / --bg-subtle)", dark["--ink-primary"], dark["--bg-subtle"]],
      ["Compare RAW badge (#111318 / --accent-note)", "#111318", dark["--accent-note"]],
      ["Effects contrast hint text (--accent-warn-ink / --accent-warn)", dark["--accent-warn-ink"], dark["--accent-warn"]],
      ["Effects contrast fix btn (--ink-primary / --bg-btn-secondary)", dark["--ink-primary"], dark["--bg-btn-secondary"]],
      ["Preflight Prefer .ani btn (--accent / #ffffff)", dark["--accent"], "#ffffff"],
      ["Preflight Remove dup btn (--ink-primary / --bg-btn-secondary)", dark["--ink-primary"], dark["--bg-btn-secondary"]],
      ["InspectorSection header (--ink-primary / --bg-subtle)", dark["--ink-primary"], dark["--bg-subtle"]],
      ["DesktopSim active size btn (--accent / #ffffff)", dark["--accent"], "#ffffff"],
      ["DesktopSim active mirror btn (#111318 / --accent-note)", "#111318", dark["--accent-note"]],
    ];

    for (const [label, fg, bg] of pairs) {
      expect(fg, `Missing fg for ${label}`).toBeTruthy();
      expect(bg, `Missing bg for ${label}`).toBeTruthy();
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `Dark ${label} (${fg} / ${bg}) = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps updated WCAG AA primary & danger token values locked", () => {
    expect(dark["--accent"]).toBe("#2b59ff");
    expect(light["--accent-danger"]).toBe("#be123c");
    expect(dark["--accent-danger"]).toBe("#fda4af");
  });
});
