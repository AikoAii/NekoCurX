# Review UX & Aksesibilitas — Final Release Readiness

---

## Hasil Verifikasi Browser E2E (Playwright Chromium)

Playwright dijalankan terhadap static export `out/` yang disajikan oleh `scripts/serve-out.mjs` dengan **strict hash-based CSP** (`script-src` tanpa `'unsafe-inline'`), menggunakan `chrome-headless-shell` di `/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell`:

- **Run penuh (27 skenario):** **23 lulus, 4 gagal** — keempat kegagalan disebabkan oleh selector E2E usang (bukan bug aplikasi maupun error CSP):
  - Label tombol `Choose Files / ZIP` telah berubah menjadi `Select Files`.
  - `#panel-inspect canvas` mengalami strict-mode violation karena `FrameFilmstrip` menambahkan `<canvas>` thumbnail di dalam panel Inspect.
- **Perbaikan selector di `tests/e2e/studio.spec.ts`:**
  - `getByRole("button", { name: /^Select Files$/i })`
  - `page.locator("#panel-inspect canvas[data-frame-index]")`
- **Re-run 4 skenario tersebut:** **4/4 lulus** (`14.4s`) → total **27/27 skenario E2E terverifikasi lulus**.
- **Viewport terverifikasi (0px horizontal overflow):** `375px`, `768px`, `1280px`, `1440px`.
- **Alur utama terverifikasi:** landing → Dark Mode reload persistence → Install Guide & FAQ → Demo Theme (`Shima Rin`) & synthetic `.zip` import → Inspector & Animation micro-editor & Onion-Skin & Auto-Trim → Slot Board → Desktop Simulator → PiP Preview → Pre-flight → XCursor ZIP / Preview Sheet / Web Cursor Pack export → IndexedDB recovery & v1/v2→v3 settings migration.
- **Console / Page Errors:** `0` pada tes landing & Demo Theme dan `0` pada tes synthetic ZIP import (membuktikan hash-based CSP tidak memblokir skrip Next.js maupun theme init).

---

## Status Toggle Bahasa EN/ID

- Tombol toggle EN/ID tetap **dinonaktifkan sementara** (`components/StudioHeader.tsx`, `lib/i18n.tsx` dikunci ke `"en"`) untuk menghindari antarmuka campuran dua bahasa.

---

## Drift Dokumentasi / Metadata Publik (Open Item Non-Blocking)

- `README.md`, `docs/guide.md`, dan `app/layout.tsx` (`softwareVersion: "1.3.0"`) belum mencantumkan dukungan impor PNG/GIF/WebP & XCursor 1.0 maupun filter cepat/modal pintasan. Disimpan sebagai tindak lanjut rilis agar nomor versi tidak diubah sepihak.
