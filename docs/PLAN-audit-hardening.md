# NekoCurX — Audit Hardening Plan

> **Status:** Plan-only (menunggu persetujuan arsitektur sebelum perubahan kode).  
> **Lingkup:** Hardening keandalan, keselamatan data pengguna, aksesibilitas keyboard, keamanan `install.sh`, kontras WCAG AA, kejernihan UX, performa list animasi, perluasan FAQ/JSON-LD, CI E2E, dan konsistensi dokumentasi.  
> **Batasan desain yang dipertahankan:** Soft Neo-Brutalism (color blocking datar, `.neo-btn` tenggelam, Light & Dark Mode, `.page-container`), tanpa redesign total, tanpa dependency berat baru, tanpa banner promosi privasi/mockup hero palsu, tetap static export (`output: "export"`, `trailingSlash: true`, `NEXT_PUBLIC_BASE_PATH`).

---

## 1. Audit Verification Table (20 Temuan)

Status diverifikasi langsung terhadap source code saat ini (bukan asumsi):

| # | Temuan Audit | Status Aktual | File & Simbol Terkait | Risiko | Catatan Fakta Kode |
| :-: | :--- | :---: | :--- | :---: | :--- |
| 1 | Pencegahan kehilangan pekerjaan (`Clear`, `Back/Converter`, `Demo Theme`) | **Confirmed** | `hooks/useCursorTheme.ts` (`handleClearAll`, `handleLoadDemo`), `components/NekoCurXStudio.tsx` (`handleClearAll`, `handleScrollToSection`), `components/StudioHeader.tsx` (`handleBrandClick`, `onClearAll`, `onLoadDemo`), `components/WorkspaceBar.tsx` (`onBackHome`) | **P1** | Tidak ada modal konfirmasi, tidak ada snapshot/undo untuk `Demo Theme` (`ingestFileList(..., true)` langsung menimpa state), dan tidak ada listener `beforeunload`. Klik logo header, `← Converter`, `Back`, `Clear`, atau link footer langsung menghapus semua item. |
| 2 | Proteksi RAM, filter ekstensi/ukuran sebelum `arrayBuffer()`, chunking, Cancel Import | **Confirmed** | `hooks/useCursorTheme.ts` (`readEntryRecursively`, `collectDroppedFiles`, `handleBrowserFiles`, `ingestFileList`), `lib/nkx/worker-client.ts`, `workers/nkx.worker.ts`, `lib/nkx/zip-extractor.ts` (`MAX_ZIP_*`) | **P1** | `handleBrowserFiles` (baris 345–354), `readEntryRecursively` (baris 54–60), dan fallback `collectDroppedFiles` (baris 97–104) memanggil `file.arrayBuffer()` via `Promise.all` untuk **semua** file sebelum cek ekstensi/ukuran. Batas jumlah/ukuran hanya berlaku di `zip-extractor.ts`, belum ada di impor folder/file lepas, dan belum ada `AbortController` / tombol Cancel. |
| 3 | Aksesibilitas keyboard `CursorListPane` (hapus `<div onClick>` + nested interactive) | **Confirmed** | `components/CursorListPane.tsx` (baris 217–337) | **P1** | Tiap baris memakai `<div data-cursor-row="true" onClick={...}>` tanpa `role`/`tabIndex`/`onKeyDown`, membungkus `<select>` dan `<button>` hapus dengan `stopPropagation()`. Shortcut `ArrowUp`/`ArrowDown` hanya aktif global di `NekoCurXStudio.tsx` ketika fokus bukan di `button`/`select`/`input`. |
| 4 | Keamanan overwrite `install.sh` & konsistensi klaim POSIX vs Bash | **Confirmed** | `lib/nkx/theme-builder.ts` (`buildInstallScript`, baris 59–98), `scripts/verify-xcursor-native.sh` (baris 31), `tests/integration/theme-pipeline.test.ts` (baris 117–121), `README.md` (baris 46), `public/llms.txt` (baris 33) | **P1** | `install.sh` memakai `#!/usr/bin/env bash`, `set -euo pipefail`, `BASH_SOURCE[0]`, dan `[[ ... ]]`, tetapi `README.md` & `llms.txt` menyebutnya **"POSIX"**. Baris 79 menjalankan `rm -rf -- "${DEST}"` tanpa cek apakah folder sudah ada, tanpa prompt konfirmasi, tanpa backup, tanpa staging swap, dan tanpa `--force`. |
| 5 | Klasifikasi *partial export* vs gagal total | **Confirmed** | `lib/nkx/preflight.ts` (baris 49–64, 181–194), `components/NekoCurXStudio.tsx` (baris 169–175, 486–497), `components/PreflightReportPanel.tsx` (baris 21–29, 47–61), `lib/nkx/errors.ts` | **P1** | `PARSE_ERRORS` di `preflight.ts` selalu ber-severity `"error"` walau `validItems.length > 0`. Akibatnya badge tab `Export` dan ikon Pre-flight menampilkan error fatal merah (`1 err`) alih-alih membedakan *partial export warning* dari gagal total (`NO_VALID_CURSORS`). |
| 6 | Integrasi Playwright E2E ke CI | **Confirmed** | `.github/workflows/ci.yml` (baris 1–36), `package.json` (`test:e2e`), `playwright.config.ts` | **P1** | Workflow `verify` hanya menjalankan `lint`, `typecheck`, `test` (Vitest), dan `build`. Belum ada job Playwright, cache browser Chromium, atau upload artifact trace/screenshot saat gagal. |
| 7 | Label Cursor Role manusiawi (tetap simpan token XCursor teknis) | **Confirmed** | `components/CursorListPane.tsx` (baris 302–323), `lib/nkx/detector.ts` (`linuxCursorRoles`), `assets/compat_aliases.json` | **P2** | Dropdown `<select>` hanya menampilkan token mentah (`left_ptr`, `hand2`, `xterm`, `fleur`, `sb_h_double_arrow`, dll.) tanpa label ramah pengguna awam. |
| 8 | Transparansi 3 status mapping + penjelasan `extras/` + duplicate role | **Partial** | `components/CursorListPane.tsx` (baris 265–273), `lib/nkx/types.ts` (`matchSource`), `lib/nkx/preflight.ts` (`DUPLICATE_ROLE`, baris 103–114), `lib/nkx/theme-builder.ts` (baris 162–177) | **P2** | Tipe `matchSource` sudah membedakan `"inf" | "filename" | "manual" | "unmapped"` dan `preflight.ts` sudah mendeteksi `DUPLICATE_ROLE`, **tetapi** `CursorListPane` hanya menampilkan ikon centang untuk `"inf"` — tidak ada indikator jelas untuk `Manual`, `Unmapped`, duplicate role di level baris, atau penjelasan singkat arti `extras/`. |
| 9 | Penyempurnaan `CursorInspector` (tooltip hotspot, badge Original vs Generated, animasi FPS/rata-rata/rentang) | **Confirmed** | `components/CursorInspector.tsx` (baris 329–380, 397–427, 476–482) | **P2** | Hotspot Editor belum punya keterangan koordinat singkat (origin pojok kiri atas, di-clamp, ikut diskalakan). Ukuran hasil scaling hanya ditandai tanda `*` tanpa keterangan `Original` vs `Generated`. Baris animasi hanya menampilkan `Frame 1–8 · 133 ms` memakai `activeFrame.delayMs` (tidak akurat untuk `.ani` berdurasi variabel seperti `Normal.ani` `[14,14,4,5,6,4,14,14]`) dan belum menampilkan FPS. |
| 10 | Optimasi performa thumbnail animasi di list | **Confirmed** | `components/CursorListPane.tsx` (baris 247–252), `components/CursorCanvas.tsx` (baris 68–94) | **P2** | Setiap baris animasi memanggil `<CursorCanvas isPlaying={isAnimated} />` sekaligus. Pada pack 15–100 `.ani`, semua baris menjalankan timer `setTimeout` + `putImageData` bersamaan meski tidak dipilih. |
| 11 | Upgrade `PreflightReportPanel` (ringkasan angka terstruktur) | **Partial** | `components/PreflightReportPanel.tsx` (baris 30–34), `lib/nkx/preflight.ts` (`PreflightReport`) | **P2** | Saat ini hanya 1 baris `15 mapped · 0 extras · ~79 links`. Belum merinci angka **Valid**, **Failed/Skipped**, **Assigned roles**, **Duplicate roles**, **Missing standard roles**, dan **Compatibility aliases** dalam grid ringkas yang mudah dipindai. |
| 12 | Target-specific Quick Install di `ExportSuccessBanner` (+ fix bug `cd` folder!) | **Confirmed** | `components/ExportSuccessBanner.tsx` (baris 33–37, 80), `components/landing/InstallGuideSection.tsx` (baris 15–93) | **P2** | `ExportSuccessBanner` hardcoded ke **Hyprland** saja, menduplikasi command dari `InstallGuideSection`, **dan punya bug nyata di baris 34**: `cd "${safeTheme}"` padahal nama folder di dalam ZIP adalah `"${safeTheme}-Linux"` (`theme-builder.ts:125`). |
| 13 | Klarifikasi eksplisit XCursor 1.0 vs native Hyprcursor | **Partial** | `lib/faq.ts` (baris 41–46), `components/landing/InstallGuideSection.tsx` (baris 39), `components/ExportPanel.tsx` | **P2** | FAQ & Install Guide sudah menyinggung `HYPRCURSOR_THEME`, tetapi tab Export / summary belum menegaskan secara ringkas bahwa output adalah **XCursor 1.0**, bukan tema **native Hyprcursor**. |
| 14 | Audit kontras Dark Mode & Light Mode (WCAG AA `>= 4.5:1`) | **Confirmed** | `app/globals.css` (baris 41, 86, 87), `components/ExportPanel.tsx` (baris 313), `DESIGN.md` (baris 6, 47) | **P2** | Hasil hitung luminans aktual: **(a)** Dark `--accent` `#3b6cff` + `#ffffff` = **`4.40:1`** (gagal `< 4.5:1`); **(b)** Light `--accent-danger` `#e11d48` pada `--accent-warn` `#fff3c4` (`ExportPanel.tsx:313`) = **`4.22:1`** (gagal `< 4.5:1`). Token lain lulus (`>= 4.70:1`). Detail lengkap di Bagian 5. |
| 15 | Perluasan FAQ (7 topik) + sinkronisasi `FAQPage` JSON-LD | **Confirmed** | `lib/faq.ts` (8 item saat ini), `app/layout.tsx` (`faqJsonLd`, baris 126–137) | **P3** | `FAQPage` JSON-LD sudah otomatis diturunkan dari `FAQ_ITEMS`, jadi cukup perluas `lib/faq.ts` secara terkurasi. Topik yang belum terjawab eksplisit: native Hyprcursor, apakah animasi `.ani` dipertahankan, duplicate roles, penggunaan offline, dukungan browser untuk folder import, dan kompatibilitas mobile. Topik `extras/` sudah ada sebagian di `extras-install-variants` (perlu dipertajam). |
| 16 | Copywriting `FeaturesSection` berorientasi fungsi/manfaat | **Partial** | `components/landing/FeaturesSection.tsx` (baris 11–65) | **P3** | Sudah ringkas & bebas hype, namun beberapa judul/kalimat masih sangat berorientasi implementasi (`Binary Parsing`, `RIFF/ACON sequences...`). Bisa diringkas agar manfaat ke pengguna Linux terbaca dulu dengan istilah teknis di posisi sekunder. |
| 17 | Keputusan Landing Preview & catatan privasi faktual | **Partial** | `components/EmptyStateHero.tsx`, `README.md` (baris 123–125), `lib/faq.ts` (baris 9–13) | **P3** | Hero sudah jujur tanpa mockup palsu. Catatan privasi tenang 1 baris belum terlihat langsung di area dropzone/hero (hanya ada di FAQ & README). Belum ada checklist audit network request untuk memverifikasi klaim 0 upload. |
| 18 | Simpan / pulihkan proyek (Export/Import JSON → opsi IndexedDB) | **Confirmed** | `hooks/useCursorTheme.ts` (`items`, `options`, hotspot & role manual) | **P3** | Belum ada fitur simpan/impor konfigurasi proyek JSON maupun pemulihan sesi lokal. |
| 19 | Benchmark performa (10/50/100 file) & matriks uji Linux/browser nyata | **Confirmed** | `scripts/` (hanya ada `verify-xcursor-native.sh`), `tests/` | **P3** | Belum ada script/prosedur benchmark ukuran batch maupun checklist uji lintas compositor/aplikasi/browser. |
| 20 | Audit klaim docs vs kode nyata | **Confirmed** | `README.md`, `public/llms.txt`, `DESIGN.md`, `components/landing/InstallGuideSection.tsx`, `lib/site.ts` | **P3** | Ditemukan 6 ketidaksesuaian nyata (daftar lengkap di bawah). |

