export const STICKY_HEADER_OFFSET_PX = 68;

export type PipSurfaceMode = "mist" | "solid-light" | "checker-dark" | "grid";

export interface PipVisibilityInput {
  isInspectActive: boolean;
  isIntersecting: boolean;
  boundingTop: number;
  boundingWidth: number;
  boundingHeight: number;
  headerHeight: number;
  dismissed: boolean;
}

export function shouldShowCursorPip(input: PipVisibilityInput): boolean {
  if (!input.isInspectActive || input.dismissed) return false;
  if (input.boundingWidth <= 0 || input.boundingHeight <= 0) return false;
  return !input.isIntersecting && input.boundingTop < input.headerHeight;
}

export function formatPipMetaLabel(input: {
  frameIndex: number;
  frameCount: number;
  speedMultiplier: number;
  width: number;
  height: number;
}): string {
  const count = Math.max(0, Math.trunc(input.frameCount));
  if (count > 1) {
    const safeIdx = ((Math.trunc(input.frameIndex) % count) + count) % count;
    const speed =
      Number.isFinite(input.speedMultiplier) && input.speedMultiplier > 0
        ? input.speedMultiplier
        : 1;
    return `${safeIdx + 1}/${count} · ${speed}×`;
  }
  return `${Math.max(0, Math.round(input.width))}×${Math.max(
    0,
    Math.round(input.height)
  )}`;
}

export function getPipScrollBehavior(
  prefersReducedMotion: boolean
): ScrollBehavior {
  return prefersReducedMotion ? "auto" : "smooth";
}
