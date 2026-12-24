import { NkxError } from "./errors";
import type { CursorAnimation } from "./types";

const XCURSOR_MAGIC = 0x72756358; // "Xcur" in little-endian
const XCURSOR_HEADER_SIZE = 16;
const XCURSOR_FILE_VERSION = 0x00010000;
const XCURSOR_IMAGE_TYPE = 0xfffd0002;
const XCURSOR_IMAGE_HEADER_SIZE = 36;
const XCURSOR_IMAGE_VERSION = 1;

function clampHotspot(value: number, dim: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(Math.round(value), Math.max(0, dim - 1)));
}

/**
 * Encodes a CursorAnimation into a valid Linux XCursor (Xcur) binary file.
 * Uses Xcursor 1.0 little-endian layout with premultiplied ARGB32 pixels ([B, G, R, A]).
 */
export function writeXcursor(animation: CursorAnimation): Uint8Array {
  const flatImages: Array<{
    nominalSize: number;
    width: number;
    height: number;
    xhot: number;
    yhot: number;
    delay: number;
    rgbaPixels: Uint8ClampedArray;
  }> = [];

  for (const cs of animation.sizes) {
    for (const frame of cs.frames) {
      if (frame.width <= 0 || frame.height <= 0) {
        throw new NkxError(
          "INVALID_XCURSOR_DATA",
          `Invalid frame dimensions (${frame.width}x${frame.height})`
        );
      }
      const expectedBytes = frame.width * frame.height * 4;
      if (frame.rgbaPixels.length < expectedBytes) {
        throw new NkxError(
          "INVALID_XCURSOR_DATA",
          `Pixel buffer too small for ${frame.width}x${frame.height} frame (expected ${expectedBytes}, got ${frame.rgbaPixels.length})`
        );
      }

      flatImages.push({
        nominalSize: cs.nominalSize,
        width: frame.width,
        height: frame.height,
        xhot: clampHotspot(frame.hotspotX, frame.width),
        yhot: clampHotspot(frame.hotspotY, frame.height),
        delay: Math.max(0, Math.round(frame.delayMs || 0)),
        rgbaPixels: frame.rgbaPixels,
      });
    }
  }

  if (flatImages.length === 0) {
    throw new NkxError(
      "INVALID_XCURSOR_DATA",
      "No frames to write into XCursor binary"
    );
  }

  const tocSize = flatImages.length * 12;
  let totalSize = XCURSOR_HEADER_SIZE + tocSize;
  for (const img of flatImages) {
    totalSize += XCURSOR_IMAGE_HEADER_SIZE + img.width * img.height * 4;
  }

  const buffer = new ArrayBuffer(totalSize);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  // 1. File header (16 bytes)
  view.setUint32(0, XCURSOR_MAGIC, true);
  view.setUint32(4, XCURSOR_HEADER_SIZE, true);
  view.setUint32(8, XCURSOR_FILE_VERSION, true);
  view.setUint32(12, flatImages.length, true);

  // 2. TOC entries + 3. Image chunks
  let tocOffset = XCURSOR_HEADER_SIZE;
  let chunkOffset = XCURSOR_HEADER_SIZE + tocSize;

  for (const img of flatImages) {
    // TOC entry (12 bytes)
    view.setUint32(tocOffset, XCURSOR_IMAGE_TYPE, true);
    view.setUint32(tocOffset + 4, img.nominalSize, true);
    view.setUint32(tocOffset + 8, chunkOffset, true);
    tocOffset += 12;

    // Image chunk header (36 bytes)
    view.setUint32(chunkOffset, XCURSOR_IMAGE_HEADER_SIZE, true);
    view.setUint32(chunkOffset + 4, XCURSOR_IMAGE_TYPE, true);
    view.setUint32(chunkOffset + 8, img.nominalSize, true);
    view.setUint32(chunkOffset + 12, XCURSOR_IMAGE_VERSION, true);
    view.setUint32(chunkOffset + 16, img.width, true);
    view.setUint32(chunkOffset + 20, img.height, true);
    view.setUint32(chunkOffset + 24, img.xhot, true);
    view.setUint32(chunkOffset + 28, img.yhot, true);
    view.setUint32(chunkOffset + 32, img.delay, true);

    // Pixel payload: premultiplied ARGB stored as little-endian uint32 (B, G, R, A)
    let pOffset = chunkOffset + XCURSOR_IMAGE_HEADER_SIZE;
    const pixelCount = img.width * img.height;
    const src = img.rgbaPixels;

    for (let p = 0; p < pixelCount; p++) {
      const si = p * 4;
      const r = src[si];
      const g = src[si + 1];
      const b = src[si + 2];
      const a = src[si + 3];

      // Premultiply RGB by alpha per Xcursor specification
      const pr = a === 255 ? r : a === 0 ? 0 : Math.round((r * a) / 255);
      const pg = a === 255 ? g : a === 0 ? 0 : Math.round((g * a) / 255);
      const pb = a === 255 ? b : a === 0 ? 0 : Math.round((b * a) / 255);

      out[pOffset] = pb;
      out[pOffset + 1] = pg;
      out[pOffset + 2] = pr;
      out[pOffset + 3] = a;
      pOffset += 4;
    }

    chunkOffset = pOffset;
  }

  return out;
}

export interface XcursorHeaderSummary {
  valid: boolean;
  magic: string;
  version: string;
  imageCount: number;
  sizes: number[];
  byteLength: number;
}

export function inspectXcursorHeader(bytes: Uint8Array): XcursorHeaderSummary {
  if (bytes.length < 16) {
    return {
      valid: false,
      magic: "",
      version: "",
      imageCount: 0,
      sizes: [],
      byteLength: bytes.length,
    };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const versionRaw = view.getUint32(8, true);
  const imageCount = view.getUint32(12, true);
  const sizesSet = new Set<number>();

  for (let i = 0; i < imageCount; i++) {
    const offset = 16 + i * 12;
    if (offset + 12 > bytes.length) break;
    sizesSet.add(view.getUint32(offset + 4, true));
  }

  return {
    valid: magic === "Xcur",
    magic,
    version: `${versionRaw >>> 16}.${versionRaw & 0xffff}`,
    imageCount,
    sizes: Array.from(sizesSet).sort((a, b) => a - b),
    byteLength: bytes.length,
  };
}
