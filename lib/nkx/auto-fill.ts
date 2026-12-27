import type { CursorFrame, LoadedCursorItem } from "./types";

export type AutoFillStrategy = "smart" | "borrow" | "geometric";

/** All 15 standard Linux XCursor roles defined in assets/compat_aliases.json */
export const AUTO_FILL_ROLES = [
  "left_ptr",
  "watch",
  "left_ptr_watch",
  "xterm",
  "question_arrow",
  "crosshair",
  "fleur",
  "sb_h_double_arrow",
  "sb_v_double_arrow",
  "fd_double_arrow",
  "bd_double_arrow",
  "hand2",
  "crossed_circle",
  "pencil",
  "up_arrow",
] as const;

export type AutoFillRole = (typeof AUTO_FILL_ROLES)[number];

/** Ordered same-theme borrow preferences for cohesive fallback coverage */
const BORROW_CANDIDATES: Record<AutoFillRole, ReadonlyArray<AutoFillRole>> = {
  left_ptr: ["up_arrow", "hand2"],
  watch: ["left_ptr_watch"],
  left_ptr_watch: ["watch", "left_ptr"],
  xterm: ["pencil", "left_ptr"],
  question_arrow: ["left_ptr"],
  crosshair: ["fleur", "left_ptr"],
  fleur: ["sb_h_double_arrow", "sb_v_double_arrow", "left_ptr"],
  sb_h_double_arrow: ["fleur", "sb_v_double_arrow"],
  sb_v_double_arrow: ["fleur", "sb_h_double_arrow"],
  fd_double_arrow: ["bd_double_arrow", "sb_h_double_arrow", "sb_v_double_arrow"],
  bd_double_arrow: ["fd_double_arrow", "sb_h_double_arrow", "sb_v_double_arrow"],
  hand2: ["left_ptr"],
  crossed_circle: ["crosshair", "left_ptr"],
  pencil: ["xterm", "left_ptr"],
  up_arrow: ["left_ptr"],
};

const SPRITE_SIZE = 32;
const FG_R = 255;
const FG_G = 255;
const FG_B = 255;
const BG_R = 17;
const BG_G = 19;
const BG_B = 24;

function makeBuffer(): Uint8ClampedArray {
  return new Uint8ClampedArray(SPRITE_SIZE * SPRITE_SIZE * 4);
}

function setPx(buf: Uint8ClampedArray, x: number, y: number, r: number, g: number, b: number) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= SPRITE_SIZE || iy < 0 || iy >= SPRITE_SIZE) return;
  const i = (iy * SPRITE_SIZE + ix) * 4;
  buf[i] = r;
  buf[i + 1] = g;
  buf[i + 2] = b;
  buf[i + 3] = 255;
}

function drawLine(
  buf: Uint8ClampedArray,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness = 1
) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  const r = Math.floor(thickness / 2);
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(x0 + ((x1 - x0) * s) / steps);
    const y = Math.round(y0 + ((y1 - y0) * s) / steps);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        setPx(buf, x + dx, y + dy, FG_R, FG_G, FG_B);
      }
    }
  }
}

function drawCircle(
  buf: Uint8ClampedArray,
  cx: number,
  cy: number,
  radius: number,
  strokeWidth = 2,
  filled = false
) {
  const rOuter = radius + strokeWidth / 2;
  const rInner = Math.max(0, radius - strokeWidth / 2);
  for (let y = 0; y < SPRITE_SIZE; y++) {
    for (let x = 0; x < SPRITE_SIZE; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (filled ? dist <= radius : dist >= rInner && dist <= rOuter) {
        setPx(buf, x, y, FG_R, FG_G, FG_B);
      }
    }
  }
}

function fillRect(buf: Uint8ClampedArray, x0: number, y0: number, x1: number, y1: number) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      setPx(buf, x, y, FG_R, FG_G, FG_B);
    }
  }
}

function fillTriangle(
  buf: Uint8ClampedArray,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number
) {
  const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
  const maxX = Math.min(SPRITE_SIZE - 1, Math.ceil(Math.max(ax, bx, cx)));
  const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
  const maxY = Math.min(SPRITE_SIZE - 1, Math.ceil(Math.max(ay, by, cy)));
  const sign = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) =>
    (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const d1 = sign(x, y, ax, ay, bx, by);
      const d2 = sign(x, y, bx, by, cx, cy);
      const d3 = sign(x, y, cx, cy, ax, ay);
      const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
      const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
      if (!(hasNeg && hasPos)) {
        setPx(buf, x, y, FG_R, FG_G, FG_B);
      }
    }
  }
}

function addHighContrastOutline(src: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  for (let y = 0; y < SPRITE_SIZE; y++) {
    for (let x = 0; x < SPRITE_SIZE; x++) {
      const idx = (y * SPRITE_SIZE + x) * 4;
      if (src[idx + 3] > 0) continue;
      let touches = false;
      for (let dy = -1; dy <= 1 && !touches; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= SPRITE_SIZE || ny < 0 || ny >= SPRITE_SIZE) continue;
          if (src[(ny * SPRITE_SIZE + nx) * 4 + 3] > 0) {
            touches = true;
            break;
          }
        }
      }
      if (touches) {
        out[idx] = BG_R;
        out[idx + 1] = BG_G;
        out[idx + 2] = BG_B;
        out[idx + 3] = 255;
      }
    }
  }
  return out;
}

