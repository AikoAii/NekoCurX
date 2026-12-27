import { describe, expect, it } from "vitest";
import {
  STICKY_HEADER_OFFSET_PX,
  formatPipMetaLabel,
  getPipScrollBehavior,
  shouldShowCursorPip,
} from "@/lib/pip-preview";

describe("CursorPipPreview helpers", () => {
  it("shows PiP only when Inspect is active, not dismissed, visible in layout, and scrolled above sticky header", () => {
    const base = {
      isInspectActive: true,
      isIntersecting: false,
      boundingTop: -40,
      boundingWidth: 136,
      boundingHeight: 136,
      headerHeight: STICKY_HEADER_OFFSET_PX,
      dismissed: false,
    };

    expect(shouldShowCursorPip(base)).toBe(true);
    expect(shouldShowCursorPip({ ...base, isInspectActive: false })).toBe(false);
    expect(shouldShowCursorPip({ ...base, dismissed: true })).toBe(false);
    expect(shouldShowCursorPip({ ...base, isIntersecting: true })).toBe(false);
    // Still below viewport before scrolling down past canvas
    expect(shouldShowCursorPip({ ...base, boundingTop: 220 })).toBe(false);
    // Hidden container (e.g., mobile List tab)
    expect(shouldShowCursorPip({ ...base, boundingWidth: 0, boundingHeight: 0, boundingTop: 0 })).toBe(false);
  });

  it("formats compact 1-line metadata for animated and static cursors", () => {
    expect(
      formatPipMetaLabel({
        frameIndex: 2,
        frameCount: 8,
        speedMultiplier: 1.5,
        width: 32,
        height: 32,
      })
    ).toBe("3/8 · 1.5×");

    expect(
      formatPipMetaLabel({
        frameIndex: 9,
        frameCount: 8,
        speedMultiplier: 2,
        width: 48,
        height: 48,
      })
    ).toBe("2/8 · 2×");

    expect(
      formatPipMetaLabel({
        frameIndex: 0,
        frameCount: 1,
        speedMultiplier: 1.5,
        width: 32,
        height: 32,
      })
    ).toBe("32×32");
  });

  it("keeps PiP visible in Slot Board unless dismissed or Export is active, and supports RAW label", () => {
    expect(
      shouldShowCursorPip({
        isInspectActive: false,
        isSlotBoardActive: true,
        isExportActive: false,
        isIntersecting: true,
        boundingTop: 999,
        boundingWidth: 1,
        boundingHeight: 1,
        headerHeight: STICKY_HEADER_OFFSET_PX,
        dismissed: false,
      })
    ).toBe(true);

    expect(
      shouldShowCursorPip({
        isInspectActive: false,
        isSlotBoardActive: true,
        isExportActive: true,
        isIntersecting: false,
        boundingTop: -40,
        boundingWidth: 1,
        boundingHeight: 1,
        headerHeight: STICKY_HEADER_OFFSET_PX,
        dismissed: false,
      })
    ).toBe(false);

    expect(
      formatPipMetaLabel({
        frameIndex: 0,
        frameCount: 4,
        speedMultiplier: 1,
        width: 32,
        height: 32,
        isRaw: true,
      })
    ).toBe("1/4 · 1× · RAW");

    expect(
      formatPipMetaLabel({
        frameIndex: 0,
        frameCount: 1,
        speedMultiplier: 1,
        width: 32,
        height: 32,
        isRaw: true,
      })
    ).toBe("32×32 · RAW");
  });

  it("honors prefers-reduced-motion for scroll-back behavior", () => {
    expect(getPipScrollBehavior(true)).toBe("auto");
    expect(getPipScrollBehavior(false)).toBe("smooth");
  });
});
