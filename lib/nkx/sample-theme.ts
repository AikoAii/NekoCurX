/**
 * Generates genuine Windows binary .cur and .ani (RIFF/ACON) files + install.inf
 * entirely in memory for the pixel-art animated cat theme "NekoPaw Demo".
 * All cursors are crisp 32x32 RGBA pixel art encoded through the real NekoCurX pipeline.
 */

type RGBA = readonly [number, number, number, number];

const PALETTE: Record<string, RGBA> = {
  ".": [0, 0, 0, 0],
  K: [20, 23, 28, 255],       // #14171c outline, eyes, whiskers
  W: [255, 255, 255, 255],    // #ffffff fur / body
  S: [203, 213, 225, 255],    // #cbd5e1 cool shading
  B: [148, 184, 232, 255],    // #94b8e8 sky-blue tint / ear shadow
  D: [43, 89, 255, 255],      // #2b59ff cobalt accent
  P: [255, 143, 171, 255],    // #ff8fab pink paw pads / inner ears / cheeks
  Y: [255, 210, 63, 255],     // #ffd23f golden bell / sparkle
  R: [225, 29, 72, 255],      // #e11d48 coral-red unavailable accent
  C: [116, 185, 255, 255],    // #74b9ff light sky sparkle
};

const SIZE = 32;

function createGrid(w = SIZE, h = SIZE): Uint8ClampedArray {
  return new Uint8ClampedArray(w * h * 4);
}

function setPx(
  buf: Uint8ClampedArray,
  x: number,
  y: number,
  color: RGBA,
  w = SIZE,
  h = SIZE
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
  const idx = (iy * w + ix) * 4;
  if (color[3] === 0) return;
  buf[idx] = color[0];
  buf[idx + 1] = color[1];
  buf[idx + 2] = color[2];
  buf[idx + 3] = color[3];
}

function fillCircle(
  buf: Uint8ClampedArray,
  cx: number,
  cy: number,
  r: number,
  color: RGBA
): void {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) {
        setPx(buf, x, y, color);
      }
    }
  }
}

function drawLine(
  buf: Uint8ClampedArray,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: RGBA
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    setPx(buf, ix0, iy0, color);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function drawSprite(
  buf: Uint8ClampedArray,
  rows: readonly string[],
  offsetX = 0,
  offsetY = 0
): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      const color = PALETTE[ch];
      if (color && color[3] > 0) {
        setPx(buf, x + offsetX, y + offsetY, color);
      }
    }
  }
}

function applyOutline(buf: Uint8ClampedArray, color: RGBA = PALETTE.K): Uint8ClampedArray {
  const out = new Uint8ClampedArray(buf);
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const idx = (y * SIZE + x) * 4;
      if (buf[idx + 3] > 0) continue;
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= SIZE || ny < 0 || ny >= SIZE) continue;
        if (buf[(ny * SIZE + nx) * 4 + 3] > 0) {
          out[idx] = color[0];
          out[idx + 1] = color[1];
          out[idx + 2] = color[2];
          out[idx + 3] = color[3];
          break;
        }
      }
    }
  }
  return out;
}

function drawMiniSparkle(
  buf: Uint8ClampedArray,
  cx: number,
  cy: number,
  color: RGBA
): void {
  setPx(buf, cx, cy, color);
  setPx(buf, cx - 1, cy, color);
  setPx(buf, cx + 1, cy, color);
  setPx(buf, cx, cy - 1, color);
  setPx(buf, cx, cy + 1, color);
}

