/**
 * Generates genuine Windows binary .cur and .ani (RIFF/ACON) files + install.inf
 * entirely in memory so users can test the real NekoCurX binary parser,
 * hotspot visualizer, --linux-friendly normalizer, XCursor encoder, and ZIP builder.
 */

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

function renderCanvas(
  size: number,
  drawFn: (ctx: CanvasRenderingContext2D, s: number) => void
): Uint8ClampedArray {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return new Uint8ClampedArray(size * size * 4);
  }
  ctx.clearRect(0, 0, size, size);
  drawFn(ctx, size);
  return ctx.getImageData(0, 0, size, size).data;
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
  const s = 64; // High-DPI 64x64 so users can see --linux-friendly generate 32 & 48!

  // 1. Normal.cur (left_ptr) — crisp neko-inspired arrow with dark navy ink & blue/violet accent
  const arrowRgba = renderCanvas(s, (ctx) => {
    ctx.save();
    ctx.translate(4, 4);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 44);
    ctx.lineTo(12, 33);
    ctx.lineTo(22, 51);
    ctx.lineTo(29, 47);
    ctx.lineTo(19, 29);
    ctx.lineTo(34, 28);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, 0, 32, 48);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(1, "#e0ecff");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0b1226";
    ctx.stroke();

    // Subtle electric blue ear-like accent glint
    ctx.beginPath();
    ctx.moveTo(5, 11);
    ctx.lineTo(5, 29);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#1677ff";
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();
  });

  // 2. Link.cur (hand2) — stylized pointing hand
  const handRgba = renderCanvas(s, (ctx) => {
    ctx.save();
    ctx.translate(6, 4);
    ctx.beginPath();
    ctx.roundRect(14, 0, 10, 28, 5);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#0b1226";
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(6, 20, 32, 26, 11);
    ctx.fillStyle = "#eef2ff";
    ctx.fill();
    ctx.stroke();

    // Index highlight dot
    ctx.beginPath();
    ctx.arc(19, 6, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = "#7c5cfc";
    ctx.fill();
    ctx.restore();
  });

  // 3. Text.cur (xterm) — crisp I-beam
  const textRgba = renderCanvas(s, (ctx) => {
    ctx.save();
    ctx.strokeStyle = "#0b1226";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(22, 10);
    ctx.lineTo(42, 10);
    ctx.moveTo(22, 54);
    ctx.lineTo(42, 54);
    ctx.moveTo(32, 10);
    ctx.lineTo(32, 54);
    ctx.stroke();

    ctx.strokeStyle = "#1677ff";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(22, 10);
    ctx.lineTo(42, 10);
    ctx.moveTo(22, 54);
    ctx.lineTo(42, 54);
    ctx.moveTo(32, 10);
    ctx.lineTo(32, 54);
    ctx.stroke();
    ctx.restore();
  });

  // 4. Precision.cur (crosshair)
  const crossRgba = renderCanvas(s, (ctx) => {
    ctx.save();
    ctx.strokeStyle = "#0b1226";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(32, 8);
    ctx.lineTo(32, 24);
    ctx.moveTo(32, 40);
    ctx.lineTo(32, 56);
    ctx.moveTo(8, 32);
    ctx.lineTo(24, 32);
    ctx.moveTo(40, 32);
    ctx.lineTo(56, 32);
    ctx.stroke();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(32, 32, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#7c5cfc";
    ctx.fill();
    ctx.restore();
  });

  // 5. Busy.ani (watch) — 8-frame rotating blue/violet neko sparkle ring
  const busyFrames: Uint8Array[] = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const rgba = renderCanvas(s, (ctx) => {
      ctx.save();
      ctx.translate(32, 32);

      // Base ring
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#0b1226";
      ctx.stroke();

      // Rotating progress arc
      ctx.beginPath();
      ctx.arc(0, 0, 14, angle, angle + Math.PI * 1.15);
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      const g = ctx.createLinearGradient(-14, -14, 14, 14);
      g.addColorStop(0, "#1677ff");
      g.addColorStop(1, "#7c5cfc");
      ctx.strokeStyle = g;
      ctx.stroke();

      // Orbiting sparkle dot
      const dx = Math.cos(angle + Math.PI * 1.15) * 14;
      const dy = Math.sin(angle + Math.PI * 1.15) * 14;
      ctx.beginPath();
      ctx.arc(dx, dy, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#0b1226";
      ctx.fill();
      ctx.restore();
    });
    busyFrames.push(encodeDib32Cur(rgba, s, s, 32, 32));
  }

  // 6. Working.ani (left_ptr_watch) — arrow + animated mini spinner badge
  const workingFrames: Uint8Array[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const rgba = renderCanvas(s, (ctx) => {
      // Arrow
      ctx.save();
      ctx.translate(4, 4);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 38);
      ctx.lineTo(10, 29);
      ctx.lineTo(18, 44);
      ctx.lineTo(24, 40);
      ctx.lineTo(16, 25);
      ctx.lineTo(28, 24);
      ctx.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0b1226";
      ctx.stroke();
      ctx.restore();

      // Mini badge spinner
      ctx.save();
      ctx.translate(44, 42);
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#0b1226";
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 7.5, angle, angle + Math.PI * 1.2);
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.strokeStyle = i % 2 === 0 ? "#1677ff" : "#7c5cfc";
      ctx.stroke();
      ctx.restore();
    });
    workingFrames.push(encodeDib32Cur(rgba, s, s, 4, 4));
  }

  const infContent = `[Version]
signature="$CHICAGO$"

[DefaultInstall]
CopyFiles = Scheme.Cur
AddReg    = Scheme.Reg

[Strings]
SCHEME_NAME = "NekoSparkle Demo"
pointer     = "Normal.cur"
work        = "Working.ani"
busy        = "Busy.ani"
cross       = "Precision.cur"
text        = "Text.cur"
link        = "Link.cur"
`;

  return {
    themeName: "NekoSparkle Demo",
    infContent,
    files: [
      { name: "Normal.cur", bytes: encodeDib32Cur(arrowRgba, s, s, 4, 4) },
      { name: "Working.ani", bytes: encodeAni(workingFrames, 6) },
      { name: "Busy.ani", bytes: encodeAni(busyFrames, 5) },
      { name: "Precision.cur", bytes: encodeDib32Cur(crossRgba, s, s, 32, 32) },
      { name: "Text.cur", bytes: encodeDib32Cur(textRgba, s, s, 32, 32) },
      { name: "Link.cur", bytes: encodeDib32Cur(handRgba, s, s, 25, 6) },
    ],
  };
}
