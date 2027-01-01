import JSZip from "jszip";
import { SIMULATOR_CSS_FALLBACKS } from "./desktop-sim";
import { resolveEffectiveCursorAnimation } from "./effective-pipeline";
import { getRoleLabel } from "./role-labels";
import { resolvePrimaryItemsByRole } from "./role-matcher";
import { safeFolderName, stripIniLineBreaks } from "./shell-utils";
import { CORE_SLOT_ROLES } from "./slot-board";
import { mapRoleForHandedness } from "./transforms";
import type { CursorFrame, LoadedCursorItem, ThemeBuildOptions } from "./types";

export const WEB_CURSOR_SIZES = [24, 32, 48, 64] as const;
export type WebCursorSize = (typeof WEB_CURSOR_SIZES)[number];
export const DEFAULT_WEB_CURSOR_SIZE: WebCursorSize = 32;

export interface ExportedWebCursorRole {
  logicalRole: string;
  exportRole: string;
  label: string;
  cssKeyword: string;
  fileName: string;
  frameFiles: string[];
  delaysMs: number[];
  hotspotX: number;
  hotspotY: number;
  width: number;
  height: number;
  isAnimated: boolean;
  isFallback: boolean;
}

export interface WebCursorPackResult {
  fileName: string;
  sizePx: number;
  roles: ExportedWebCursorRole[];
  zipBlob: Blob;
  cssContent: string;
  animateJsContent: string;
  demoHtmlContent: string;
  readmeContent: string;
}

export type EncodeFramePngFn = (frame: CursorFrame) => Promise<Uint8Array>;

/** Escapes arbitrary user-provided strings before inserting into HTML. */
export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeZipSegment(name: string): string {
  const cleaned = safeFolderName(name).replace(/\s+/g, "_");
  return cleaned.replace(/[^a-zA-Z0-9._-]/g, "_") || "cursor";
}

function pickClosestEffectiveSize(
  sizes: ReadonlyArray<{ nominalSize: number; frames: ReadonlyArray<CursorFrame> }>,
  requested: number
): number {
  if (sizes.length === 0) return -1;
  const exact = sizes.findIndex(
    (s) => s.nominalSize === requested && s.frames.length > 0
  );
  if (exact >= 0) return exact;

  let bestIdx = -1;
  let bestDist = Infinity;
  let bestSize = -1;
  for (let i = 0; i < sizes.length; i++) {
    const s = sizes[i];
    if (s.frames.length === 0) continue;
    const dist = Math.abs(s.nominalSize - requested);
    if (dist < bestDist || (dist === bestDist && s.nominalSize < bestSize)) {
      bestDist = dist;
      bestIdx = i;
      bestSize = s.nominalSize;
    }
  }
  return bestIdx;
}

/** Default browser Canvas 2D RGBA -> PNG encoder. */
export async function encodeFrameToPngBrowser(
  frame: CursorFrame
): Promise<Uint8Array> {
  const canvas = document.createElement("canvas");
  canvas.width = frame.width;
  canvas.height = frame.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable for PNG encoding.");
  }
  const copy = new Uint8ClampedArray(frame.rgbaPixels.length);
  copy.set(frame.rgbaPixels);
  ctx.putImageData(new ImageData(copy, frame.width, frame.height), 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((out) => {
      if (out) resolve(out);
      else reject(new Error("Failed to encode cursor frame as PNG."));
    }, "image/png");
  });
  return new Uint8Array(await blob.arrayBuffer());
}

