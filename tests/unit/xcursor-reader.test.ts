import { describe, expect, it } from "vitest";
import { isXcursorBytes, readXcursorBytes } from "@/lib/nkx/xcursor-reader";
import { writeXcursor } from "@/lib/nkx/xcursor-writer";
import { readCursorBytes } from "@/lib/nkx/reader";
import { detectCursorRole } from "@/lib/nkx/detector";
import type { CursorAnimation } from "@/lib/nkx/types";

describe("xcursor-reader", () => {
  it("round-trips multi-size animated XCursor 1.0 binaries cleanly", async () => {
    const px24 = new Uint8ClampedArray(24 * 24 * 4);
    px24[0] = 255;
    px24[1] = 0;
    px24[2] = 0;
    px24[3] = 255;
    // Semi-transparent pixel to verify premultiply -> unpremultiply accuracy
    px24[4] = 200;
    px24[5] = 100;
    px24[6] = 50;
    px24[7] = 128;

    const anim: CursorAnimation = {
      sourceFormat: "ANI",
      sizes: [
        {
          nominalSize: 24,
          frames: [
            {
              width: 24,
              height: 24,
              hotspotX: 3,
              hotspotY: 5,
              delayMs: 80,
              rgbaPixels: px24,
            },
            {
              width: 24,
              height: 24,
              hotspotX: 4,
              hotspotY: 6,
              delayMs: 120,
              rgbaPixels: px24,
            },
          ],
        },
      ],
    };

    const binary = writeXcursor(anim);
    expect(isXcursorBytes(binary)).toBe(true);

    const parsed = readXcursorBytes(binary);
    expect(parsed.sourceFormat).toBe("XCUR");
    expect(parsed.sizes).toHaveLength(1);
    expect(parsed.sizes[0].nominalSize).toBe(24);
    expect(parsed.sizes[0].frames).toHaveLength(2);
    expect(parsed.sizes[0].frames[0].hotspotX).toBe(3);
    expect(parsed.sizes[0].frames[0].hotspotY).toBe(5);
    expect(parsed.sizes[0].frames[0].delayMs).toBe(80);
    expect(parsed.sizes[0].frames[1].delayMs).toBe(120);
    expect(Array.from(parsed.sizes[0].frames[0].rgbaPixels.slice(0, 4))).toEqual([
      255, 0, 0, 255,
    ]);
    // Check unpremultiplied semi-transparent pixel is within ±2 rounding tolerance
    const semi = parsed.sizes[0].frames[0].rgbaPixels.slice(4, 8);
    expect(Math.abs(semi[0] - 200)).toBeLessThanOrEqual(2);
    expect(Math.abs(semi[1] - 100)).toBeLessThanOrEqual(2);
    expect(Math.abs(semi[2] - 50)).toBeLessThanOrEqual(2);
    expect(semi[3]).toBe(128);

    // Also verify readCursorBytes dispatches Xcur properly
    const viaReader = await readCursorBytes(binary);
    expect(viaReader.sourceFormat).toBe("XCUR");
  });

  it("maps canonical Linux XCursor filenames and symlink names cleanly", () => {
    expect(detectCursorRole("left_ptr", null).linuxName).toBe("left_ptr");
    expect(detectCursorRole("hand2", null).linuxName).toBe("hand2");
    expect(detectCursorRole("pointer", null).linuxName).toBe("hand2");
    expect(detectCursorRole("watch", null).linuxName).toBe("watch");
    expect(detectCursorRole("wait", null).linuxName).toBe("watch");
  });

  it("rejects XCursor binaries whose total decoded pixels exceed the 64 MB safety limit", () => {
    const dim = 512;
    const pixelBytes = dim * dim * 4; // 1 MB per frame
    const ntoc = 65; // 65 MB decoded via reused offset
    const headerSize = 16;
    const tocBytes = ntoc * 12;
    const chunkOffset = headerSize + tocBytes;
    const total = chunkOffset + 36 + pixelBytes;
    const buf = new Uint8Array(total);
    const view = new DataView(buf.buffer);

    buf.set([0x58, 0x63, 0x75, 0x72], 0); // "Xcur"
    view.setUint32(4, headerSize, true);
    view.setUint32(8, 0x00010000, true);
    view.setUint32(12, ntoc, true);

    for (let i = 0; i < ntoc; i++) {
      const off = headerSize + i * 12;
      view.setUint32(off, 0xfffd0002, true);
      view.setUint32(off + 4, dim, true);
      view.setUint32(off + 8, chunkOffset, true);
    }

    view.setUint32(chunkOffset, 36, true);
    view.setUint32(chunkOffset + 4, 0xfffd0002, true);
    view.setUint32(chunkOffset + 8, dim, true);
    view.setUint32(chunkOffset + 12, 1, true);
    view.setUint32(chunkOffset + 16, dim, true);
    view.setUint32(chunkOffset + 20, dim, true);
    view.setUint32(chunkOffset + 24, 0, true);
    view.setUint32(chunkOffset + 28, 0, true);
    view.setUint32(chunkOffset + 32, 0, true);

    expect(() => readXcursorBytes(buf)).toThrow(/64 MB safety limit/);
  });
});
