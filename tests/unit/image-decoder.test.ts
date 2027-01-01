import { describe, expect, it } from "vitest";
import { detectRasterImageFormat } from "@/lib/nkx/image-decoder";

describe("image-decoder", () => {
  it("detects PNG, GIF87a/89a, and WebP magic headers safely", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const gif87 = new TextEncoder().encode("GIF87a");
    const gif89 = new TextEncoder().encode("GIF89a");
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const ani = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x41, 0x43, 0x4f, 0x4e,
    ]);

    expect(detectRasterImageFormat(png)).toBe("PNG");
    expect(detectRasterImageFormat(gif87)).toBe("GIF");
    expect(detectRasterImageFormat(gif89)).toBe("GIF");
    expect(detectRasterImageFormat(webp)).toBe("WEBP");
    // RIFF/ACON (.ani) must NOT be misclassified as a raster image
    expect(detectRasterImageFormat(ani)).toBeNull();
    expect(detectRasterImageFormat(new Uint8Array([0, 0, 2, 0]))).toBeNull();
  });
});
