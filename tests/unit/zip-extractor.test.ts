import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { NkxError } from "@/lib/nkx/errors";
import {
  extractCursorEntriesFromZip,
  isUnsupportedArchiveName,
  isZipFile,
} from "@/lib/nkx/zip-extractor";

async function buildZipBytes(zip: JSZip): Promise<Uint8Array> {
  return zip.generateAsync({ type: "uint8array" });
}

describe("zip-extractor", () => {
  it("extracts valid .zip with single root folder, install.inf, .ani/.cur, and infers suggestedThemeName", async () => {
    const zip = new JSZip();
    zip.file("SkyCursorPack/install.inf", "[Strings]\nSchemeName=SkyCursor\n");
    zip.file("SkyCursorPack/Normal.cur", new Uint8Array([0, 0, 2, 0, 1, 0]));
    zip.file("SkyCursorPack/Busy.ani", new Uint8Array([0x52, 0x49, 0x46, 0x46]));

    const result = await extractCursorEntriesFromZip(
      await buildZipBytes(zip),
      "ignored-download-name.zip"
    );

    expect(result.suggestedThemeName).toBe("SkyCursorPack");
    expect(result.infEntry?.name).toBe("install.inf");
    expect(result.entries.map((e) => e.name).sort()).toEqual([
      "Busy.ani",
      "Normal.cur",
      "install.inf",
    ]);
    expect(result.warnings).toEqual([]);
  });

  it("skips __MACOSX/, OS junk files, traversal paths, and non-cursor files", async () => {
    const zip = new JSZip();
    zip.file("Normal.cur", new Uint8Array([1, 2, 3, 4]));
    zip.file("__MACOSX/._Normal.cur", new Uint8Array([9, 9]));
    zip.file(".DS_Store", new Uint8Array([0]));
    zip.file("Thumbs.db", new Uint8Array([0]));
    zip.file("desktop.ini", "junk");
    zip.file("README.txt", "ignore me");
    zip.file("cover.jpg", new Uint8Array([0xff, 0xd8]));
    zip.file("preview.png", new Uint8Array([0x89, 0x50]));
    zip.file("XX/evil.cur", new Uint8Array([1, 2, 3]));

    // Patch both local header and central directory filenames to simulate a real ../ traversal ZIP
    const raw = await buildZipBytes(zip);
    const needle = Buffer.from("XX/evil.cur", "ascii");
    const replacement = Buffer.from("../evil.cur", "ascii");
    const buf = Buffer.from(raw);
    let idx = buf.indexOf(needle);
    while (idx !== -1) {
      replacement.copy(buf, idx);
      idx = buf.indexOf(needle, idx + replacement.length);
    }

    const result = await extractCursorEntriesFromZip(
      new Uint8Array(buf),
      "CleanPack.zip"
    );

    expect(result.suggestedThemeName).toBe("CleanPack");
    expect(result.entries.map((e) => e.name)).toEqual(["Normal.cur", "preview.png"]);
    expect(result.infEntry).toBeNull();
    expect(result.warnings.some((w) => w.includes(".."))).toBe(true);
  });

  it("falls back to non-install.inf and warns when multiple .inf variants exist", async () => {
    const zip = new JSZip();
    zip.file("Pack/Dark/setup.inf", "[Strings]\n");
    zip.file("Pack/Light/alt.inf", "[Strings]\n");
    zip.file("Pack/Dark/Normal.cur", new Uint8Array([1, 2, 3, 4]));

    const result = await extractCursorEntriesFromZip(
      await buildZipBytes(zip),
      "MultiVariant.zip"
    );

    expect(result.infEntry?.relativePath).toBe("Pack/Dark/setup.inf");
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("Pack/Dark/setup.inf");
    expect(result.warnings[0]).toContain("Pack/Light/alt.inf");
  });

  it("prefers shallow install.inf over non-install.inf and warns about extra variants", async () => {
    const zip = new JSZip();
    zip.file("Pack/readme.inf", "[Strings]\n");
    zip.file("Pack/VariantA/install.inf", "[Strings]\n");
    zip.file("Pack/VariantB/install.inf", "[Strings]\n");
    zip.file("Pack/VariantA/Arrow.cur", new Uint8Array([1, 2]));

    const result = await extractCursorEntriesFromZip(
      await buildZipBytes(zip),
      "Variants.zip"
    );

    expect(result.infEntry?.relativePath).toBe("Pack/VariantA/install.inf");
    expect(result.warnings).toHaveLength(1);
  });

  it("ignores nested archives (.zip/.rar/.7z) and records warnings", async () => {
    const zip = new JSZip();
    zip.file("Normal.cur", new Uint8Array([1, 2, 3, 4]));
    zip.file("inner.zip", new Uint8Array([0x50, 0x4b, 0x03, 0x04]));
    zip.file("bonus.rar", new Uint8Array([1, 2]));
    zip.file("extra.7z", new Uint8Array([3, 4]));

    const result = await extractCursorEntriesFromZip(
      await buildZipBytes(zip),
      "Nested.zip"
    );

    expect(result.entries.map((e) => e.name)).toEqual(["Normal.cur"]);
    expect(result.warnings).toHaveLength(3);
    expect(result.warnings.some((w) => w.includes("inner.zip"))).toBe(true);
    expect(result.warnings.some((w) => w.includes("bonus.rar"))).toBe(true);
    expect(result.warnings.some((w) => w.includes("extra.7z"))).toBe(true);
  });

  it("rejects corrupt ZIP (INVALID_ZIP), empty bytes/ZIP (EMPTY_ZIP), and limit violations (ZIP_TOO_LARGE)", async () => {
    // Corrupt bytes
    await expect(
      extractCursorEntriesFromZip(new Uint8Array([0xde, 0xad, 0xbe, 0xef]), "bad.zip")
    ).rejects.toMatchObject({ name: "NkxError", code: "INVALID_ZIP" } satisfies Partial<NkxError>);

    // Zero bytes
    await expect(
      extractCursorEntriesFromZip(new Uint8Array([]), "zero.zip")
    ).rejects.toMatchObject({ name: "NkxError", code: "EMPTY_ZIP" } satisfies Partial<NkxError>);

    // Valid zip containing no cursor/.inf files
    const emptyZip = new JSZip();
    emptyZip.file("notes.txt", "nothing here");
    await expect(
      extractCursorEntriesFromZip(await buildZipBytes(emptyZip), "nocursors.zip")
    ).rejects.toMatchObject({ name: "NkxError", code: "EMPTY_ZIP" } satisfies Partial<NkxError>);

    // Entry count limit
    const manyZip = new JSZip();
    for (let i = 0; i < 6; i++) {
      manyZip.file(`c${i}.cur`, new Uint8Array([1, 2]));
    }
    await expect(
      extractCursorEntriesFromZip(await buildZipBytes(manyZip), "many.zip", {
        maxZipEntries: 5,
      })
    ).rejects.toMatchObject({ name: "NkxError", code: "ZIP_TOO_LARGE" } satisfies Partial<NkxError>);

    // Single entry size limit
    const bigEntryZip = new JSZip();
    bigEntryZip.file("huge.cur", new Uint8Array(1024));
    await expect(
      extractCursorEntriesFromZip(await buildZipBytes(bigEntryZip), "big.zip", {
        maxSingleEntryBytes: 512,
      })
    ).rejects.toMatchObject({ name: "NkxError", code: "ZIP_TOO_LARGE" } satisfies Partial<NkxError>);

    // Total uncompressed size limit
    const totalZip = new JSZip();
    totalZip.file("a.cur", new Uint8Array(400));
    totalZip.file("b.cur", new Uint8Array(400));
    await expect(
      extractCursorEntriesFromZip(await buildZipBytes(totalZip), "total.zip", {
        maxTotalUncompressedBytes: 600,
      })
    ).rejects.toMatchObject({ name: "NkxError", code: "ZIP_TOO_LARGE" } satisfies Partial<NkxError>);

    // Archive file size limit
    const rawZip = await buildZipBytes(manyZip);
    await expect(
      extractCursorEntriesFromZip(rawZip, "oversized.zip", {
        maxZipFileBytes: 10,
      })
    ).rejects.toMatchObject({ name: "NkxError", code: "ZIP_TOO_LARGE" } satisfies Partial<NkxError>);
  });

  it("identifies ZIP files and unsupported archive extensions accurately", () => {
    expect(isZipFile({ name: "pack.ZIP" })).toBe(true);
    expect(isZipFile({ name: "archive", type: "application/zip" })).toBe(true);
    expect(isZipFile({ name: "archive", type: "application/x-zip-compressed" })).toBe(true);
    expect(isZipFile({ name: "arrow.cur", type: "application/octet-stream" })).toBe(false);

    expect(isUnsupportedArchiveName("theme.rar")).toBe(true);
    expect(isUnsupportedArchiveName("THEME.7Z")).toBe(true);
    expect(isUnsupportedArchiveName("theme.zip")).toBe(false);
  });

  it("scopes extensionless XCursor sniffing to cursors/ and counts discarded bytes against total budget", async () => {
    const zip = new JSZip();
    // Extensionless non-Xcur outside cursors/ should be ignored cleanly
    zip.file("docs/notes", new Uint8Array(400));
    zip.file("cursors/left_ptr", new Uint8Array([0x58, 0x63, 0x75, 0x72, 0, 0, 0, 0]));
    const result = await extractCursorEntriesFromZip(
      await buildZipBytes(zip),
      "XcurPack.zip",
      { maxTotalUncompressedBytes: 200 }
    );
    expect(result.entries.map((e) => e.relativePath)).toEqual(["cursors/left_ptr"]);

    // Extensionless non-Xcur inside cursors/ MUST count toward total limit (no refund bypass)
    const churnZip = new JSZip();
    churnZip.file("cursors/fake_a", new Uint8Array(400));
    churnZip.file("cursors/fake_b", new Uint8Array(400));
    await expect(
      extractCursorEntriesFromZip(await buildZipBytes(churnZip), "Churn.zip", {
        maxTotalUncompressedBytes: 600,
      })
    ).rejects.toMatchObject({ name: "NkxError", code: "ZIP_TOO_LARGE" } satisfies Partial<NkxError>);
  });

  it("skips duplicate normalized paths and warns", async () => {
    const zip = new JSZip();
    zip.file("Normal.cur", new Uint8Array([1, 2, 3, 4]));
    zip.file("normal.cur", new Uint8Array([5, 6, 7, 8]));
    const result = await extractCursorEntriesFromZip(
      await buildZipBytes(zip),
      "Dupes.zip"
    );
    expect(result.entries).toHaveLength(1);
    expect(result.warnings.some((w) => w.includes("duplicate"))).toBe(true);
  });

  it("rejects extreme compression ratio (>1000x for >=1 MB) and warns on inconsistent metadata size", async () => {
    // 1.1 MB of zeros compresses to ~1 KB (> 1000x ratio)
    const bombZip = new JSZip();
    bombZip.file("bomb.cur", new Uint8Array(1100 * 1024));
    const bombBytes = await bombZip.generateAsync({
      type: "uint8array",
      compression: "DEFLATE",
      compressionOptions: { level: 9 },
    });
    await expect(
      extractCursorEntriesFromZip(bombBytes, "Bomb.zip")
    ).rejects.toMatchObject({
      name: "NkxError",
      code: "ZIP_TOO_LARGE",
    } satisfies Partial<NkxError>);

    // Verify metadata declaredSize mismatch warning on a stored valid entry
    const normalZip = new JSZip();
    normalZip.file("arrow.cur", new Uint8Array([0, 0, 2, 0, 1, 0, 0, 0]));
    const raw = await normalZip.generateAsync({ type: "uint8array" });
    // Patch uncompressed size in central directory (offset 24 LE, actual size is 8)
    const buf = Buffer.from(raw);
    const cdSig = Buffer.from([0x50, 0x4b, 0x01, 0x02]);
    const cdIdx = buf.indexOf(cdSig);
    expect(cdIdx).toBeGreaterThanOrEqual(0);
    buf.writeUInt32LE(42, cdIdx + 24);
    await expect(
      extractCursorEntriesFromZip(new Uint8Array(buf), "Mismatch.zip")
    ).rejects.toMatchObject({
      name: "NkxError",
      code: "INVALID_ZIP",
      detail: expect.stringContaining("uncompressed data size mismatch"),
    } satisfies Partial<NkxError>);
  });

  it("aborts cleanly with AbortError when AbortSignal is already aborted", async () => {
    const zip = new JSZip();
    zip.file("arrow.cur", new Uint8Array([0, 0, 2, 0, 1, 0, 0, 0]));
    const controller = new AbortController();
    controller.abort();
    await expect(
      extractCursorEntriesFromZip(
        await buildZipBytes(zip),
        "Aborted.zip",
        undefined,
        controller.signal
      )
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});
