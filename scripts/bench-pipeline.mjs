/**
 * NekoCurX Pipeline Performance Benchmark (zero extra dependencies)
 *
 * Benchmarks the actual production pipeline functions (filterImportCandidates,
 * readCursorBytes, detectCursorRole, buildThemeArchive) on synthetic cursor
 * batches:
 *   - Small  (10 files):   7 .cur (32px) + 3 .ani (8 frames, 32px)
 *   - Medium (50 files):  30 .cur (32/48/64px) + 20 .ani (8-16 frames)
 *   - Large  (100 files): 60 .cur (32/48/64px) + 40 .ani (8-16 frames) + dummy non-cursor files
 *
 * Usage:
 *   node scripts/bench-pipeline.mjs
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const ts = require("typescript");

function loadNkxPipeline() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nekocurx-bench-"));
  const modules = [
    "lib/nkx/errors.ts",
    "lib/nkx/types.ts",
    "lib/nkx/riff.ts",
    "lib/nkx/ico-decoder.ts",
    "lib/nkx/transforms.ts",
    "lib/nkx/scaler.ts",
    "lib/nkx/animation-edits.ts",
    "lib/nkx/pixel-effects.ts",
    "lib/nkx/effective-pipeline.ts",
    "lib/nkx/batch-actions.ts",
    "lib/nkx/auto-fill.ts",
    "lib/nkx/image-decoder.ts",
    "lib/nkx/xcursor-reader.ts",
    "lib/nkx/reader.ts",
    "lib/nkx/role-matcher.ts",
    "lib/nkx/detector.ts",
    "lib/nkx/import-limits.ts",
    "lib/nkx/xcursor-writer.ts",
    "lib/nkx/shell-utils.ts",
    "lib/nkx/theme-name-parser.ts",
    "lib/nkx/uninstall-script.ts",
    "lib/nkx/theme-builder.ts",
  ];

  // Symlink repo node_modules so modules like jszip resolve cleanly
  fs.symlinkSync(
    path.join(repoRoot, "node_modules"),
    path.join(tmpDir, "node_modules"),
    "dir"
  );

  // Copy JSON asset referenced by detector.ts
  const assetsOut = path.join(tmpDir, "assets");
  fs.mkdirSync(assetsOut, { recursive: true });
  fs.copyFileSync(
    path.join(repoRoot, "assets", "compat_aliases.json"),
    path.join(assetsOut, "compat_aliases.json")
  );

  for (const relPath of modules) {
    const srcPath = path.join(repoRoot, relPath);
    const source = fs.readFileSync(srcPath, "utf8");
    const transpiled = ts.transpileModule(source, {
      fileName: srcPath,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
    });
    const outPath = path.join(tmpDir, relPath.replace(/\.ts$/, ".js"));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    // Rewrite "@/assets/..." imports to relative path inside tmpDir
    const rewritten = transpiled.outputText.replace(
      /require\(["']@\/([^"']+)["']\)/g,
      (_, target) => {
        const absTarget = path.join(tmpDir, target);
        const rel = path.relative(path.dirname(outPath), absTarget).replace(/\\/g, "/");
        return `require("${rel.startsWith(".") ? rel : `./${rel}`}")`;
      }
    );
    fs.writeFileSync(outPath, rewritten, "utf8");
  }

  const cleanup = () => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  };

  return {
    cleanup,
    importLimits: require(path.join(tmpDir, "lib/nkx/import-limits.js")),
    reader: require(path.join(tmpDir, "lib/nkx/reader.js")),
    detector: require(path.join(tmpDir, "lib/nkx/detector.js")),
    themeBuilder: require(path.join(tmpDir, "lib/nkx/theme-builder.js")),
  };
}

// Synthetic BMP32 .cur & RIFF/ACON .ani generators (matches tests/helpers/fixtures.ts format)
function createPatternRgba(w, h, seed) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const border = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      const inside = x + y < w;
      if (border || inside) {
        out[i] = (seed * 37 + x * 5) & 0xff;
        out[i + 1] = (seed * 53 + y * 7) & 0xff;
        out[i + 2] = (seed * 97 + (x ^ y) * 3) & 0xff;
        out[i + 3] = 255;
      }
    }
  }
  return out;
}

function buildBmp32Cur(rgba, width, height, hotspotX = 2, hotspotY = 2) {
  const xorSize = width * height * 4;
  const andRowBytes = Math.ceil(width / 32) * 4;
  const andSize = andRowBytes * height;
  const dib = new Uint8Array(40 + xorSize + andSize);
  const dibView = new DataView(dib.buffer);

  dibView.setUint32(0, 40, true);
  dibView.setInt32(4, width, true);
  dibView.setInt32(8, height * 2, true);
  dibView.setUint16(12, 1, true);
  dibView.setUint16(14, 32, true);
  dibView.setUint32(16, 0, true);
  dibView.setUint32(20, xorSize + andSize, true);

  for (let y = 0; y < height; y++) {
    const srcY = height - 1 - y;
    for (let x = 0; x < width; x++) {
      const si = (srcY * width + x) * 4;
      const di = 40 + (y * width + x) * 4;
      dib[di] = rgba[si + 2];
      dib[di + 1] = rgba[si + 1];
      dib[di + 2] = rgba[si];
      dib[di + 3] = rgba[si + 3];
      if (rgba[si + 3] === 0) {
        const maskIdx = 40 + xorSize + y * andRowBytes + Math.floor(x / 8);
        dib[maskIdx] |= 1 << (7 - (x % 8));
      }
    }
  }

  const total = 6 + 16 + dib.length;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true);
  view.setUint16(2, 2, true);
  view.setUint16(4, 1, true);
  out[6] = width >= 256 ? 0 : width;
  out[7] = height >= 256 ? 0 : height;
  view.setUint16(10, hotspotX, true);
  view.setUint16(12, hotspotY, true);
  view.setUint32(14, dib.length, true);
  view.setUint32(18, 22, true);
  out.set(dib, 22);
  return out;
}

function writeFourCC(out, offset, cc) {
  for (let i = 0; i < 4; i++) out[offset + i] = cc.charCodeAt(i);
}

function makeChunk(id, data) {
  const pad = data.length % 2;
  const out = new Uint8Array(8 + data.length + pad);
  const view = new DataView(out.buffer);
  writeFourCC(out, 0, id);
  view.setUint32(4, data.length, true);
  out.set(data, 8);
  return out;
}

function buildAni(icons, jifRate = 8) {
  const anih = new Uint8Array(36);
  const anihView = new DataView(anih.buffer);
  anihView.setUint32(0, 36, true);
  anihView.setUint32(4, icons.length, true);
  anihView.setUint32(8, icons.length, true);
  anihView.setUint32(20, 32, true);
  anihView.setUint32(24, 1, true);
  anihView.setUint32(28, jifRate, true);
  anihView.setUint32(32, 1, true);

  const iconChunks = icons.map((ic) => makeChunk("icon", ic));
  const framPayloadLen = 4 + iconChunks.reduce((acc, c) => acc + c.length, 0);
  const listBuf = new Uint8Array(8 + framPayloadLen);
  const listView = new DataView(listBuf.buffer);
  writeFourCC(listBuf, 0, "LIST");
  listView.setUint32(4, framPayloadLen, true);
  writeFourCC(listBuf, 8, "fram");
  let pos = 12;
  for (const ic of iconChunks) {
    listBuf.set(ic, pos);
    pos += ic.length;
  }

  const chunks = [makeChunk("anih", anih), listBuf];
  const riffPayloadLen = 4 + chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(8 + riffPayloadLen);
  const outView = new DataView(out.buffer);
  writeFourCC(out, 0, "RIFF");
  outView.setUint32(4, riffPayloadLen, true);
  writeFourCC(out, 8, "ACON");
  pos = 12;
  for (const ch of chunks) {
    out.set(ch, pos);
    pos += ch.length;
  }
  return out;
}

const ROLE_NAMES = [
  "Normal",
  "Help",
  "Working",
  "Busy",
  "Precision",
  "Text",
  "Handwriting",
  "Unavailable",
  "Vertical",
  "Horizontal",
  "Diagonal1",
  "Diagonal2",
  "Move",
  "Alternate",
  "Link",
];

function generateBatch(spec) {
  const candidates = [];
  for (let i = 0; i < spec.curCount; i++) {
    const size = spec.curSizes[i % spec.curSizes.length];
    const bytes = buildBmp32Cur(
      createPatternRgba(size, size, i + 1),
      size,
      size,
      Math.min(4, size - 1),
      Math.min(4, size - 1)
    );
    const stem = i < ROLE_NAMES.length ? ROLE_NAMES[i] : `ExtraCur_${i}`;
    candidates.push({
      name: `${stem}.cur`,
      relativePath: `BenchPack/${stem}.cur`,
      size: bytes.byteLength,
      bytes,
    });
  }

  for (let i = 0; i < spec.aniCount; i++) {
    const size = spec.aniSizes[i % spec.aniSizes.length];
    const frameCount = spec.aniFrameCounts[i % spec.aniFrameCounts.length];
    const icons = [];
    for (let f = 0; f < frameCount; f++) {
      icons.push(
        buildBmp32Cur(
          createPatternRgba(size, size, 100 + i * 17 + f),
          size,
          size,
          Math.min(3, size - 1),
          Math.min(3, size - 1)
        )
      );
    }
    const bytes = buildAni(icons, 6);
    const stem = `Anim_${i}`;
    candidates.push({
      name: `${stem}.ani`,
      relativePath: `BenchPack/${stem}.ani`,
      size: bytes.byteLength,
      bytes,
    });
  }

  if (spec.includeDummies) {
    const dummies = [
      { name: "readme.txt", bytes: new Uint8Array(256) },
      { name: "preview.jpg", bytes: new Uint8Array(1024) },
      { name: "extra-pack.rar", bytes: new Uint8Array(512) },
      { name: ".DS_Store", bytes: new Uint8Array(128) },
      { name: "Thumbs.db", bytes: new Uint8Array(128) },
    ];
    for (const d of dummies) {
      candidates.push({
        name: d.name,
        relativePath: `BenchPack/${d.name}`,
        size: d.bytes.byteLength,
        bytes: d.bytes,
      });
    }
  }

  return candidates;
}

function formatMb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

async function runSingleIteration(nkx, spec, candidates) {
  if (global.gc) global.gc();

  const tFilterStart = performance.now();
  const filtered = nkx.importLimits.filterImportCandidates(candidates, (c) => ({
    name: c.name,
    size: c.size,
  }));
  const filterMs = performance.now() - tFilterStart;

  const tParseStart = performance.now();
  const items = [];
  for (let i = 0; i < filtered.accepted.length; i++) {
    const entry = filtered.accepted[i].item;
    const animation = await nkx.reader.readCursorBytes(entry.bytes);
    const det = nkx.detector.detectCursorRole(entry.name, null);
    items.push({
      id: `bench-${i}`,
      fileName: entry.name,
      relativePath: entry.relativePath,
      fileSize: entry.size,
      status: "parsed",
      animation,
      rawSizes: animation.sizes.map((s) => s.nominalSize),
      detectedRole: det.linuxName,
      assignedRole: det.linuxName ?? "extras",
      matchSource: det.matchSource,
      isExtra: !det.linuxName,
    });
  }
  const parseMs = performance.now() - tParseStart;

  const tBuildStart = performance.now();
  const summary = await nkx.themeBuilder.buildThemeArchive(items, {
    themeName: `Bench-${spec.curCount + spec.aniCount}`,
    comment: "Benchmark build",
    author: "Bench",
    linuxFriendly: true,
    scaleAlgorithm: "bilinear",
  });
  const buildMs = performance.now() - tBuildStart;

  const mem = process.memoryUsage();
  return {
    accepted: filtered.accepted.length,
    skipped: filtered.skippedUnsupportedCount + filtered.skippedArchiveCount,
    filterMs,
    parseMs,
    buildMs,
    zipBytes: summary.zipBlob.size,
    rssMb: mem.rss / (1024 * 1024),
    heapUsedMb: mem.heapUsed / (1024 * 1024),
    externalMb: mem.external / (1024 * 1024),
    arrayBuffersMb: mem.arrayBuffers / (1024 * 1024),
  };
}

const WARMUP_RUNS = 2;
const MEASURED_RUNS = 20;

async function runBenchmark() {
  const nkx = loadNkxPipeline();
  try {
    const scenarios = [
      {
        label: "Small (10)",
        curCount: 7,
        curSizes: [32],
        aniCount: 3,
        aniSizes: [32],
        aniFrameCounts: [8],
        includeDummies: false,
      },
      {
        label: "Medium (50)",
        curCount: 30,
        curSizes: [32, 48, 64],
        aniCount: 20,
        aniSizes: [32, 48],
        aniFrameCounts: [8, 12, 16],
        includeDummies: false,
      },
      {
        label: "Large (100+5)",
        curCount: 60,
        curSizes: [32, 48, 64],
        aniCount: 40,
        aniSizes: [32, 48],
        aniFrameCounts: [8, 12, 16],
        includeDummies: true,
      },
    ];

    const rows = [];
    for (const spec of scenarios) {
      const candidates = generateBatch(spec);
      for (let w = 0; w < WARMUP_RUNS; w++) {
        await runSingleIteration(nkx, spec, candidates);
      }

      const samples = [];
      for (let r = 0; r < MEASURED_RUNS; r++) {
        samples.push(await runSingleIteration(nkx, spec, candidates));
      }

      const last = samples[samples.length - 1];
      rows.push({
        Batch: spec.label,
        Runs: `${WARMUP_RUNS}w+${MEASURED_RUNS}`,
        "Filter med/p95": `${median(samples.map((s) => s.filterMs)).toFixed(2)} / ${percentile(samples.map((s) => s.filterMs), 95).toFixed(2)} ms`,
        "Parse med/p95": `${median(samples.map((s) => s.parseMs)).toFixed(1)} / ${percentile(samples.map((s) => s.parseMs), 95).toFixed(1)} ms`,
        "ZIP med/p95": `${median(samples.map((s) => s.buildMs)).toFixed(1)} / ${percentile(samples.map((s) => s.buildMs), 95).toFixed(1)} ms`,
        "ZIP Size": formatMb(last.zipBytes),
        "RSS snap (MB)": median(samples.map((s) => s.rssMb)).toFixed(1),
        "Heap snap (MB)": median(samples.map((s) => s.heapUsedMb)).toFixed(1),
        "Ext snap (MB)": median(samples.map((s) => s.externalMb)).toFixed(1),
        "ABuf snap (MB)": median(samples.map((s) => s.arrayBuffersMb)).toFixed(1),
      });
    }

    console.log(
      `NekoCurX pipeline benchmark (Node ${process.version}, ${WARMUP_RUNS} warm-up + ${MEASURED_RUNS} measured runs; memory values are post-iteration median snapshots, NOT peak memory)`
    );
    console.table(rows);
  } finally {
    nkx.cleanup();
  }
}

runBenchmark().catch((err) => {
  console.error(err);
  process.exit(1);
});
