import { NkxError } from "./errors";
import type { CursorAnimation, CursorFrame, CursorSize } from "./types";

const XCURSOR_HEADER_SIZE = 16;
const XCURSOR_IMAGE_TYPE = 0xfffd0002;
const XCURSOR_IMAGE_HEADER_SIZE = 36;
const MAX_XCURSOR_IMAGES = 1024;
const MAX_XCURSOR_DIM = 512;
export const MAX_TOTAL_XCURSOR_DECODED_BYTES = 64 * 1024 * 1024; // 64 MB

export function isXcursorBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x58 && // X
    bytes[1] === 0x63 && // c
    bytes[2] === 0x75 && // u
    bytes[3] === 0x72 // r
  );
}

/**
 * Decodes a Linux XCursor 1.0 binary file (`Xcur`) into a CursorAnimation.
 * Converts premultiplied ARGB32 little-endian pixels ([B, G, R, A]) back to
 * straight RGBA8888 so cursors can be previewed, edited, and re-exported.
 */
export function readXcursorBytes(bytes: Uint8Array): CursorAnimation {
  if (!isXcursorBytes(bytes) || bytes.length < XCURSOR_HEADER_SIZE) {
    throw new NkxError(
      "INVALID_XCURSOR_DATA",
      "Invalid or truncated XCursor binary header"
    );
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = view.getUint32(4, true);
  const ntoc = view.getUint32(12, true);

  if (headerSize < XCURSOR_HEADER_SIZE || headerSize > bytes.length) {
    throw new NkxError(
      "INVALID_XCURSOR_DATA",
      `Invalid XCursor header size (${headerSize})`
    );
  }
  if (ntoc === 0 || ntoc > MAX_XCURSOR_IMAGES) {
    throw new NkxError(
      "INVALID_XCURSOR_DATA",
      `Invalid XCursor TOC entry count (${ntoc})`
    );
  }
  if (headerSize + ntoc * 12 > bytes.length) {
    throw new NkxError(
      "INVALID_XCURSOR_DATA",
      "Truncated XCursor table of contents"
    );
  }

  const sizeMap = new Map<number, CursorFrame[]>();
  let totalDecodedBytes = 0;

  for (let i = 0; i < ntoc; i++) {
    const tocOffset = headerSize + i * 12;
    const type = view.getUint32(tocOffset, true);
    const subtype = view.getUint32(tocOffset + 4, true);
    const position = view.getUint32(tocOffset + 8, true);

    if (type !== XCURSOR_IMAGE_TYPE) {
      continue;
    }
    if (position + XCURSOR_IMAGE_HEADER_SIZE > bytes.length) {
      throw new NkxError(
        "INVALID_XCURSOR_DATA",
        `XCursor image chunk at offset ${position} is truncated`
      );
    }

    const chunkHeaderSize = view.getUint32(position, true);
    const chunkType = view.getUint32(position + 4, true);
    if (chunkType !== XCURSOR_IMAGE_TYPE || chunkHeaderSize < XCURSOR_IMAGE_HEADER_SIZE) {
      continue;
    }

    const width = view.getUint32(position + 16, true);
    const height = view.getUint32(position + 20, true);
    const xhot = view.getUint32(position + 24, true);
    const yhot = view.getUint32(position + 28, true);
    const delay = view.getUint32(position + 32, true);

    if (
      width === 0 ||
      height === 0 ||
      width > MAX_XCURSOR_DIM ||
      height > MAX_XCURSOR_DIM
    ) {
      throw new NkxError(
        "INVALID_XCURSOR_DATA",
        `Unsupported XCursor image dimensions (${width}x${height})`
      );
    }

    const pixelStart = position + chunkHeaderSize;
    const pixelCount = width * height;
    const pixelByteLen = pixelCount * 4;
    if (pixelStart + pixelByteLen > bytes.length) {
      throw new NkxError(
        "INVALID_XCURSOR_DATA",
        `Truncated XCursor pixel payload for ${width}x${height} frame`
      );
    }

    totalDecodedBytes += pixelByteLen;
    if (totalDecodedBytes > MAX_TOTAL_XCURSOR_DECODED_BYTES) {
      throw new NkxError(
        "INVALID_XCURSOR_DATA",
        "XCursor decoded pixel data exceeds the 64 MB safety limit"
      );
    }

    const rgbaPixels = new Uint8ClampedArray(pixelByteLen);
    let pOffset = pixelStart;

    for (let p = 0; p < pixelCount; p++) {
      const b = bytes[pOffset];
      const g = bytes[pOffset + 1];
      const r = bytes[pOffset + 2];
      const a = bytes[pOffset + 3];
      pOffset += 4;

      const di = p * 4;
      if (a === 0) {
        rgbaPixels[di] = 0;
        rgbaPixels[di + 1] = 0;
        rgbaPixels[di + 2] = 0;
        rgbaPixels[di + 3] = 0;
      } else if (a === 255) {
        rgbaPixels[di] = r;
        rgbaPixels[di + 1] = g;
        rgbaPixels[di + 2] = b;
        rgbaPixels[di + 3] = 255;
      } else {
        // Unpremultiply RGB back to straight RGBA8888
        rgbaPixels[di] = Math.min(255, Math.round((r * 255) / a));
        rgbaPixels[di + 1] = Math.min(255, Math.round((g * 255) / a));
        rgbaPixels[di + 2] = Math.min(255, Math.round((b * 255) / a));
        rgbaPixels[di + 3] = a;
      }
    }

    const nominalSize = subtype > 0 ? subtype : Math.max(width, height);
    const frame: CursorFrame = {
      width,
      height,
      hotspotX: Math.min(xhot, Math.max(0, width - 1)),
      hotspotY: Math.min(yhot, Math.max(0, height - 1)),
      delayMs: delay,
      rgbaPixels,
    };

    const existing = sizeMap.get(nominalSize);
    if (existing) {
      existing.push(frame);
    } else {
      sizeMap.set(nominalSize, [frame]);
    }
  }

  if (sizeMap.size === 0) {
    throw new NkxError(
      "INVALID_XCURSOR_DATA",
      "XCursor file contains no image chunks"
    );
  }

  const sizes: CursorSize[] = Array.from(sizeMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([nominalSize, frames]) => ({
      nominalSize,
      frames,
      origin: "original",
    }));

  const maxFrames = Math.max(...sizes.map((s) => s.frames.length));

  return {
    sizes,
    sourceFormat: "XCUR",
    numSteps: maxFrames,
  };
}
