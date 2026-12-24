import { describe, expect, it } from "vitest";
import {
  INSTALL_TARGETS,
  XCURSOR_FORMAT_NOTE,
  buildQuickInstallCommand,
} from "@/lib/install-guides";
import { safeFolderName } from "@/lib/nkx/theme-builder";

describe("install-guides", () => {
  it("exposes all 4 targets with non-empty guide definitions", () => {
    expect(INSTALL_TARGETS.map((t) => t.id)).toEqual([
      "hyprland",
      "gnome",
      "kde",
      "x11",
    ]);
    for (const target of INSTALL_TARGETS) {
      expect(target.steps.length).toBeGreaterThanOrEqual(2);
      expect(target.note.trim().length).toBeGreaterThan(0);
      expect(target.buildGuideCode("MyTheme")).toContain(
        'unzip "MyTheme-Linux.zip" && cd "MyTheme-Linux"'
      );
    }
    expect(XCURSOR_FORMAT_NOTE).toBe(
      "Exports XCursor 1.0 themes (not native Hyprcursor format)."
    );
  });

  it("emits cd '<sanitized>-Linux' matching safeFolderName for all 4 targets", () => {
    const names = [
      "NekoPlaywright",
      "Shima Rin Pack",
      "Bob's Cursor Theme",
      "Risk$(id)`uname`",
    ];

    for (const rawName of names) {
      const safe = safeFolderName(rawName);
      const expectedFolder = `${safe}-Linux`;
      const expectedZip = `${expectedFolder}.zip`;

      for (const target of INSTALL_TARGETS) {
        const cmd = buildQuickInstallCommand(target.id, rawName);
        expect(cmd).toContain(`unzip "${expectedZip}" && cd "${expectedFolder}"`);
        expect(cmd).toContain("bash ./install.sh");
      }
    }
  });

  it("escapes single quotes safely for gsettings and Xresources commands", () => {
    const gnomeCmd = buildQuickInstallCommand("gnome", "Bob's Theme");
    expect(gnomeCmd).toContain("cursor-theme 'Bob'\\''s Theme'");

    const x11Cmd = buildQuickInstallCommand("x11", "Bob's Theme");
    expect(x11Cmd).toContain("'Bob'\\''s Theme'");
    expect(x11Cmd).toContain("xrdb -merge ~/.Xresources");
  });

  it("neutralizes $() command substitution via safeFolderName before quoting", () => {
    const cmd = buildQuickInstallCommand("hyprland", "Foo$(touch /tmp/pwn)");
    expect(cmd).not.toContain("$(");
    expect(cmd).toContain('cd "Foo-(touch -tmp-pwn)-Linux"');
  });
});