/** Builds clean ready-to-paste CSS cursor rules and utility classes. */
export function buildWebCursorCss(
  roles: ReadonlyArray<ExportedWebCursorRole>,
  themeName: string
): string {
  const safeTitle = (stripIniLineBreaks(themeName) || "ConvertedTheme").replace(
    /\*\//g,
    "* /"
  );
  const lines: string[] = [
    `/* ${safeTitle} — Web Cursor Pack generated locally by NekoCurX */`,
    `/* Drop this file and ./cursors/ into your website static directory. */`,
    "",
  ];

  const defaultRole = roles.find((r) => r.logicalRole === "left_ptr");
  if (defaultRole) {
    lines.push(
      ":root {",
      `  --nkx-cursor-default: url("./cursors/${defaultRole.fileName}") ${defaultRole.hotspotX} ${defaultRole.hotspotY}, ${defaultRole.cssKeyword};`,
      "}",
      ""
    );
  }

  for (const r of roles) {
    const cls = `.nkx-${r.exportRole}`;
    lines.push(
      `${cls} { cursor: url("./cursors/${r.fileName}") ${r.hotspotX} ${r.hotspotY}, ${r.cssKeyword}; }`
    );
  }

  lines.push(
    "",
    "/* Convenience element defaults */"
  );
  if (defaultRole) {
    lines.push(
      `html, body { cursor: url("./cursors/${defaultRole.fileName}") ${defaultRole.hotspotX} ${defaultRole.hotspotY}, default; }`
    );
  }
  const pointerRole = roles.find((r) => r.logicalRole === "hand2");
  if (pointerRole) {
    lines.push(
      `a, button, [role="button"] { cursor: url("./cursors/${pointerRole.fileName}") ${pointerRole.hotspotX} ${pointerRole.hotspotY}, pointer; }`
    );
  }
  const textRole = roles.find((r) => r.logicalRole === "xterm");
  if (textRole) {
    lines.push(
      `input[type="text"], textarea, [contenteditable="true"] { cursor: url("./cursors/${textRole.fileName}") ${textRole.hotspotX} ${textRole.hotspotY}, text; }`
    );
  }
  lines.push("");
  return lines.join("\n");
}

/**
 * Generates a lightweight zero-dependency JS helper for animating `.ani` roles
 * using `setTimeout` + per-frame `delayMs` while honoring `prefers-reduced-motion`.
 * Contains no `eval` or dynamic code execution.
 */
export function buildWebCursorAnimateJs(
  roles: ReadonlyArray<ExportedWebCursorRole>
): string {
  const manifest = roles
    .filter((r) => r.isAnimated && r.frameFiles.length > 1)
    .map((r) => ({
      role: r.exportRole,
      selector: `.nkx-${r.exportRole}`,
      hotspotX: r.hotspotX,
      hotspotY: r.hotspotY,
      fallback: r.cssKeyword,
      frames: r.frameFiles.map((f) => `./cursors/${f}`),
      delays: r.delaysMs,
    }));

  const serialized = JSON.stringify(manifest, null, 2);

  return `/* NekoCurX Web Cursor Animation Helper — zero dependencies, no eval */
(function () {
  "use strict";
  var ANIMATED_ROLES = ${serialized};
  var activeTimers = new Map();
  var reducedMotionQuery =
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  function isReducedMotion() {
    return Boolean(reducedMotionQuery && reducedMotionQuery.matches);
  }

  function applyCursorUrl(el, url, x, y, fallback) {
    el.style.cursor = 'url("' + url + '") ' + x + " " + y + ", " + fallback;
  }

  function stopElement(el) {
    var entry = activeTimers.get(el);
    if (!entry) return;
    if (entry.timer !== null) {
      window.clearTimeout(entry.timer);
    }
    el.style.cursor = entry.originalCursor || "";
    activeTimers.delete(el);
  }

  function startElement(el, roleDef) {
    stopElement(el);
    if (roleDef.frames.length === 0) return;
    var originalCursor = el.style.cursor || "";
    if (isReducedMotion() || roleDef.frames.length === 1) {
      applyCursorUrl(
        el,
        roleDef.frames[0],
        roleDef.hotspotX,
        roleDef.hotspotY,
        roleDef.fallback
      );
      activeTimers.set(el, { timer: null, originalCursor: originalCursor });
      return;
    }

    var frameIndex = 0;
    var state = { timer: null, originalCursor: originalCursor };
    activeTimers.set(el, state);

    function tick() {
      if (!activeTimers.has(el)) return;
      applyCursorUrl(
        el,
        roleDef.frames[frameIndex],
        roleDef.hotspotX,
        roleDef.hotspotY,
        roleDef.fallback
      );
      var delay = Math.max(16, roleDef.delays[frameIndex] || 100);
      frameIndex = (frameIndex + 1) % roleDef.frames.length;
      state.timer = window.setTimeout(tick, delay);
    }

    tick();
  }

  function stopAll() {
    activeTimers.forEach(function (_entry, el) {
      stopElement(el);
    });
  }

  function bindAll(options) {
    stopAll();
    var enabled = !options || options.animate !== false;
    if (!enabled || typeof document === "undefined") return;

    ANIMATED_ROLES.forEach(function (roleDef) {
      var nodes = document.querySelectorAll(roleDef.selector);
      nodes.forEach(function (el) {
        startElement(el, roleDef);
      });
    });
  }

  if (typeof window !== "undefined") {
    window.NekoCurXAnimate = {
      roles: ANIMATED_ROLES,
      bindAll: bindAll,
      stopAll: stopAll,
      startElement: startElement,
      stopElement: stopElement,
      isReducedMotion: isReducedMotion,
    };
    if (reducedMotionQuery && reducedMotionQuery.addEventListener) {
      reducedMotionQuery.addEventListener("change", function () {
        if (isReducedMotion()) stopAll();
      });
    }
  }
})();
`;
}

