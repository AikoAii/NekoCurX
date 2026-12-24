import { NkxError } from "./errors";

export interface RiffChunk {
  id: string;
  size: number;
  formType?: string;
  data?: Uint8Array;
  children: RiffChunk[];
}

const asciiDecoder = new TextDecoder("ascii");

function readFourCC(bytes: Uint8Array, offset: number): string {
  return asciiDecoder.decode(bytes.subarray(offset, offset + 4));
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(offset, true);
}

export function findChild(chunk: RiffChunk, id: string): RiffChunk | undefined {
  return chunk.children.find((c) => c.id === id);
}

export function findChildren(chunk: RiffChunk, id: string): RiffChunk[] {
  return chunk.children.filter((c) => c.id === id);
}

function parseChunk(
  bytes: Uint8Array,
  offset: number,
  limit: number
): { chunk: RiffChunk; nextOffset: number } {
  if (offset + 8 > limit) {
    throw new NkxError(
      "INVALID_RIFF_HEADER",
      "Unexpected end of data reading RIFF chunk header"
    );
  }

  const id = readFourCC(bytes, offset);
  const size = readU32LE(bytes, offset + 4);
  let pos = offset + 8;

  if (id === "RIFF" || id === "LIST") {
    if (size < 4 || pos + 4 > limit) {
      throw new NkxError(
        "INVALID_RIFF_HEADER",
        `Invalid RIFF container chunk "${id}": missing form type`
      );
    }
    const formType = readFourCC(bytes, pos);
    pos += 4;

    const declaredEnd = offset + 8 + size;
    const containerEnd = Math.min(limit, declaredEnd);
    const children: RiffChunk[] = [];

    while (pos + 8 <= containerEnd) {
      try {
        const res = parseChunk(bytes, pos, containerEnd);
        if (res.nextOffset <= pos) break;
        children.push(res.chunk);
        pos = res.nextOffset;
      } catch {
        // Stop gracefully on trailing padding or malformed tail chunk
        break;
      }
    }

    // Align container advance to word boundary (even size)
    const alignedEnd = offset + 8 + size + (size % 2);
    return {
      chunk: { id, size, formType, children },
      nextOffset: Math.min(limit, alignedEnd),
    };
  }

  const dataEnd = pos + size;
  if (dataEnd > limit) {
    throw new NkxError(
      "INVALID_RIFF_HEADER",
      `Invalid RIFF chunk "${id}": declared size (${size}) exceeds available data`
    );
  }

  const data = bytes.subarray(pos, dataEnd);
  const nextOffset = dataEnd + (size % 2);

  return {
    chunk: { id, size, data, children: [] },
    nextOffset: Math.min(limit, nextOffset),
  };
}

/**
 * Parses a RIFF binary stream with bounds checking and odd-byte alignment padding.
 */
export function parseRiff(buffer: Uint8Array): RiffChunk {
  if (buffer.length < 12) {
    throw new NkxError(
      "INVALID_RIFF_HEADER",
      "Buffer too small to contain a valid RIFF header"
    );
  }
  const { chunk } = parseChunk(buffer, 0, buffer.length);
  if (chunk.id !== "RIFF") {
    throw new NkxError(
      "INVALID_RIFF_HEADER",
      `Expected RIFF header, got "${chunk.id}"`
    );
  }
  return chunk;
}
