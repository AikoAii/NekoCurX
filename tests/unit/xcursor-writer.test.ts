import { describe, expect, it } from "vitest";
import { inspectXcursorHeader, writeXcursor } from "@/lib/nkx/xcursor-writer";
import { NkxError } from "@/lib/nkx/errors";
import type { CursorAnimation } from "@/lib/nkx/types";

describe("writeXcursor", () => {
  it("writes valid XCursor 1.0 LE layout with premultiplied ARGB32 [B,G,R,A] pixels", () => {
    const anim: CursorAnimation = {
      sourceFormat: "CUR",
      sizes: [
        {
          nominalSize: 2,
          frames: [
            {
              width: 2,
              height: 1,
              hotspotX: 5,   // clamped to 1
              hotspotY: -3,  // clamped to 0
              delayMs: 85,
              // pixel 0: straight red at ~50% alpha (128); pixel 1: fully transparent garbage RGB
              rgbaPixels: new Uint8ClampedArray([255, 0, 0, 128, 200, 150, 100, 0]),
            },
          ],
        },
      ],
    };

    const bytes = writeXcursor(anim);
    const view = new DataView(bytes.buffer);
    const header = inspectXcursorHeader(bytes);

    expect(header.valid).toBe(true);
    expect(header.magic).toBe("Xcur");
    expect(header.version).toBe("1.0");
    expect(header.imageCount).toBe(1);
    expect(header.sizes).toEqual([2]);

    // File header (16 bytes)
    expect(view.getUint32(4, true)).toBe(16);
    expect(view.getUint32(8, true)).toBe(0x00010000);

    // TOC entry (offset 16)
    expect(view.getUint32(16, true)).toBe(0xfffd0002);
    expect(view.getUint32(20, true)).toBe(2);
    const chunkPos = view.getUint32(24, true);
    expect(chunkPos).toBe(28);

    // Image chunk header (36 bytes)
    expect(view.getUint32(chunkPos, true)).toBe(36);
    expect(view.getUint32(chunkPos + 4, true)).toBe(0xfffd0002);
    expect(view.getUint32(chunkPos + 16, true)).toBe(2); // width
    expect(view.getUint32(chunkPos + 20, true)).toBe(1); // height
    expect(view.getUint32(chunkPos + 24, true)).toBe(1); // xhot clamped
    expect(view.getUint32(chunkPos + 28, true)).toBe(0); // yhot clamped
    expect(view.getUint32(chunkPos + 32, true)).toBe(85); // delay

    // Premultiplied ARGB32 in LE memory: [B, G, R, A]
    const p0 = chunkPos + 36;
    expect(Array.from(bytes.subarray(p0, p0 + 4))).toEqual([0, 0, 128, 128]);
    // Alpha=0 zeroes RGB
    expect(Array.from(bytes.subarray(p0 + 4, p0 + 8))).toEqual([0, 0, 0, 0]);
  });

  it("throws NkxError on empty frames or truncated pixel buffer", () => {
    expect(() =>
      writeXcursor({ sourceFormat: "CUR", sizes: [] })
    ).toThrow(NkxError);

    expect(() =>
      writeXcursor({
        sourceFormat: "CUR",
        sizes: [
          {
            nominalSize: 4,
            frames: [
              {
                width: 4,
                height: 4,
                hotspotX: 0,
                hotspotY: 0,
                delayMs: 0,
                rgbaPixels: new Uint8ClampedArray(8),
              },
            ],
          },
        ],
      })
    ).toThrow(NkxError);
  });
});