function drawArrowBody(buf: Uint8ClampedArray, ox = 0, oy = 0) {
  fillTriangle(buf, 5 + ox, 3 + oy, 5 + ox, 23 + oy, 18 + ox, 16 + oy);
  fillTriangle(buf, 11 + ox, 17 + oy, 15 + ox, 26 + oy, 18 + ox, 24 + oy);
  drawLine(buf, 12 + ox, 16 + oy, 16 + ox, 25 + oy, 3);
}

/**
 * Generates a sharp 32x32 high-contrast monochrome procedural cursor frame
 * (white core + dark #111318 outline) for any of the 15 standard XCursor roles.
 */
export function generateGeometricFallbackFrame(role: AutoFillRole): CursorFrame {
  const buf = makeBuffer();
  let hotspotX = 15;
  let hotspotY = 15;

  switch (role) {
    case "left_ptr":
      drawArrowBody(buf);
      hotspotX = 5;
      hotspotY = 3;
      break;
    case "up_arrow":
      fillTriangle(buf, 15, 4, 8, 14, 22, 14);
      fillRect(buf, 13, 14, 17, 26);
      hotspotX = 15;
      hotspotY = 4;
      break;
    case "watch":
      drawCircle(buf, 15, 15, 9, 2.5, false);
      drawLine(buf, 15, 15, 15, 9, 2);
      drawLine(buf, 15, 15, 20, 15, 2);
      hotspotX = 15;
      hotspotY = 15;
      break;
    case "left_ptr_watch":
      drawArrowBody(buf, -2, -1);
      drawCircle(buf, 22, 22, 6, 2, false);
      drawLine(buf, 22, 22, 22, 18, 1);
      drawLine(buf, 22, 22, 25, 22, 1);
      hotspotX = 3;
      hotspotY = 2;
      break;
    case "xterm":
      fillRect(buf, 10, 5, 20, 7);
      fillRect(buf, 14, 7, 16, 23);
      fillRect(buf, 10, 23, 20, 25);
      hotspotX = 15;
      hotspotY = 15;
      break;
    case "question_arrow":
      drawArrowBody(buf, -2, 0);
      drawCircle(buf, 22, 11, 4, 2, false);
      fillRect(buf, 21, 14, 23, 18);
      fillRect(buf, 21, 20, 23, 22);
      hotspotX = 3;
      hotspotY = 3;
      break;
    case "crosshair":
      fillRect(buf, 14, 4, 16, 12);
      fillRect(buf, 14, 18, 16, 26);
      fillRect(buf, 4, 14, 12, 16);
      fillRect(buf, 18, 14, 26, 16);
      fillRect(buf, 14, 14, 16, 16);
      hotspotX = 15;
      hotspotY = 15;
      break;
    case "fleur":
      fillRect(buf, 14, 7, 16, 23);
      fillRect(buf, 7, 14, 23, 16);
      fillTriangle(buf, 15, 3, 10, 9, 20, 9);
      fillTriangle(buf, 15, 27, 10, 21, 20, 21);
      fillTriangle(buf, 3, 15, 9, 10, 9, 20);
      fillTriangle(buf, 27, 15, 21, 10, 21, 20);
      hotspotX = 15;
      hotspotY = 15;
      break;
    case "sb_h_double_arrow":
      fillRect(buf, 8, 14, 22, 16);
      fillTriangle(buf, 3, 15, 10, 9, 10, 21);
      fillTriangle(buf, 27, 15, 20, 9, 20, 21);
      hotspotX = 15;
      hotspotY = 15;
      break;
    case "sb_v_double_arrow":
      fillRect(buf, 14, 8, 16, 22);
      fillTriangle(buf, 15, 3, 9, 10, 21, 10);
      fillTriangle(buf, 15, 27, 9, 20, 21, 20);
      hotspotX = 15;
      hotspotY = 15;
      break;
    case "fd_double_arrow":
      drawLine(buf, 8, 8, 22, 22, 3);
      fillTriangle(buf, 4, 4, 13, 5, 5, 13);
      fillTriangle(buf, 26, 26, 17, 25, 25, 17);
      hotspotX = 15;
      hotspotY = 15;
      break;
    case "bd_double_arrow":
      drawLine(buf, 22, 8, 8, 22, 3);
      fillTriangle(buf, 26, 4, 17, 5, 25, 13);
      fillTriangle(buf, 4, 26, 13, 25, 5, 17);
      hotspotX = 15;
      hotspotY = 15;
      break;
    case "hand2":
      // Simplified crisp pointer hand
      fillRect(buf, 11, 4, 14, 16);
      fillRect(buf, 14, 12, 21, 23);
      fillRect(buf, 9, 15, 14, 23);
      fillRect(buf, 11, 22, 19, 26);
      hotspotX = 12;
      hotspotY = 4;
      break;
    case "crossed_circle":
      drawCircle(buf, 15, 15, 10, 2.5, false);
      drawLine(buf, 8, 8, 22, 22, 2.5);
      hotspotX = 15;
      hotspotY = 15;
      break;
    case "pencil":
      drawLine(buf, 8, 22, 22, 8, 4);
      fillTriangle(buf, 4, 26, 7, 19, 11, 23);
      fillRect(buf, 21, 5, 25, 9);
      hotspotX = 4;
      hotspotY = 26;
      break;
  }

  return {
    width: SPRITE_SIZE,
    height: SPRITE_SIZE,
    hotspotX,
    hotspotY,
    delayMs: 0,
    rgbaPixels: addHighContrastOutline(buf),
  };
}

