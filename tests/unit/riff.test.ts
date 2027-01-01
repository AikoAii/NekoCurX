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

  it("rejects RIFF containers exceeding MAX_RIFF_DEPTH (16)", () => {
    const depth = 18;
    let payload: Uint8Array = new Uint8Array(0);
    for (let i = 0; i < depth; i++) {
      const id = i === depth - 1 ? "RIFF" : "LIST";
      const form = i === depth - 1 ? "ACON" : "fram";
      const size = 4 + payload.length;
      const box = new Uint8Array(8 + size);
      const view = new DataView(box.buffer);
      box.set(new TextEncoder().encode(id), 0);
      view.setUint32(4, size, true);
      box.set(new TextEncoder().encode(form), 8);
      box.set(payload, 12);
      payload = box;
    }
    expect(() => parseRiff(payload)).toThrow(/maximum depth/);
  });

  it("rejects RIFF streams exceeding MAX_RIFF_CHUNKS (4096)", () => {
    const chunkCount = 4097;
    const bodySize = 4 + chunkCount * 8; // formType + empty JUNK chunks
    const buf = new Uint8Array(8 + bodySize);
    const view = new DataView(buf.buffer);
    buf.set(new TextEncoder().encode("RIFF"), 0);
    view.setUint32(4, bodySize, true);
    buf.set(new TextEncoder().encode("ACON"), 8);
    let pos = 12;
    for (let i = 0; i < chunkCount; i++) {
      buf.set(new TextEncoder().encode("JUNK"), pos);
      view.setUint32(pos + 4, 0, true);
      pos += 8;
    }
    expect(() => parseRiff(buf)).toThrow(/maximum limit/);
  });
});
