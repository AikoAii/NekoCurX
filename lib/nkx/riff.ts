export interface RiffChunk {
  id: string;
  size: number;
  formType?: string;
  data?: Uint8Array;
  children: RiffChunk[];
}

const decoder = new TextDecoder("ascii");

function readFourCC(bytes: Uint8Array, offset: number): string {
  return decoder.decode(bytes.subarray(offset, offset + 4));
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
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
    throw new Error("Invalid RIFF header: unexpected end of data reading chunk header");
  }

  const id = readFourCC(bytes, offset);
  const size = readU32LE(bytes, offset + 4);
  let pos = offset + 8;

  if (id === "RIFF" || id === "LIST") {
    if (size < 4 || pos + 4 > limit) {
      throw new Error(`Invalid RIFF container chunk "${id}": missing form type`);
    }
    const formType = readFourCC(bytes, pos);
    pos += 4;
    const containerEnd = Math.min(limit, pos + (size - 4));
    const children: RiffChunk[] = [];

    while (pos + 8 <= containerEnd) {
      try {
        const res = parseChunk(bytes, pos, containerEnd);
        if (res.nextOffset <= pos) break;
        children.push(res.chunk);
        pos = res.nextOffset;
      } catch {
        // Stop on trailing padding or malformed tail chunk (matches C++ reader)
        break;
      }
    }

    const paddedEnd = pos + ((pos - offset) % 2);
    return {
      chunk: { id, size, formType, children },
      nextOffset: Math.min(limit, Math.max(containerEnd, paddedEnd)),
    };
  }

  const dataEnd = pos + size;
  if (dataEnd > limit) {
    throw new Error(`Invalid RIFF chunk "${id}": declared size (${size}) exceeds available data`);
  }

  const data = bytes.subarray(pos, dataEnd);
  const nextOffset = dataEnd + (size % 2);

  return {
    chunk: { id, size, data, children: [] },
    nextOffset: Math.min(limit, nextOffset),
  };
}

/**
 * Parses a RIFF binary stream (matches src/ani/riff.cpp).
 */
export function parseRiff(buffer: Uint8Array): RiffChunk {
  const { chunk } = parseChunk(buffer, 0, buffer.length);
  if (chunk.id !== "RIFF") {
    throw new Error(`Expected RIFF header, got "${chunk.id}"`);
  }
  return chunk;
}