function drawMiniCatHead(
  buf: Uint8ClampedArray,
  ox: number,
  oy: number,
  variant: "normal" | "blink" | "grumpy" = "normal"
): void {
  // 14x12 cute white cat head template with pointy ears & pink inner ears
  const head = [
    "..K........K..",
    ".KWK......KWK.",
    ".KPKK.KK.KKPK.",
    ".KWWKKKKKKWWK.",
    "KWWWWWWWWWWWWK",
    "KWWWWWWWWWWWWK",
    "KWWWWWWWWWWWWK",
    "KWPWWKKKKWWPWK",
    "KSSWWWWWWWWSSK",
    ".KSSWWWWWWSSK.",
    "..KKKKKKKKKK..",
  ];
  drawSprite(buf, head, ox, oy);
  // Whiskers / cheeks
  setPx(buf, ox + 1, oy + 6, PALETTE.S);
  setPx(buf, ox + 12, oy + 6, PALETTE.S);
  // Nose & tiny w mouth
  setPx(buf, ox + 6, oy + 7, PALETTE.P);
  setPx(buf, ox + 7, oy + 7, PALETTE.P);
  setPx(buf, ox + 5, oy + 8, PALETTE.K);
  setPx(buf, ox + 8, oy + 8, PALETTE.K);
  setPx(buf, ox + 6, oy + 8, PALETTE.W);
  setPx(buf, ox + 7, oy + 8, PALETTE.W);

  if (variant === "normal") {
    // Shiny big eyes
    setPx(buf, ox + 4, oy + 5, PALETTE.K);
    setPx(buf, ox + 4, oy + 6, PALETTE.K);
    setPx(buf, ox + 9, oy + 5, PALETTE.K);
    setPx(buf, ox + 9, oy + 6, PALETTE.K);
    setPx(buf, ox + 4, oy + 5, PALETTE.K);
    setPx(buf, ox + 3, oy + 7, PALETTE.P);
    setPx(buf, ox + 10, oy + 7, PALETTE.P);
    // Tiny eye highlights
    setPx(buf, ox + 3, oy + 5, PALETTE.W);
    setPx(buf, ox + 10, oy + 5, PALETTE.W);
    setPx(buf, ox + 4, oy + 6, PALETTE.K);
    setPx(buf, ox + 9, oy + 6, PALETTE.K);
    setPx(buf, ox + 6, oy + 7, PALETTE.P);
    setPx(buf, ox + 7, oy + 7, PALETTE.P);
    setPx(buf, ox + 5, oy + 8, PALETTE.K);
    setPx(buf, ox + 6, oy + 7, PALETTE.P);
    setPx(buf, ox + 7, oy + 7, PALETTE.P);
    setPx(buf, ox + 8, oy + 8, PALETTE.K);
  } else if (variant === "blink") {
    // Happy curved closed eyes (u u)
    setPx(buf, ox + 3, oy + 6, PALETTE.K);
    setPx(buf, ox + 4, oy + 6, PALETTE.K);
    setPx(buf, ox + 5, oy + 6, PALETTE.K);
    setPx(buf, ox + 8, oy + 6, PALETTE.K);
    setPx(buf, ox + 9, oy + 6, PALETTE.K);
    setPx(buf, ox + 10, oy + 6, PALETTE.K);
    setPx(buf, ox + 2, oy + 7, PALETTE.P);
    setPx(buf, ox + 11, oy + 7, PALETTE.P);
  } else {
    // Grumpy > < eyes
    setPx(buf, ox + 3, oy + 5, PALETTE.K);
    setPx(buf, ox + 4, oy + 6, PALETTE.K);
    setPx(buf, ox + 3, oy + 7, PALETTE.K);
    setPx(buf, ox + 10, oy + 5, PALETTE.K);
    setPx(buf, ox + 9, oy + 6, PALETTE.K);
    setPx(buf, ox + 10, oy + 7, PALETTE.K);
    // Zig-zag mouth
    setPx(buf, ox + 5, oy + 8, PALETTE.R);
    setPx(buf, ox + 6, oy + 7, PALETTE.K);
    setPx(buf, ox + 7, oy + 8, PALETTE.K);
    setPx(buf, ox + 8, oy + 7, PALETTE.R);
  }
}

// 1. Normal.cur — Crisp cat-ear arrow pointer with tiny pink paw pad (hot: 4, 3)
function buildNormalCursor(): Uint8Array {
  const g = createGrid();
  const arrow = [
    "K...........",
    "KK..........",
    "KWK..KK.....",
    "KWWK.KPK....",
    "KWWWKWWK....",
    "KWWWWWWKK...",
    "KWWWWWWWWK..",
    "KWWPPWWWWWK.",
    "KWWPPWWWWWWK",
    "KWWWWBWWBWWK",
    "KWWWWBWWBWWK",
    "KWWSSWWWWWWK",
    "KWWSSKKKKKK.",
    "KWKWWK......",
    "KK.KWK......",
    "K..KWWK.....",
    "....KWWK....",
    "....KWWK....",
    ".....KSSK...",
    ".....KSSK...",
    "......KK....",
  ];
  drawSprite(g, arrow, 4, 3);
  return encodeDib32Cur(g, SIZE, SIZE, 4, 3);
}

