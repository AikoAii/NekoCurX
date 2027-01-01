# Laporan Audit Engineering — NekoCurX (Final Release Readiness)

**Proyek:** NekoCurX (`https://github.com/AikoAii/NekoCurX`)  
**Versi:** `1.3.0` (`package.json`)  
**Mode build:** Next.js `15.5.31` App Router Static Export (`output: "export"`) + `scripts/generate-csp.mjs`  
**Lingkungan verifikasi:** Linux, Node.js `v22.24.0`, npm `10.9.9`, Bun `1.4.5`, Playwright `1.66.1` (`chrome-headless-shell` lokal di `/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell`)

---

## Ringkasan Eksekutif

Seluruh temuan teknis utama dari audit awal dan follow-up telah ditutup dengan perubahan bedah minimal, tanpa menambah fitur baru, tanpa upgrade massal ke Next.js 16, dan tanpa rewrite arsitektur:

- **Dependency security (A):** `next` sudah berada di versi patch stabil terbaru seri 15.5 (`15.5.31`). Akar seluruh advisory sebelumnya adalah dependency nested `postcss@8.4.31` di bawah `next@15.5.31`. Targeted `"overrides": { "postcss": "8.5.35" }` menyelesaikan seluruh advisory menjadi **0 vulnerability** pada **`bun audit`** maupun **`npm audit`**, dengan `package-lock.json` tersinkronisasi dan `npm ci --ignore-scripts --dry-run` lulus.
- **ZIP decompression security (B):** `lib/nkx/zip-extractor.ts` kini memfilter ukuran & rasio kompresi pra-dekompresi (termasuk menolak `compressedSize === 0` saat `declaredSize >= 1 MB`), mendukung pembatalan `AbortSignal` antar-entri (diteruskan dari `hooks/useCursorTheme.ts`), dan secara jujur mendokumentasikan keterbatasan JSZip v3 (pemeriksaan pasca-dekompresi bersifat defensif dan **bukan** pencegahan *peak inflation memory*).
- **Content Security Policy (C):** `scripts/generate-csp.mjs` (berjalan otomatis di akhir `npm run build`) menghitung **21 hash SHA-256 unik** untuk seluruh inline executable `<script>` dari 3 file HTML di `out/` (`index.html`, `404.html`, `404/index.html`) dan menghapus `'unsafe-inline'` dari `script-src` (`1.387 bytes`). `scripts/serve-out.mjs` memuat header langsung dari `vercel.json` / `out/_csp.json`.
- **Benchmark (D):** `scripts/bench-pipeline.mjs` dijalankan dengan **`2 warm-up + 20 measured runs`** (Node `v22.24.0`), melaporkan median, P95, ukuran ZIP, dan *post-iteration memory snapshot* (bukan *peak memory*).
- **Browser E2E (E):** Seluruh **27 skenario Playwright E2E** (`375px`, `768px`, `1280px`, `1440px`, import hingga download, Dark Mode, Demo Theme, ZIP import, PiP, Desktop Simulator, IndexedDB recovery) lulus di atas `scripts/serve-out.mjs` dengan CSP hash ketat (**0 console error, 0 page error** pada tes landing & ZIP import). Empat selector usang di `tests/e2e/studio.spec.ts` telah diselaraskan (`Select Files` dan `canvas[data-frame-index]`).
- **Repository integration (F):** Workspace `/app/applet` **bukan repository Git** (tidak memiliki `.git`), sehingga `git status`/`git diff`/branch/commit tidak dapat dibuat dari container ini. Tidak ada push atau deploy dilakukan.

---

## Status Seluruh Temuan

| ID | Area | Keparahan | Status Akhir | Bukti Verifikasi |
| :--- | :--- | :---: | :---: | :--- |
| DEP-01 | `postcss` 8.4.31 & `package-lock.json` | High (build-time) | **Closed** | `"overrides": { "postcss": "8.5.35" }`; `bun audit` 0 vuln; `npm audit` 0 vuln; `npm ci --ignore-scripts --dry-run` exit 0 |
| SEC-01 | ZIP decompression & cancellation | High | **Closed (w/ JSZip caveat)** | Pre-filter metadata + `compressedSize === 0` + `AbortSignal` + post-check defensif (`tests/unit/zip-extractor.test.ts` 11/11 lulus) |
| SEC-02..09 | XCursor/ICO/Image/RIFF/Shell/CSS/Session | Low–Medium | **Closed** | `tests/unit/*` & `tests/integration/*` lulus (34/34 file, 168/168 tes) |
| SEC-10 | Strict hash-based CSP | Medium | **Closed (local & config)** | `script-src` tanpa `'unsafe-inline'` (21 hash SHA-256, 1.387 B); teruji live di `serve-out.mjs` & E2E Chromium. *Header deployment produksi Vercel belum diuji karena belum di-deploy.* |
| REL-01 | Worker error & payload guard | Medium | **Closed** | `WorkerUnavailableError` + validasi payload `onmessage` |
| PERF-01 | `FrameFilmstrip` canvas & stale cache | Low–Medium | **Closed** | `sharedThumbScratchCanvas` tunggal; `WeakMap` dihapus |
| TOOL-01 | Benchmark berulang 2w+20 | Medium | **Closed** | `node scripts/bench-pipeline.mjs` (Node `v22.24.0`, median/P95/snapshot memori) |
| E2E-01 | Playwright Chromium E2E | Medium | **Closed** | 23/27 awal + 4/4 pasca-perbaikan selector = **27/27 skenario lulus** |
| UX-01 | Toggle EN/ID parsial | Low–Medium | **Mitigated** | Dinonaktifkan sementara di `StudioHeader.tsx` & dikunci ke `"en"` di `lib/i18n.tsx` |
| DOC-01 | Copy drift `v1.3.0` (`README.md`, `docs/guide.md`, `app/layout.tsx`) | Low | **Open (non-blocking)** | Sengaja tidak mengubah nomor versi/copy publik tanpa konfirmasi rilis berikutnya |
| ARCH-01 | Ukuran `useCursorTheme.ts` / `NekoCurXStudio.tsx` | Medium | **Open (roadmap)** | Sengaja tidak di-rewrite demi stabilitas rilis |
| GIT-01 | Integrasi repository Git | Info | **Pending user action** | Tidak ada `.git` di `/app/applet`; perubahan perlu disalin/di-commit ke branch Git oleh pemilik repo |

---

## Dokumen Terkait

- [`security-review.md`](./security-review.md) — Dependency tree, audit `postcss`/`next`, analisis JSZip, CSP hash & perbedaan lokal/Vercel/deployment.
- [`performance-review.md`](./performance-review.md) — Benchmark `2w+20` Node.js, *snapshot* vs *peak memory*, dan perbedaan performa Node.js vs browser.
- [`ux-review.md`](./ux-review.md) — Catatan EN/ID, komponen utama, dan drift metadata/copy.
- [`refactoring-log.md`](./refactoring-log.md) — Daftar lengkap file perubahan & status integrasi Git.
- [`architecture-review.md`](./architecture-review.md) — Arsitektur & rekomendasi modularitas bertahap.