export interface AutoFillResult {
  addedItems: LoadedCursorItem[];
  borrowedCount: number;
  geometricCount: number;
  skippedCount: number;
}

/**
 * Generates opt-in fallback items strictly for missing standard roles without
 * modifying or overwriting any existing Auto, Suggested, Manual, or Primary items.
 */
export function generateFallbackItems(
  items: LoadedCursorItem[],
  strategy: AutoFillStrategy = "smart"
): AutoFillResult {
  const occupiedRoles = new Set<string>();
  const sourceByRole = new Map<string, LoadedCursorItem>();

  for (const item of items) {
    if (item.status !== "parsed" || !item.animation) continue;
    if (item.isExtra || !item.assignedRole || item.assignedRole === "extras") {
      continue;
    }
    occupiedRoles.add(item.assignedRole);
    // Only borrow from non-fallback user/theme items
    if (!item.isGeneratedFallback && !sourceByRole.has(item.assignedRole)) {
      sourceByRole.set(item.assignedRole, item);
    }
  }

  const addedItems: LoadedCursorItem[] = [];
  let borrowedCount = 0;
  let geometricCount = 0;
  let skippedCount = 0;

  for (const role of AUTO_FILL_ROLES) {
    if (occupiedRoles.has(role)) continue;

    let borrowedSource: LoadedCursorItem | undefined;
    if (strategy === "borrow" || strategy === "smart") {
      for (const candidateRole of BORROW_CANDIDATES[role]) {
        const match = sourceByRole.get(candidateRole);
        if (match?.animation) {
          borrowedSource = match;
          break;
        }
      }
    }

    if (borrowedSource?.animation) {
      const label = `Borrowed from ${borrowedSource.fileName}`;
      addedItems.push({
        id: `fallback:${role}`,
        fileName: `${role} (fallback)`,
        relativePath: `fallback/${role}`,
        fileSize: borrowedSource.fileSize,
        status: "parsed",
        animation: borrowedSource.animation,
        rawSizes: borrowedSource.rawSizes ? [...borrowedSource.rawSizes] : undefined,
        detectedRole: role,
        assignedRole: role,
        matchSource: "fallback",
        matchReason: label,
        fallbackSourceLabel: label,
        isGeneratedFallback: true,
        isExtra: false,
      });
      borrowedCount++;
      continue;
    }

    if (strategy === "geometric" || strategy === "smart") {
      const frame = generateGeometricFallbackFrame(role);
      const label = "Procedural fallback";
      addedItems.push({
        id: `fallback:${role}`,
        fileName: `${role} (fallback)`,
        relativePath: `fallback/${role}`,
        fileSize: frame.rgbaPixels.byteLength,
        status: "parsed",
        animation: {
          sourceFormat: "CUR",
          sizes: [{ nominalSize: SPRITE_SIZE, frames: [frame] }],
        },
        rawSizes: [SPRITE_SIZE],
        detectedRole: role,
        assignedRole: role,
        matchSource: "fallback",
        matchReason: label,
        fallbackSourceLabel: label,
        isGeneratedFallback: true,
        isExtra: false,
      });
      geometricCount++;
      continue;
    }

    skippedCount++;
  }

  return { addedItems, borrowedCount, geometricCount, skippedCount };
}

/**
 * Removes all generated fallback items cleanly while preserving all real cursor items.
 */
export function clearFallbackRoles(
  items: LoadedCursorItem[],
  primaryByRole: Record<string, string>
): {
  items: LoadedCursorItem[];
  primaryByRole: Record<string, string>;
  removedCount: number;
} {
  const removedIds = new Set<string>();
  const nextItems = items.filter((item) => {
    if (item.isGeneratedFallback || item.matchSource === "fallback") {
      removedIds.add(item.id);
      return false;
    }
    return true;
  });

  if (removedIds.size === 0) {
    return { items, primaryByRole, removedCount: 0 };
  }

  const nextPrimary: Record<string, string> = {};
  let changedPrimary = false;
  for (const [role, winnerId] of Object.entries(primaryByRole)) {
    if (removedIds.has(winnerId)) {
      changedPrimary = true;
      continue;
    }
    nextPrimary[role] = winnerId;
  }

  return {
    items: nextItems,
    primaryByRole: changedPrimary ? nextPrimary : primaryByRole,
    removedCount: removedIds.size,
  };
}
