import { PNG } from "pngjs";
import type { PngDecoder } from "@/lib/nkx/ico-decoder";
import type { CursorFrame } from "@/lib/nkx/types";

/** Node.js PNG decoder adapter powered by pngjs for Vitest tests. */
export const nodePngDecoder: PngDecoder = async (
  data: Uint8Array,
  hotspotX: number,
  hotspotY: number
): Promise<CursorFrame> => {
  const png = PNG.sync.read(Buffer.from(data));
  return {
    width: png.width,
    height: png.height,
    hotspotX,
    hotspotY,
    delayMs: 0,
    rgbaPixels: new Uint8ClampedArray(png.data),
  };
};

export function createSolidRgba(
  w: number,
  h: number,
  r: number,
  g: number,
  b: number,
  a: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = a;
  }
  return out;
}

export function wrapIconDir(
  payload: Uint8Array,
  opts: {
    type?: 1 | 2;
    widthByte?: number;
    heightByte?: number;
    hotspotX?: number;
    hotspotY?: number;
  } = {}
): Uint8Array {
  const type = opts.type ?? 2;
  const total = 6 + 16 + payload.length;
  const buf = new ArrayBuffer(total);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);

  view.setUint16(0, 0, true);
  view.setUint16(2, type, true);
  view.setUint16(4, 1, true);

  out[6] = opts.widthByte ?? 0;
  out[7] = opts.heightByte ?? 0;
  view.setUint16(10, opts.hotspotX ?? 0, true);
  view.setUint16(12, opts.hotspotY ?? 0, true);
  view.setUint32(14, payload.length, true);
  view.setUint32(18, 22, true);
  out.set(payload, 22);
  return out;
}

export function buildBmp32Cur(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  opts: {
    type?: 1 | 2;
    hotspotX?: number;
    hotspotY?: number;
    topDown?: boolean;
    zeroAlphaWithMask?: boolean;
    compression?: number;
  } = {}
): Uint8Array {
  const xorSize = width * height * 4;
  const andRowBytes = Math.ceil(width / 32) * 4;
  const andSize = andRowBytes * height;
  const dib = new Uint8Array(40 + xorSize + andSize);
  const view = new DataView(dib.buffer);

  view.setUint32(0, 40, true);
  view.setInt32(4, width, true);
  view.setInt32(8, opts.topDown ? -height * 2 : height * 2, true);
  view.setUint16(12, 1, true);
  view.setUint16(14, 32, true);
  view.setUint32(16, opts.compression ?? 0, true);
  view.setUint32(20, xorSize + andSize, true);

  for (let y = 0; y < height; y++) {
    const srcY = opts.topDown ? y : height - 1 - y;
    for (let x = 0; x < width; x++) {
      const si = (srcY * width + x) * 4;
      const di = 40 + (y * width + x) * 4;
      dib[di] = rgba[si + 2];
      dib[di + 1] = rgba[si + 1];
      dib[di + 2] = rgba[si];
      dib[di + 3] = opts.zeroAlphaWithMask ? 0 : rgba[si + 3];

      if (rgba[si + 3] === 0) {
        const maskIdx = 40 + xorSize + y * andRowBytes + Math.floor(x / 8);
        dib[maskIdx] |= 1 << (7 - (x % 8));
      }
    }
  }

  return wrapIconDir(dib, {
    type: opts.type ?? 2,
    widthByte: width >= 256 ? 0 : width,
    heightByte: height >= 256 ? 0 : height,
    hotspotX: opts.hotspotX ?? 0,
    hotspotY: opts.hotspotY ?? 0,
  });
}

export function buildBmp24Cur(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  transparentPixel?: [number, number]
): Uint8Array {
  const rowBytes = Math.ceil((width * 3) / 4) * 4;
  const xorSize = rowBytes * height;
  const andRowBytes = Math.ceil(width / 32) * 4;
  const andSize = andRowBytes * height;
  const dib = new Uint8Array(40 + xorSize + andSize);
  const view = new DataView(dib.buffer);

  view.setUint32(0, 40, true);
  view.setInt32(4, width, true);
  view.setInt32(8, height * 2, true);
  view.setUint16(12, 1, true);
  view.setUint16(14, 24, true);

  for (let y = 0; y < height; y++) {
    const fileY = height - 1 - y;
    for (let x = 0; x < width; x++) {
      const di = 40 + fileY * rowBytes + x * 3;
      dib[di] = b;
      dib[di + 1] = g;
      dib[di + 2] = r;
      if (transparentPixel && transparentPixel[0] === x && transparentPixel[1] === y) {
        const maskIdx = 40 + xorSize + fileY * andRowBytes + Math.floor(x / 8);
        dib[maskIdx] |= 1 << (7 - (x % 8));
      }
    }
  }

  return wrapIconDir(dib, {
    widthByte: width,
    heightByte: height,
    hotspotX: 1,
    hotspotY: 2,
  });
}

