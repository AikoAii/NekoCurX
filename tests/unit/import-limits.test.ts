import { describe, expect, it } from "vitest";
import {
  MAX_IMPORT_FILES,
  MAX_SINGLE_FILE_BYTES,
  MAX_SINGLE_ZIP_BYTES,
  MAX_TOTAL_IMPORT_BYTES,
  filterImportCandidates,
  formatBytesMb,
  getFileExtension,
  isUnsupportedArchiveExtension,
  isZipCandidate,
} from "@/lib/nkx/import-limits";

describe("import-limits", () => {
  it("exposes shared limits aligned with zip extraction guards", () => {
    expect(MAX_IMPORT_FILES).toBe(512);
    expect(MAX_SINGLE_FILE_BYTES).toBe(16 * 1024 * 1024);
    expect(MAX_SINGLE_ZIP_BYTES).toBe(50 * 1024 * 1024);
    expect(MAX_TOTAL_IMPORT_BYTES).toBe(128 * 1024 * 1024);
    expect(formatBytesMb(16 * 1024 * 1024)).toBe("16 MB");
    expect(formatBytesMb(1.5 * 1024 * 1024)).toBe("1.5 MB");
    expect(getFileExtension("Folder/Normal.CUR")).toBe(".cur");
    expect(getFileExtension("README")).toBe("");
    expect(getFileExtension(".DS_Store")).toBe("");
    expect(isZipCandidate({ name: "pack.zip" })).toBe(true);
    expect(isZipCandidate({ name: "blob", mimeType: "application/zip" })).toBe(true);
    expect(isUnsupportedArchiveExtension("theme.rar")).toBe(true);
    expect(isUnsupportedArchiveExtension("theme.7Z")).toBe(true);
  });

  it("filters non-cursor files, OS junk, and unsupported archives before reading bytes", () => {
    let readCalls = 0;
    const candidates = [
      { name: ".DS_Store", size: 6148 },
      { name: "Thumbs.db", size: 4096 },
      { name: "desktop.ini", size: 256 },
      { name: "preview.png", size: 1024 },
      { name: "spin.gif", size: 1024 },
      { name: "pointer.webp", size: 1024 },
      { name: "cover.jpg", size: 2048 },
      { name: "notes.txt", size: 512 },
      { name: "old-pack.rar", size: 9000 },
      { name: "other-pack.7z", size: 9000 },
      { name: "install.inf", size: 512 },
      { name: "Normal.ani", size: 4096 },
      { name: "Link.cur", size: 2048 },
      { name: "pack.zip", size: 10240 },
    ];

    const result = filterImportCandidates(candidates, (f) => {
      // Simulate metadata-only inspection (no arrayBuffer call)
      readCalls += 1;
      return f;
    });

    expect(readCalls).toBe(candidates.length);
    expect(result.accepted.map((a) => a.item.name)).toEqual([
      "preview.png",
      "spin.gif",
      "pointer.webp",
      "install.inf",
      "Normal.ani",
      "Link.cur",
      "pack.zip",
    ]);
    expect(result.accepted.map((a) => a.kind)).toEqual([
      "cursor",
      "cursor",
      "cursor",
      "inf",
      "cursor",
      "cursor",
      "zip",
    ]);
    expect(result.skippedUnsupportedCount).toBe(2);
    expect(result.skippedArchiveCount).toBe(2);
    expect(result.rejectedForLimitsCount).toBe(0);
    expect(result.warnings).toHaveLength(2);
    expect(result.warnings[0]).toContain("Skipped 2 unsupported archives");
    expect(result.warnings[0]).toContain("old-pack.rar");
    expect(result.warnings[1]).toContain("Skipped 2 unsupported files (jpg, txt).");
  });

  it("enforces per-file, per-zip, file-count, and total-byte limits", () => {
    const sizeResult = filterImportCandidates(
      [
        { name: "big.cur", size: 200 },
        { name: "big.zip", size: 500 },
        { name: "a.cur", size: 80 },
        { name: "b.cur", size: 80 },
        { name: "c.cur", size: 80 },
        { name: "d.cur", size: 10 },
      ],
      (f) => f,
      {
        maxSingleFileBytes: 100,
        maxSingleZipBytes: 400,
        maxFiles: 3,
        maxTotalBytes: 150,
      }
    );

    expect(sizeResult.accepted.map((a) => a.item.name)).toEqual(["a.cur", "d.cur"]);
    expect(sizeResult.rejectedForLimitsCount).toBe(4);
    expect(sizeResult.warnings.some((w) => w.includes("oversized"))).toBe(true);
    expect(sizeResult.warnings.some((w) => w.includes("Total import size limit"))).toBe(
      true
    );

    const countResult = filterImportCandidates(
      [
        { name: "1.cur", size: 10 },
        { name: "2.cur", size: 10 },
        { name: "3.cur", size: 10 },
      ],
      (f) => f,
      { maxFiles: 2 }
    );
    expect(countResult.accepted.map((a) => a.item.name)).toEqual(["1.cur", "2.cur"]);
    expect(countResult.rejectedForLimitsCount).toBe(1);
    expect(countResult.warnings.some((w) => w.includes("maximum 2 files"))).toBe(
      true
    );
  });
});
