# Review Performa — Final Release Readiness

Seluruh angka di bawah adalah **hasil pengukuran nyata** pada lingkungan **Linux, Node.js `v22.24.0`**.

---

## 1. Benchmark Pipeline Node.js (`node scripts/bench-pipeline.mjs`)

Metodologi: **`2 warm-up + 20 measured runs`** per skenario. Kolom memori (`RSS`, `Heap`, `External`, `ArrayBuffers`) adalah **median *snapshot* `process.memoryUsage()` setelah iterasi selesai** — **bukan *peak memory***.

| Batch | Runs | Filter med / p95 (ms) | Parse med / p95 (ms) | Build ZIP med / p95 (ms) | ZIP Size | RSS snap (MB) | Heap snap (MB) | Ext snap (MB) | ABuf snap (MB) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Small (10)** | `2w+20` | `0.05 / 0.12` | `1.3 / 1.7` | `26.4 / 33.2` | `0.07 MB` | `240.8` | `29.2` | `19.2` | `17.5` |
| **Medium (50)** | `2w+20` | `0.12 / 0.26` | `13.8 / 21.3` | `415.3 / 566.0` | `1.21 MB` | `282.2` | `27.4` | `33.1` | `34.1` |
| **Large (100+5)** | `2w+20` | `0.26 / 0.44` | `34.0 / 78.0` | `984.9 / 1100.5` | `2.40 MB` | `282.2` | `27.3` | `36.8` | `37.4` |

**Interpretasi jujur:**
- Tahap **Filter** (< 0.5 ms P95) dan **Parse** (~34 ms median / ~78 ms P95 untuk 100 file) tetap sangat ringan.
- Waktu dominan berada pada **Build ZIP** (`JSZip` DEFLATE + encoding XCursor multi-size), yang memang sudah di-offload ke `workers/nkx.worker.ts` agar UI tidak macet.
- Snapshot memori `Heap` stabil di kisaran `27–29 MB`, dan `External`/`ArrayBuffers` di `17–37 MB` pada akhir iterasi (tidak mencerminkan lonjakan sementara selama kompresi/inflasi berlangsung).

---

## 2. Perbedaan Pengukuran Node.js vs Performa Browser

| Aspek | Node.js Benchmark | Browser Nyata |
| :--- | :--- | :--- |
| Eksekusi pipeline | Single-thread main loop (`node`) | Web Worker terpisah (`workers/nkx.worker.ts`) |
| `ImageDecoder` / Canvas 2D | Tidak diukur (PNG/GIF/WebP & UI render absen) | Berjalan di GPU/compositor & browser API |
| Memori | `process.memoryUsage()` *post-iteration snapshot* | Heap JS tab + GPU texture + Worker structured clone |
| Metrik yang belum diukur | Peak RSS / alokasi puncak DEFLATE | LCP, INP, frame time (FPS), dan peak memory pada tema > 50 MB |

---

## 3. Catatan Optimasi yang Diterapkan

- `components/FrameFilmstrip.tsx`: Satu `sharedThumbScratchCanvas` tingkat modul tanpa `WeakMap` (menghindari thumbnail basi jika buffer dimutasi in-place).
- `components/CursorCanvas.tsx`: Tetap memakai `WeakMap<CursorFrame, ImageData>` (grep memastikan tidak ada mutasi in-place terhadap `CursorFrame.rgbaPixels` yang sudah terpublikasi).
- `lib/nkx/worker-client.ts`: `WorkerUnavailableError` mencegah eksekusi ulang error domain di main thread.
- Seluruh 27 tes Playwright E2E (termasuk tes thumbnail statis di daftar kursor saat inspector beranimasi) lulus.
