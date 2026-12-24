import { describe, expect, it } from "vitest";
import { findChild, parseRiff } from "@/lib/nkx/riff";
import { NkxError } from "@/lib/nkx/errors";
import { buildAni } from "../helpers/fixtures";

describe("parseRiff", () => {
  it("handles 1-byte word-alignment padding on odd-sized chunks", () => {
    const oddPayload = new Uint8Array([0x41, 0x42, 0x43]); // 3 bytes (odd)
    const evenPayload = new Uint8Array([0x31, 0x32, 0x33, 0x34]); // 4 bytes
    const ani = buildAni({
      icons: [evenPayload],
      extraChunks: [{ id: "JUNK", data: oddPayload }],
    });

    const root = parseRiff(ani);
    expect(root.id).toBe("RIFF");
    expect(root.formType).toBe("ACON");

    const junk = findChild(root, "JUNK");
    expect(junk).toBeDefined();
    expect(junk?.size).toBe(3);
    expect(Array.from(junk?.data ?? [])).toEqual([0x41, 0x42, 0x43]);

    const fram = root.children.find(
      (c) => c.id === "LIST" && c.formType === "fram"
    );
    expect(fram).toBeDefined();
    expect(fram?.children[0]?.id).toBe("icon");
  });

  it("throws typed NkxError for truncated or non-RIFF buffers", () => {
    expect(() => parseRiff(new Uint8Array([1, 2, 3]))).toThrow(NkxError);
    try {
      parseRiff(new TextEncoder().encode("WAVE0000ACON1234"));
    } catch (err) {
      expect(err).toBeInstanceOf(NkxError);
      expect((err as NkxError).code).toBe("INVALID_RIFF_HEADER");
    }
  });
});
