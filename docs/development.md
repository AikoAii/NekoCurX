[← Back to README](../README.md)

# Development, Testing & Benchmarks

Requires **Node.js 22+**.

---

## Getting Started

```bash
npm ci
npm run dev
```

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server on `0.0.0.0:3000` |
| `npm run typecheck` | Run TypeScript strict type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint (`next lint`) |
| `npm test` | Run Vitest suite (`32` files / `156` unit & integration tests) |
| `npm run build` | Build static export into `out/` (`output: "export"`) |
| `npm run test:e2e` | Run `27` Playwright end-to-end tests against `out/` |
| `bash ./scripts/verify-xcursor-native.sh Shima-Rin-Linux.zip` | Validate ZIP symlinks, `bash -n` on scripts, and `file` X11 magic (repo helper) |
| `node scripts/bench-pipeline.mjs` | Benchmark decoding and ZIP packaging across 10 / 50 / 100 cursor batches |

---

## Test Suite Summary

- **Vitest (Unit & Integration):** `32` test files, `156` tests passing
- **Playwright (End-to-End):** `27` tests passing against the production static export (`out/`)

---

## Pipeline Benchmark

Measured with `node scripts/bench-pipeline.mjs` on **Node v22.24.0**:

| Batch | Accepted | Skipped | Filter (ms) | Parse (ms) | Build ZIP (ms) | ZIP Size | Delta Heap |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Small (10) | 10 | 0 | 0.66 | 9.8 | 123.3 | 0.07 MB | -19.53 MB |
| Medium (50) | 50 | 0 | 0.46 | 20.2 | 512.6 | 1.21 MB | +0.37 MB |
| Large (100+5) | 100 | 3 | 0.37 | 28.3 | 676.0 | 2.40 MB | +0.94 MB |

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
