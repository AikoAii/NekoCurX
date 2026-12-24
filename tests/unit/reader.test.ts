import { describe, expect, it } from "vitest";
import { jiffiesToMs, MAX_ANI_STEPS, readCursorBytes } from "@/lib/nkx/reader";
import { NkxError } from "@/lib/nkx/errors";
import { buildAni, buildBmp32Cur, createSolidRgba } from "../helpers/fixtures";

describe("readCursorBytes", () => {
  it("converts jiffies accurately and falls back to jifRate when rate entry is 0", async () => {
    expect(jiffiesToMs(6)).toBe(100);
    expect(jiffiesToMs(3)).toBe(50);

    const f0 = buildBmp32Cur(createSolidRgba(4, 4, 255, 0, 0, 255), 4, 4, { hotspotX: 1, hotspotY: 1 });
    const f1 = buildBmp32Cur(createSolidRgba(4, 4, 0, 0, 255, 255), 4, 4, { hotspotX: 2, hotspotY: 2 });
    const ani = buildAni({
      icons: [f0, f1],
      jifRate: 12, // 200ms
      rates: [0, 6], // step 0 falls back to 12 jiffies (200ms), step 1 is 6 jiffies (100ms)
      sequence: [1, 0, 1],
      numStepsHeader: 3,
    });

    const parsed = await readCursorBytes(ani);
    expect(parsed.sourceFormat).toBe("ANI");
    expect(parsed.sizes[0].frames).toHaveLength(3);
    expect(parsed.sizes[0].frames[0].delayMs).toBe(200);
    expect(parsed.sizes[0].frames[1].delayMs).toBe(100);
    expect(parsed.sizes[0].frames[2].delayMs).toBe(200);

    // Zero-copy pixel reference reuse across repeated sequence steps
    expect(parsed.sizes[0].frames[0].rgbaPixels).toBe(
      parsed.sizes[0].frames[2].rgbaPixels
    );
  });

  it("rejects excessive numSteps and out-of-range seq indices with NkxError", async () => {
    const f0 = buildBmp32Cur(createSolidRgba(2, 2, 10, 20, 30, 255), 2, 2);

    const hugeSteps = buildAni({ icons: [f0], numStepsHeader: MAX_ANI_STEPS + 500 });
    await expect(readCursorBytes(hugeSteps)).rejects.toMatchObject({
      code: "LIMIT_EXCEEDED",
    });

    const badSeq = buildAni({ icons: [f0], sequence: [0, 5], numStepsHeader: 2 });
    await expect(readCursorBytes(badSeq)).rejects.toMatchObject({
      code: "INVALID_ANI_HEADER",
    });

    await expect(readCursorBytes(new Uint8Array([1, 2]))).rejects.toBeInstanceOf(
      NkxError
    );
  });
});
