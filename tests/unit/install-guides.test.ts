import { describe, expect, it } from "vitest";
import {
  INSTALL_TARGETS,
  XCURSOR_FORMAT_NOTE,
  buildQuickInstallCommand,
  getInstallTarget,
  quoteKdlString,
} from "@/lib/install-guides";
import { safeFolderName } from "@/lib/nkx/theme-builder";

describe("install-guides", () => {
  it("exposes all 7 targets including niri, flatpak, and nixos with non-empty definitions", () => {
    expect(INSTALL_TARGETS.map((t) => t.id)).toEqual([
      "hyprland",
      "niri",
      "gnome",
      "kde",
      "x11",
      "flatpak",
      "nixos",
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

  it("moves Flatpak override to dedicated Flatpak tab and includes NixOS Home Manager snippet", () => {
    const gnomeCode = getInstallTarget("gnome").buildGuideCode("MyTheme");
    expect(gnomeCode).not.toContain("flatpak override");
    expect(getInstallTarget("gnome").note).toContain("Flatpak");

    const flatpakCode = getInstallTarget("flatpak").buildGuideCode("MyTheme");
    expect(flatpakCode).toContain(
      "flatpak override --user --filesystem=xdg-data/icons:ro"
    );
    expect(flatpakCode).toContain(
      "flatpak override --user --nofilesystem=xdg-data/icons:ro"
    );

    const nixosCode = getInstallTarget("nixos").buildGuideCode("MyTheme");
    expect(nixosCode).toContain("home.pointerCursor");
    expect(nixosCode).toContain("gtk.enable = true;");
    expect(nixosCode).toContain("x11.enable = true;");
    expect(nixosCode).toContain("Silverblue");
  });

  it("provides Niri KDL cursor config snippet and validation command", () => {
    const niriTarget = getInstallTarget("niri");
    expect(niriTarget.label).toBe("Niri / Wayland");
    expect(niriTarget.shortLabel).toBe("Niri");

    const niriCode = niriTarget.buildGuideCode("MyTheme");
    expect(niriCode).toContain("~/.config/niri/config.kdl");
    expect(niriCode).toContain('xcursor-theme "MyTheme"');
    expect(niriCode).toContain("xcursor-size 32");
    expect(niriCode).toContain("niri validate");
    expect(niriCode).not.toContain("gsettings");

    const quickCmd = buildQuickInstallCommand("niri", "Shima Rin");
    expect(quickCmd).toContain('unzip "Shima-Rin-Linux.zip" && cd "Shima-Rin-Linux"');
    expect(quickCmd).toContain("bash ./install.sh");
    expect(quickCmd).toContain('xcursor-theme "Shima-Rin"; xcursor-size 32;');
  });

  it("emits cd '<sanitized>-Linux' matching safeFolderName for all 7 targets", () => {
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
    expect(gnomeCmd).toContain("cursor-theme 'Bob'\\''s-Theme'");

    const x11Cmd = buildQuickInstallCommand("x11", "Bob's Theme");
    expect(x11Cmd).toContain("'Bob'\\''s-Theme'");
    expect(x11Cmd).toContain("xrdb -merge ~/.Xresources");
  });

  it("neutralizes $() command substitution via safeFolderName before quoting", () => {
    const cmd = buildQuickInstallCommand("hyprland", "Foo$(touch /tmp/pwn)");
    expect(cmd).not.toContain("$(");
    expect(cmd).toContain('cd "Foo-(touch-tmp-pwn)-Linux"');

    const niriCmd = buildQuickInstallCommand("niri", "Foo$(touch /tmp/pwn)");
    expect(niriCmd).not.toContain("$(");
    expect(niriCmd).toContain('xcursor-theme "Foo-(touch-tmp-pwn)"');
  });

  it("escapes backslashes, quotes, CR/LF, and control chars in quoteKdlString", () => {
    expect(quoteKdlString('A\\B"C\r\nD\x00E')).toBe('"A\\\\B\\"C\\r\\nDE"');
  });
});
