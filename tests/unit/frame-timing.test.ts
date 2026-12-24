import { describe, expect, it } from "vitest";
import { summarizeFrameTiming } from "@/lib/nkx/frame-timing";

describe("summarizeFrameTiming", () => {
  it("handles empty arrays without NaN or Infinity", () => {
    const summary = summarizeFrameTiming([], 0);
    expect(summary.frameCount).toBe(0);
    expect(summary.fps).toBe(0);
    expect(summary.avgMs).toBe(0);
    expect(summary.summaryText).toBe("0 frames");
    expect(summary.summaryText).not.toMatch(/NaN|Infinity/);
  });

  it("guards against zero or negative delays without Infinity or NaN", () => {
    const summary = summarizeFrameTiming(
      [{ delayMs: 0 }, { delayMs: -10 }, { delayMs: Number.NaN }],
      1
    );
    expect(summary.frameCount).toBe(3);
    expect(summary.fps).toBe(0);
    expect(summary.minMs).toBe(0);
    expect(summary.maxMs).toBe(0);
    expect(summary.totalMs).toBe(0);
    expect(summary.summaryText).toBe("3 frames · 0 ms");
    expect(summary.summaryText).not.toMatch(/NaN|Infinity/);
  });

  it("formats uniform frame delays concisely with FPS", () => {
    const frames = Array.from({ length: 8 }, () => ({ delayMs: 133 }));
    const summary = summarizeFrameTiming(frames, 0);
    expect(summary.isUniform).toBe(true);
    expect(summary.minMs).toBe(133);
    expect(summary.maxMs).toBe(133);
    expect(summary.avgMs).toBe(133);
    expect(summary.fps).toBe(7.5);
    expect(summary.summaryText).toBe("8 frames · 133 ms (~7.5 FPS)");
  });

  it("formats variable frame delays with avg, min-max range, FPS, and active frame delay", () => {
    const frames = [
      { delayMs: 233 },
      { delayMs: 233 },
      { delayMs: 67 },
      { delayMs: 83 },
      { delayMs: 100 },
      { delayMs: 67 },
      { delayMs: 233 },
      { delayMs: 233 },
    ];
    const summary = summarizeFrameTiming(frames, 0);
    expect(summary.isUniform).toBe(false);
    expect(summary.minMs).toBe(67);
    expect(summary.maxMs).toBe(233);
    expect(summary.avgMs).toBe(156);
    expect(summary.activeMs).toBe(233);
    expect(summary.fps).toBe(6.4);
    expect(summary.summaryText).toBe(
      "8 frames · avg 156 ms (67–233 ms, ~6.4 FPS) · now 233 ms"
    );

    const frame3 = summarizeFrameTiming(frames, 2);
    expect(frame3.activeMs).toBe(67);
    expect(frame3.summaryText).toContain("now 67 ms");
  });

  it("uses singular 'frame' for static single-frame cursors and wraps negative indices", () => {
    const summary = summarizeFrameTiming([{ delayMs: 100 }], -1);
    expect(summary.summaryText).toBe("1 frame · 100 ms (~10 FPS)");
  });
});
