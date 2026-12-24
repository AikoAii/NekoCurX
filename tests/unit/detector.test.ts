import { describe, expect, it } from "vitest";
import {
  decodeInfBytes,
  detectCursorRole,
  extractSchemeNameFromInf,
  parseInfContent,
} from "@/lib/nkx/detector";

function encodeUtf16LeWithBom(str: string): Uint8Array {
  const buf = new Uint8Array(2 + str.length * 2);
  buf[0] = 0xff;
  buf[1] = 0xfe;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    buf[2 + i * 2] = code & 0xff;
    buf[2 + i * 2 + 1] = (code >> 8) & 0xff;
  }
  return buf;
}

describe("detector & install.inf decoding", () => {
  it("decodes UTF-16LE BOM, UTF-8 BOM, and Windows-1252 bytes", () => {
    const sample = '[Strings]\r\nSCHEME_NAME = "Café Neko"\r\npointer = "Main.cur"\r\n';
    expect(decodeInfBytes(encodeUtf16LeWithBom(sample))).toBe(sample);

    const utf8Bom = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(sample)]);
    expect(decodeInfBytes(utf8Bom)).toBe(sample);

    // Invalid UTF-8 byte sequence (0xE9 = é in Windows-1252)
    const win1252 = new Uint8Array([0x43, 0x61, 0x66, 0xe9]);
    expect(decodeInfBytes(win1252)).toBe("Café");
  });

  it("parses localized [Strings.0409], inline comments, and case-insensitive %key% vars", () => {
    const inf = [
      "[Strings.0409]",
      'SCHEME_NAME = "Neko Theme" ; theme title',
      'ARROW_FILE = "CustomArrow.cur"',
      'POINTER = "%arrow_file%" ; indirect reference',
      'WORK = "subdir\\\\Spin.ani"',
      'LOOP_A = "%loop_b%"',
      'LOOP_B = "%loop_a%"',
    ].join("\r\n");

    const map = parseInfContent(inf);
    expect(extractSchemeNameFromInf(inf)).toBe("Neko Theme");
    expect(detectCursorRole("CustomArrow.cur", map)).toEqual({
      linuxName: "left_ptr",
      matchSource: "inf",
    });
    expect(detectCursorRole("Spin.ani", map)).toEqual({
      linuxName: "left_ptr_watch",
      matchSource: "inf",
    });
  });

  it("falls back to filename heuristics when install.inf is absent", () => {
    expect(detectCursorRole("Arrow.ani", null)).toEqual({
      linuxName: "left_ptr",
      matchSource: "filename",
    });
    expect(detectCursorRole("RandomSparkle.cur", null)).toEqual({
      matchSource: "unmapped",
    });
  });
});