// 2. Link.cur — Unmistakable cute index-pointing cat paw with pink toe beans (hot: 10, 4)
function buildLinkCursor(): Uint8Array {
  const g = createGrid();
  const paw = [
    "..KKKK..........",
    ".KWPPWK.........",
    ".KWPPWK.........",
    ".KWWWWK.........",
    ".KWWWWK.........",
    ".KWWWWKKKK......",
    ".KWWWWKWWWK.....",
    ".KWWWWKWWWK.....",
    ".KWWWWKKKKKK....",
    ".KWWWWKWWKWWK...",
    ".KWWWWKWWKWWKK..",
    ".KWWWWKWWKWWKWK.",
    ".KWWWWWWWWWWWWK.",
    "KWWWWWPPPPPWWWK.",
    "KWWWWPPPPPPPWWK.",
    "KWWWWPPPPPPPWWK.",
    "KSSSWWPPPPPWWBK.",
    ".KSSWWWWWWWWBK..",
    ".KSSWWWWWWWWBK..",
    "..KBSSSSSSSBK...",
    "..KYYYYYYYYYK...",
    "..KBBYYYYYBBK...",
    "...KKKKKKKKK....",
  ];
  drawSprite(g, paw, 7, 4);
  return encodeDib32Cur(g, SIZE, SIZE, 10, 4);
}

// 3. Text.cur — Crisp I-beam with tiny cat ears & golden dot (hot: 16, 16)
function buildTextCursor(): Uint8Array {
  const g = createGrid();
  const ibeam = [
    "K...K",
    "KP.PK",
    "KWWWK",
    "KWWWK",
    ".KWK.",
    "..K..",
    "..K..",
    "..K..",
    "..K..",
    "..K..",
    "..Y..",
    "..K..",
    "..K..",
    "..K..",
    "..K..",
    "..K..",
    ".KWK.",
    "KWWWK",
    "KWWWK",
    ".KKK.",
  ];
  drawSprite(g, ibeam, 14, 6);
  // Crisp outer outline for contrast on both light & dark themes
  const outlined = applyOutline(g, PALETTE.K);
  // Restore bright inner white/yellow/pink bars
  setPx(outlined, 15, 7, PALETTE.P);
  setPx(outlined, 17, 7, PALETTE.P);
  setPx(outlined, 15, 8, PALETTE.W);
  setPx(outlined, 16, 8, PALETTE.W);
  setPx(outlined, 17, 8, PALETTE.W);
  setPx(outlined, 16, 16, PALETTE.Y);
  setPx(outlined, 15, 23, PALETTE.W);
  setPx(outlined, 16, 23, PALETTE.W);
  setPx(outlined, 17, 23, PALETTE.W);
  return encodeDib32Cur(outlined, SIZE, SIZE, 16, 16);
}

// 4. Precision.cur — Symmetrical crosshair with pink paw center & whisker ticks (hot: 16, 16)
function buildPrecisionCursor(): Uint8Array {
  const g = createGrid();
  // Vertical & horizontal arms (inner bright white)
  drawLine(g, 16, 5, 16, 12, PALETTE.W);
  drawLine(g, 16, 20, 16, 27, PALETTE.W);
  drawLine(g, 5, 16, 12, 16, PALETTE.W);
  drawLine(g, 20, 16, 27, 16, PALETTE.W);

  // Subtle whisker accents flanking the center
  setPx(g, 10, 13, PALETTE.B);
  setPx(g, 11, 14, PALETTE.B);
  setPx(g, 22, 13, PALETTE.B);
  setPx(g, 21, 14, PALETTE.B);
  setPx(g, 10, 19, PALETTE.B);
  setPx(g, 11, 18, PALETTE.B);
  setPx(g, 22, 19, PALETTE.B);
  setPx(g, 21, 18, PALETTE.B);

  // Center pink paw pad dot
  setPx(g, 16, 16, PALETTE.P);
  setPx(g, 15, 16, PALETTE.P);
  setPx(g, 17, 16, PALETTE.P);
  setPx(g, 16, 15, PALETTE.P);
  setPx(g, 16, 17, PALETTE.P);

  const outlined = applyOutline(g, PALETTE.K);
  // Keep crisp center pip
  setPx(outlined, 16, 16, PALETTE.P);
  return encodeDib32Cur(outlined, SIZE, SIZE, 16, 16);
}

