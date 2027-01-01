# Security Review — Final Release Readiness

**Reviewed Scope:** Dependency tree (`package.json`, `package-lock.json`, `bun.lock`), `lib/nkx/*`, `hooks/useCursorTheme.ts`, `scripts/generate-csp.mjs`, `scripts/serve-out.mjs`, `vercel.json`, `tests/*`

---

## A. Dependency Security (PostCSS & Next.js)

### Temuan Dependency Tree (sebelum perbaikan)
```text
nekocurx@1.3.0
├─┬ @tailwindcss/postcss@4.3.5
│ └── postcss@8.5.35          (sudah aman)
├─┬ next@15.5.31              (rilis stabil terbaru seri 15.5.x)
│ └── postcss@8.4.31          (RENTAN — <=8.5.22, memicu 4 advisory)
└─┬ vitest@5.1.2
  └─┬ vite@8.4.6
    └── postcss@8.5.35 deduped
```
- **Evaluasi Next.js 15.5.x:** `next@15.5.31` adalah versi patch stabil terbaru pada cabang `15.5.x` (`15.6.x` hanya tersedia sebagai `canary`). Tidak ada upgrade massal ke Next.js 16.
- **Evaluasi `next/dist/compiled/`:** Hanya berisi plugin/parser PostCSS (`postcss-preset-env`, `postcss-scss`, dsb.), bukan core `postcss`.
- **Perbaikan yang diterapkan:** Menambahkan targeted override di `package.json`:
  ```json
  "overrides": {
    "postcss": "8.5.35"
  }
  ```
- **Verifikasi pasca-override:**
  - `npm ls postcss next --all`: seluruh instance `postcss` teresolusi ke **`8.5.35`** (`next@15.5.31` deduped).
  - `bun audit`: **`No vulnerabilities found (checked 449 packages)`**.
  - `npm audit`: **`found 0 vulnerabilities`**.
  - `package-lock.json` dibuat dan disinkronkan via `npm install --package-lock-only --ignore-scripts`.
  - `npm ci --ignore-scripts --dry-run` (di direktori uji `/tmp` dengan `package.json` + `package-lock.json`): **exit 0 (`added 373 packages`)**. *(Memakai `--dry-run` agar tidak mengganggu `node_modules` yang dikelola `bun` di container.)*
  - Typecheck, 34/34 file Vitest (168 tes), ESLint, `next build`, dan Playwright E2E semuanya **lulus** dengan `postcss@8.5.35`.

---

## B. ZIP Decompression Security (`lib/nkx/zip-extractor.ts`)

| Lapisan Pengamanan | Mekanisme | Jenis Perlindungan |
| :--- | :--- | :--- |
| Pra-baca arsip | Batas ukuran `.zip` (`50 MB`), batas jumlah entri (`512` file; objek mentah ≤ `4×`). | Mencegah pemrosesan arsip terlalu besar sebelum `JSZip.loadAsync`. |
| Pra-dekompresi (metadata) | Filter `declaredSize > 16 MB`, `totalUncompressed + declaredSize > 128 MB`, serta rasio kompresi `> 1000×` **atau `compressedSize === 0`** untuk entri `≥ 1 MB`. | Filter awal sebelum inflasi dilakukan. |
| Pembatalan (`AbortSignal`) | `throwIfAborted(signal)` dijalankan sebelum `loadAsync`, sebelum setiap entri, dan sesudah `async("uint8array")`; diteruskan dari `hooks/useCursorTheme.ts`. | **Teruji unit** (`tests/unit/zip-extractor.test.ts`). Membatalkan impor multi-entri tanpa memproses sisa file. |
| Pasca-dekompresi (defensif) | Cek ulang `entryBytes.byteLength > 16 MB`, rasio aktual `> 1000×` (atau `compressedSize === 0`), warning jika `declaredSize !== entryBytes.byteLength`, dan tidak ada refund budget `totalUncompressed`. | **Pemeriksaan defensif** untuk menolak payload berbahaya dari retensi/pemrosesan lanjutan — **bukan** pencegahan *peak inflation memory*. |
| JSZip integrity error | Tampered central-directory `uncompressedSize` ditolak JSZip (`uncompressed data size mismatch`) dan dibungkus sebagai `NkxError("INVALID_ZIP")`. | **Teruji unit** (`tests/unit/zip-extractor.test.ts`). |

