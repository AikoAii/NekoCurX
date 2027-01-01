import { NkxError } from "./errors";
import {
  MIN_FRAME_DELAY_MS,
  type CursorAnimation,
  type CursorFrame,
} from "./types";

export const MAX_IMAGE_CURSOR_DIM = 256;
export const MAX_IMAGE_ANIMATION_FRAMES = 256;
export const MAX_TOTAL_IMAGE_DECODED_BYTES = 32 * 1024 * 1024; // 32 MB
export const DEFAULT_IMAGE_FRAME_DELAY_MS = 100;

export type RasterImageFormat = "PNG" | "GIF" | "WEBP";

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function detectRasterImageFormat(
  bytes: Uint8Array
): RasterImageFormat | null {
  if (bytes.length >= 8) {
    let isPng = true;
    for (let i = 0; i < 8; i++) {
      if (bytes[i] !== PNG_MAGIC[i]) {
        isPng = false;
        break;
      }
    }
    if (isPng) return "PNG";
  }

  // GIF87a or GIF89a
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 && // G
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x38 && // 8
    (bytes[4] === 0x37 || bytes[4] === 0x39) && // 7 or 9
    bytes[5] === 0x61 // a
  ) {
    return "GIF";
  }

  // RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  ) {
    return "WEBP";
  }

  return null;
}

function getMimeType(format: RasterImageFormat): string {
  if (format === "GIF") return "image/gif";
  if (format === "WEBP") return "image/webp";
  return "image/png";
}

function computeTargetDimensions(
  srcW: number,
  srcH: number
): { width: number; height: number } {
  if (srcW <= 0 || srcH <= 0) {
    return { width: 0, height: 0 };
  }
  const longest = Math.max(srcW, srcH);
  if (longest <= MAX_IMAGE_CURSOR_DIM) {
    return { width: srcW, height: srcH };
  }
  const ratio = MAX_IMAGE_CURSOR_DIM / longest;
  return {
    width: Math.max(1, Math.round(srcW * ratio)),
    height: Math.max(1, Math.round(srcH * ratio)),
  };
}

function drawSourceToRgba(
  source: CanvasImageSource,
  srcW: number,
  srcH: number
): { width: number; height: number; rgba: Uint8ClampedArray } {
  const { width, height } = computeTargetDimensions(srcW, srcH);
  if (width <= 0 || height <= 0) {
    throw new NkxError("INVALID_ICON_DATA", "Image has invalid dimensions");
  }

  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new NkxError(
        "INTERNAL_ERROR",
        "Unable to initialize OffscreenCanvas 2D context for image decoding"
      );
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);
    return {
      width,
      height,
      rgba: new Uint8ClampedArray(ctx.getImageData(0, 0, width, height).data),
    };
  }

  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new NkxError(
        "INTERNAL_ERROR",
        "Unable to initialize canvas 2D context for image decoding"
      );
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);
    return {
      width,
      height,
      rgba: new Uint8ClampedArray(ctx.getImageData(0, 0, width, height).data),
    };
  }

  throw new NkxError(
    "UNSUPPORTED_FORMAT",
    "No 2D canvas implementation available for image decoding"
  );
}

interface ImageDecoderInstance {
  tracks: {
    ready: Promise<void>;
    selectedTrack: { frameCount: number; animated?: boolean } | null;
  };
  decode(options: { frameIndex: number }): Promise<{
    image: {
      displayWidth?: number;
      displayHeight?: number;
      codedWidth?: number;
      codedHeight?: number;
      duration?: number | null;
      close(): void;
    };
  }>;
  close(): void;
}

type ImageDecoderCtor = new (init: {
  data: BufferSource;
  type: string;
}) => ImageDecoderInstance;

async function decodeWithImageDecoder(
  bytes: Uint8Array,
  format: RasterImageFormat
): Promise<CursorFrame[] | null> {
  const ctor = (
    globalThis as unknown as { ImageDecoder?: ImageDecoderCtor }
  ).ImageDecoder;
  if (typeof ctor !== "function") {
    return null;
  }

  const copy = new Uint8Array(bytes);
  let decoder: ImageDecoderInstance | null = null;

  try {
    decoder = new ctor({
      data: copy,
      type: getMimeType(format),
    });
    await decoder.tracks.ready;
    const track = decoder.tracks.selectedTrack;
    const frameCount = Math.min(
      Math.max(1, track?.frameCount ?? 1),
      MAX_IMAGE_ANIMATION_FRAMES
    );

    if (frameCount <= 1) {
      return null;
    }

    const frames: CursorFrame[] = [];
    let totalDecodedBytes = 0;
    for (let i = 0; i < frameCount; i++) {
      const result = await decoder.decode({ frameIndex: i });
      const img = result.image;
      try {
        const srcW = img.displayWidth || img.codedWidth || 0;
        const srcH = img.displayHeight || img.codedHeight || 0;
        const { width, height, rgba } = drawSourceToRgba(
          img as unknown as CanvasImageSource,
          srcW,
          srcH
        );
        totalDecodedBytes += rgba.byteLength;
        if (totalDecodedBytes > MAX_TOTAL_IMAGE_DECODED_BYTES) {
          throw new NkxError(
            "INVALID_ICON_DATA",
            "Animated image decoded pixel data exceeds the 32 MB safety limit"
          );
        }
        const durationUs =
          typeof img.duration === "number" && img.duration > 0
            ? img.duration
            : DEFAULT_IMAGE_FRAME_DELAY_MS * 1000;
        const delayMs = Math.max(
          MIN_FRAME_DELAY_MS,
          Math.round(durationUs / 1000)
        );
        frames.push({
          width,
          height,
          hotspotX: 0,
          hotspotY: 0,
          delayMs,
          rgbaPixels: rgba,
        });
      } finally {
        img.close();
      }
    }

    return frames.length > 0 ? frames : null;
  } catch (err) {
    if (
      err instanceof NkxError &&
      err.code === "INVALID_ICON_DATA" &&
      err.message.includes("safety limit")
    ) {
      throw err;
    }
    return null;
  } finally {
    try {
      decoder?.close();
    } catch {
      // ignore close errors
    }
  }
}

async function decodeStaticBitmap(
  bytes: Uint8Array,
  format: RasterImageFormat
): Promise<CursorFrame> {
  if (typeof createImageBitmap !== "function") {
    throw new NkxError(
      "UNSUPPORTED_FORMAT",
      `${format} image import requires a browser ImageBitmap API`
    );
  }
  const copy = new Uint8Array(bytes);
  const blob = new Blob([copy], { type: getMimeType(format) });
  const bitmap = await createImageBitmap(blob);
  try {
    const { width, height, rgba } = drawSourceToRgba(
      bitmap,
      bitmap.width,
      bitmap.height
    );
    return {
      width,
      height,
      hotspotX: 0,
      hotspotY: 0,
      delayMs: 0,
      rgbaPixels: rgba,
    };
  } finally {
    bitmap.close();
  }
}

export async function readRasterImageCursor(
  bytes: Uint8Array,
  format: RasterImageFormat
): Promise<CursorAnimation> {
  const animatedFrames =
    format === "GIF" || format === "WEBP" || format === "PNG"
      ? await decodeWithImageDecoder(bytes, format)
      : null;

  const frames =
    animatedFrames && animatedFrames.length > 0
      ? animatedFrames
      : [await decodeStaticBitmap(bytes, format)];

  const nominalSize = Math.max(frames[0].width, frames[0].height);

  return {
    sizes: [{ nominalSize, frames, origin: "original" }],
    sourceFormat: format,
    numSteps: frames.length,
  };
}
