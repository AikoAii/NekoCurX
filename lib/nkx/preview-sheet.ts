import {
  resolveEffectiveCursorAnimation,
} from "./effective-pipeline";
import { resolvePrimaryItemsByRole } from "./role-matcher";
import { getRoleLabel } from "./role-labels";
import { safeFolderName, stripIniLineBreaks } from "./shell-utils";
import { CORE_SLOT_ROLES } from "./slot-board";
import { mapRoleForHandedness } from "./transforms";
import type { CursorFrame, LoadedCursorItem, ThemeBuildOptions } from "./types";

export type PreviewSheetSurface = "light" | "dark";

export interface PreviewSheetPalette {
  surface: PreviewSheetSurface;
  canvasBg: string;
  cardBg: string;
  thumbBg: string;
  thumbChecker: string;
  border: string;
  shadow: string;
  inkPrimary: string;
  inkSecondary: string;
  accentBg: string;
  accentInk: string;
  fallbackBg: string;
  fallbackInk: string;
  suggestedBg: string;
  suggestedInk: string;
  missingBg: string;
  missingInk: string;
}

export const PREVIEW_SHEET_PALETTES: Record<
  PreviewSheetSurface,
  PreviewSheetPalette
> = {
  light: {
    surface: "light",
    canvasBg: "#f8fafc",
    cardBg: "#ffffff",
    thumbBg: "#f1f5f9",
    thumbChecker: "#e2e8f0",
    border: "#111318",
    shadow: "#111318",
    inkPrimary: "#111318",
    inkSecondary: "#334155",
    accentBg: "#ffe46b",
    accentInk: "#111318",
    fallbackBg: "#e0e7ff",
    fallbackInk: "#3730a3",
    suggestedBg: "#ccfbf1",
    suggestedInk: "#115e59",
    missingBg: "#ffe4e6",
    missingInk: "#9f1239",
  },
  dark: {
    surface: "dark",
    canvasBg: "#161b24",
    cardBg: "#1f2633",
    thumbBg: "#273040",
    thumbChecker: "#334155",
    border: "#0b0e14",
    shadow: "#0b0e14",
    inkPrimary: "#f3f5f8",
    inkSecondary: "#cbd5e1",
    accentBg: "#ffe46b",
    accentInk: "#111318",
    fallbackBg: "#312e81",
    fallbackInk: "#c7d2fe",
    suggestedBg: "#134e4a",
    suggestedInk: "#5eead4",
    missingBg: "#4c0519",
    missingInk: "#fecdd3",
  },
};

export type PreviewSheetBadge = "Fallback" | "Suggested" | "Missing" | null;

export interface PreviewSheetCell {
  role: string;
  exportedRole: string;
  swapHint: string | null;
  label: string;
  badge: PreviewSheetBadge;
  frame: CursorFrame | null;
  nominalSize: number;
  isAnimated: boolean;
  frameCount: number;
}

export interface PreviewSheetLayout {
  width: number;
  height: number;
  padding: number;
  headerHeight: number;
  footerHeight: number;
  cols: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  gap: number;
  cells: Array<
    PreviewSheetCell & {
      x: number;
      y: number;
      width: number;
      height: number;
    }
  >;
}

export interface PreviewSheetData {
  fileName: string;
  themeName: string;
  author: string;
  sizesSummary: string;
  leftHanded: boolean;
  surface: PreviewSheetSurface;
  palette: PreviewSheetPalette;
  mappedCount: number;
  fallbackCount: number;
  missingCount: number;
  layout: PreviewSheetLayout;
}

function getPreviewBadge(item: LoadedCursorItem | null): PreviewSheetBadge {
  if (!item) return "Missing";
  if (item.matchSource === "fallback" || item.isGeneratedFallback) {
    return "Fallback";
  }
  if (item.matchSource === "suggested") {
    return "Suggested";
  }
  return null;
}

function pickPreviewSizeIndex(
  sizes: ReadonlyArray<{ nominalSize: number; frames: ReadonlyArray<CursorFrame> }>
): number {
  if (sizes.length === 0) return -1;
  const preferred = [48, 32, 64, 24, 96];
  for (const target of preferred) {
    const idx = sizes.findIndex((s) => s.nominalSize === target && s.frames.length > 0);
    if (idx >= 0) return idx;
  }
  return sizes.findIndex((s) => s.frames.length > 0);
}

/**
 * Pure metadata + geometry builder for the 15-role Preview Sheet PNG.
 * Exported separately from Canvas 2D rendering so unit tests run in Node.
 */