**Keterbatasan JSZip v3 yang harus dicatat secara jujur:**
1. `JSZip` membaca metadata ukuran melalui properti internal `_data.uncompressedSize` / `_data.compressedSize` (bukan API publik stabil).
2. `zipObj.async("uint8array")` **tidak mendukung streaming deflate dengan batas byte keras** — jika header ZIP dipalsukan agar mengklaim `uncompressedSize` kecil padahal stream DEFLATE berekspansi besar, JSZip/pako tetap mengalokasikan buffer sementara hingga inflasi selesai sebelum pemeriksaan pasca-dekompresi kita dijalankan. Untuk batas *peak memory* keras di masa depan, diperlukan penggantian ke streaming unzip Web Worker (mis. `fflate` dengan `onData` abort).

---

## C. Content Security Policy (Hash-Based, Tanpa `unsafe-inline` di `script-src`)

### Implementasi Otomatis Pasca-Build
`package.json` `"build"` kini menjalankan:
```text
next build && node scripts/generate-csp.mjs
```
`scripts/generate-csp.mjs`:
1. Memindai seluruh file `.html` di `out/` (`index.html`, `404.html`, `404/index.html`).
2. Memastikan **0** inline event handler (`onclick=`, dll.).
3. Menghitung SHA-256 hash untuk seluruh **inline executable `<script>`** (mengecualikan `<script src=...>` dan blok data non-eksekusi `type="application/ld+json"`).
4. Menghasilkan **21 hash SHA-256 unik** (total panjang header CSP **`1.387 bytes`**).
5. Menyimpan metadata ke `out/_csp.json` dan memperbarui `vercel.json` secara deterministik.

Kebijakan aktif:
- `script-src 'self' 'sha256-...' (21 hash)` — **tidak ada `'unsafe-inline'`** di `script-src`.
- `style-src 'self' 'unsafe-inline'` — masih diperlukan untuk atribut `style=` dinamis React/`motion` (24 di `index.html`, 1 di `404.html`).
- `img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`.

### Perbedaan Konfigurasi Lokal, Vercel, dan Deployment Aktual

| Lingkungan | Status | Detail |
| :--- | :---: | :--- |
| **Lokal (`scripts/serve-out.mjs`)** | **Teruji Runtime & E2E** | Membaca header langsung dari `vercel.json` (fallback `out/_csp.json`). `GET /` (`200`) mengembalikan CSP `1.387 bytes` (`unsafe-inline` di `script-src`: `false`). Seluruh **27 skenario Playwright E2E** lulus, termasuk asersi `consoleErrors === []` dan `pageErrors === []`. |
| **Konfigurasi Vercel (`vercel.json`)** | **Tersedia & Tersinkronisasi** | Dihasilkan otomatis oleh `scripts/generate-csp.mjs` pada setiap `npm run build`. |
| **Header Deployment Aktual (`nekocurx.vercel.app`)** | **Belum Diverifikasi** | Perubahan belum di-commit ke Git maupun di-deploy ke Vercel (tidak ada deploy tanpa izin). Setelah deploy, verifikasi header produksi dengan `curl -sI https://nekocurx.vercel.app`. |

---

## Ringkasan Safeguard Lain (Tetap Aktif)

- `lib/nkx/riff.ts`: `MAX_RIFF_DEPTH = 16` dan `MAX_RIFF_CHUNKS = 4096`.
- `lib/nkx/xcursor-reader.ts` / `ico-decoder.ts` / `image-decoder.ts`: batas total RGBA terdekode (`64 MB` / `64 MB` / `32 MB`).
- `lib/nkx/uninstall-script.ts` & `theme-builder.ts`: guard `! -L` pada symlink, `mktemp -d`, `mv`, dan quoting POSIX single-quote (`shQuote`). *Catatan inherent POSIX TOCTOU tetap berlaku bila proses lokal lain mengubah `~/.local/share/icons` secara bersamaan.*
- `lib/nkx/web-cursor-pack.ts`: sanitasi `*/` menjadi `* /` pada `cursors.css` dan `escapeHtml()` di `demo.html`.
- `lib/nkx/session-store.ts`: validasi dimensi & panjang buffer RGBA, hitung ulang `byteSize`.
- `lib/nkx/worker-client.ts`: `WorkerUnavailableError` dan validasi payload `onmessage`.
- `components/FrameFilmstrip.tsx`: `WeakMap` dihapus; memakai `sharedThumbScratchCanvas` tunggal.