// 5. Help.cur — Cat-eared pointer + crisp '?' bubble with mini yellow/sky ears (hot: 4, 3)
function buildHelpCursor(): Uint8Array {
  const g = createGrid();
  const arrow = [
    "K...........",
    "KK..........",
    "KWK..KK.....",
    "KWWK.KPK....",
    "KWWWKWWK....",
    "KWWWWWWKK...",
    "KWWWWWWWWK..",
    "KWWPPWWWWWK.",
    "KWWPPWWWWWWK",
    "KWWWWBWWBWWK",
    "KWWWWSSKKKK.",
    "KWKWWK......",
    "KK.KWK......",
    "K..KWWK.....",
    "....KK......",
  ];
  drawSprite(g, arrow, 4, 3);

  const qMark = [
    ".KKKKK.",
    "KYYYYYK",
    "KYKKKYK",
    "KK...YK",
    "....KYK",
    "...KYK.",
    "..KYK..",
    "..KKK..",
    "..KYK..",
    "..KKK..",
  ];
  drawSprite(g, qMark, 20, 14);
  return encodeDib32Cur(g, SIZE, SIZE, 4, 3);
}

// 6. Working.ani — Pointer paw + 8-frame orbiting golden cat bell & sparkle star (hot: 4, 3)
function buildWorkingCursor(): Uint8Array {
  const frames: Uint8Array[] = [];
  const miniArrow = [
    "K........",
    "KK.......",
    "KWK.KK...",
    "KWWKKPK..",
    "KWWKWWK..",
    "KWWWWWWK.",
    "KWWPPWWWK",
    "KWWPPWWWK",
    "KWWBWWBWK",
    "KWWSSKKK.",
    "KWKWWK...",
    "KK.KWK...",
    "K...KK...",
  ];

  for (let i = 0; i < 8; i++) {
    const g = createGrid();
    drawSprite(g, miniArrow, 4, 3);

    // Mini cat-bell badge at bottom right (21, 21)
    const cx = 21;
    const cy = 21;
    const bob = i % 2 === 0 ? 0 : -1;
    // White circle base
    fillCircle(g, cx, cy + bob, 6.2, PALETTE.K);
    fillCircle(g, cx, cy + bob, 5.1, PALETTE.W);

    // Orbiting blue & golden dots
    const a1 = (i / 8) * Math.PI * 2;
    const a2 = a1 + Math.PI;
    const x1 = cx + Math.cos(a1) * 3.2;
    const y1 = cy + bob + Math.sin(a1) * 3.2;
    const x2 = cx + Math.cos(a2) * 3.2;
    const y2 = cy + bob + Math.sin(a2) * 3.2;
    fillCircle(g, x1, y1, 1.4, PALETTE.D);
    fillCircle(g, x2, y2, 1.3, PALETTE.Y);

    // Tiny blinking sparkle star above badge
    if (i % 4 === 0 || i % 4 === 1) {
      drawMiniSparkle(g, 26, 12, PALETTE.Y);
    } else {
      setPx(g, 26, 12, PALETTE.C);
    }

    // Center bell dot
    setPx(g, cx, cy + bob, PALETTE.P);

    frames.push(encodeDib32Cur(g, SIZE, SIZE, 4, 3));
  }
  return encodeAni(frames, 6); // 6 jiffies = 100ms per frame
}

