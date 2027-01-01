# Review Arsitektur & Klasifikasi Fitur — NekoCurX

## Gambaran Arsitektur Saat Ini

NekoCurX adalah aplikasi SPA/static export berbasis **Next.js 15 (`output: "export"`) + React 19 + TypeScript + Tailwind CSS v4**. Arsitektur intinya cukup sehat karena memisahkan:

- **`lib/nkx/`**: Engine biner murni TypeScript (RIFF/ACON `.ani`, ICO/CUR/BMP, XCursor 1.0 read/write, image decoder, scaler, animation edits, pixel effects, effective pipeline, preflight, ZIP extractor, theme builder, shell script generator, session store).
- **`workers/nkx.worker.ts`**: Offload batch decode dan ZIP packaging ke Web Worker.
- **`hooks/`**: Manajemen state utama (`useCursorTheme.ts`) dan cache kursor CSS teranimasi (`useAnimatedCssCursor.ts`).
- **`components/`**: Antarmuka studio, slot board, inspector, desktop simulator, export panel, dan bagian landing.
- **`app/`**: Entry Next.js App Router, metadata SEO/JSON-LD, global CSS, dan error boundaries.

Keunggulan utama adalah **single source of truth** di `lib/nkx/effective-pipeline.ts`: seluruh preview (Canvas, PiP, CSS Playground, Desktop Simulator) dan seluruh output ekspor (XCursor ZIP, Preview Sheet PNG, Web Cursor Pack) membaca hasil resolusi pipeline yang sama tanpa memutasi piksel mentah sumber.

---

## Kelemahan & Risiko Arsitektur

1. **Konsentrasi Tanggung Jawab Berlebih (File Monolitik)**
   - `hooks/useCursorTheme.ts` (~1.966 baris): mengelola import file/ZIP, state workspace, undo/redo, batch actions, auto-fill, session recovery IndexedDB, filter daftar, dan efek warna tema dalam satu hook.
   - `components/NekoCurXStudio.tsx` (~1.535 baris): mengorkestrasi tab, modal, shortcuts keyboard, PiP, IntersectionObserver, toast, dan ratusan prop drilling ke komponen anak.
   - `lib/nkx/project-settings.ts` (~1.408 baris): normalisasi & migrasi schema JSON v1→v2→v3.
   - **Rekomendasi bertahap:** Tanpa menulis ulang massal, pisahkan `useCursorTheme` secara bertahap menjadi modul fokus kecil (mis. `useSessionRecovery`, `useCursorImport`) hanya ketika fitur tersebut disentuh berikutnya.

2. **Duplikasi Logika Decode antara Worker dan Main Thread Fallback**
   - `workers/nkx.worker.ts` (baris 27–106) dan `lib/nkx/worker-client.ts` (baris 166–234) menduplikasi loop decode per-entri (`detectCursorRole`, `readCursorBytes`, `extractHeaderHex`, pembentukan objek `LoadedCursorItem`).
   - **Mitigasi minimal yang diterapkan:** Perbaikan penanganan error di `worker-client.ts` agar error domain dari worker tidak diam-diam memicu fallback ke main thread. Ekstraksi helper bersama (`decodeSingleEntry`) direkomendasikan bila struktur item berubah lagi.

3. **Ketidakcocokan Script `start` dengan Mode Static Export**
   - `next.config.ts` memakai `output: "export"`, sedangkan `package.json` masih mendefinisikan `"start": "next start -p 3000 -H 0.0.0.0"`. Proyek sudah menyediakan `scripts/serve-out.mjs` untuk melayani folder `out/`.
   - **Rekomendasi:** Pertahankan `output: "export"` dan gunakan `node scripts/serve-out.mjs` untuk preview lokal hasil build produksi.

4. **Ketidaksinkronan Lockfile & CI**
   - `.github/workflows/ci.yml` menjalankan `npm ci` (membutuhkan `package-lock.json`), tetapi workspace lokal saat audit tidak memiliki `package-lock.json`.

---

## Klasifikasi Fitur

