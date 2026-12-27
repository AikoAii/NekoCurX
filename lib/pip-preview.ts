export const STICKY_HEADER_OFFSET_PX = 68;

export type PipSurfaceMode = "mist" | "solid-light" | "checker-dark" | "grid";
export type QuickSurfaceChoice = "checker" | "light" | "dark";

export function getQuickSurfaceChoice(
  surface: PipSurfaceMode
): QuickSurfaceChoice | null {
  if (surface === "mist") return "checker";
  if (surface === "solid-light") return "light";
  if (surface === "checker-dark") return "dark";
  return null;
}

export function quickSurfaceToPipSurface(
  choice: QuickSurfaceChoice
): PipSurfaceMode {
  if (choice === "light") return "solid-light";
  if (choice === "dark") return "checker-dark";
  return "mist";
}

export interface PipVisibilityInput {
  isInspectActive: boolean;
  isSlotBoardActive?: boolean;
  isExportActive?: boolean;
  isIntersecting: boolean;
  boundingTop: number;
  boundingWidth: number;
  boundingHeight: number;
  headerHeight: number;
  dismissed: boolean;
}

export function shouldShowCursorPip(input: PipVisibilityInput): boolean {
  if (input.dismissed || input.isExportActive) return false;
  if (input.isSlotBoardActive) return true;
  if (!input.isInspectActive) return false;
  if (input.boundingWidth <= 0 || input.boundingHeight <= 0) return false;
  return !input.isIntersecting && input.boundingTop < input.headerHeight;
}

export function formatPipMetaLabel(input: {
  frameIndex: number;
  frameCount: number;
  speedMultiplier: number;
  width: number;
  height: number;
  isRaw?: boolean;
}): string {
  const count = Math.max(0, Math.trunc(input.frameCount));
  const rawSuffix = input.isRaw ? " · RAW" : "";
  if (count > 1) {
    const safeIdx = ((Math.trunc(input.frameIndex) % count) + count) % count;
    const speed =
      Number.isFinite(input.speedMultiplier) && input.speedMultiplier > 0
        ? input.speedMultiplier
        : 1;
    return `${safeIdx + 1}/${count} · ${speed}×${rawSuffix}`;
  }
  return `${Math.max(0, Math.round(input.width))}×${Math.max(
    0,
    Math.round(input.height)
  )}${rawSuffix}`;
}

export function getPipScrollBehavior(
  prefersReducedMotion: boolean
): ScrollBehavior {
  return prefersReducedMotion ? "auto" : "smooth";
}
