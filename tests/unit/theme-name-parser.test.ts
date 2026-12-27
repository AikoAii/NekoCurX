import { describe, expect, it } from "vitest";
import { parseImportedThemeName } from "@/lib/nkx/theme-name-parser";

describe("parseImportedThemeName", () => {
  it("strips .zip extension, trailing noise tags, and cursor pack suffixes cleanly", () => {
    expect(parseImportedThemeName("Shima-Rin-Cursor-Pack.zip")).toEqual({
      themeName: "Shima-Rin",
    });
    expect(
      parseImportedThemeName("Sakura Cursor Theme (Windows) [v1.0].zip")
    ).toEqual({
      themeName: "Sakura",
    });
    expect(parseImportedThemeName("Bibata_Modern_Cursors/")).toEqual({
      themeName: "Bibata_Modern",
    });
  });

  it("extracts trailing author names when formatted with by / (by ...)", () => {
    expect(
      parseImportedThemeName("Sakura Cursor Theme by AikoAii (Windows) [v1.0].zip")
    ).toEqual({
      themeName: "Sakura",
      suggestedAuthor: "AikoAii",
    });

    expect(
      parseImportedThemeName("Midnight Cat Cursors (by NekoDev) [2.1].zip")
    ).toEqual({
      themeName: "Midnight Cat",
      suggestedAuthor: "NekoDev",
    });

    expect(
      parseImportedThemeName("Kitsune [v1.2] by Hana Studio (Win11).zip")
    ).toEqual({
      themeName: "Kitsune",
      suggestedAuthor: "Hana Studio",
    });

    expect(
      parseImportedThemeName("Bocchi the Cursor Pack by nokia_yari.zip")
    ).toEqual({
      themeName: "Bocchi",
      suggestedAuthor: "nokia_yari",
    });
  });

  it("preserves clean display names and guards against empty or standalone 'the'", () => {
    expect(parseImportedThemeName("Shima Rin")).toEqual({
      themeName: "Shima Rin",
    });
    expect(parseImportedThemeName("Shima Rin.zip")).toEqual({
      themeName: "Shima Rin",
    });
    expect(parseImportedThemeName("The Cat")).toEqual({
      themeName: "The Cat",
    });
    expect(parseImportedThemeName("The Cat.zip")).toEqual({
      themeName: "The Cat",
    });
    expect(parseImportedThemeName("Catppuccin Mocha")).toEqual({
      themeName: "Catppuccin Mocha",
    });
    expect(parseImportedThemeName("The Cursor Pack.zip")).toEqual({
      themeName: "The Cursor Pack",
    });
    expect(parseImportedThemeName("Cursor Pack.zip").themeName.length).toBeGreaterThan(0);
    expect(parseImportedThemeName("(Windows) [v1.0].zip").themeName.length).toBeGreaterThan(0);
    expect(parseImportedThemeName("")).toEqual({
      themeName: "ConvertedTheme",
    });
  });
});