| Fitur / Modul | Lokasi Utama | Klasifikasi | Alasan Engineering |
| :--- | :--- | :---: | :--- |
| Import `.ani`, `.cur`, `.ico`, `install.inf`, `.zip`, Folder | `lib/nkx/reader.ts`, `ico-decoder.ts`, `riff.ts`, `zip-extractor.ts` | **KEEP** | Nilai inti produk; batas ukuran & keamanan kini lebih ketat. |
| Pipeline non-destruktif tunggal (`effective-pipeline.ts`) | `lib/nkx/effective-pipeline.ts` | **KEEP** | Mencegah perbedaan hasil preview vs ekspor. |
| Export XCursor 1.0 + `79` symlink + `install.sh` / `uninstall.sh` | `lib/nkx/xcursor-writer.ts`, `theme-builder.ts`, `uninstall-script.ts` | **KEEP** | Output utama aplikasi; skrip sudah hardened dan teruji. |
| Slot Board (15 peran) & 3-layer role detection | `components/SlotBoard.tsx`, `lib/nkx/detector.ts` | **KEEP** | Menyelesaikan masalah utama pemetaan Windows → Linux. |
| Multi-size scaling (24–96px), Pad/Stretch, Scale2x, Mirror | `lib/nkx/scaler.ts`, `transforms.ts` | **KEEP** | Penting untuk HiDPI Wayland dan pengguna kidal. |
| Animation micro-editor, Onion-Skin, Compare Raw, Filmstrip | `lib/nkx/animation-edits.ts`, `components/FrameFilmstrip.tsx` | **KEEP** | Memberi kontrol kualitas animasi tanpa keluar dari browser. |
| Undo/Redo 50 langkah & Batch Actions | `lib/nkx/undo-stack.ts`, `batch-actions.ts` | **KEEP** | Aman untuk koreksi massal (setelah dibatasi ukuran stack). |
| Pre-flight checks & `.ani` duplicate resolver | `lib/nkx/preflight.ts`, `components/PreflightReportPanel.tsx` | **KEEP** | Mencegah tema cacat sebelum diunduh/dipasang. |
| Desktop Simulator (15 peran) & Floating PiP | `components/DesktopSimulator.tsx`, `CursorPipPreview.tsx` | **ADVANCED** | Nilai UX tinggi, namun berkontribusi besar pada ukuran kode (859 LOC) dan kompleksitas state. |
| Preview Sheet PNG & Web Cursor Pack ZIP | `lib/nkx/preview-sheet.ts`, `web-cursor-pack.ts` | **ADVANCED** | Berguna untuk berbagi/web, tapi di luar inti konversi Linux; sudah terisolasi rapi di accordion Tools. |
| Efek warna penuh (Hue/Sat/Bri/Tint) + Presets + Apply-to-all | `lib/nkx/pixel-effects.ts`, `components/AnimationEditorControls.tsx` | **KEEP** | Ringkas, pure function, dan langsung menambah manfaat dark-mode survival. |
| Import PNG/GIF/WebP & Import XCursor 1.0 | `lib/nkx/image-decoder.ts`, `xcursor-reader.ts` | **KEEP** | Sudah terintegrasi dan telah diperkeras batas memorinya. |
| IndexedDB Session Recovery (default OFF, 50 MB) | `lib/nkx/session-store.ts` | **ADVANCED** | Opt-in aman dengan antrean serialisasi; validasi integritas kini diperketat. |
| Project Settings JSON v3 (migrasi v1→v2→v3) | `lib/nkx/project-settings.ts` | **SIMPLIFY** | 1.408 baris untuk konfigurasi proyek cukup besar; layak ditinjau untuk penyederhanaan validator di rilis mayor berikutnya. |
| Toggle Bahasa EN/ID Parsial | `lib/i18n.tsx` | **INVESTIGATE** | Saat ini baru menerjemahkan sebagian layar sehingga pengalaman bilingual belum konsisten. Perlu keputusan: lengkapi menyeluruh atau sederhanakan ke satu bahasa sampai tuntas. |
| `scripts/bench-pipeline.mjs` | `scripts/bench-pipeline.mjs` | **KEEP** | Kembali berjalan setelah diperbaiki untuk pengukuran nyata. |
| Skrip `npm start` (`next start`) | `package.json:16` | **REMOVE / ADJUST** | Tidak berfungsi dengan `output: "export"`; arahkan ke `node scripts/serve-out.mjs`. |