export function buildIndexedBmpCur(
  bitCount: 1 | 4 | 8,
  width: number,
  height: number,
  paletteBgra: Array<[number, number, number, number]>,
  pixelIndex: (x: number, y: number) => number,
  hotspotX = 0,
  hotspotY = 0
): Uint8Array {
  const maxPalette = 1 << bitCount;
  const paletteCount = Math.min(paletteBgra.length, maxPalette);
  const paletteSize = paletteCount * 4;
  const rowBytes = Math.ceil((width * bitCount) / 32) * 4;
  const xorSize = rowBytes * height;
  const andRowBytes = Math.ceil(width / 32) * 4;
  const andSize = andRowBytes * height;
  const dib = new Uint8Array(40 + paletteSize + xorSize + andSize);
  const view = new DataView(dib.buffer);

  view.setUint32(0, 40, true);
  view.setInt32(4, width, true);
  view.setInt32(8, height * 2, true);
  view.setUint16(12, 1, true);
  view.setUint16(14, bitCount, true);
  view.setUint32(32, paletteCount, true);

  for (let i = 0; i < paletteBgra.length && i < maxPalette; i++) {
    const [b, g, r, a] = paletteBgra[i];
    dib[40 + i * 4] = b;
    dib[40 + i * 4 + 1] = g;
    dib[40 + i * 4 + 2] = r;
    dib[40 + i * 4 + 3] = a;
  }

  const pixelStart = 40 + paletteSize;
  for (let y = 0; y < height; y++) {
    const fileY = height - 1 - y;
    for (let x = 0; x < width; x++) {
      const idx = pixelIndex(x, y);
      if (bitCount === 8) {
        dib[pixelStart + fileY * rowBytes + x] = idx & 0xff;
      } else if (bitCount === 4) {
        const byteOff = pixelStart + fileY * rowBytes + Math.floor(x / 2);
        if (x % 2 === 0) {
          dib[byteOff] |= (idx & 0x0f) << 4;
        } else {
          dib[byteOff] |= idx & 0x0f;
        }
      } else if (bitCount === 1) {
        if (idx & 1) {
          const byteOff = pixelStart + fileY * rowBytes + Math.floor(x / 8);
          dib[byteOff] |= 1 << (7 - (x % 8));
        }
      }
    }
  }

  return wrapIconDir(dib, {
    widthByte: width >= 256 ? 0 : width,
    heightByte: height >= 256 ? 0 : height,
    hotspotX,
    hotspotY,
  });
}

export function buildPngCur(
  width: number,
  height: number,
  rgba: Uint8ClampedArray,
  hotspotX = 3,
  hotspotY = 5
): Uint8Array {
  const png = new PNG({ width, height });
  png.data = Buffer.from(rgba);
  const pngBuf = new Uint8Array(PNG.sync.write(png));
  return wrapIconDir(pngBuf, {
    type: 2,
    widthByte: width >= 256 ? 0 : width,
    heightByte: height >= 256 ? 0 : height,
    hotspotX,
    hotspotY,
  });
}

function writeFourCC(out: Uint8Array, offset: number, cc: string): void {
  for (let i = 0; i < 4; i++) {
    out[offset + i] = cc.charCodeAt(i);
  }
}

function makeChunk(id: string, data: Uint8Array): Uint8Array {
  const pad = data.length % 2;
  const out = new Uint8Array(8 + data.length + pad);
  const view = new DataView(out.buffer);
  writeFourCC(out, 0, id);
  view.setUint32(4, data.length, true);
  out.set(data, 8);
  return out;
}

export function buildAni(opts: {
  icons: Uint8Array[];
  jifRate?: number;
  numFramesHeader?: number;
  numStepsHeader?: number;
  rates?: number[];
  sequence?: number[];
  extraChunks?: Array<{ id: string; data: Uint8Array }>;
  formType?: string;
}): Uint8Array {
  const anih = new Uint8Array(36);
  const anihView = new DataView(anih.buffer);
  anihView.setUint32(0, 36, true);
  anihView.setUint32(4, opts.numFramesHeader ?? opts.icons.length, true);
  anihView.setUint32(
    8,
    opts.numStepsHeader ?? opts.sequence?.length ?? opts.icons.length,
    true
  );
  anihView.setUint32(20, 32, true);
  anihView.setUint32(24, 1, true);
  anihView.setUint32(28, opts.jifRate ?? 6, true);
  anihView.setUint32(32, 1, true);

  const chunks: Uint8Array[] = [makeChunk("anih", anih)];

  if (opts.extraChunks) {
    for (const c of opts.extraChunks) {
      chunks.push(makeChunk(c.id, c.data));
    }
  }

  if (opts.rates) {
    const r = new Uint8Array(opts.rates.length * 4);
    const rv = new DataView(r.buffer);
    opts.rates.forEach((val, idx) => rv.setUint32(idx * 4, val, true));
    chunks.push(makeChunk("rate", r));
  }

  if (opts.sequence) {
    const s = new Uint8Array(opts.sequence.length * 4);
    const sv = new DataView(s.buffer);
    opts.sequence.forEach((val, idx) => sv.setUint32(idx * 4, val, true));
    chunks.push(makeChunk("seq ", s));
  }

  const iconChunks = opts.icons.map((icon) => makeChunk("icon", icon));
  const framPayloadLen = 4 + iconChunks.reduce((acc, c) => acc + c.length, 0);
  const listBuf = new Uint8Array(8 + framPayloadLen);
  const listView = new DataView(listBuf.buffer);
  writeFourCC(listBuf, 0, "LIST");
  listView.setUint32(4, framPayloadLen, true);
  writeFourCC(listBuf, 8, "fram");
  let pos = 12;
  for (const ic of iconChunks) {
    listBuf.set(ic, pos);
    pos += ic.length;
  }
  chunks.push(listBuf);

  const riffPayloadLen = 4 + chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(8 + riffPayloadLen);
  const outView = new DataView(out.buffer);
  writeFourCC(out, 0, "RIFF");
  outView.setUint32(4, riffPayloadLen, true);
  writeFourCC(out, 8, opts.formType ?? "ACON");
  pos = 12;
  for (const ch of chunks) {
    out.set(ch, pos);
    pos += ch.length;
  }
  return out;
}