/** Builds a standalone XSS-safe Soft Neo-Brutalist demo HTML page. */
export function buildWebCursorDemoHtml(
  roles: ReadonlyArray<ExportedWebCursorRole>,
  themeName: string,
  author: string,
  sizePx: number
): string {
  const safeTheme = escapeHtml(stripIniLineBreaks(themeName) || "ConvertedTheme");
  const safeAuthor = escapeHtml(stripIniLineBreaks(author || ""));
  const animatedCount = roles.filter((r) => r.isAnimated).length;

  const cardsHtml = roles
    .map((r) => {
      const safeExportRole = escapeHtml(r.exportRole);
      const safeLabel = escapeHtml(r.label);
      const safeKeyword = escapeHtml(r.cssKeyword);
      const safeFile = escapeHtml(r.fileName);
      const tags = [
        r.isAnimated ? `<span class="tag">${r.frameFiles.length} frames</span>` : "",
        r.isFallback ? `<span class="tag tag-fb">Fallback</span>` : "",
      ]
        .filter(Boolean)
        .join("");

      return `      <div class="card nkx-${safeExportRole}" tabindex="0">
        <div class="preview">
          <img src="./cursors/${safeFile}" alt="${safeLabel} cursor preview" width="${Math.min(64, r.width)}" height="${Math.min(64, r.height)}" />
        </div>
        <div class="role">${safeExportRole}</div>
        <div class="label">${safeLabel}</div>
        <div class="meta"><code>${safeKeyword}</code> ${tags}</div>
      </div>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTheme} — Web Cursor Pack Demo</title>
  <link rel="stylesheet" href="./cursors.css" />
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --subtle: #f1f5f9;
      --ink: #111318;
      --muted: #334155;
      --border: #111318;
      --accent: #ffe46b;
      --fb-bg: #e0e7ff;
      --fb-ink: #3730a3;
    }
    [data-theme="dark"] {
      --bg: #161b24;
      --surface: #1f2633;
      --subtle: #273040;
      --ink: #f3f5f8;
      --muted: #cbd5e1;
      --border: #0b0e14;
      --accent: #ffe46b;
      --fb-bg: #312e81;
      --fb-ink: #c7d2fe;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      background: var(--bg);
      color: var(--ink);
      font-family: Inter, system-ui, -apple-system, sans-serif;
    }
    .wrap { max-width: 1100px; margin: 0 auto; }
    .header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 20px 24px;
      border: 2.5px solid var(--border);
      border-radius: 12px;
      background: var(--surface);
      box-shadow: 4px 4px 0 var(--border);
      margin-bottom: 24px;
    }
    h1 { margin: 0 0 4px; font-size: 24px; }
    .sub { margin: 0; color: var(--muted); font-size: 13.5px; }
    .controls { display: flex; flex-wrap: wrap; gap: 10px; }
    button {
      font: 700 13px/1 Inter, system-ui, sans-serif;
      padding: 10px 14px;
      border: 2px solid var(--border);
      border-radius: 8px;
      background: var(--accent);
      color: #111318;
      box-shadow: 2px 2px 0 var(--border);
    }
    button[aria-pressed="false"] {
      background: var(--subtle);
      color: var(--ink);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
      gap: 16px;
    }
    .card {
      padding: 12px;
      border: 2px solid var(--border);
      border-radius: 10px;
      background: var(--surface);
      box-shadow: 3px 3px 0 var(--border);
    }
    .preview {
      height: 88px;
      display: grid;
      place-items: center;
      border: 1.5px solid var(--border);
      border-radius: 7px;
      background: var(--subtle);
      margin-bottom: 10px;
    }
    .role { font: 700 13px ui-monospace, monospace; margin-bottom: 3px; }
    .label { color: var(--muted); font-size: 12.5px; margin-bottom: 6px; }
    .meta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 11px; }
    code { background: var(--subtle); padding: 2px 6px; border-radius: 4px; }
    .tag { font: 700 10.5px ui-monospace, monospace; padding: 2px 6px; border-radius: 4px; background: var(--accent); color: #111318; }
    .tag-fb { background: var(--fb-bg); color: var(--fb-ink); }
    footer { margin-top: 28px; text-align: center; color: var(--muted); font-size: 12.5px; }
  </style>
</head>
<body data-theme="light">
  <div class="wrap">
    <header class="header">
      <div>
        <h1>${safeTheme}</h1>
        <p class="sub">${safeAuthor ? `by ${safeAuthor} · ` : ""}${roles.length} web cursors · ${sizePx}px PNGs${animatedCount > 0 ? ` · ${animatedCount} animated` : ""}</p>
      </div>
      <div class="controls">
        <button id="toggle-surface" type="button" aria-pressed="false">Dark mode</button>
        <button id="toggle-anim" type="button" aria-pressed="true">Animations: On</button>
      </div>
    </header>
    <main class="grid">
${cardsHtml}
    </main>
    <footer>Generated locally by NekoCurX</footer>
  </div>
  <script src="./cursors-animate.js"></script>
  <script>
    (function () {
      var surfaceBtn = document.getElementById("toggle-surface");
      var animBtn = document.getElementById("toggle-anim");
      var animating = true;

      surfaceBtn.addEventListener("click", function () {
        var nextDark = document.body.getAttribute("data-theme") !== "dark";
        document.body.setAttribute("data-theme", nextDark ? "dark" : "light");
        surfaceBtn.setAttribute("aria-pressed", String(nextDark));
        surfaceBtn.textContent = nextDark ? "Light mode" : "Dark mode";
      });

      function syncAnim() {
        var reduced = window.NekoCurXAnimate && window.NekoCurXAnimate.isReducedMotion();
        if (animating && !reduced) {
          window.NekoCurXAnimate.bindAll({ animate: true });
          animBtn.setAttribute("aria-pressed", "true");
          animBtn.textContent = "Animations: On";
        } else {
          if (window.NekoCurXAnimate) window.NekoCurXAnimate.stopAll();
          animBtn.setAttribute("aria-pressed", "false");
          animBtn.textContent = reduced ? "Animations: Reduced" : "Animations: Off";
        }
      }

      animBtn.addEventListener("click", function () {
        animating = !animating;
        syncAnim();
      });

      syncAnim();
    })();
  </script>
</body>
</html>
`;
}

export function buildWebCursorReadme(
  themeName: string,
  sizePx: number,
  roles: ReadonlyArray<ExportedWebCursorRole>
): string {
  const safeTheme = stripIniLineBreaks(themeName) || "ConvertedTheme";
  const animatedCount = roles.filter((r) => r.isAnimated).length;
  return [
    `${safeTheme} — Web Cursor Pack`,
    "=".repeat(safeTheme.length + 18),
    "",
    `Exported locally by NekoCurX at ${sizePx}px target size (${roles.length} roles, ${animatedCount} animated).`,
    "",
    "Contents:",
    "  cursors/              PNG frames (plus frame-0 static fallbacks for animated roles)",
    "  cursors.css           CSS cursor url() rules & .nkx-<role> utility classes",
    "  cursors-animate.js    Optional zero-dependency animation helper (prefers-reduced-motion aware)",
    "  demo.html             Local interactive test page with Light/Dark and animation toggles",
    "",
    "Quick integration:",
    "  1. Copy cursors/ and cursors.css into your website public/static folder.",
    '  2. Link <link rel="stylesheet" href="./cursors.css" /> in your HTML <head>.',
    "  3. Apply .nkx-left_ptr, .nkx-hand2, etc. where needed (or use the included element defaults).",
    "  4. Optional for animated cursors: include cursors-animate.js and call:",
    "       window.NekoCurXAnimate.bindAll({ animate: true });",
    "     Call window.NekoCurXAnimate.stopAll() on teardown.",
    "",
    "Note: Browsers cap custom CSS cursors at 128x128px and perform best at 24-64px.",
    "",
  ].join("\n");
}

/**
 * Packages all mapped effective roles into `<safeFolderName>-Web.zip` using
 * JSZip (zero new dependencies). Accepts an optional `encodePng` override so
 * unit tests in Node can verify the full archive contents deterministically.
 */
export async function buildWebCursorPack(
  items: LoadedCursorItem[],
  options: ThemeBuildOptions,
  requestedSize: WebCursorSize = DEFAULT_WEB_CURSOR_SIZE,
  encodePng: EncodeFramePngFn = encodeFrameToPngBrowser
): Promise<WebCursorPackResult> {
  const safeName = safeFolderName(options.themeName);
  const mirrorLeftHanded = Boolean(options.mirrorLeftHanded);
  const effectiveOptions: ThemeBuildOptions = {
    ...options,
    linuxFriendly: true,
    // Ensure requested web size is materialized cleanly if linuxFriendly
    targetSizes: Array.from(
      new Set([...(options.targetSizes ?? []), requestedSize])
    ).sort((a, b) => a - b) as ThemeBuildOptions["targetSizes"],
  };

  const validItems = items.filter(
    (item) =>
      item.status === "parsed" &&
      Boolean(item.animation) &&
      !item.isExtra &&
      item.assignedRole !== "extras"
  );
  const resolution = resolvePrimaryItemsByRole(validItems, options.primaryByRole);
  const byId = new Map<string, LoadedCursorItem>();
  for (const item of validItems) {
    byId.set(item.id, item);
  }

  const zip = new JSZip();
  const cursorsFolder = zip.folder("cursors");
  const roles: ExportedWebCursorRole[] = [];

  for (const logicalRole of CORE_SLOT_ROLES) {
    const sourceRole = mapRoleForHandedness(logicalRole, mirrorLeftHanded);
    const primaryId = resolution.primaryItemIdByRole.get(sourceRole);
    const item = primaryId ? byId.get(primaryId) ?? null : null;
    if (!item) continue;

    const effective = resolveEffectiveCursorAnimation(item, effectiveOptions);
    if (!effective || effective.animation.sizes.length === 0) continue;

    const szIdx = pickClosestEffectiveSize(
      effective.animation.sizes,
      requestedSize
    );
    if (szIdx < 0) continue;

    const cs = effective.animation.sizes[szIdx];
    const firstFrame = cs.frames[0];
    if (!firstFrame) continue;

    const exportRole = sanitizeZipSegment(logicalRole);
    const isAnimated = cs.frames.length > 1;
    const staticFile = `${exportRole}.png`;
    const frameFiles: string[] = [];
    const delaysMs: number[] = [];

    // Always write static fallback `<exportRole>.png` (frame 0)
    const firstPng = await encodePng(firstFrame);
    cursorsFolder?.file(staticFile, firstPng);

    if (isAnimated) {
      for (let i = 0; i < cs.frames.length; i++) {
        const frame = cs.frames[i];
        const frameFile = `${exportRole}-${i}.png`;
        const pngBytes = i === 0 ? firstPng : await encodePng(frame);
        cursorsFolder?.file(frameFile, pngBytes);
        frameFiles.push(frameFile);
        delaysMs.push(Math.max(16, Math.round(frame.delayMs || 100)));
      }
    } else {
      frameFiles.push(staticFile);
      delaysMs.push(0);
    }

    roles.push({
      logicalRole,
      exportRole,
      label: getRoleLabel(logicalRole),
      cssKeyword: SIMULATOR_CSS_FALLBACKS[logicalRole] ?? "auto",
      fileName: staticFile,
      frameFiles,
      delaysMs,
      hotspotX: Math.max(0, Math.min(firstFrame.width - 1, Math.round(firstFrame.hotspotX))),
      hotspotY: Math.max(0, Math.min(firstFrame.height - 1, Math.round(firstFrame.hotspotY))),
      width: firstFrame.width,
      height: firstFrame.height,
      isAnimated,
      isFallback: Boolean(
        item.matchSource === "fallback" || item.isGeneratedFallback
      ),
    });
  }

  const cssContent = buildWebCursorCss(roles, options.themeName);
  const animateJsContent = buildWebCursorAnimateJs(roles);
  const demoHtmlContent = buildWebCursorDemoHtml(
    roles,
    options.themeName,
    options.author,
    requestedSize
  );
  const readmeContent = buildWebCursorReadme(
    options.themeName,
    requestedSize,
    roles
  );

  zip.file("cursors.css", cssContent);
  zip.file("cursors-animate.js", animateJsContent);
  zip.file("demo.html", demoHtmlContent);
  zip.file("README.txt", readmeContent);

  const zipBlob = await zip.generateAsync({ type: "blob" });

  return {
    fileName: `${safeName}-Web.zip`,
    sizePx: requestedSize,
    roles,
    zipBlob,
    cssContent,
    animateJsContent,
    demoHtmlContent,
    readmeContent,
  };
}
