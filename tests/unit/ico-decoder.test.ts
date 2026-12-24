import { describe, expect, it } from "vitest";
import { decodeIconData } from "@/lib/nkx/ico-decoder";
import { NkxError } from "@/lib/nkx/errors";
import {
  buildBmp24Cur,
  buildBmp32Cur,
  buildIndexedBmpCur,
  buildPngCur,
  createSolidRgba,
  nodePngDecoder,
} from "../helpers/fixtures";

describe("decodeIconData", () => {
  it("decodes 32-bit bottom-up and top-down BMP .cur with hotspots", async () => {
    const rgba = new Uint8ClampedArray([
      255, 0, 0, 255,   0, 255, 0, 255,
      0, 0, 255, 255,   255, 255, 255, 0,
    ]);

    const bottomUp = buildBmp32Cur(rgba, 2, 2, { hotspotX: 1, hotspotY: 0, topDown: false });
    const [f1] = await decodeIconData(bottomUp);
    expect(f1.hotspotX).toBe(1);
    expect(f1.hotspotY).toBe(0);
    expect(Array.from(f1.rgbaPixels.slice(0, 4))).toEqual([255, 0, 0, 255]);
    expect(Array.from(f1.rgbaPixels.slice(12, 16))).toEqual([255, 255, 255, 0]);

    const topDown = buildBmp32Cur(rgba, 2, 2, { hotspotX: 0, hotspotY: 1, topDown: true });
    const [f2] = await decodeIconData(topDown);
    expect(f2.hotspotX).toBe(0);
    expect(f2.hotspotY).toBe(1);
    expect(Array.from(f2.rgbaPixels)).toEqual(Array.from(f1.rgbaPixels));
  });

  it("ignores hotspots for .ico (type=1)", async () => {
    const rgba = createSolidRgba(2, 2, 10, 20, 30, 255);
    const ico = buildBmp32Cur(rgba, 2, 2, { type: 1, hotspotX: 5, hotspotY: 7 });
    const [frame] = await decodeIconData(ico);
    expect(frame.hotspotX).toBe(0);
    expect(frame.hotspotY).toBe(0);
  });

  it("falls back to AND mask when legacy 32-bit BMP has all-zero alpha", async () => {
    const rgba = new Uint8ClampedArray([
      20, 40, 60, 255,   20, 40, 60, 0,
      20, 40, 60, 255,   20, 40, 60, 255,
    ]);
    const legacy = buildBmp32Cur(rgba, 2, 2, { zeroAlphaWithMask: true });
    const [frame] = await decodeIconData(legacy);
    expect(frame.rgbaPixels[3]).toBe(255);
    expect(frame.rgbaPixels[7]).toBe(0);
    expect(frame.rgbaPixels[11]).toBe(255);
  });

  it("decodes 24-bit, 8-bit, 4-bit, and 1-bit BMP cursors with AND mask", async () => {
    const bmp24 = buildBmp24Cur(3, 2, 200, 100, 50, [2, 1]);
    const [f24] = await decodeIconData(bmp24);
    expect(f24.width).toBe(3);
    expect(f24.height).toBe(2);
    expect(Array.from(f24.rgbaPixels.slice(0, 4))).toEqual([200, 100, 50, 255]);
    expect(f24.rgbaPixels[(1 * 3 + 2) * 4 + 3]).toBe(0);

    const pal: Array<[number, number, number, number]> = [
      [0, 0, 0, 0],       // index 0 -> black
      [255, 0, 128, 0],   // index 1 -> rgb(128,0,255)
    ];

    for (const bpp of [8, 4, 1] as const) {
      const data = buildIndexedBmpCur(bpp, 4, 2, pal, (x) => x % 2, 2, 1);
      const [frame] = await decodeIconData(data);
      expect(Array.from(frame.rgbaPixels.slice(0, 3))).toEqual([0, 0, 0]);
      expect(Array.from(frame.rgbaPixels.slice(4, 7))).toEqual([128, 0, 255]);
      expect(frame.hotspotX).toBe(2);
      expect(frame.hotspotY).toBe(1);
    }
  });

  it("decodes 256px (widthByte=0) PNG-embedded .cur via injected pngjs adapter", async () => {
    const rgba = createSolidRgba(16, 16, 22, 119, 255, 255);
    const curPng = buildPngCur(16, 16, rgba, 4, 9);
    const [frame] = await decodeIconData(curPng, { pngDecoder: nodePngDecoder });
    expect(frame.width).toBe(16);
    expect(frame.height).toBe(16);
    expect(frame.hotspotX).toBe(4);
    expect(frame.hotspotY).toBe(9);
    expect(Array.from(frame.rgbaPixels.slice(0, 4))).toEqual([22, 119, 255, 255]);
  });

  it("rejects unsupported BMP compression and truncated payloads with NkxError", async () => {
    const rgba = createSolidRgba(4, 4, 255, 0, 0, 255);
    const rle = buildBmp32Cur(rgba, 4, 4, { compression: 1 });
    await expect(decodeIconData(rle)).rejects.toBeInstanceOf(NkxError);

    const truncated = rle.subarray(0, 45);
    await expect(decodeIconData(truncated)).rejects.toBeInstanceOf(NkxError);
  });
});
