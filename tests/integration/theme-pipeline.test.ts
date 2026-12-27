import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  decodeInfBytes,
  detectCursorRole,
  parseInfContent,
} from "@/lib/nkx/detector";
import { readCursorBytes } from "@/lib/nkx/reader";
import { buildThemeArchive, safeFolderName } from "@/lib/nkx/theme-builder";
import { AUTO_FILL_ROLES, generateFallbackItems } from "@/lib/nkx/auto-fill";
import { inspectXcursorHeader } from "@/lib/nkx/xcursor-writer";
import type { LoadedCursorItem } from "@/lib/nkx/types";
import { buildAni, buildBmp32Cur, createSolidRgba } from "../helpers/fixtures";

const hasBash = (() => {
  try {
    execFileSync("bash", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

async function extractSummaryToDir(
  zipBlob: Blob,
  destDir: string
): Promise<string> {
  const zip = await JSZip.loadAsync(await zipBlob.arrayBuffer());
  let rootName = "";
  for (const [entryPath, entry] of Object.entries(zip.files)) {
    const slash = entryPath.indexOf("/");
    if (!rootName && slash > 0) rootName = entryPath.slice(0, slash);
    const fullPath = path.join(destDir, entryPath);
    if (entry.dir) {
      fs.mkdirSync(fullPath, { recursive: true });
      continue;
    }
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    const mode = Number(entry.unixPermissions ?? 0);
    if ((mode & 0o170000) === 0o120000) {
      const target = await entry.async("string");
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      fs.symlinkSync(target, fullPath);
    } else {
      const data = await entry.async("nodebuffer");
      fs.writeFileSync(fullPath, data);
      if (mode) {
        fs.chmodSync(fullPath, mode & 0o777);
      }
    }
  }
  return path.join(destDir, rootName);
}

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
    const root = "Neko-Test-Linux";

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

    // Check hardened install.sh and executable permission
    const installEntry = zip.file(`${root}/install.sh`);
    expect(installEntry).toBeDefined();
    expect(Number(installEntry?.unixPermissions) & 0o777).toBe(0o755);

    const installSh = await installEntry!.async("string");
    expect(installSh).toContain('ICONS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/icons"');
    expect(installSh).toContain('BACKUP_ROOT="${ICONS_DIR}/.nekocurx-backups"');
    expect(installSh).toContain("-f|--force)");
    expect(installSh).toContain("-h|--help)");
    expect(installSh).toContain('STAGING_DIR="$(mktemp -d "${ICONS_DIR}/.nekocurx-stage.XXXXXX")"');
    expect(installSh).toContain("trap cleanup EXIT INT TERM");
    expect(installSh).toContain('Overwrite existing theme at ${DEST}?');
    expect(installSh).toContain('"${DEST}" == "${ICONS_DIR}"');
    expect(installSh).toContain("ln -sfn -- 'left_ptr' 'default'");
    expect(installSh).not.toContain('rm -rf -- "${DEST}"');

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
    expect(safeFolderName("   ---   ")).toBe("ConvertedTheme");
    expect(safeFolderName("- .. -")).toBe("ConvertedTheme");
    expect(safeFolderName("Shima Rin")).toBe("Shima-Rin");
    expect(safeFolderName("  Shima   Rin  ")).toBe("Shima-Rin");
    expect(safeFolderName("---Shima--Rin---")).toBe("Shima-Rin");
    expect(safeFolderName("Breeze_Snow")).toBe("Breeze_Snow");
    expect(safeFolderName("My $(Theme)")).toBe("My-(Theme)");
    expect(safeFolderName("Bob's Cursor")).toBe("Bob's-Cursor");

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
    expect(summary.indexThemeContent).toContain("Name=It's $(Safe)");
    expect(summary.installScriptContent).toContain("THEME_NAME='It'\\''s-(Safe)'");
    expect(summary.uninstallScriptContent).toContain("THEME_NAME='It'\\''s-(Safe)'");
  });

  it.skipIf(!hasBash)(
    "executes hardened install.sh with bash across fresh, non-interactive, --force backup, flags, and quoted names",
    async () => {
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "nkx-install-test-"));
      try {
        const cur = await readCursorBytes(
          buildBmp32Cur(createSolidRgba(32, 32, 43, 89, 255, 255), 32, 32)
        );
        const items: LoadedCursorItem[] = [
          {
            id: "1",
            fileName: "Normal.cur",
            relativePath: "Normal.cur",
            fileSize: 120,
            status: "parsed",
            animation: cur,
            rawSizes: [32],
            assignedRole: "left_ptr",
            matchSource: "filename",
            isExtra: false,
          },
        ];

        const themeName = "It's A Theme";
        const summary = await buildThemeArchive(items, {
          themeName,
          comment: "Bash install test",
          author: "Tester",
          linuxFriendly: false,
        });

        const srcDir = path.join(tmpRoot, "src");
        const xdgDataHome = path.join(tmpRoot, "xdg");
        const iconsDir = path.join(xdgDataHome, "icons");
        const backupRoot = path.join(iconsDir, ".nekocurx-backups");
        const installId = safeFolderName(themeName);
        const destDir = path.join(iconsDir, installId);
        fs.mkdirSync(srcDir, { recursive: true });
        fs.mkdirSync(xdgDataHome, { recursive: true });

        const extractedDir = await extractSummaryToDir(summary.zipBlob, srcDir);
        const scriptPath = path.join(extractedDir, "install.sh");
        const uninstallPath = path.join(extractedDir, "uninstall.sh");
        expect(fs.existsSync(uninstallPath)).toBe(true);
        expect(fs.statSync(uninstallPath).mode & 0o777).toBe(0o755);
        const env = { ...process.env, XDG_DATA_HOME: xdgDataHome };

        // 1. Syntax check
        const syntax = spawnSync("bash", ["-n", scriptPath], { encoding: "utf8" });
        expect(syntax.status, syntax.stderr).toBe(0);
        const uninstallSyntax = spawnSync("bash", ["-n", uninstallPath], {
          encoding: "utf8",
        });
        expect(uninstallSyntax.status, uninstallSyntax.stderr).toBe(0);

        // 2. --help exits 0
        const help = spawnSync("bash", [scriptPath, "--help"], {
          env,
          encoding: "utf8",
        });
        expect(help.status).toBe(0);
        expect(help.stdout).toContain("--force");

        const uninstallHelp = spawnSync("bash", [uninstallPath, "--help"], {
          env,
          encoding: "utf8",
        });
        expect(uninstallHelp.status).toBe(0);
        expect(uninstallHelp.stdout).toContain("--restore-backup");

        // 3. Unknown flag exits 1
        const badFlag = spawnSync("bash", [scriptPath, "--wat"], {
          env,
          encoding: "utf8",
        });
        expect(badFlag.status).toBe(1);
        expect(badFlag.stderr).toContain("Unknown option");

        const badUninstallFlag = spawnSync("bash", [uninstallPath, "--wat"], {
          env,
          encoding: "utf8",
        });
        expect(badUninstallFlag.status).toBe(1);
        expect(badUninstallFlag.stderr).toContain("Unknown option");

        // 3b. Uninstall when not installed exits 0 cleanly
        const uninstallMissing = spawnSync("bash", [uninstallPath], {
          env,
          encoding: "utf8",
        });
        expect(uninstallMissing.status).toBe(0);
        expect(uninstallMissing.stdout).toContain("not installed");

        // 4. Fresh install creates theme + symlinks and NO .nekocurx-backups dir
        const fresh = spawnSync("bash", [scriptPath], { env, encoding: "utf8" });
        expect(fresh.status, fresh.stderr).toBe(0);
        expect(fs.existsSync(path.join(destDir, "index.theme"))).toBe(true);
        expect(fs.readlinkSync(path.join(destDir, "cursors", "default"))).toBe(
          "left_ptr"
        );
        expect(fs.existsSync(backupRoot)).toBe(false);

        // Leave a marker inside the installed dir to verify non-destructive refusal & backup
        const markerPath = path.join(destDir, "OLD_MARKER");
        fs.writeFileSync(markerPath, "keep-me");

        // 5. Re-install non-interactively without --force exits 1 and preserves existing theme
        const nonInteractive = spawnSync("bash", [scriptPath], {
          env,
          input: "",
          encoding: "utf8",
        });
        expect(nonInteractive.status).toBe(1);
        expect(nonInteractive.stderr).toContain("--force");
        expect(fs.readFileSync(markerPath, "utf8")).toBe("keep-me");
        expect(fs.existsSync(backupRoot)).toBe(false);

        // 6. Re-install with --force backs up into hidden .nekocurx-backups/ and swaps cleanly
        const forced = spawnSync("bash", [scriptPath, "--force"], {
          env,
          encoding: "utf8",
        });
        expect(forced.status, forced.stderr).toBe(0);
        expect(fs.existsSync(markerPath)).toBe(false);
        expect(fs.readlinkSync(path.join(destDir, "cursors", "default"))).toBe(
          "left_ptr"
        );
        expect(fs.existsSync(backupRoot)).toBe(true);

        const backups = fs.readdirSync(backupRoot);
        expect(backups).toHaveLength(1);
        expect(backups[0]).toMatch(/^It's-A-Theme-\d{8}-\d{6}$/);
        expect(
          fs.readFileSync(path.join(backupRoot, backups[0], "OLD_MARKER"), "utf8")
        ).toBe("keep-me");

        // Ensure no staging directories remain in iconsDir
        const leftoverStaging = fs
          .readdirSync(iconsDir)
          .filter((name) => name.startsWith(".nekocurx-stage."));
        expect(leftoverStaging).toEqual([]);

        // 7. Uninstall non-interactively without --force refuses removal
        const uninstallNonInteractive = spawnSync("bash", [uninstallPath], {
          env,
          input: "",
          encoding: "utf8",
        });
        expect(uninstallNonInteractive.status).toBe(1);
        expect(uninstallNonInteractive.stderr).toContain("--force");
        expect(fs.existsSync(destDir)).toBe(true);

        // 8. --restore-backup restores newest backup (handles collision suffix & newer timestamps)
        const olderSyntheticBackup = path.join(backupRoot, `${installId}-20200101-000000`);
        fs.mkdirSync(olderSyntheticBackup, { recursive: true });
        fs.writeFileSync(path.join(olderSyntheticBackup, "OLD_MARKER"), "too-old");

        const newerSyntheticBackup = path.join(backupRoot, `${backups[0]}-2`);
        fs.mkdirSync(newerSyntheticBackup, { recursive: true });
        fs.writeFileSync(path.join(newerSyntheticBackup, "OLD_MARKER"), "newest-seq-2");

        const restoreRes = spawnSync(
          "bash",
          [uninstallPath, "--restore-backup", "--force"],
          { env, encoding: "utf8" }
        );
        expect(restoreRes.status, restoreRes.stderr).toBe(0);
        expect(fs.readFileSync(path.join(destDir, "OLD_MARKER"), "utf8")).toBe(
          "newest-seq-2"
        );
        expect(fs.existsSync(newerSyntheticBackup)).toBe(false);

        // 9. Clean uninstall --force removes destDir
        const uninstallForced = spawnSync(
          "bash",
          [uninstallPath, "--force"],
          { env, encoding: "utf8" }
        );
        expect(uninstallForced.status, uninstallForced.stderr).toBe(0);
        expect(fs.existsSync(destDir)).toBe(false);
      } finally {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
      }
    }
  );

  it("exports 24/32/48/64 XCursor chunks when allowUpscaling is enabled and swaps diagonal roles when mirrorLeftHanded is true", async () => {
    const ptrBytes = buildBmp32Cur(
      createSolidRgba(32, 32, 255, 0, 0, 255),
      32,
      32,
      { hotspotX: 4, hotspotY: 6 }
    );
    const diagBytes = buildBmp32Cur(
      createSolidRgba(32, 32, 0, 255, 0, 255),
      32,
      32,
      { hotspotX: 16, hotspotY: 16 }
    );
    const ptrAnim = await readCursorBytes(ptrBytes);
    const diagAnim = await readCursorBytes(diagBytes);

    const items: LoadedCursorItem[] = [
      {
        id: "p1",
        fileName: "Normal.cur",
        relativePath: "Normal.cur",
        fileSize: ptrBytes.length,
        status: "parsed",
        animation: ptrAnim,
        rawSizes: [32],
        assignedRole: "left_ptr",
        matchSource: "filename",
        isExtra: false,
      },
      {
        id: "d1",
        fileName: "Diag1.cur",
        relativePath: "Diag1.cur",
        fileSize: diagBytes.length,
        status: "parsed",
        animation: diagAnim,
        rawSizes: [32],
        assignedRole: "fd_double_arrow",
        matchSource: "manual",
        isExtra: false,
      },
    ];

    const summary = await buildThemeArchive(items, {
      themeName: "LeftyTest",
      comment: "Upscaled & mirrored",
      author: "Tester",
      linuxFriendly: true,
      targetSizes: [24, 32, 48, 64],
      fitMode: "pad",
      allowUpscaling: true,
      upscaleAlgorithm: "scale2x",
      downscaleAlgorithm: "nearest",
      mirrorLeftHanded: true,
    });

    const zip = await JSZip.loadAsync(await summary.zipBlob.arrayBuffer());
    const root = "LeftyTest-Linux";

    expect(summary.cursors).toEqual(["bd_double_arrow", "left_ptr"]);
    expect(zip.file(`${root}/cursors/left_ptr`)).toBeTruthy();
    expect(zip.file(`${root}/cursors/bd_double_arrow`)).toBeTruthy();
    expect(zip.file(`${root}/cursors/fd_double_arrow`)).toBeNull();

    const leftPtrHeader = inspectXcursorHeader(
      await zip.file(`${root}/cursors/left_ptr`)!.async("uint8array")
    );
    expect(leftPtrHeader.valid).toBe(true);
    expect(leftPtrHeader.sizes).toEqual([24, 32, 48, 64]);

    const meta = JSON.parse(
      (await zip.file(`${root}/metadata.json`)?.async("string")) ?? "{}"
    );
    expect(meta.fit_mode).toBe("pad");
    expect(meta.allow_upscaling).toBe(true);
    expect(meta.mirror_left_handed).toBe(true);
    expect(meta.target_sizes).toEqual([24, 32, 48, 64]);
  });

  it("exports chosen duplicate winner to cursors/, moves loser to extras/ with _2 suffix, and respects logical primaryByRole with mirrorLeftHanded", async () => {
    const redBytes = buildBmp32Cur(
      createSolidRgba(32, 32, 255, 0, 0, 255),
      32,
      32
    );
    const blueBytes = buildBmp32Cur(
      createSolidRgba(32, 32, 0, 0, 255, 255),
      32,
      32
    );
    const greenBytes = buildBmp32Cur(
      createSolidRgba(32, 32, 0, 255, 0, 255),
      32,
      32
    );
    const yellowBytes = buildBmp32Cur(
      createSolidRgba(32, 32, 255, 255, 0, 255),
      32,
      32
    );

    const [redAnim, blueAnim, greenAnim, yellowAnim] = await Promise.all([
      readCursorBytes(redBytes),
      readCursorBytes(blueBytes),
      readCursorBytes(greenBytes),
      readCursorBytes(yellowBytes),
    ]);

    const items: LoadedCursorItem[] = [
      {
        id: "red-normal",
        fileName: "Normal.cur",
        relativePath: "A/Normal.cur",
        fileSize: redBytes.length,
        status: "parsed",
        animation: redAnim,
        rawSizes: [32],
        assignedRole: "left_ptr",
        matchSource: "filename",
        isExtra: false,
      },
      {
        id: "blue-normal",
        fileName: "Normal.cur",
        relativePath: "B/Normal.cur",
        fileSize: blueBytes.length,
        status: "parsed",
        animation: blueAnim,
        rawSizes: [32],
        assignedRole: "left_ptr",
        matchSource: "filename",
        isExtra: false,
      },
      {
        id: "green-diag",
        fileName: "DiagA.cur",
        relativePath: "DiagA.cur",
        fileSize: greenBytes.length,
        status: "parsed",
        animation: greenAnim,
        rawSizes: [32],
        assignedRole: "fd_double_arrow",
        matchSource: "manual",
        isExtra: false,
      },
      {
        id: "yellow-diag",
        fileName: "DiagB.cur",
        relativePath: "DiagB.cur",
        fileSize: yellowBytes.length,
        status: "parsed",
        animation: yellowAnim,
        rawSizes: [32],
        assignedRole: "fd_double_arrow",
        matchSource: "manual",
        isExtra: false,
      },
    ];

    // Expected standalone single-cursor exports for byte-exact comparison
    const expectedBlueZip = await JSZip.loadAsync(
      await (
        await buildThemeArchive([items[1]], {
          themeName: "RefBlue",
          comment: "",
          author: "",
          linuxFriendly: true,
          targetSizes: [32],
          mirrorLeftHanded: true,
        })
      ).zipBlob.arrayBuffer()
    );
    const expectedRedZip = await JSZip.loadAsync(
      await (
        await buildThemeArchive([items[0]], {
          themeName: "RefRed",
          comment: "",
          author: "",
          linuxFriendly: true,
          targetSizes: [32],
          mirrorLeftHanded: true,
        })
      ).zipBlob.arrayBuffer()
    );
    const expectedYellowDiagZip = await JSZip.loadAsync(
      await (
        await buildThemeArchive([items[3]], {
          themeName: "RefYellow",
          comment: "",
          author: "",
          linuxFriendly: true,
          targetSizes: [32],
          mirrorLeftHanded: true,
        })
      ).zipBlob.arrayBuffer()
    );

    const summary = await buildThemeArchive(items, {
      themeName: "DupPrimary",
      comment: "Primary selection test",
      author: "Tester",
      linuxFriendly: true,
      targetSizes: [32],
      mirrorLeftHanded: true,
      primaryByRole: {
        left_ptr: "blue-normal",
        fd_double_arrow: "yellow-diag",
      },
    });

    const zip = await JSZip.loadAsync(await summary.zipBlob.arrayBuffer());
    const root = "DupPrimary-Linux";

    const actualLeftPtr = await zip
      .file(`${root}/cursors/left_ptr`)!
      .async("uint8array");
    const expectedBlue = await expectedBlueZip
      .file("RefBlue-Linux/cursors/left_ptr")!
      .async("uint8array");
    expect(Buffer.from(actualLeftPtr).equals(Buffer.from(expectedBlue))).toBe(
      true
    );

    // Same sanitized stem as winner ("normal") -> loser becomes extras/normal_2
    expect(summary.extras).toContain("normal_2");
    const actualExtraNormal = await zip
      .file(`${root}/extras/normal_2`)!
      .async("uint8array");
    const expectedRed = await expectedRedZip
      .file("RefRed-Linux/cursors/left_ptr")!
      .async("uint8array");
    expect(
      Buffer.from(actualExtraNormal).equals(Buffer.from(expectedRed))
    ).toBe(true);

    // Logical fd_double_arrow primary ("yellow-diag") exports to mirrored bd_double_arrow
    const actualMirroredDiag = await zip
      .file(`${root}/cursors/bd_double_arrow`)!
      .async("uint8array");
    const expectedYellowDiag = await expectedYellowDiagZip
      .file("RefYellow-Linux/cursors/bd_double_arrow")!
      .async("uint8array");
    expect(
      Buffer.from(actualMirroredDiag).equals(Buffer.from(expectedYellowDiag))
    ).toBe(true);
    expect(summary.extras).toContain("diaga");
  });

  it("exports XCursor binary matching effective-pipeline for ping-pong, speed, excluded frames, autoTrim, and scalingOverride", async () => {
    const mkFrame = (r: number, delayMs: number) => {
      const px = new Uint8ClampedArray(48 * 48 * 4);
      for (let y = 8; y < 32; y++) {
        for (let x = 8; x < 32; x++) {
          const i = (y * 48 + x) * 4;
          px[i] = r;
          px[i + 1] = 150;
          px[i + 2] = 60;
          px[i + 3] = 255;
        }
      }
      return {
        width: 48,
        height: 48,
        hotspotX: 10,
        hotspotY: 11,
        delayMs,
        rgbaPixels: px,
      };
    };

    const editedItem: LoadedCursorItem = {
      id: "anim-edit-1",
      fileName: "Busy.ani",
      relativePath: "Busy.ani",
      fileSize: 2048,
      status: "parsed",
      rawSizes: [48],
      detectedRole: "watch",
      assignedRole: "watch",
      matchSource: "filename",
      isExtra: false,
      scalingOverride: "nearest",
      animationEdits: {
        speedMultiplier: 2,
        loopMode: "ping-pong",
        excludedFrameIndices: [1],
        autoTrim: true,
      },
      animation: {
        sourceFormat: "ANI",
        jifRate: 6,
        sizes: [
          {
            nominalSize: 48,
            frames: [
              mkFrame(10, 100),
              mkFrame(80, 100), // excluded
              mkFrame(150, 120),
              mkFrame(220, 80),
            ],
          },
        ],
      },
    };

    const summary = await buildThemeArchive([editedItem], {
      themeName: "AnimEditsTest",
      comment: "",
      author: "",
      linuxFriendly: true,
      targetSizes: [24],
      allowUpscaling: false,
    });

    const zip = await JSZip.loadAsync(await summary.zipBlob.arrayBuffer());
    const xcurBytes = await zip
      .file("AnimEditsTest-Linux/cursors/watch")!
      .async("uint8array");
    const view = new DataView(
      xcurBytes.buffer,
      xcurBytes.byteOffset,
      xcurBytes.byteLength
    );
    expect(String.fromCharCode(...xcurBytes.slice(0, 4))).toBe("Xcur");
    const ntoc = view.getUint32(12, true);
    // Active raw indices [0, 2, 3] -> ping-pong [0, 2, 3, 2] => 4 image chunks
    expect(ntoc).toBe(4);
    const delays: number[] = [];
    const dims: Array<[number, number]> = [];
    const hotspots: Array<[number, number]> = [];
    for (let i = 0; i < ntoc; i++) {
      const tocPos = 16 + i * 12;
      const chunkPos = view.getUint32(tocPos + 8, true);
      const w = view.getUint32(chunkPos + 16, true);
      const h = view.getUint32(chunkPos + 20, true);
      const hx = view.getUint32(chunkPos + 24, true);
      const hy = view.getUint32(chunkPos + 28, true);
      const delay = view.getUint32(chunkPos + 32, true);
      dims.push([w, h]);
      hotspots.push([hx, hy]);
      delays.push(delay);
    }
    expect(dims).toEqual([
      [24, 24],
      [24, 24],
      [24, 24],
      [24, 24],
    ]);
    // hotspot (10,11) - trim offset (8,8) = (2,3)
    expect(hotspots).toEqual([
      [2, 3],
      [2, 3],
      [2, 3],
      [2, 3],
    ]);
    // speedMultiplier 2 on raw delays [100, 120, 80, 120]
    expect(delays).toEqual([50, 60, 40, 60]);
  });

  it("exports all 15 valid XCursor files when partial pack uses Auto-Fill smart plus invertRgb and Auto Outline", async () => {
    const px = new Uint8ClampedArray(32 * 32 * 4);
    for (let y = 10; y < 22; y++) {
      for (let x = 10; x < 22; x++) {
        const i = (y * 32 + x) * 4;
        px[i] = 10;
        px[i + 1] = 20;
        px[i + 2] = 30;
        px[i + 3] = 255;
      }
    }
    const baseItem: LoadedCursorItem = {
      id: "partial-ptr",
      fileName: "Normal.cur",
      relativePath: "Normal.cur",
      fileSize: px.byteLength,
      status: "parsed",
      rawSizes: [32],
      detectedRole: "left_ptr",
      assignedRole: "left_ptr",
      matchSource: "filename",
      isExtra: false,
      pixelEffects: {
        invertRgb: true,
        outlineMode: "light",
        outlineColor: "#FFFFFF",
        outlineWidth: 1,
        outlineConnectivity: 4,
      },
      animation: {
        sourceFormat: "CUR",
        sizes: [
          {
            nominalSize: 32,
            frames: [
              {
                width: 32,
                height: 32,
                hotspotX: 10,
                hotspotY: 10,
                delayMs: 0,
                rgbaPixels: px,
              },
            ],
          },
        ],
      },
    };

    const filled = generateFallbackItems([baseItem], "smart");
    expect(filled.addedItems).toHaveLength(14);
    const allItems = [baseItem, ...filled.addedItems];

    const summary = await buildThemeArchive(allItems, {
      themeName: "FilledEffectsTest",
      comment: "Auto-fill and effects test",
      author: "",
      inherits: "Adwaita",
      linuxFriendly: true,
      targetSizes: [32],
      allowUpscaling: false,
    });

    expect(summary.cursorCount).toBe(15);
    expect(summary.indexThemeContent).toContain("Inherits=Adwaita");

    const zip = await JSZip.loadAsync(await summary.zipBlob.arrayBuffer());
    const root = "FilledEffectsTest-Linux";
    for (const role of AUTO_FILL_ROLES) {
      const entry = zip.file(`${root}/cursors/${role}`);
      expect(entry, `Missing exported cursor for ${role}`).toBeTruthy();
      const bytes = await entry!.async("uint8array");
      const header = inspectXcursorHeader(bytes);
      expect(header.valid, `Invalid XCursor header for ${role}`).toBe(true);
      expect(header.sizes).toEqual([32]);
    }
  });

  it.skipIf(!hasBash)(
    "prints Available sizes and DE-aware activation commands in install.sh across Hyprland, GNOME, KDE, and fallback",
    async () => {
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "nkx-de-install-"));
      try {
        const cur = await readCursorBytes(
          buildBmp32Cur(createSolidRgba(48, 48, 43, 89, 255, 255), 48, 48)
        );
        const items: LoadedCursorItem[] = [
          {
            id: "1",
            fileName: "Normal.cur",
            relativePath: "Normal.cur",
            fileSize: 120,
            status: "parsed",
            animation: cur,
            rawSizes: [48],
            assignedRole: "left_ptr",
            matchSource: "filename",
            isExtra: false,
          },
        ];

        const summary = await buildThemeArchive(items, {
          themeName: "It's DE Theme",
          comment: "DE commands test",
          author: "Tester",
          linuxFriendly: true,
          targetSizes: [24, 32, 48],
        });

        const srcDir = path.join(tmpRoot, "src");
        const xdgDataHome = path.join(tmpRoot, "xdg");
        fs.mkdirSync(srcDir, { recursive: true });
        fs.mkdirSync(xdgDataHome, { recursive: true });
        const extractedDir = await extractSummaryToDir(summary.zipBlob, srcDir);
        const scriptPath = path.join(extractedDir, "install.sh");

        const syntax = spawnSync("bash", ["-n", scriptPath], { encoding: "utf8" });
        expect(syntax.status, syntax.stderr).toBe(0);

        const baseEnv = {
          ...process.env,
          XDG_DATA_HOME: xdgDataHome,
          HYPRLAND_INSTANCE_SIGNATURE: "",
          NIRI_SOCKET: "",
          XDG_CURRENT_DESKTOP: "",
          KDE_FULL_SESSION: "",
        };

        const hyprOut = spawnSync("bash", [scriptPath, "--force"], {
          env: { ...baseEnv, HYPRLAND_INSTANCE_SIGNATURE: "sig-123" },
          encoding: "utf8",
        });
        expect(hyprOut.status, hyprOut.stderr).toBe(0);
        expect(hyprOut.stdout).toContain("Available sizes: 24px, 32px, 48px");
        expect(hyprOut.stdout).toContain("hyprctl setcursor 'It'\\''s-DE-Theme' 32");

        const niriSocketOut = spawnSync("bash", [scriptPath, "--force"], {
          env: { ...baseEnv, NIRI_SOCKET: "/run/user/1000/niri.sock" },
          encoding: "utf8",
        });
        expect(niriSocketOut.status, niriSocketOut.stderr).toBe(0);
        expect(niriSocketOut.stdout).toContain("Detected Niri session");
        expect(niriSocketOut.stdout).toContain('xcursor-theme "It\'s-DE-Theme"');
        expect(niriSocketOut.stdout).toContain("xcursor-size 32");
        expect(niriSocketOut.stdout).toContain("niri validate");

        const niriDesktopOut = spawnSync("bash", [scriptPath, "--force"], {
          env: { ...baseEnv, XDG_CURRENT_DESKTOP: "niri" },
          encoding: "utf8",
        });
        expect(niriDesktopOut.status, niriDesktopOut.stderr).toBe(0);
        expect(niriDesktopOut.stdout).toContain("Detected Niri session");
        expect(niriDesktopOut.stdout).toContain("~/.config/niri/config.kdl");

        const gnomeOut = spawnSync("bash", [scriptPath, "--force"], {
          env: { ...baseEnv, XDG_CURRENT_DESKTOP: "ubuntu:GNOME" },
          encoding: "utf8",
        });
        expect(gnomeOut.status, gnomeOut.stderr).toBe(0);
        expect(gnomeOut.stdout).toContain(
          "gsettings set org.gnome.desktop.interface cursor-theme 'It'\\''s-DE-Theme'"
        );
        expect(gnomeOut.stdout).toContain(
          "gsettings set org.gnome.desktop.interface cursor-size 32"
        );

        const kdeOut = spawnSync("bash", [scriptPath, "--force"], {
          env: { ...baseEnv, XDG_CURRENT_DESKTOP: "KDE", KDE_FULL_SESSION: "true" },
          encoding: "utf8",
        });
        expect(kdeOut.status, kdeOut.stderr).toBe(0);
        expect(kdeOut.stdout).toContain("kcminputrc --group Mouse --key cursorTheme 'It'\\''s-DE-Theme'");

        const fallbackOut = spawnSync("bash", [scriptPath, "--force"], {
          env: baseEnv,
          encoding: "utf8",
        });
        expect(fallbackOut.status, fallbackOut.stderr).toBe(0);
        expect(fallbackOut.stdout).toContain("Available sizes: 24px, 32px, 48px");
        expect(fallbackOut.stdout).toContain("hyprctl setcursor 'It'\\''s-DE-Theme' 32");
        expect(fallbackOut.stdout).toContain('Niri:     add cursor { xcursor-theme "It\'s-DE-Theme"; xcursor-size 32; }');
        expect(fallbackOut.stdout).toContain("gsettings set org.gnome.desktop.interface cursor-theme");
      } finally {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
      }
    }
  );
});
