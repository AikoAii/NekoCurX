[← Back to README](../README.md)

# Development, Testing & Benchmarks

Requires **Node.js 22+**.

---

## Getting Started

```bash
npm install   # or npm ci when package-lock.json is present
npm run dev
```

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server on `0.0.0.0:3000` |
| `npm run typecheck` | Run TypeScript strict type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint (`next lint`) |
| `npm test` | Run Vitest suite (`34` files / `168` unit & integration tests) |
| `npm run build` | Build static export into `out/` and regenerate hash-based CSP (`next build && node scripts/generate-csp.mjs`) |
| `node scripts/serve-out.mjs` | Preview static `out/` export locally with generated `vercel.json` security headers (`next start` is incompatible with `output: "export"`) |
| `npm run test:e2e` | Run Playwright end-to-end tests against `out/` (requires Chromium binary) |
| `bash ./scripts/verify-xcursor-native.sh Shima-Rin-Linux.zip` | Validate ZIP symlinks, `bash -n` on scripts, and `file` X11 magic (repo helper) |
| `node scripts/bench-pipeline.mjs` | Benchmark decoding and ZIP packaging across 10 / 50 / 100 cursor batches (`2 warm-up + 20 measured runs`) |

---

## Test Suite Summary

- **Vitest (Unit & Integration):** `34` test files, `168` tests passing
- **Playwright (End-to-End):** `27` scenarios verified passing against `out/` with strict hash-based CSP

---

## Pipeline Benchmark

Measured with `node scripts/bench-pipeline.mjs` on **Node v22.24.0** (`2 warm-up + 20 measured runs`; memory columns are post-iteration median snapshots, NOT peak memory):

| Batch | Accepted | Skipped | Filter Med / p95 (ms) | Parse Med / p95 (ms) | Build ZIP Med / p95 (ms) | ZIP Size | RSS snap (MB) | Heap snap (MB) | Ext snap (MB) | ABuf snap (MB) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Small (10) | 10 | 0 | 0.05 / 0.12 | 1.3 / 1.7 | 26.4 / 33.2 | 0.07 MB | 240.8 | 29.2 | 19.2 | 17.5 |
| Medium (50) | 50 | 0 | 0.12 / 0.26 | 13.8 / 21.3 | 415.3 / 566.0 | 1.21 MB | 282.2 | 27.4 | 33.1 | 34.1 |
| Large (100+5) | 100 | 3 | 0.26 / 0.44 | 34.0 / 78.0 | 984.9 / 1100.5 | 2.40 MB | 282.2 | 27.3 | 36.8 | 37.4 |

---

## Repository Structure

```text
.
├── app/                # Next.js App Router pages, layout, JSON-LD, icons, global styles
├── assets/             # X11/Wayland canonical role & 79-symlink map (compat_aliases.json)
├── components/         # Studio workspace, Slot Board, Desktop Simulator, PiP, inspector, export & landing
├── docs/               # Install guide, user guide, development notes, and 3 official screenshots (Light Mode)
├── hooks/              # Client-side theme state, animated CSS cursor cache, and snapshot helpers
├── lib/                # Pure TypeScript RIFF/ANI/CUR/ICO/XCursor/ZIP engine, guides, and FAQ data
├── public/             # Logo SVG, OpenGraph card, llms.txt, .nojekyll, and bundled demo-theme.zip
├── scripts/            # Static preview server, Linux XCursor verification helper, and pipeline benchmark
├── tests/              # Vitest unit/integration tests and Playwright E2E suite
├── workers/            # Off-thread Web Worker for batch decoding and ZIP packaging
├── CHANGELOG.md        # Release history (v1.3.0, v1.2.1, v1.2.0, v1.1.0, v1.0.0)
└── DESIGN.md           # Soft Neo-Brutalism design tokens and UI specifications
```
