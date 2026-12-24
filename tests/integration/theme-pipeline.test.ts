import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  decodeInfBytes,
  detectCursorRole,
  parseInfContent,
} from "@/lib/nkx/detector";
import { readCursorBytes } from "@/lib/nkx/reader";
import { buildThemeArchive, safeFolderName } from "@/lib/nkx/theme-builder";
import { inspectXcursorHeader } from "@/lib/nkx/xcursor-writer";
import type { LoadedCursorItem } from "@/lib/nkx/types";
import { buildAni, buildBmp32Cur, createSolidRgba } from "../helpers/fixtures";

describe("full theme conversion pipeline", () => {
  it("converts binary .cur/.ani + install.inf into a verified XCursor theme ZIP", async () => {
    const infText = [
      "[Strings]",
      'pointer = "Main.cur"',
      'busy = "Spin.ani"',
      "",
    ].join("\r\n");

    const infMap = parseInfContent(decodeInfBytes(new TextEncoder().encode(infText)));

    const cur64 = buildBmp32Cur(createSolidRgba(64, 64, 22, 119, 255, 255), 64, 64, {
      hotspotX: 4,
      hotspotY: 4,
    });
    const aniFrameA = buildBmp32Cur(createSolidRgba(64, 64, 124, 92, 252, 255), 64, 64, {
      hotspotX: 32,
      hotspotY: 32,
    });
    const aniFrameB = buildBmp32Cur(createSolidRgba(64, 64, 11, 18, 38, 255), 64, 64, {
      hotspotX: 32,
      hotspotY: 32,
    });
    const ani64 = buildAni({
      icons: [aniFrameA, aniFrameB],
      jifRate: 6,
      numStepsHeader: 2,
    });

    const parsedCur = await readCursorBytes(cur64);
    const parsedAni = await readCursorBytes(ani64);
    const curDet = detectCursorRole("Main.cur", infMap);
    const aniDet = detectCursorRole("Spin.ani", infMap);

    const items: LoadedCursorItem[] = [
      {
        id: "1",
        fileName: "Main.cur",
        relativePath: "Main.cur",
        fileSize: cur64.length,
        status: "parsed",
        animation: parsedCur,
        rawSizes: [64],
        detectedRole: curDet.linuxName,
        assignedRole: curDet.linuxName ?? "extras",
        matchSource: curDet.matchSource,
        isExtra: !curDet.linuxName,
      },
      {
        id: "2",
        fileName: "Spin.ani",
        relativePath: "Spin.ani",
        fileSize: ani64.length,
        status: "parsed",
        animation: parsedAni,
        rawSizes: [64],
        detectedRole: aniDet.linuxName,
        assignedRole: aniDet.linuxName ?? "extras",
        matchSource: aniDet.matchSource,
        isExtra: !aniDet.linuxName,
      },
    ];

    const summary = await buildThemeArchive(items, {
      themeName: "Neko Test",
      comment: "Line1\nLine2",
      author: "Aiko",
      inherits: "Adwaita",
      linuxFriendly: true,
    });

    expect(summary.cursorCount).toBe(2);
    expect(summary.extraCount).toBe(0);
    expect(summary.symlinkCount).toBeGreaterThan(0);

    // Re-read generated ZIP archive
    const zip = await JSZip.loadAsync(await summary.zipBlob.arrayBuffer());
    const root = "Neko Test-Linux";

    // No empty extras/ folder created when extraCount === 0
    expect(
      Object.keys(zip.files).some((k) => k.startsWith(`${root}/extras/`))
    ).toBe(false);

    // Check index.theme (newline-sanitized + Inherits)
    const indexTheme = await zip.file(`${root}/index.theme`)?.async("string");
    expect(indexTheme).toContain("Name=Neko Test");
    expect(indexTheme).toContain("Comment=Line1 Line2");
    expect(indexTheme).toContain("Inherits=Adwaita");
    expect(indexTheme).toContain("Author=Aiko");

    // Check metadata.json
    const metaRaw = await zip.file(`${root}/metadata.json`)?.async("string");
    const meta = JSON.parse(metaRaw ?? "{}");
    expect(meta.cursor_count).toBe(2);
    expect(meta.linux_friendly).toBe(true);
    expect(meta.cursors).toEqual(["left_ptr", "watch"]);

    // Check install.sh hardening and executable permission
    const installEntry = zip.file(`${root}/install.sh`);
    expect(installEntry).toBeDefined();
    expect((Number(installEntry?.unixPermissions) & 0o777)).toBe(0o755);

    const installSh = await installEntry!.async("string");
    expect(installSh).toContain('ICONS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/icons"');
    expect(installSh).toContain('rm -rf -- "${DEST}"');
    expect(installSh).toContain('"${DEST}" == "${ICONS_DIR}"');
    expect(installSh).toContain("ln -sfn -- 'left_ptr' 'default'");

    // Check symlink entry mode
    const defaultLink = zip.file(`${root}/cursors/default`);
    expect(defaultLink).toBeDefined();
    expect(Number(defaultLink?.unixPermissions) & 0o170000).toBe(0o120000);
    expect(await defaultLink!.async("string")).toBe("left_ptr");

    // Check generated XCursor binaries (32, 48, 64px synthesized)
    const leftPtrBytes = await zip.file(`${root}/cursors/left_ptr`)!.async("uint8array");
    const leftPtrHeader = inspectXcursorHeader(leftPtrBytes);
    expect(leftPtrHeader.valid).toBe(true);
    expect(leftPtrHeader.magic).toBe("Xcur");
    expect(leftPtrHeader.sizes).toEqual([32, 48, 64]);
    expect(leftPtrHeader.imageCount).toBe(3);

    const watchBytes = await zip.file(`${root}/cursors/watch`)!.async("uint8array");
    const watchHeader = inspectXcursorHeader(watchBytes);
    expect(watchHeader.valid).toBe(true);
    expect(watchHeader.sizes).toEqual([32, 48, 64]);
    expect(watchHeader.imageCount).toBe(6); // 2 frames * 3 sizes
  });

  it("sanitizes unsafe folder names and deduplicates extras/", async () => {
    expect(safeFolderName("..")).toBe("ConvertedTheme");
    expect(safeFolderName(".")).toBe("ConvertedTheme");
    expect(safeFolderName("My $(Theme)")).toBe("My -(Theme)");

    const cur = await readCursorBytes(
      buildBmp32Cur(createSolidRgba(16, 16, 1, 2, 3, 255), 16, 16)
    );
    const items: LoadedCursorItem[] = [
      {
        id: "a",
        fileName: "Spark.cur",
        relativePath: "Spark.cur",
        fileSize: 100,
        status: "parsed",
        animation: cur,
        rawSizes: [16],
        assignedRole: "extras",
        matchSource: "unmapped",
        isExtra: true,
      },
      {
        id: "b",
        fileName: "spark.ani",
        relativePath: "spark.ani",
        fileSize: 100,
        status: "parsed",
        animation: cur,
        rawSizes: [16],
        assignedRole: "extras",
        matchSource: "unmapped",
        isExtra: true,
      },
    ];

    const summary = await buildThemeArchive(items, {
      themeName: "It's $(Safe)",
      comment: "Test",
      author: "",
      linuxFriendly: false,
    });
    expect(summary.extras).toEqual(["spark", "spark_2"]);
    expect(summary.installScriptContent).toContain("THEME_NAME='It'\\''s -(Safe)'");
  });
});
