import type { CursorAnimation, CursorFrame, CursorSize } from "./types";
import { findChild, findChildren, parseRiff } from "./riff";
import { decodeIconData } from "./ico-decoder";

function readU32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

/** Convert Windows jiffies (1/60s) to milliseconds (matches src/ani/reader.cpp). */
export function jiffiesToMs(jiffies: number): number {
  return Math.floor((jiffies * 1000 + 30) / 60);
}

async function readAni(bytes: Uint8Array): Promise<CursorAnimation> {
  const root = parseRiff(bytes);
  if (root.formType !== "ACON") {
    throw new Error(`Expected ACON form type, got "${root.formType ?? ""}"`);
  }

  const anihChunk = findChild(root, "anih");
  if (!anihChunk?.data || anihChunk.data.length < 36) {
    throw new Error("Missing or invalid anih chunk");
  }

  const numStepsHeader = readU32LE(anihChunk.data, 8);
  const jifRate = readU32LE(anihChunk.data, 28) || 10;

  // Optional rate chunk
  const rates: number[] = [];
  const rateChunk = findChild(root, "rate");
  if (rateChunk?.data && rateChunk.data.length >= 4) {
    const n = Math.floor(rateChunk.data.length / 4);
    for (let i = 0; i < n; i++) {
      rates.push(readU32LE(rateChunk.data, i * 4));
    }
  }

  // Optional seq chunk
  const sequence: number[] = [];
  const seqChunk = findChild(root, "seq ");
  if (seqChunk?.data && seqChunk.data.length >= 4) {
    const n = Math.floor(seqChunk.data.length / 4);
    for (let i = 0; i < n; i++) {
      sequence.push(readU32LE(seqChunk.data, i * 4));
    }
  }

  // Find LIST/fram chunk containing icon chunks
  const framList = root.children.find(
    (c) => c.id === "LIST" && c.formType === "fram"
  );
  const iconChunks = framList ? findChildren(framList, "icon") : [];

  if (iconChunks.length === 0) {
    throw new Error("No icon chunks found in LIST/fram");
  }

  const decodedIcons: CursorFrame[][] = [];
  for (const icon of iconChunks) {
    if (!icon.data) continue;
    try {
      const frames = await decodeIconData(icon.data);
      decodedIcons.push(frames);
    } catch {
      // Skip malformed individual frame (matches C++ reader)
    }
  }

  if (decodedIcons.length === 0) {
    throw new Error("Failed to decode any icon frames from ANI file");
  }

  const numSteps = numStepsHeader > 0 ? numStepsHeader : decodedIcons.length;
  const sizeToFrames = new Map<number, CursorFrame[]>();

  for (let step = 0; step < numSteps; step++) {
    let frameIdx = step;
    if (sequence.length > 0 && step < sequence.length) {
      frameIdx = sequence[step];
    }
    if (frameIdx >= decodedIcons.length) {
      frameIdx = frameIdx % decodedIcons.length;
    }

    const delayJiffies =
      rates.length > 0 && step < rates.length ? rates[step] : jifRate;
    const delayMs = Math.max(16, jiffiesToMs(delayJiffies || 1));

    for (const frame of decodedIcons[frameIdx]) {
      const cloned: CursorFrame = {
        ...frame,
        delayMs,
        rgbaPixels: frame.rgbaPixels,
      };
      const existing = sizeToFrames.get(cloned.width);
      if (existing) {
        existing.push(cloned);
      } else {
        sizeToFrames.set(cloned.width, [cloned]);
      }
    }
  }

  const sizes: CursorSize[] = Array.from(sizeToFrames.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([nominalSize, frames]) => ({ nominalSize, frames }));

  return {
    sizes,
    sourceFormat: "ANI",
    jifRate,
    numSteps,
    hasSequence: sequence.length > 0,
    hasCustomRates: rates.length > 0,
  };
}

async function readCur(bytes: Uint8Array): Promise<CursorAnimation> {
  const frames = await decodeIconData(bytes);
  const sizeToFrames = new Map<number, CursorFrame[]>();

  for (const frame of frames) {
    const existing = sizeToFrames.get(frame.width);
    if (existing) {
      existing.push(frame);
    } else {
      sizeToFrames.set(frame.width, [frame]);
    }
  }

  const sizes: CursorSize[] = Array.from(sizeToFrames.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([nominalSize, fs]) => ({ nominalSize, frames: fs }));

  return {
    sizes,
    sourceFormat: "CUR",
    numSteps: 1,
  };
}

/**
 * Reads a Windows .ani or .cur binary buffer into a CursorAnimation.
 * Peeks the first 4 bytes for "RIFF" magic (matches src/ani/reader.cpp).
 */
export async function readCursorBytes(bytes: Uint8Array): Promise<CursorAnimation> {
  if (bytes.length < 4) {
    throw new Error("File is too small to be a valid .ani or .cur cursor");
  }

  const isRiff =
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46;   // F

  if (isRiff) {
    return readAni(bytes);
  }
  return readCur(bytes);
}
