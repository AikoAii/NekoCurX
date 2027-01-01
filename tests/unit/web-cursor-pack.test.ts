import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  buildWebCursorPack,
  escapeHtml,
} from "@/lib/nkx/web-cursor-pack";
import type { CursorFrame, LoadedCursorItem, ThemeBuildOptions } from "@/lib/nkx/types";

const STUB_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function stubEncodePng(_frame: CursorFrame): Promise<Uint8Array> {
  return STUB_PNG;
}

function makeItem(
  role: string,
  options?: { animated?: boolean; hotspotX?: number; hotspotY?: number; fallback?: boolean }
): LoadedCursorItem {
  const size = 32;
  const makeFrame = (delayMs: number) => ({
    width: size,
    height: size,
    hotspotX: options?.hotspotX ?? 3,
    hotspotY: options?.hotspotY ?? 5,
    delayMs,
    rgbaPixels: new Uint8ClampedArray(size * size * 4),
  });

  return {
    id: `item-${role}`,
    fileName: `${role}.cur`,
    relativePath: `${role}.cur`,
    fileSize: 512,
    status: "parsed",
    assignedRole: role,
    matchSource: options?.fallback ? "fallback" : "filename",
    isGeneratedFallback: options?.fallback,
    isExtra: false,
    animation: {
      sourceFormat: options?.animated ? "ANI" : "CUR",
      numSteps: options?.animated ? 3 : 1,
      sizes: [
        {
          nominalSize: size,
          frames: options?.animated
            ? [makeFrame(120), makeFrame(150), makeFrame(90)]
            : [makeFrame(0)],
        },
      ],
    },
  };
}

describe("web-cursor-pack generator", () => {
  it("escapes untrusted HTML text safely against XSS", () => {
    const escaped = escapeHtml(`<script>alert("x'&")</script>`);
    expect(escaped).toBe(
      "&lt;script&gt;alert(&quot;x&#39;&amp;&quot;)&lt;/script&gt;"
    );
    expect(escaped).not.toContain("<script>");
  });

  it("packages static + animated PNGs, cursors.css, cursors-animate.js, XSS-safe demo.html, and README.txt", async () => {
    const items = [
      makeItem("left_ptr", { hotspotX: 2, hotspotY: 4 }),
      makeItem("watch", { animated: true, hotspotX: 16, hotspotY: 16 }),
      makeItem("fd_double_arrow", { hotspotX: 8, hotspotY: 8 }),
      makeItem("hand2", { fallback: true, hotspotX: 6, hotspotY: 2 }),
    ];
    const options: ThemeBuildOptions = {
      themeName: `<script>alert(1)</script>`,
      author: `"Bad"&<Author>`,
      comment: "Web test",
      linuxFriendly: true,
      targetSizes: [32],
      mirrorLeftHanded: true,
    };

    const result = await buildWebCursorPack(items, options, 32, stubEncodePng);
    expect(result.fileName).toMatch(/-Web\.zip$/);
    expect(result.sizePx).toBe(32);

    // Load archive back with JSZip
    const zip = await JSZip.loadAsync(await result.zipBlob.arrayBuffer());
    const files = Object.keys(zip.files);

    // Static fallback + animated frame files
    expect(files).toContain("cursors/left_ptr.png");
    expect(files).toContain("cursors/watch.png");
    expect(files).toContain("cursors/watch-0.png");
    expect(files).toContain("cursors/watch-1.png");
    expect(files).toContain("cursors/watch-2.png");
    // Left-handed swap: logical fd_double_arrow exported as bd_double_arrow
    expect(files).toContain("cursors/bd_double_arrow.png");
    expect(files).toContain("cursors/hand2.png");

    expect(files).toContain("cursors.css");
    expect(files).toContain("cursors-animate.js");
    expect(files).toContain("demo.html");
    expect(files).toContain("README.txt");

    // Verify CSS rules include mirrored hotspotX (31 - x) & keyword fallback
    expect(result.cssContent).toContain('.nkx-left_ptr { cursor: url("./cursors/left_ptr.png") 29 4, default; }');
    expect(result.cssContent).toContain('.nkx-watch { cursor: url("./cursors/watch.png") 15 16, wait; }');
    expect(result.cssContent).toContain('.nkx-hand2 { cursor: url("./cursors/hand2.png") 25 2, pointer; }');
    // Left-handed horizontal mirror flips hotspotX=8 in 32px frame -> 23
    expect(result.cssContent).toContain('.nkx-bd_double_arrow { cursor: url("./cursors/bd_double_arrow.png") 23 8, nesw-resize; }');

    // Verify animation helper respects prefers-reduced-motion and has no eval
    expect(result.animateJsContent).toContain("prefers-reduced-motion: reduce");
    expect(result.animateJsContent).not.toContain("eval(");
    expect(result.animateJsContent).toContain("./cursors/watch-1.png");
    expect(result.animateJsContent).toContain("150");

    // Verify XSS escaping in demo.html
    expect(result.demoHtmlContent).not.toContain("<script>alert(1)</script>");
    expect(result.demoHtmlContent).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(result.demoHtmlContent).toContain("&quot;Bad&quot;&amp;&lt;Author&gt;");
    expect(result.demoHtmlContent).toContain("Fallback");
  });

  it("uses hyphenated safeFolderName for ZIP filename while keeping spaces in demo.html display title", async () => {
    const result = await buildWebCursorPack(
      [makeItem("left_ptr")],
      {
        themeName: "Shima Rin",
        author: "Aiko",
        comment: "",
        linuxFriendly: true,
        targetSizes: [32],
      },
      32,
      stubEncodePng
    );
    expect(result.fileName).toBe("Shima-Rin-Web.zip");
    expect(result.demoHtmlContent).toContain("<h1>Shima Rin</h1>");
  });

  it("escapes CSS comment terminators inside themeName in cursors.css", async () => {
    const result = await buildWebCursorPack(
      [makeItem("left_ptr")],
      {
        themeName: "Evil */ body{display:none} /*",
        author: "Aiko",
        comment: "",
        linuxFriendly: true,
        targetSizes: [32],
      },
      32,
      stubEncodePng
    );
    expect(result.cssContent.split("\n")[0]).not.toContain("*/ body");
    expect(result.cssContent.split("\n")[0]).toContain("* / body");
  });
});
