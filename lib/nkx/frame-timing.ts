export interface FrameTimingSummary {
  frameCount: number;
  isUniform: boolean;
  minMs: number;
  maxMs: number;
  avgMs: number;
  activeMs: number;
  totalMs: number;
  fps: number;
  summaryText: string;
}

function sanitizeDelay(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value);
}

/**
 * Summarizes frame timing for static or animated cursors without risking
 * NaN / Infinity when delays are missing or non-positive.
 */
export function summarizeFrameTiming(
  frames: ReadonlyArray<{ delayMs: number }>,
  activeFrameIndex = 0
): FrameTimingSummary {
  const frameCount = frames.length;
  if (frameCount === 0) {
    return {
      frameCount: 0,
      isUniform: true,
      minMs: 0,
      maxMs: 0,
      avgMs: 0,
      activeMs: 0,
      totalMs: 0,
      fps: 0,
      summaryText: "0 frames",
    };
  }

  const delays = frames.map((f) => sanitizeDelay(f.delayMs));
  const safeIndex =
    ((Math.trunc(activeFrameIndex) % frameCount) + frameCount) % frameCount;
  const activeMs = delays[safeIndex] ?? 0;

  const positiveDelays = delays.filter((d) => d > 0);
  const totalMs = delays.reduce((sum, d) => sum + d, 0);
  const frameLabel = frameCount === 1 ? "1 frame" : `${frameCount} frames`;

  if (positiveDelays.length === 0 || totalMs <= 0) {
    return {
      frameCount,
      isUniform: true,
      minMs: 0,
      maxMs: 0,
      avgMs: 0,
      activeMs,
      totalMs: 0,
      fps: 0,
      summaryText: `${frameLabel} · 0 ms`,
    };
  }

  let minMs = delays[0];
  let maxMs = delays[0];
  for (let i = 1; i < delays.length; i++) {
    if (delays[i] < minMs) minMs = delays[i];
    if (delays[i] > maxMs) maxMs = delays[i];
  }

  const avgRaw = totalMs / frameCount;
  const avgMs = Math.round(avgRaw);
  const isUniform = minMs === maxMs;
  const fps = Math.round((1000 / avgRaw) * 10) / 10;
  const fpsLabel = `~${Number.isInteger(fps) ? fps.toFixed(0) : fps.toFixed(1)} FPS`;

  const summaryText = isUniform
    ? `${frameLabel} · ${avgMs} ms (${fpsLabel})`
    : `${frameLabel} · avg ${avgMs} ms (${minMs}–${maxMs} ms, ${fpsLabel}) · now ${activeMs} ms`;

  return {
    frameCount,
    isUniform,
    minMs,
    maxMs,
    avgMs,
    activeMs,
    totalMs,
    fps,
    summaryText,
  };
}