### Temuan Tambahan dari Audit Docs vs Kode (#20)
1. **`DESIGN.md` (baris 58–61):** masih mendokumentasikan `NekoPaw Demo` (8 cursor prosedural), padahal aplikasi sudah memakai **Shima Rin** (15 `.ani` dari `public/demo/demo-theme.zip`, author `AikoAii`).
2. **`README.md` (baris 33):** label screenshot masih tertulis `Inspect Workspace (Normal.cur)`, padahal gambar sudah menampilkan `Busy.ani`.
3. **`README.md` (baris 46) & `public/llms.txt` (baris 33):** menyebut `install.sh` sebagai **"idempotent POSIX installer"**, padahal `theme-builder.ts:65` memakai Bash (`#!/usr/bin/env bash`, `set -euo pipefail`, `BASH_SOURCE[0]`, `[[ ... ]]`).
4. **`components/ExportSuccessBanner.tsx` (baris 34):** bug path `cd "${safeTheme}"` (kurang `-Linux`), tidak sinkron dengan `InstallGuideSection.tsx` dan `theme-builder.ts:125`.
5. **`README.md` (baris 46) & `public/llms.txt` (baris 6, 30):** `extras/` tidak dibuat jika `extraCount === 0` (`theme-builder.ts:136–141`); URL repo di `llms.txt` memakai lowercase `aikoaii/nekocurx` sedangkan `lib/site.ts:5` memakai `AikoAii/NekoCurX`.
6. **`components/landing/InstallGuideSection.tsx` (baris 91):** menyebut `./scripts/verify-xcursor-native.sh` tanpa catatan bahwa script tersebut hanya ada di clone repository (bukan di dalam ZIP hasil export).
7. **Detail minor `hooks/useCursorTheme.ts` (baris 370–413):** `handleLoadDemo` memanggil `ingestFileList(..., true)` yang menurunkan `isLoading` sebelum `setOptions(...)` selesai; juga `handleBrowserFiles` membaca file terlebih dahulu lalu `ingestFileList` yang menyaring ekstensi.
8. **Terverifikasi akurat:** `assets/compat_aliases.json` benar-benar memiliki **15 role**, **79 symlink total / 79 unik**, **0 overlap** (sesuai `lib/site.ts:21–22` dan `README.md:43`). `README.md:121` akurat menyebut CI belum menjalankan E2E.