// 7. Busy.ani — 8-frame peeking cat face with blinking eyes & chasing-tail yarn swirl (hot: 16, 16)
function buildBusyCursor(): Uint8Array {
  const frames: Uint8Array[] = [];
  for (let i = 0; i < 8; i++) {
    const g = createGrid();

    // Soft outer loading dots / chasing paw prints orbiting around the cat head
    const totalDots = 8;
    for (let d = 0; d < totalDots; d++) {
      const rel = (d - i + totalDots) % totalDots;
      const angle = (d / totalDots) * Math.PI * 2 - Math.PI / 2;
      const rx = 16 + Math.cos(angle) * 12.2;
      const ry = 16 + Math.sin(angle) * 12.2;
      if (rel === 0) {
        fillCircle(g, rx, ry, 2.2, PALETTE.K);
        fillCircle(g, rx, ry, 1.3, PALETTE.Y);
      } else if (rel === 1) {
        fillCircle(g, rx, ry, 1.8, PALETTE.K);
        fillCircle(g, rx, ry, 1.0, PALETTE.D);
      } else if (rel === 2) {
        fillCircle(g, rx, ry, 1.4, PALETTE.K);
        setPx(g, rx, ry, PALETTE.C);
      } else if (rel === 3) {
        setPx(g, rx, ry, PALETTE.B);
      } else if (rel === 4) {
        setPx(g, rx, ry, PALETTE.P);
      }
    }

    // Subtle bob + blink on frames 4 and 5
    const bob = i === 1 || i === 2 || i === 5 || i === 6 ? -1 : 0;
    const isBlink = i === 4 || i === 5;
    drawMiniCatHead(g, 9, 11 + bob, isBlink ? "blink" : "normal");

    frames.push(encodeDib32Cur(g, SIZE, SIZE, 16, 16));
  }
  return encodeAni(frames, 5); // ~83ms per frame
}

// 8. Unavailable.ani — 6-frame grumpy cat "> <" face wobbling cleanly inside a coral-red slash ring (hot: 16, 16)
function buildUnavailableCursor(): Uint8Array {
  const frames: Uint8Array[] = [];
  const offsets = [-1, 0, 1, 0, -1, 0];

  for (let i = 0; i < 6; i++) {
    const g = createGrid();
    const dx = offsets[i];

    // Spacious coral-red forbidden ring
    fillCircle(g, 16, 16, 13.0, PALETTE.K);
    fillCircle(g, 16, 16, 11.4, PALETTE.R);
    fillCircle(g, 16, 16, 9.2, PALETTE.W);

    // Subtle diagonal slash behind the cat face so "> <" stays crystal clear
    drawLine(g, 10, 22, 22, 10, PALETTE.R);
    drawLine(g, 10, 21, 21, 10, PALETTE.R);
    drawLine(g, 11, 22, 22, 11, PALETTE.R);

    // Mini grumpy cat face inside ring, wobbling left-right
    drawMiniCatHead(g, 9 + dx, 11, "grumpy");

    frames.push(encodeDib32Cur(g, SIZE, SIZE, 16, 16));
  }
  return encodeAni(frames, 7); // ~117ms per frame
}

// ---- Genuine Windows binary encoders (.cur & RIFF/ACON .ani) ----

function encodeDib32Cur(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  hotspotX: number,
  hotspotY: number
): Uint8Array {
  const xorSize = width * height * 4;
  const andRowBytes = Math.ceil(width / 32) * 4;
  const andSize = andRowBytes * height;
  const dibSize = 40 + xorSize + andSize;
  const totalSize = 6 + 16 + dibSize;

  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);

  // ICONDIR header (type = 2 for CUR)
  view.setUint16(0, 0, true);
  view.setUint16(2, 2, true);
  view.setUint16(4, 1, true);

  // ICONDIRENTRY
  out[6] = width >= 256 ? 0 : width;
  out[7] = height >= 256 ? 0 : height;
  out[8] = 0;
  out[9] = 0;
  view.setUint16(10, hotspotX, true);
  view.setUint16(12, hotspotY, true);
  view.setUint32(14, dibSize, true);
  view.setUint32(18, 22, true);

  // BITMAPINFOHEADER (40 bytes)
  const dibStart = 22;
  view.setUint32(dibStart + 0, 40, true);
  view.setInt32(dibStart + 4, width, true);
  view.setInt32(dibStart + 8, height * 2, true); // XOR + AND height
  view.setUint16(dibStart + 12, 1, true);
  view.setUint16(dibStart + 14, 32, true);
  view.setUint32(dibStart + 16, 0, true);
  view.setUint32(dibStart + 20, xorSize + andSize, true);

  // Bottom-up BGRA pixels
  const pixelStart = dibStart + 40;
  for (let y = 0; y < height; y++) {
    const srcRow = (height - 1 - y) * width * 4;
    const dstRow = pixelStart + y * width * 4;
    for (let x = 0; x < width; x++) {
      const si = srcRow + x * 4;
      const di = dstRow + x * 4;
      out[di] = rgba[si + 2];     // B
      out[di + 1] = rgba[si + 1]; // G
      out[di + 2] = rgba[si];     // R
      out[di + 3] = rgba[si + 3]; // A
    }
  }

  // AND mask (0 = use alpha, 1 = transparent)
  const andStart = pixelStart + xorSize;
  for (let y = 0; y < height; y++) {
    const srcRow = (height - 1 - y) * width * 4;
    for (let x = 0; x < width; x++) {
      if (rgba[srcRow + x * 4 + 3] === 0) {
        const byteIdx = andStart + y * andRowBytes + Math.floor(x / 8);
        out[byteIdx] |= 1 << (7 - (x % 8));
      }
    }
  }

  return out;
}

