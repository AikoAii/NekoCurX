import { describe, expect, it } from "vitest";
import {
  APP_VERSION,
  extractHeaderHex,
  formatDiagnosticIssueReport,
  formatHeaderAscii,
  parseDecoderDiagnosticDetails,
  sanitizeDiagnosticPath,
} from "@/lib/nkx/diagnostics";
import type { LoadedCursorItem } from "@/lib/nkx/types";

describe("diagnostics", () => {
  it("extracts up to 16 bytes of magic header hex and printable ASCII", () => {
    const sample = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x41, 0x43, 0x4f, 0x4e,
      0x61, 0x6e, 0x69, 0x68, 0xff, 0xfe,
    ]);
    const hex = extractHeaderHex(sample);
    expect(hex).toBe("52 49 46 46 10 00 00 00 41 43 4F 4E 61 6E 69 68");
    expect(formatHeaderAscii(hex)).toBe("RIFF....ACONanih");
    expect(extractHeaderHex(new Uint8Array(0))).toBe("");
  });

  it("strips local OS home directories and drive prefixes without leaking usernames", () => {
    expect(sanitizeDiagnosticPath("/home/alice/Cursors/Broken.cur")).toBe(
      "Cursors/Broken.cur"
    );
    expect(sanitizeDiagnosticPath("/Users/bob/Downloads/Broken.ani")).toBe(
      "Downloads/Broken.ani"
    );
    expect(
      sanitizeDiagnosticPath("C:\\Users\\Carol\\Desktop\\Pack\\bad.cur")
    ).toBe("Desktop/Pack/bad.cur");
    expect(sanitizeDiagnosticPath("D:\\Temp\\sub\\bad.cur")).toBe(
      "Temp/sub/bad.cur"
    );
    expect(sanitizeDiagnosticPath("MyPack/Pointer.cur")).toBe(
      "MyPack/Pointer.cur"
    );
  });

  it("extracts chunk tag, offset, and expected/actual sizes from decoder errors", () => {
    const details = parseDecoderDiagnosticDetails(
      'Invalid chunk "ACON" at offset 0x001c: expected 36 bytes, got 12 bytes'
    );
    expect(details.chunkTag).toBe("ACON");
    expect(details.offsetHex).toBe("0x001c");
    expect(details.expected).toBe("36 bytes");
    expect(details.actual).toBe("12 bytes");
  });

  it("formats a clean Markdown report with zero path leaks or undefined/NaN text", () => {
    const failed: LoadedCursorItem[] = [
      {
        id: "err-1",
        fileName: "Broken.ani",
        relativePath: "/home/secretuser/Cursors/Broken.ani",
        fileSize: 42,
        status: "error",
        errorCode: "INVALID_ANI_HEADER",
        errorMessage:
          'Invalid chunk "anih" at offset 28 (expected 36 bytes, got 8 bytes) in /Users/secretuser/Cursors/Broken.ani',
        diagnosticHeaderHex: "52 49 46 46 22 00 00 00 41 43 4F 4E",
        assignedRole: "extras",
        matchSource: "unmapped",
        isExtra: true,
      },
    ];

    const md = formatDiagnosticIssueReport(failed);
    expect(APP_VERSION).toBe("1.2.1");
    expect(md).toContain(`NekoCurX v${APP_VERSION}`);
    expect(md).toContain("Cursors/Broken.ani");
    expect(md).toContain("INVALID_ANI_HEADER");
    expect(md).toContain("52 49 46 46 22 00 00 00 41 43 4F 4E");
    expect(md).toContain("RIFF\"...ACON");
    expect(md).toContain("tag=anih");
    expect(md).toContain("offset=0x1c");
    expect(md).not.toContain("secretuser");
    expect(md).not.toContain("undefined");
    expect(md).not.toContain("NaN");
  });
});
