import { NkxError } from "./errors";
import { MIN_FRAME_DELAY_MS, type CursorAnimation, type CursorFrame, type CursorSize } from "./types";
import { findChild, findChildren, parseRiff } from "./riff";
import { decodeIconData, type DecodeIconOptions } from "./ico-decoder";
import {
  detectRasterImageFormat,
  readRasterImageCursor,
} from "./image-decoder";
import { isXcursorBytes, readXcursorBytes } from "./xcursor-reader";

export const MAX_ANI_FRAMES = 512;
export const MAX_ANI_STEPS = 1024;

function readU32LE(bytes: Uint8Array, offset: number): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(offset, true);
}

/** Convert Windows jiffies (1/60s) to rounded milliseconds. */
export function jiffiesToMs(jiffies: number): number {
  return Math.floor((jiffies * 1000 + 30) / 60);
}

async function readAni(
  bytes: Uint8Array,
  options: DecodeIconOptions
): Promise<CursorAnimation> {
  const root = parseRiff(bytes);
  if (root.formType !== "ACON") {
    throw new NkxError(
      "INVALID_ANI_HEADER",
      `Expected ACON form type, got "${root.formType ?? ""}"`
    );
  }

  const anihChunk = findChild(root, "anih");
  if (!anihChunk?.data || anihChunk.data.length < 36) {
    throw new NkxError("INVALID_ANI_HEADER", "Missing or invalid anih chunk");
  }

  const numFramesHeader = readU32LE(anihChunk.data, 4);
  const numStepsHeader = readU32LE(anihChunk.data, 8);
  const jifRate = readU32LE(anihChunk.data, 28) || 10;

  if (numFramesHeader > MAX_ANI_FRAMES) {
    throw new NkxError(
      "LIMIT_EXCEEDED",
      `ANI frame count (${numFramesHeader}) exceeds maximum allowed (${MAX_ANI_FRAMES})`
    );
  }
  if (numStepsHeader > MAX_ANI_STEPS) {
    throw new NkxError(
      "LIMIT_EXCEEDED",
      `ANI step count (${numStepsHeader}) exceeds maximum allowed (${MAX_ANI_STEPS})`
    );
  }

  // Optional rate chunk
  const rates: number[] = [];
  const rateChunk = findChild(root, "rate");
  if (rateChunk?.data && rateChunk.data.length >= 4) {
    const n = Math.min(Math.floor(rateChunk.data.length / 4), MAX_ANI_STEPS);
    for (let i = 0; i < n; i++) {
      rates.push(readU32LE(rateChunk.data, i * 4));
    }
  }

  // Optional seq chunk
  const sequence: number[] = [];
  const seqChunk = findChild(root, "seq ");
  if (seqChunk?.data && seqChunk.data.length >= 4) {
    const n = Math.min(Math.floor(seqChunk.data.length / 4), MAX_ANI_STEPS);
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
    throw new NkxError(
      "MISSING_ANIMATION_CHUNK",
      "No icon chunks found in LIST/fram"
    );
  }

  if (iconChunks.length > MAX_ANI_FRAMES) {
    throw new NkxError(
      "LIMIT_EXCEEDED",
      `ANI icon chunk count (${iconChunks.length}) exceeds maximum allowed (${MAX_ANI_FRAMES})`
    );
  }

  const decodedIcons: CursorFrame[][] = [];
  for (const icon of iconChunks) {
    if (!icon.data) continue;
    try {
      const frames = await decodeIconData(icon.data, options);
      decodedIcons.push(frames);
    } catch {
      // Skip malformed individual frame if others succeed
    }
  }

  if (decodedIcons.length === 0) {
    throw new NkxError(
      "INVALID_ICON_DATA",
      "Failed to decode any icon frames from ANI file"
    );
  }

  const validFrameCount = decodedIcons.length;
  const numSteps = numStepsHeader > 0 ? numStepsHeader : validFrameCount;
  if (numSteps > MAX_ANI_STEPS) {
    throw new NkxError(
      "LIMIT_EXCEEDED",
      `ANI step count (${numSteps}) exceeds maximum allowed (${MAX_ANI_STEPS})`
    );
  }

  // Validate seq indices explicitly against decoded frame count
  for (let i = 0; i < sequence.length; i++) {
    if (sequence[i] >= validFrameCount) {
      throw new NkxError(
        "INVALID_ANI_HEADER",
        `Sequence index seq[${i}]=${sequence[i]} out of range (valid frames: ${validFrameCount})`
      );
    }
  }

  // Store step objects referencing the unique decoded rgbaPixels buffer (zero buffer duplication)
  const sizeToFrames = new Map<number, CursorFrame[]>();

  for (let step = 0; step < numSteps; step++) {
    let frameIdx = step;
    if (sequence.length > 0 && step < sequence.length) {
      frameIdx = sequence[step];
    } else if (frameIdx >= validFrameCount) {
      frameIdx = frameIdx % validFrameCount;
    }

    const rawRate = rates.length > 0 && step < rates.length ? rates[step] : 0;
    const delayJiffies = rawRate > 0 ? rawRate : jifRate;
    const delayMs = Math.max(MIN_FRAME_DELAY_MS, jiffiesToMs(delayJiffies));

    for (const uniqueFrame of decodedIcons[frameIdx]) {
      const stepFrame: CursorFrame =
        uniqueFrame.delayMs === delayMs
          ? uniqueFrame
          : {
              width: uniqueFrame.width,
              height: uniqueFrame.height,
              hotspotX: uniqueFrame.hotspotX,
              hotspotY: uniqueFrame.hotspotY,
              delayMs,
              rgbaPixels: uniqueFrame.rgbaPixels,
            };

      const existing = sizeToFrames.get(stepFrame.width);
      if (existing) {
        existing.push(stepFrame);
      } else {
        sizeToFrames.set(stepFrame.width, [stepFrame]);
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

async function readCur(
  bytes: Uint8Array,
  options: DecodeIconOptions
): Promise<CursorAnimation> {
  const frames = await decodeIconData(bytes, options);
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
 * Reads a Windows .ani/.cur/.ico or raster .png/.gif/.webp buffer into a CursorAnimation.
 * Detects raster image signatures first (so WebP is not mistaken for RIFF/ACON),
 * then checks for "RIFF" magic (.ani) before falling back to .cur/.ico decoding.
 */
export async function readCursorBytes(
  bytes: Uint8Array,
  options: DecodeIconOptions = {}
): Promise<CursorAnimation> {
  if (bytes.length < 4) {
    throw new NkxError(
      "INVALID_ICON_DATA",
      "File is too small to be a valid cursor or image"
    );
  }

  if (isXcursorBytes(bytes)) {
    return readXcursorBytes(bytes);
  }

  const rasterFormat = detectRasterImageFormat(bytes);
  if (rasterFormat) {
    return readRasterImageCursor(bytes, rasterFormat);
  }

  const isRiff =
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46;   // F

  if (isRiff) {
    return readAni(bytes, options);
  }
  return readCur(bytes, options);
}