function writeFourCC(out: Uint8Array, offset: number, cc: string): void {
  for (let i = 0; i < 4; i++) {
    out[offset + i] = cc.charCodeAt(i);
  }
}

function encodeAni(curFrames: Uint8Array[], jifRate: number): Uint8Array {
  let framContentSize = 4; // "fram"
  for (const f of curFrames) {
    framContentSize += 8 + f.length + (f.length % 2);
  }

  // ACON (4) + anih (8 + 36) + LIST/fram (8 + framContentSize)
  const riffPayloadSize = 4 + 44 + 8 + framContentSize;
  const totalSize = 8 + riffPayloadSize;

  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);

  let pos = 0;
  writeFourCC(out, pos, "RIFF");
  view.setUint32(pos + 4, riffPayloadSize, true);
  writeFourCC(out, pos + 8, "ACON");
  pos += 12;

  // anih chunk
  writeFourCC(out, pos, "anih");
  view.setUint32(pos + 4, 36, true);
  pos += 8;
  view.setUint32(pos + 0, 36, true); // cbSize
  view.setUint32(pos + 4, curFrames.length, true); // nFrames
  view.setUint32(pos + 8, curFrames.length, true); // nSteps
  view.setUint32(pos + 12, 0, true);
  view.setUint32(pos + 16, 0, true);
  view.setUint32(pos + 20, 32, true); // bitCount
  view.setUint32(pos + 24, 1, true); // planes
  view.setUint32(pos + 28, jifRate, true); // jifRate
  view.setUint32(pos + 32, 1, true); // AF_ICON
  pos += 36;

  // LIST/fram
  writeFourCC(out, pos, "LIST");
  view.setUint32(pos + 4, framContentSize, true);
  writeFourCC(out, pos + 8, "fram");
  pos += 12;

  for (const f of curFrames) {
    writeFourCC(out, pos, "icon");
    view.setUint32(pos + 4, f.length, true);
    pos += 8;
    out.set(f, pos);
    pos += f.length + (f.length % 2);
  }

  return out;
}

export interface DemoThemeFile {
  name: string;
  bytes: Uint8Array;
}

export function generateDemoWindowsTheme(): {
  themeName: string;
  infContent: string;
  files: DemoThemeFile[];
} {
  const infContent = `[Version]
signature="$CHICAGO$"

[DefaultInstall]
CopyFiles = Scheme.Cur
AddReg    = Scheme.Reg

[Strings]
SCHEME_NAME = "NekoPaw Demo"
pointer     = "Normal.cur"
link        = "Link.cur"
work        = "Working.ani"
busy        = "Busy.ani"
text        = "Text.cur"
cross       = "Precision.cur"
help        = "Help.cur"
unavailable = "Unavailable.ani"
`;

  return {
    themeName: "NekoPaw Demo",
    infContent,
    files: [
      { name: "Normal.cur", bytes: buildNormalCursor() },
      { name: "Link.cur", bytes: buildLinkCursor() },
      { name: "Working.ani", bytes: buildWorkingCursor() },
      { name: "Busy.ani", bytes: buildBusyCursor() },
      { name: "Text.cur", bytes: buildTextCursor() },
      { name: "Precision.cur", bytes: buildPrecisionCursor() },
      { name: "Help.cur", bytes: buildHelpCursor() },
      { name: "Unavailable.ani", bytes: buildUnavailableCursor() },
    ],
  };
}
