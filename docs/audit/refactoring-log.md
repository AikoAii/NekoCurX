# Log Refactoring & Integrasi — NekoCurX

Prinsip: **perubahan bedah minimal**, tanpa menambah fitur produk baru, tanpa upgrade massal ke Next.js 16, dan mempertahankan `output: "export"`.

> **Status Integrasi Git:** Workspace `/app/applet` **tidak memiliki direktori `.git`**, sehingga `git status`, `git diff`, pembuatan branch, dan commit belum dapat dilakukan dari container ini. Tidak ada push maupun deploy ke GitHub/Vercel yang dilakukan.

---

## Tahap 1 — Audit & Hardening Awal
- `lib/nkx/zip-extractor.ts`, `lib/nkx/xcursor-reader.ts`, `lib/nkx/ico-decoder.ts`, `lib/nkx/image-decoder.ts`, `lib/nkx/riff.ts`, `lib/nkx/uninstall-script.ts`, `lib/nkx/theme-builder.ts`, `lib/nkx/web-cursor-pack.ts`, `lib/nkx/session-store.ts`, `lib/nkx/worker-client.ts`, `components/FrameFilmstrip.tsx`, `scripts/bench-pipeline.mjs`, dan tes unit terkait.

## Tahap 2 — Audit Follow-up
- `lib/nkx/riff.ts`: `MAX_RIFF_CHUNKS = 4096` + rethrow error batas.
- `lib/nkx/zip-extractor.ts`: cek rasio aktual pasca-dekompresi + warning mismatch metadata.
- `components/FrameFilmstrip.tsx`: menghapus `WeakMap<CursorFrame, ImageData>`.
- `vercel.json` & `scripts/serve-out.mjs`: 5 security headers statis + strict path prefix check.
- `components/StudioHeader.tsx` & `lib/i18n.tsx`: menonaktifkan sementara toggle EN/ID.
- `package.json`: `"start": "node scripts/serve-out.mjs"`.

## Tahap 3 — Final Release Readiness

| File | Jenis | Perubahan | Alasan |
| :--- | :--- | :--- | :--- |
| `package.json` | Dependency Security & Build | Menambahkan `"overrides": { "postcss": "8.5.35" }` dan mengubah `"build"` menjadi `"next build && node scripts/generate-csp.mjs"`. | Menutup 4 advisory `postcss` (0 vuln di `bun audit` & `npm audit`) tanpa upgrade ke Next 16, serta menjaga hash CSP otomatis di setiap build. |
| `package-lock.json` *(baru)* | CI Reproducibility | Dihasilkan via `npm install --package-lock-only --ignore-scripts` dan disinkronkan dengan `package.json` (`postcss@8.5.35`, `next@15.5.31`). | Memenuhi kebutuhan `npm ci` di `.github/workflows/ci.yml` dan `.gitignore`. |
| `bun.lock` | Lockfile | Disinkronkan via `install_applet_dependencies` dengan override `postcss@8.5.35`. | Menjaga konsistensi `bun audit` (0 vuln). |
| `lib/nkx/zip-extractor.ts` | Security & Cancellation | Menambahkan parameter opsional `signal?: AbortSignal`, menolak `compressedSize === 0` saat `declaredSize >= 1 MB`, dan memperjelas komentar batas JSZip v3. | Menutup bypass rasio `compressedSize === 0`, mendukung pembatalan saat **Cancel Import**, dan menghindari klaim keliru soal *peak memory*. |
| `hooks/useCursorTheme.ts` | Cancellation | Meneruskan `signal` ke `extractCursorEntriesFromZip` dan menangani `isAbortError(err)`. | Memastikan pembatalan impor menghentikan ekstraksi multi-entri segera. |
| `tests/unit/zip-extractor.test.ts` | Tests | Menambahkan tes `aborts cleanly with AbortError when AbortSignal is already aborted`. | Verifikasi pembatalan ZIP (`11/11` tes lulus). |
| `scripts/generate-csp.mjs` *(baru)* | Security / CSP | Script pasca-build untuk menghitung SHA-256 hash seluruh inline executable `<script>` di `out/`, mengecek 0 inline event handler, dan menulis `out/_csp.json` + `vercel.json`. | Menghilangkan `'unsafe-inline'` dari `script-src` (`21` hash, `1.387 bytes`). |
| `vercel.json` | Security / CSP | Diperbarui otomatis oleh `scripts/generate-csp.mjs` dengan CSP berbasis hash SHA-256. | Menyelaraskan config deployment Vercel dengan output build terakhir. |
| `scripts/serve-out.mjs` | Security / CSP | Membaca header keamanan langsung dari `vercel.json` (fallback `out/_csp.json`). | Menghilangkan duplikasi & menjamin preview lokal/E2E memakai CSP persis sama. |
| `scripts/bench-pipeline.mjs` | Benchmarking | Ditingkatkan menjadi `2 warm-up + 20 measured runs` dan melabeli memori sebagai *post-iteration median snapshot* (bukan *peak memory*). | Pengukuran performa lebih stabil dan akurat. |
| `tests/e2e/studio.spec.ts` | E2E Maintenance | Memperbarui 4 selector usang (`Select Files`, `#panel-inspect canvas[data-frame-index]`). | Menyelaraskan E2E dengan `FrameFilmstrip` & label hero terkini; `27/27` skenario lulus. |
| `docs/development.md` & `docs/audit/*.md` | Docs | Memperbarui angka tes (`34` file / `168` tes), benchmark `2w+20`, status CSP, dependency audit, dan E2E. | Konsistensi akhir seluruh dokumentasi. |

---

## Langkah Integrasi ke Repository Git (Manual)
1. Salin/terapkan file yang tercatat di atas ke branch baru di repository lokal (bukan langsung ke `main`).
2. Jalankan `git status` dan `git diff` untuk meninjau seluruh perubahan sebelum commit.
3. Jalankan `npm ci`, `npm audit`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, dan `npm run test:e2e`.
4. Setelah deploy ke Vercel, verifikasi header respons produksi via `curl -sI https://nekocurx.vercel.app`.