export function buildPreviewSheetData(
  items: LoadedCursorItem[],
  options: ThemeBuildOptions,
  surface: PreviewSheetSurface = "light"
): PreviewSheetData {
  const safeName = safeFolderName(options.themeName);
  const themeName = stripIniLineBreaks(options.themeName) || "ConvertedTheme";
  const author = stripIniLineBreaks(options.author || "");
  const leftHanded = Boolean(options.mirrorLeftHanded);
  const activeSizes =
    options.linuxFriendly && options.targetSizes && options.targetSizes.length > 0
      ? [...options.targetSizes].sort((a, b) => a - b)
      : null;
  const sizesSummary = activeSizes
    ? activeSizes.map((s) => `${s}px`).join(" · ")
    : options.linuxFriendly
    ? "24 · 32 · 48 · 64px"
    : "Source sizes";

  const validItems = items.filter(
    (item) =>
      item.status === "parsed" &&
      Boolean(item.animation) &&
      !item.isExtra &&
      item.assignedRole !== "extras"
  );
  const resolution = resolvePrimaryItemsByRole(validItems, options.primaryByRole);
  const byId = new Map<string, LoadedCursorItem>();
  for (const item of validItems) {
    byId.set(item.id, item);
  }

  let mappedCount = 0;
  let fallbackCount = 0;
  let missingCount = 0;

  const rawCells: PreviewSheetCell[] = CORE_SLOT_ROLES.map((role) => {
    const exportedRole = mapRoleForHandedness(role, leftHanded);
    const sourceRole = mapRoleForHandedness(role, leftHanded);
    const primaryId = resolution.primaryItemIdByRole.get(sourceRole);
    const item = primaryId ? byId.get(primaryId) ?? null : null;
    const badge = getPreviewBadge(item);

    if (!item) {
      missingCount += 1;
    } else {
      mappedCount += 1;
      if (badge === "Fallback") fallbackCount += 1;
    }

    let frame: CursorFrame | null = null;
    let nominalSize = 32;
    let frameCount = 0;

    if (item) {
      const effective = resolveEffectiveCursorAnimation(item, options);
      if (effective && effective.animation.sizes.length > 0) {
        const szIdx = pickPreviewSizeIndex(effective.animation.sizes);
        if (szIdx >= 0) {
          const cs = effective.animation.sizes[szIdx];
          frame = cs.frames[0] ?? null;
          nominalSize = cs.nominalSize;
          frameCount = cs.frames.length;
        }
      }
    }

    return {
      role,
      exportedRole,
      swapHint: exportedRole !== role ? `⇄ ${exportedRole}` : null,
      label: getRoleLabel(role),
      badge,
      frame,
      nominalSize,
      isAnimated: frameCount > 1,
      frameCount,
    };
  });

  const cols = 5;
  const rows = Math.ceil(CORE_SLOT_ROLES.length / cols); // 3 rows x 5 cols = 15 roles
  const padding = 36;
  const gap = 18;
  const cellWidth = 224;
  const cellHeight = 190;
  const headerHeight = 104;
  const footerHeight = 52;
  const width = padding * 2 + cols * cellWidth + (cols - 1) * gap;
  const height =
    padding * 2 + headerHeight + rows * cellHeight + (rows - 1) * gap + footerHeight;

  const cells = rawCells.map((cell, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    return {
      ...cell,
      x: padding + col * (cellWidth + gap),
      y: padding + headerHeight + row * (cellHeight + gap),
      width: cellWidth,
      height: cellHeight,
    };
  });

  return {
    fileName: `${safeName}-preview.png`,
    themeName,
    author,
    sizesSummary,
    leftHanded,
    surface,
    palette: PREVIEW_SHEET_PALETTES[surface],
    mappedCount,
    fallbackCount,
    missingCount,
    layout: {
      width,
      height,
      padding,
      headerHeight,
      footerHeight,
      cols,
      rows,
      cellWidth,
      cellHeight,
      gap,
      cells,
    },
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  rightX: number,
  topY: number,
  bg: string,
  ink: string,
  border: string
) {
  ctx.font = '700 10.5px "JetBrains Mono", ui-monospace, monospace';
  const tw = ctx.measureText(text).width;
  const bw = Math.ceil(tw + 14);
  const bh = 20;
  const bx = rightX - bw;
  drawRoundedRect(ctx, bx, topY, bw, bh, 5);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(text, bx + bw / 2, topY + bh / 2 + 0.5);
  ctx.textAlign = "left";
}

function drawCursorFrame(
  ctx: CanvasRenderingContext2D,
  frame: CursorFrame,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
) {
  const offscreen = document.createElement("canvas");
  offscreen.width = frame.width;
  offscreen.height = frame.height;
  const octx = offscreen.getContext("2d");
  if (!octx) return;
  const copy = new Uint8ClampedArray(frame.rgbaPixels.length);
  copy.set(frame.rgbaPixels);
  const imgData = new ImageData(copy, frame.width, frame.height);
  octx.putImageData(imgData, 0, 0);

  const maxDraw = Math.min(boxW, boxH) - 18;
  const scale = Math.max(
    1,
    Math.min(
      maxDraw / Math.max(1, frame.width),
      maxDraw / Math.max(1, frame.height),
      2.5
    )
  );
  const drawW = Math.round(frame.width * scale);
  const drawH = Math.round(frame.height * scale);
  const dx = Math.round(boxX + (boxW - drawW) / 2);
  const dy = Math.round(boxY + (boxH - drawH) / 2);

  ctx.imageSmoothingEnabled = frame.width <= 32 && frame.height <= 32 ? false : true;
  ctx.drawImage(offscreen, dx, dy, drawW, drawH);
}

/**
 * Renders the 15-role flat Soft Neo-Brutalist Preview Sheet onto an HTML Canvas
 * and returns a PNG Blob. Requires a browser DOM context.
 */
export async function renderPreviewSheetPng(
  items: LoadedCursorItem[],
  options: ThemeBuildOptions,
  surface: PreviewSheetSurface = "light"
): Promise<{ blob: Blob; fileName: string; data: PreviewSheetData }> {
  const data = buildPreviewSheetData(items, options, surface);
  const { layout, palette } = data;

  const canvas = document.createElement("canvas");
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable in this browser.");
  }

  // Flat solid background (zero gradients)
  ctx.fillStyle = palette.canvasBg;
  ctx.fillRect(0, 0, layout.width, layout.height);

  // Header panel
  const headerX = layout.padding;
  const headerY = layout.padding;
  const headerW = layout.width - layout.padding * 2;
  const headerH = layout.headerHeight - 20;

  // Hard flat shadow
  drawRoundedRect(ctx, headerX + 4, headerY + 4, headerW, headerH, 12);
  ctx.fillStyle = palette.shadow;
  ctx.fill();

  drawRoundedRect(ctx, headerX, headerY, headerW, headerH, 12);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = palette.border;
  ctx.stroke();

  // Title + meta
  ctx.textBaseline = "top";
  ctx.fillStyle = palette.inkPrimary;
  ctx.font = '800 28px "Inter", system-ui, -apple-system, sans-serif';
  const titleText = truncateText(ctx, data.themeName, headerW - 340);
  ctx.fillText(titleText, headerX + 24, headerY + 18);

  const metaParts: string[] = [];
  if (data.author) metaParts.push(`by ${data.author}`);
  metaParts.push(`Sizes: ${data.sizesSummary}`);
  metaParts.push(`${data.mappedCount}/${CORE_SLOT_ROLES.length} core roles`);
  if (data.fallbackCount > 0) {
    metaParts.push(`${data.fallbackCount} fallback`);
  }
  ctx.fillStyle = palette.inkSecondary;
  ctx.font = '600 13.5px "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    truncateText(ctx, metaParts.join("  ·  "), headerW - 340),
    headerX + 24,
    headerY + 54
  );

  // Right-side header chips
  let rightCursorX = headerX + headerW - 20;
  if (data.leftHanded) {
    const label = "LEFT-HANDED";
    ctx.font = '700 11.5px "JetBrains Mono", ui-monospace, monospace';
    const w = Math.ceil(ctx.measureText(label).width + 20);
    drawRoundedRect(ctx, rightCursorX - w, headerY + 26, w, 30, 7);
    ctx.fillStyle = palette.accentBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.border;
    ctx.stroke();
    ctx.fillStyle = palette.accentInk;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, rightCursorX - w / 2, headerY + 41.5);
    ctx.textAlign = "left";
    rightCursorX -= w + 10;
  }

  const surfaceChip = surface === "dark" ? "DARK PREVIEW" : "LIGHT PREVIEW";
  ctx.font = '700 11.5px "JetBrains Mono", ui-monospace, monospace';
  const sw = Math.ceil(ctx.measureText(surfaceChip).width + 20);
  drawRoundedRect(ctx, rightCursorX - sw, headerY + 26, sw, 30, 7);
  ctx.fillStyle = palette.thumbBg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.border;
  ctx.stroke();
  ctx.fillStyle = palette.inkPrimary;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(surfaceChip, rightCursorX - sw / 2, headerY + 41.5);
  ctx.textAlign = "left";

  // 15 Role Cards
  for (const cell of layout.cells) {
    // Hard shadow
    drawRoundedRect(ctx, cell.x + 3, cell.y + 3, cell.width, cell.height, 10);
    ctx.fillStyle = palette.shadow;
    ctx.fill();

    // Card surface
    drawRoundedRect(ctx, cell.x, cell.y, cell.width, cell.height, 10);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    // Preview well
    const wellX = cell.x + 12;
    const wellY = cell.y + 12;
    const wellW = cell.width - 24;
    const wellH = 104;
    drawRoundedRect(ctx, wellX, wellY, wellW, wellH, 7);
    ctx.fillStyle = palette.thumbBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    // Subtle flat checkerboard clipped inside thumbnail well
    ctx.save();
    drawRoundedRect(ctx, wellX + 1, wellY + 1, wellW - 2, wellH - 2, 6);
    ctx.clip();
    const checkSize = 12;
    ctx.fillStyle = palette.thumbChecker;
    for (let cy = wellY; cy < wellY + wellH; cy += checkSize) {
      for (let cx = wellX; cx < wellX + wellW; cx += checkSize) {
        if (
          ((Math.floor((cx - wellX) / checkSize) +
            Math.floor((cy - wellY) / checkSize)) &
            1) ===
          0
        ) {
          ctx.fillRect(cx, cy, checkSize, checkSize);
        }
      }
    }
    ctx.restore();

    if (cell.frame) {
      drawCursorFrame(ctx, cell.frame, wellX, wellY, wellW, wellH);
    } else {
      ctx.fillStyle = palette.inkSecondary;
      ctx.font = '700 12px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("NO CURSOR", wellX + wellW / 2, wellY + wellH / 2);
      ctx.textAlign = "left";
    }

    // Status badge in top-right corner of well
    if (cell.badge === "Fallback") {
      drawBadge(
        ctx,
        "FALLBACK",
        wellX + wellW - 6,
        wellY + 6,
        palette.fallbackBg,
        palette.fallbackInk,
        palette.fallbackInk
      );
    } else if (cell.badge === "Suggested") {
      drawBadge(
        ctx,
        "SUGGESTED",
        wellX + wellW - 6,
        wellY + 6,
        palette.suggestedBg,
        palette.suggestedInk,
        palette.suggestedInk
      );
    } else if (cell.badge === "Missing") {
      drawBadge(
        ctx,
        "MISSING",
        wellX + wellW - 6,
        wellY + 6,
        palette.missingBg,
        palette.missingInk,
        palette.missingInk
      );
    }

    // Animated frame-count tag in bottom-right of well
    if (cell.isAnimated) {
      ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
      const tag = `${cell.frameCount}f`;
      const tw = Math.ceil(ctx.measureText(tag).width + 10);
      drawRoundedRect(ctx, wellX + wellW - tw - 6, wellY + wellH - 22, tw, 16, 4);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = palette.border;
      ctx.stroke();
      ctx.fillStyle = palette.inkPrimary;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tag, wellX + wellW - tw / 2 - 6, wellY + wellH - 13.5);
      ctx.textAlign = "left";
    }

    // Role name + human label + optional swap hint
    const textX = cell.x + 12;
    const maxTextW = cell.width - 24;
    ctx.textBaseline = "top";
    ctx.fillStyle = palette.inkPrimary;
    ctx.font = '700 13.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(truncateText(ctx, cell.role, maxTextW), textX, cell.y + 128);

    ctx.fillStyle = palette.inkSecondary;
    ctx.font = '600 12px "Inter", system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, cell.label, maxTextW), textX, cell.y + 148);

    if (cell.swapHint) {
      ctx.fillStyle = palette.inkSecondary;
      ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(truncateText(ctx, cell.swapHint, maxTextW), textX, cell.y + 166);
    }
  }

  // Footer
  const footerY = layout.height - layout.padding - 22;
  ctx.textBaseline = "middle";
  ctx.fillStyle = palette.inkSecondary;
  ctx.font = '600 12.5px "Inter", system-ui, -apple-system, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("Generated locally by NekoCurX", layout.width / 2, footerY);
  ctx.textAlign = "left";

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((out) => {
      if (out) resolve(out);
      else reject(new Error("Could not encode Preview Sheet PNG."));
    }, "image/png");
  });

  return { blob, fileName: data.fileName, data };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  // Defer revocation slightly so Safari/Firefox finish starting the download
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