---

## 2. Keputusan Arsitektur yang Perlu Persetujuan

Sebelum saya mulai menulis kode di Phase A, mohon konfirmasi **4 keputusan singkat** berikut:

1. **Format `install.sh` (#4) — Bash vs POSIX `sh` murni:**
   - **Rekomendasi: (a) Tetap Bash (`#!/usr/bin/env bash`)** dengan hardening penuh (cek `${DEST}`, prompt konfirmasi default `N`, backup ber-timestamp, staging dir + swap, flag `--force`), lalu koreksi semua klaim `"POSIX"` menjadi `"Bash"` di `README.md`, `public/llms.txt`, dan UI.
   - *Alasan:* Hampir semua distro Linux desktop (Arch, Fedora, Ubuntu, Debian, NixOS via env) sudah menyediakan `bash`, lebih aman dari jebakan word-splitting/array/strict error handling (`set -euo pipefail`), serta selaras dengan `scripts/verify-xcursor-native.sh` (`bash -n`) dan semua instruksi `bash ./install.sh`.
   - *Alternatif:* (b) Konversi ke POSIX `#!/bin/sh` murni (menghapus `[[`, `BASH_SOURCE`, `pipefail`) bila ingin kompatibilitas BusyBox/Alpine minimal.

2. **Perilaku tombol `Demo Theme` saat workspace pengguna sedang aktif (#1):**
   - **Rekomendasi: Snapshot in-memory non-destruktif** (simpan workspace pengguna sementara saat berpindah ke Demo, tampilkan tombol `"Return to your workspace"` di `WorkspaceBar`, dan jangan memicu konfirmasi hapus saat klik `Try Demo`). Tombol `Clear` / `Back` / `← Converter` / logo header tetap menampilkan modal konfirmasi accessible jika ada perubahan/file belum diekspor.
   - *Alternatif:* Modal konfirmasi seragam untuk semua aksi reset termasuk `Demo Theme`.

3. **Landing preview & catatan privasi (#17):**
   - **Rekomendasi: Pertahankan hero minimal tanpa mockup palsu**, tambahkan **1 baris privasi tenang** di bawah tombol aksi dropzone (`"Files are processed in your browser and never uploaded."`) dan link kecil opsional ke section/screenshot asli (`docs/screenshots` tidak perlu di-bundle berat ke hero; atau opsi collapsible preview 1 screenshot asli di bawah hero jika diinginkan).
   - *Alasan:* Konsisten dengan prinsip anti-slop dan kecepatan load static export.

4. **Lingkup persistensi lokal (#18):**
   - **Rekomendasi:** Implementasikan **Export/Import Project Settings JSON** (ringan, deterministik, 100% opt-in, nol data tersimpan otomatis) pada Phase E, dan **tunda IndexedDB session recovery** sebagai fitur *opt-in / backlog* terpisah setelah ada permintaan pengguna nyata.

5. **Pilihan koreksi token Dark Mode `--accent` (#14):**
   - **Rekomendasi:** Ubah Dark `--accent` dari `#3b6cff` (`4.40:1`) ke **`#2b59ff` (`5.28:1`)** (konsisten dengan Light Mode `--accent`), atau `#3060ff` (`4.95:1`) jika ingin sedikit lebih terang. Untuk Light `--accent-danger` di atas `#fff3c4`, ubah ke **`#be123c` (`5.65:1` di warning, `6.29:1` di putih)**.

---

## 3. Urutan Eksekusi Bertahap (Phase A – E)

Setiap fase dirancang seukuran 1 PR mandiri yang aman di-review dan lolos gate verifikasi.

### Phase A — Safety, Reliability & CI (P1)
*Fokus: mencegah kehilangan kerja, proteksi RAM, aksesibilitas keyboard list, hardening `install.sh`, klasifikasi partial export, dan CI E2E.*

1. **Modal konfirmasi, Demo snapshot & `beforeunload` (#1)**
   - File baru: `components/ConfirmDialog.tsx` (native `<dialog>` atau accessible modal `role="dialog" aria-modal="true"` dengan focus trap, kembalikan fokus ke trigger, tutup via `Escape`, styling Soft Neo-Brutalism tanpa blur).
   - File diubah: `hooks/useCursorTheme.ts`, `components/NekoCurXStudio.tsx`, `components/WorkspaceBar.tsx`, `components/StudioHeader.tsx`.
   - Detail:
     - Tambah state `isDirty` (true jika ada item valid dan `builtSummary === null`, atau ada editan role/hotspot/opsi setelah export terakhir).
     - Listener `beforeunload` saat `isDirty` (dan saat `isLoading` impor/build).
     - Intersep `handleClearAll`, `Back`, `← Converter`, brand click, dan `handleScrollToSection` dengan `ConfirmDialog` jika `items.length > 0 && isDirty` (atau selalu konfirmasi saat ada item — ikuti preferensi sederhana agar mudah diprediksi).
     - Untuk `Demo Theme`: simpan `{ items, infFileName, infMapping, selectedId, filterMode, inputSource, options, builtSummary }` ke `savedWorkspaceRef`/state `savedWorkspace` saat user berada di workspace non-Demo; tampilkan tombol `"Return to your workspace"` di `WorkspaceBar`. (Bila user memutuskan `Clear` saat melihat Demo, tetap bersihkan demo dan beri opsi kembali bila snapshot masih ada, atau konfirmasi jelas.)
     - Rapikan urutan `setIsLoading` di `handleLoadDemo` agar tidak flip-flop sebelum `setOptions` selesai.
2. **Import streaming/chunked, filter awal & Cancel Import (#2)**
   - File baru: `lib/nkx/import-limits.ts` (konstanta bersama selaras dengan `zip-extractor.ts`: `MAX_IMPORT_FILES = 512`, `MAX_SINGLE_FILE_BYTES = 16 MB`, `MAX_SINGLE_ZIP_BYTES = 50 MB`, `MAX_TOTAL_IMPORT_BYTES = 128 MB`, `SUPPORTED_EXTENSIONS`).
   - File diubah: `lib/nkx/zip-extractor.ts` (re-use konstanta), `hooks/useCursorTheme.ts`, `lib/nkx/worker-client.ts`, `lib/nkx/protocol.ts`, `workers/nkx.worker.ts`, `components/CursorListPane.tsx`, `components/NekoCurXStudio.tsx`.
   - Detail:
     - Cek ekstensi (`.ani`, `.cur`, `.ico`, `.inf`, `.zip`, serta deteksi `.rar`/`.7z` untuk warning tanpa dibaca!) dan `file.size` **sebelum** memanggil `file.arrayBuffer()`. File non-cursor dilewati langsung & diringkas dalam 1 warning agregat (mis. `"Skipped 14 unsupported files (txt, png, jpg)."`).
     - Terapkan batas jumlah file & akumulasi byte untuk folder/multi-file drop dan file picker.
     - Ganti `Promise.all` pembacaan serentak dengan loop bertahap per chunk (mis. batch 4–8 file) dengan update progress sejak fase `"read"` (`Reading 12/80 files…`).
     - Tambah `AbortController` / `importRunIdRef` + tombol **Cancel** pada banner status/progress (`NekoCurXStudio.tsx` & `CursorListPane.tsx`). Saat dibatalkan: stop loop baca, abaikan hasil worker dengan `runId` lama (dan kirim pesan cancel / `terminate()` worker bila sedang sibuk lalu recreate otomatis pada batch berikutnya).
3. **Aksesibilitas keyboard `CursorListPane` (#3)**
   - File diubah: `components/CursorListPane.tsx`, `components/NekoCurXStudio.tsx`.
   - Detail:
     - Ubah container list menjadi `<ul role="listbox" aria-label="Loaded cursor files">` (atau list semantik `<ul role="list">` dengan tombol pilih eksplisit + `aria-current="true"` — **direkomendasikan** `<ul role="list">` + `<button type="button">` agar `<select>` dan tombol hapus berada **di luar** tombol pilih secara DOM, bebas nested interactive element!).
     - Struktur tiap `<li>`: `[<button select-row> thumbnail + filename + metadata + badges </button>] [controls: <select role> + <button remove>]`.
     - Navigasi keyboard `ArrowUp`/`ArrowDown`/`Home`/`End` memindahkan pilihan/fokus antar tombol cursor tanpa membajak tombol panah saat fokus ada di `<select>` atau `<input>` pencarian.
4. **Hardening `install.sh` (#4)**
   - File diubah: `lib/nkx/theme-builder.ts` (`buildInstallScript`), `tests/integration/theme-pipeline.test.ts`, `scripts/verify-xcursor-native.sh`.
   - Detail (sesuai rekomendasi Bash):
     - Tambah parsing flag `--force` / `-f` dan `--help` / `-h` (reject flag tak dikenal dengan exit code `1`).
     - Jika `${DEST}` sudah ada:
       - Jika non-force: tampilkan peringatan & prompt interaktif `Overwrite existing theme at ${DEST}? [y/N]` (jika stdin non-interaktif/EOF tanpa `--force`, keluar aman dengan pesan jelas agar tidak menghancurkan data di script otomatis!).
       - Jika disetujui atau `--force`: buat backup ber-timestamp `${DEST}.backup-YYYYMMDD-HHMMSS` (opsional skip backup hanya jika user hapus manual), copy ke staging directory sementara (`mktemp -d "${ICONS_DIR}/.${THEME_NAME}.tmp.XXXXXX"`), buat seluruh symlink di staging, lalu swap aman (`mv` lama ke backup → `mv` staging ke `${DEST}`), dengan `trap` membersihkan staging jika gagal di tengah jalan.
     - Pertahankan guard keamanan `${THEME_NAME}`, `${DEST}`, `shQuote()`, dan `ln -sfn --`.
   - **Dampak test yang disengaja:**
     - `tests/integration/theme-pipeline.test.ts` (baris 119): update assertion dari `'rm -rf -- "${DEST}"'` menjadi pengecekan mekanisme staging, backup, prompt overwrite, dan flag `--force`.
     - Tambah test eksekusi shell nyata (bila `bash` tersedia di runner Linux) untuk install baru, install ulang tanpa `--force` (non-interaktif ditolak aman), install ulang dengan `--force` (backup terbuat & symlink valid), dan nama tema dengan spasi/tanda kutip.
5. **Klasifikasi *partial export* vs gagal total (#5)**
   - File diubah: `lib/nkx/preflight.ts`, `components/PreflightReportPanel.tsx`, `components/NekoCurXStudio.tsx`, `components/ExportPanel.tsx`, `tests/unit/preflight.test.ts`.
   - Detail:
     - Di `preflight.ts`: jika `failedItems.length > 0 && validItems.length > 0`, beri severity **`"warning"`** dan code **`"PARTIAL_PARSE_ERRORS"`** (`"N file(s) failed to decode and will be skipped. Export will include the M valid cursor(s)."`). Hanya `NO_VALID_CURSORS` (`validItems.length === 0`) yang ber-severity **`"error"`**.
     - Di `NekoCurXStudio.tsx` (`exportBadgeLabel`): bedakan `0 valid` (merah), `partial` / warning (kuning amber), dan siap penuh (biru/hijau).
     - Tambah field ringkasan `validCount`, `failedCount` pada `PreflightReport`.
   - Risiko regresi: cek assertion `tests/unit/preflight.test.ts` jika ada yang mengharapkan `PARSE_ERRORS` ber-severity `"error"`.
6. **Playwright E2E di CI (#6)**
   - File diubah: `.github/workflows/ci.yml`.
   - Detail:
     - Tambah job `e2e` (`needs: verify`) atau step setelah `npm run build` (job terpisah menjaga feedback cepat pada lint/unit test):
       - Download artifact `out/` dari job `verify` (atau rebuild cepat).
       - Cache `~/.cache/ms-playwright` berdasarkan hash `package-lock.json`.
       - `npx playwright install --with-deps chromium` (hanya Chromium agar hemat waktu).
       - `npm run test:e2e`.
       - `actions/upload-artifact@v4` dengan `if: failure()` untuk `playwright-report/` dan `test-results/`.
     - Perkiraan dampak waktu CI: **+45–90 detik** saat cache Chromium warm, **+2–3 menit** saat cache cold.

---

### Phase B — Usability, Clarity, Inspector & Pre-flight (P2)
*Fokus: keterbacaan role, transparansi status mapping & `extras/`, inspector lebih informatif, pre-flight terstruktur, Quick Install sinkron & bug fix `cd`.*

1. **Label Cursor Role manusiawi (#7)**
   - File baru: `lib/nkx/role-labels.ts` (peta 15 role dari `compat_aliases.json` ke label awam + deskripsi singkat, mis. `left_ptr` → `Normal Pointer`, `hand2` → `Link Pointer`, `xterm` → `Text Selection`, `watch` → `Loading`, `left_ptr_watch` → `Working in Background`, `question_arrow` → `Help Pointer`, `crosshair` → `Crosshair`, `fleur` → `Move`, `sb_h_double_arrow` → `Horizontal Resize`, `sb_v_double_arrow` → `Vertical Resize`, `fd_double_arrow` → `Diagonal Resize (↘↖)`, `bd_double_arrow` → `Diagonal Resize (↙↗)`, `crossed_circle` → `Unavailable`, `pencil` → `Handwriting`, `up_arrow` → `Alternate Select`).
   - File diubah: `components/CursorListPane.tsx` (teks `<option>` = `Normal Pointer — left_ptr`, `value` tetap `left_ptr`; pencarian juga mencocokkan label manusiawi!), `components/CursorInspector.tsx` (header menampilkan label manusiawi + path teknis).
2. **Transparansi 3 status mapping, duplicate role & `extras/` (#8)**
   - File diubah: `components/CursorListPane.tsx`, `components/ExportPanel.tsx`.
   - Detail:
     - Status badge ringkas tanpa noise visual (1 badge kecil per baris, anti box-in-box):
       - `Auto` (untuk `"inf"` atau `"filename"`, dengan `title` spesifik: `"Mapped via install.inf"` / `"Matched from filename"`).
       - `Manual` (untuk `"manual"`).
       - `Unmapped` (untuk `"unmapped"` / `isExtra`).
     - Hitung `duplicateRoles` di `CursorListPane` (atau kirim `Set<string>` dari `preflight.duplicateRoles`); tandai baris yang bentrok dengan peringatan halus (`Duplicate`).
     - Saat `counts.extras > 0` atau filter `Extras` aktif, tampilkan 1 baris catatan faktual: `"Unmapped cursors are saved in extras/ inside the ZIP and are not assigned to standard Linux roles automatically."`
3. **Penyempurnaan `CursorInspector` (#9)**
   - File diubah: `components/CursorInspector.tsx`.
   - Detail:
     - **Hotspot Editor:** tambah 1 baris keterangan ringkas di bar editor (`"Origin is top-left (0, 0). Clamped to frame bounds and scaled proportionally to all generated sizes."`).
     - **Badge ukuran eksplisit:** ubah tombol ukuran menjadi label jelas `32 × 32 · Original` vs `48 × 48 · Generated` (atau sub-label `Orig`/`Gen` ringkas di layar sempit agar tidak overflow).
     - **Readout animasi:** tambah helper `summarizeFrameTiming(frames)`:
       - Jika semua `delayMs` seragam → `8 frames · 133 ms (~7.5 FPS)`.
       - Jika delay bervariasi (mis. `Normal.ani`) → `8 frames · avg 156 ms (67–233 ms, ~6.4 FPS) · now 233 ms`.
4. **Upgrade `PreflightReportPanel` (#11)**
   - File diubah: `lib/nkx/preflight.ts`, `components/PreflightReportPanel.tsx`.
   - Detail:
     - Tampilkan ringkasan angka kompak (grid 2×3 atau 3×2 tanpa kartu bersarang berlebih):
       - **Valid cursors** (`validCount`)
       - **Failed / Skipped** (`failedCount`)
       - **Assigned roles** (`mappedCount`)
       - **Duplicate roles** (`duplicateRoles.length`)
       - **Missing standard** (`missingCoreRoles.length`)
       - **Compat aliases** (`estimatedSymlinks`, dengan total kapabilitas `79` dari `COMPAT_SYMLINK_COUNT`)
     - Pertahankan daftar issue terperinci di bawahnya (dengan badge warna tepat: error fatal merah, warning/partial kuning, info biru).
5. **Single source of truth Quick Install & fix bug `cd` (#12) + Klarifikasi XCursor vs Hyprcursor (#13)**
   - File baru: `lib/install-guides.ts` (mengekspor `INSTALL_TARGETS` & helper `buildQuickInstallCommand(targetId, themeName)` agar **satu sumber data** dipakai oleh `InstallGuideSection.tsx` **dan** `ExportSuccessBanner.tsx`).
   - File diubah: `components/landing/InstallGuideSection.tsx`, `components/ExportSuccessBanner.tsx`, `components/ExportPanel.tsx`.
   - Detail:
     - **Fix bug nyata:** `ExportSuccessBanner` memakai `cd "${safeTheme}-Linux"` (sama dengan struktur folder ZIP sebenarnya di `theme-builder.ts:125`).
     - Tambah switcher target ringkas (`Hyprland`, `GNOME`, `KDE`, `X11`) di `ExportSuccessBanner` dengan tombol Copy.
     - Tambah 1 kalimat tenang di `ExportPanel` (dekat tombol export) dan `InstallGuideSection`: `"Exports XCursor 1.0 themes (not native Hyprcursor format)."`

---

### Phase C — Performance & Contrast (P2)
*Fokus: mengurangi beban CPU/frame rendering list `.ani` besar dan memastikan 100% WCAG AA.*

1. **Optimasi thumbnail animasi `CursorListPane` (#10)**
   - File diubah: `components/CursorListPane.tsx` (opsional `components/CursorCanvas.tsx`).
   - Detail:
     - Default: thumbnail baris di list menampilkan **frame pertama statis** (`isPlaying={false}`).
     - Hanya cursor yang sedang **dipilih** yang menjalankan animasi di `CursorInspector` (dan opsional saat baris di-hover di desktop jika dirasa menyenangkan — tetap `false` untuk baris tidak dipilih & saat `prefers-reduced-motion: reduce`).
     - Tambah catatan kecil di toolbar/ARIA jika perlu, tanpa clutter.
2. **Audit & koreksi kontras WCAG AA (#14)**
   - File diubah: `app/globals.css`, `DESIGN.md`.
   - Detail:
     - Ubah Dark `--accent` dari `#3b6cff` (`4.40:1`) → **`#2b59ff` (`5.28:1`)** (atau `#3060ff` `4.95:1` sesuai keputusan #5).
     - Ubah Light `--accent-danger` dari `#e11d48` (`4.22:1` pada `#fff3c4`) → **`#be123c` (`5.65:1` pada `#fff3c4`, `6.29:1` pada `#ffffff`)**.
     - Pertahankan `--accent-danger` di Dark mode (`#fda4af` = `8.04:1` pada `#2c2512`).
     - Tambah test/script verifikasi kontras ringan di `tests/` atau CI check opsional untuk mencegah regresi token warna.

---

### Phase D — FAQ, Copywriting, Privacy Line & Docs Consistency (P3)
*Fokus: kejelasan pengguna, trust faktual, dan nol drift antara dokumentasi vs kode.*

1. **Perluasan FAQ (`lib/faq.ts`) & otomatis sync JSON-LD (`app/layout.tsx`) (#15)**
   - Tambah/rapikan agar mencakup semua 7 topik (target total 12–13 item ringkas, hindari duplikasi):
     - Native Hyprcursor support (gabungkan/pertajam di `hyprland-ignore-adwaita`).
     - Apa yang terjadi pada file unmapped (`extras/`) — pertajam `extras-install-variants`.
     - Apakah animasi `.ani` dipertahankan (termasuk variable `rate` & `seq` frames, batas jiffy/16ms minimum).
     - Apa yang terjadi jika dua file memakai role yang sama (file pertama dipakai di `cursors/`, duplikat otomatis pindah ke `extras/` dengan suffix `_2` + peringatan pre-flight).
     - Penggunaan offline (static web app berjalan lokal di browser setelah halaman dimuat; cache browser/save page bila perlu).
     - Browser mana yang mendukung folder import (`webkitdirectory` / `webkitGetAsEntry` — Chromium, Firefox, Safari desktop terbaru; `.zip` sebagai fallback universal).
     - Kompatibilitas browser mobile (preview/convert `.zip` jalan di mobile, tetapi folder import & pemasangan tema tetap dilakukan di desktop Linux).
   - `app/layout.tsx` otomatis merender `faqJsonLd` dari `FAQ_ITEMS`.
2. **Copywriting `FeaturesSection` berorientasi manfaat (#16)**
   - File diubah: `components/landing/FeaturesSection.tsx`.
   - Ringkas tiap kartu menjadi judul aksi/manfaat + 1 kalimat lugas (istilah teknis di belakang/sekunder), contoh:
     - `Open Windows Cursors` — Convert animated `.ani`, static `.cur`, and `.ico` files with BMP and PNG frames.
     - `Drop Packs Directly` — Import folders, loose files, or `.zip` archives while skipping OS junk automatically.
     - `Auto-Map Linux Roles` — Match `install.inf` names and generate 79 X11/Wayland compatibility symlinks.
     - `Sharp HiDPI Sizes` — Generate 32, 48, and 64px sizes with Nearest, Bilinear, or Bicubic scaling.
     - `Fix Click Hotspots` — Step through frames, move hotspot pixels visually, and preview CSS cursor output.
     - `Ready-to-Install ZIP` — Export XCursor 1.0 themes with `index.theme`, optional `extras/`, and a safe `install.sh`.
3. **Catatan privasi tenang di landing + checklist audit network (#17)**
   - File diubah: `components/EmptyStateHero.tsx` (1 baris tenang di bawah tombol dropzone: `"Runs in your browser — files are never uploaded."`). Tanpa badge berkilau/pill/banner promosi.
4. **Sinkronisasi dokumentasi (#20)**
   - File diubah: `DESIGN.md` (ganti `NekoPaw Demo` → `Shima Rin`, 15 `.ani`, author `AikoAii`, update tabel token kontras), `README.md` (caption `Busy.ani`, Bash bukan POSIX, catatan `extras/` opsional, info E2E CI jika Phase A selesai, checklist network privacy singkat), `public/llms.txt` (Bash bukan POSIX, samakan casing URL GitHub `AikoAii/NekoCurX`, catatan `extras/` opsional), `components/landing/InstallGuideSection.tsx` (klarifikasi `scripts/verify-xcursor-native.sh` untuk clone repo).

---

### Phase E — Project Settings JSON & Benchmark Tooling (P3, Opsional)
*Fokus: portabilitas pengaturan proyek dan pengukuran performa berulang.*

1. **Export / Import Project Settings JSON (#18 tahap 1)**
   - File baru: `lib/nkx/project-settings.ts` (schema ber-versi `version: 1`: `themeName`, `author`, `comment`, `inherits`, `linuxFriendly`, `scaleAlgorithm`, serta map override per `relativePath`/filename: `assignedRole`, `isExtra`, `hotspotOverrides` per nominal size).
   - Validasi ketat input JSON (reject ukuran > 1 MB, field tak dikenal, nilai role invalid, koordinat non-finite/negatif).
   - UI ringkas di `ExportPanel` (2 tombol sekunder: `Save Settings` / `Load Settings`).
   - *Tahap 2 (IndexedDB session recovery):* **ditunda** sebagai proposal terpisah (hanya jika diminta user, wajib opt-in + tombol `Delete Local Session`).
2. **Script Benchmark Performa (#19)**
   - File baru: `scripts/bench-pipeline.ts` (dijalankan manual via `npx tsx` atau Node strip-types / Vitest bench terpisah, **tidak** menambah dependency runtime) untuk menguji batch sintetis **10, 50, dan 100 file** (campuran `.cur` & `.ani` 8-frame).

---

## 4. Acceptance Criteria & Verification Gate per Fase

| Fase | Command Gate Wajib | Test Baru / Update Test | Acceptance Criteria |
| :---: | :--- | :--- | :--- |
| **Phase A** | `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e` + `./scripts/verify-xcursor-native.sh` | Unit: `import-limits` / filter ekstensi & size, `preflight` partial vs total error; Integration: `theme-pipeline` (`install.sh` baru + bash execution test dengan `--force`, non-interaktif, backup, staging); E2E: modal konfirmasi `Clear`/`Back`, `Demo Theme` return to workspace, keyboard nav `CursorListPane` (Tab + Arrow + Enter), Cancel Import, partial parse warning badge. | Tidak ada reset kerja tanpa konfirmasi; file non-cursor tidak pernah memanggil `arrayBuffer()`; tombol baris bebas nested interactive; `install.sh` aman pada folder existing; CI job `e2e` hijau + upload artifact saat gagal. |
| **Phase B** | `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e` | Unit: `role-labels`, `buildQuickInstallCommand` (semua target pakai `cd "<name>-Linux"`), `summarizeFrameTiming` (uniform & variable); E2E: cek label role manusiawi, `ExportSuccessBanner` switcher 4 target, badge `Original`/`Generated`, ringkasan angka `PreflightReportPanel`. | Semua 15 role punya label manusiawi + token asli; bug `cd` terperbaiki; 1 sumber data perintah install; status `Auto`/`Manual`/`Unmapped`/`Duplicate` & `extras/` terbaca jelas; XCursor 1.0 vs Hyprcursor jelas. |
| **Phase C** | `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e` + cek screenshot Light & Dark | E2E: pastikan hanya inspector canvas yang looping saat default (thumbnail list statis), plus script/unit check rasio kontras WCAG AA (`>= 4.5:1`) semua pasangan token. | Tidak ada animasi paralel berlebih di list; Dark `--accent` & Light `--accent-danger` di warning keduanya `>= 4.5:1`. |
| **Phase D** | `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e` | Unit/snapshot ringan (opsional): validasi `FAQ_ITEMS` unique IDs & JSON-LD valid; manual review diff `README.md`, `DESIGN.md`, `public/llms.txt`. | Semua 7 topik FAQ tercakup & sinkron ke JSON-LD; hero tetap bersih + 1 baris privasi tenang; nol klaim basi (`POSIX`, `NekoPaw`, `Normal.cur`). |
| **Phase E** | `npm run typecheck && npm run lint && npm test && npm run build` | Unit: validasi schema/round-trip `project-settings.ts` (valid, corrupt JSON, invalid role, oversized). | Export/import settings JSON memulihkan mapping manual, hotspot, dan opsi export tanpa memengaruhi alur normal; benchmark script mencetak waktu & ukuran untuk 10/50/100 file. |

---

## 5. Audit Kontras Aktual (WCAG AA `>= 4.5:1`)

Dihitung langsung dari hex aktual `app/globals.css` (relative luminance WCAG 2.1):

| Mode | Pasangan Token / UI | Hex FG / BG | Rasio | Status | Koreksi |
| :---: | :--- | :---: | :---: | :---: | :--- |
| Light | `--accent` / putih (CTA) | `#2b59ff` / `#ffffff` | `5.28:1` | PASS | — |
| Light | `--accent-hover` / putih | `#1e46db` / `#ffffff` | `7.11:1` | PASS | — |
| Light | `--accent-link` / `--bg-subtle` | `#1e46db` / `#eef3fa` | `6.38:1` | PASS | — |
| Light | `--ink-secondary` / `--bg-features` | `#2e3745` / `#fffdf5` | `11.79:1` | PASS | — |
| Light | `--ink-muted` / `--bg-hero` | `#475569` / `#dbe9fe` | `6.17:1` | PASS | — |
| Light | `--accent-warn-ink` / `--accent-warn` | `#663c00` / `#fff3c4` | `8.53:1` | PASS | — |
| Light | `--accent-note` / ink gelap | `#111318` / `#ffd23f` | `12.87:1` | PASS | — |
| Light | **`--accent-danger` / `--accent-warn` (`ExportPanel:313`)** | `#e11d48` / `#fff3c4` | **`4.22:1`** | **FAIL** | **`#be123c` (`5.65:1` / `6.29:1` di putih)** |
| Light | `--support-bg` / putih | `#be123c` / `#ffffff` | `6.29:1` | PASS | — |
| Light | `--btn-github` / putih | `#1f2328` / `#ffffff` | `15.80:1` | PASS | — |
| Dark | **`--accent` / putih (CTA)** | `#3b6cff` / `#ffffff` | **`4.40:1`** | **FAIL** | **`#2b59ff` (`5.28:1`)** *(alt: `#3060ff` `4.95:1` / `#3664f5` `4.89:1`)* |
| Dark | `--accent-hover` / putih | `#2b59ff` / `#ffffff` | `5.28:1` | PASS | — |
| Dark | `--ink-primary` / `--bg-surface` | `#f3f5f8` / `#1e2430` | `14.24:1` | PASS | — |
| Dark | `--ink-secondary` / `--bg-subtle` | `#c6cfd9` / `#262d3b` | `8.76:1` | PASS | — |
| Dark | `--ink-muted` / `--bg-subtle` | `#a3b1c6` / `#262d3b` | `6.35:1` | PASS | — |
| Dark | `--accent-link` / `--bg-soft` | `#93c5fd` / `#1d2d4a` | `7.63:1` | PASS | — |
| Dark | `--accent-warn-ink` / `--accent-warn` | `#ffe08a` / `#2c2512` | `11.79:1` | PASS | — |
| Dark | `--accent-danger` / `--accent-warn` | `#fda4af` / `#2c2512` | `8.04:1` | PASS | — |
| Dark | `--btn-github` / putih | `#2d333b` / `#ffffff` | `12.74:1` | PASS | — |
| Dark | `--code-comment` / `--code-bg` | `#94a3b8` / `#0f172a` | `6.96:1` | PASS | — |
| Dark | `Edit` hotspot aktif (`#e11d48` / putih) | `#e11d48` / `#ffffff` | `4.70:1` | PASS | — |

---

## 6. Performance Benchmark Plan & Real-World Test Matrix

### 6.1 Performance Benchmark Plan (Target & Metrik)

| Batch Skenario | Komposisi | Metrik Dicatat | Target Awal |
| :--- | :--- | :--- | :--- |
| **Small (10 file)** | 7 `.cur` (32px) + 3 `.ani` (8f, 32px) | Waktu baca, parse worker, build ZIP, main-thread block | Read < 100 ms, parse < 150 ms, ZIP < 400 ms, 0 frame drop |
| **Medium (50 file)** | 30 `.cur` (32/48/64px) + 20 `.ani` (8–16f) | Peak JS heap (`performance.memory` / DevTools), waktu baca chunk, parse worker, build ZIP, responsivitas UI saat list scroll | Read progresif dengan UI responsif, peak RAM < 200 MB, ZIP < 3 s |
| **Large (100 file)** | 60 `.cur` + 40 `.ani` (8–16f, termasuk non-cursor sampah di folder) | Skip file non-cursor tanpa lonjakan RAM, efektivitas tombol Cancel, peak heap, build ZIP | 0 byte file non-cursor dibaca, Cancel berhenti < 500 ms, UI tidak freeze > 100 ms |
| **ANI Stress** | 15 `.ani` 64×64 (24f variable `rate` + `seq`) | FPS scrolling list (sebelum vs sesudah Phase C thumbnail statis) | Scroll list stabil ~60 FPS di desktop |

### 6.2 Checklist Audit Privasi (0 Upload Verification)
- [ ] Buka DevTools → tab **Network**, aktifkan *Preserve log*, filter `Fetch/XHR`.
- [ ] Muat folder, file lepas, dan `.zip` pengguna (non-Demo) lalu klik `Build & Download Theme (.zip)`.
- [ ] Pastikan **0 request eksternal** membawa nama file, isi biner, atau metadata tema pengguna (satu-satunya `fetch` yang sah adalah `GET /demo/demo-theme.zip` saat user klik `Try Demo`).

### 6.3 Matriks Uji Manual Linux, Aplikasi & Browser

#### Desktop Linux & Compositor
- [ ] **Hyprland (Wayland):** `install.sh` + `hyprctl setcursor` + `env = XCURSOR_THEME` + cek perilaku saat `HYPRCURSOR_THEME` aktif/non-aktif.
- [ ] **GNOME (Wayland):** `install.sh` + `gsettings set org.gnome.desktop.interface cursor-theme` + logout/login.
- [ ] **KDE Plasma:** `install.sh` + `plasma-apply-cursortheme` + cek fallback `Inherits=Breeze`.
- [ ] **X11 / WM ringan (i3/Openbox):** `~/.Xresources` + `xrdb -merge` + `~/.icons/default/index.theme`.
- [ ] **HiDPI / Fractional Scaling (125%, 150%, 200%):** bandingkan 32px-only vs `32/48/64px` (Nearest vs Bilinear vs Bicubic).

#### Aplikasi Target
- [ ] **Firefox** (Wayland native & XWayland)
- [ ] **Electron** (mis. Discord / VS Code)
- [ ] **Flatpak** (dengan & tanpa `flatpak override --user --filesystem=xdg-data/icons:ro`)

#### Browser & OS Pengguna Converter
- [ ] **Chromium / Chrome** (Linux, Windows, macOS) — folder drag/drop, `webkitdirectory`, `.zip`, Web Worker.
- [ ] **Firefox** (Linux, Windows, macOS) — folder picker, `.zip`, keyboard nav, download blob.
- [ ] **Safari** (macOS / iOS) — `.zip`, hotspot touch/click, download blob.
- [ ] **Mobile Android / iOS (`375×812`)** — `.zip` import, switcher `List/Inspect/Export`, zero overflow.

#### Edge Cases File & Keamanan
- [ ] File corrupt / header `RIFF` terpotong (memicu partial export warning bila ada file lain yang valid).
- [ ] ZIP terenkripsi / ber-password (pesan error jelas, tidak hang).
- [ ] ZIP path traversal (`../evil.cur`) dan `__MACOSX/` + `.DS_Store` (dilewati aman).
- [ ] Ukuran ekstrem (`> 128px` warning, `> 16 MB` per file / `> 50 MB` ZIP ditolak).
- [ ] `.ani` dengan `rate` bervariasi (mis. `Normal.ani` Shima Rin) & `seq` reordered.
- [ ] Pack tanpa `install.inf` (fallback heuristic nama file + `extras/`).
- [ ] Duplicate role (2 file sama-sama `left_ptr` → 1 di `cursors/`, 1 di `extras/` + suffix `_2` + warning).
- [ ] `install.sh` dijalankan ulang di folder yang sudah ada (prompt default aman, `--force`, backup terbuat, nama tema dengan spasi & tanda kutip `'`).
