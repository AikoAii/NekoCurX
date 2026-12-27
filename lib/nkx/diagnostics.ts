import type { LoadedCursorItem } from "./types";

export const APP_VERSION = "1.2.1";

export interface ExtractedDecoderDetails {
  chunkTag?: string;
  offsetHex?: string;
  expected?: string;
  actual?: string;
}

/**
 * Extracts up to `maxBytes` (default 16) as uppercase space-separated hex pairs.
 */
export function extractHeaderHex(bytes: Uint8Array, maxBytes = 16): string {
  if (!bytes || bytes.length === 0 || maxBytes <= 0) return "";
  const slice = bytes.subarray(0, Math.min(bytes.length, maxBytes));
  return Array.from(slice, (b) => b.toString(16).padStart(2, "0").toUpperCase()).join(" ");
}

/**
 * Renders printable ASCII characters (0x20-0x7E) from a space-separated hex string.
 */
export function formatHeaderAscii(headerHex: string): string {
  if (!headerHex.trim()) return "";
  return headerHex
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const code = Number.parseInt(pair, 16);
      if (!Number.isFinite(code)) return ".";
      return code >= 0x20 && code <= 0x7e ? String.fromCharCode(code) : ".";
    })
    .join("");
}

/**
 * Strips absolute local OS user home directories and drive prefixes so
 * exported issue reports never leak local usernames or machine paths.
 */
export function sanitizeDiagnosticPath(rawPath: string): string {
  const input = (rawPath ?? "").trim();
  if (!input) return "unknown-file";

  let cleaned = input.replace(/^file:\/\//i, "");

  // Scrub embedded home paths anywhere in strings (e.g. error messages or paths)
  cleaned = cleaned
    .replace(/([A-Za-z]:[\\/]+Users[\\/]+)[^\\/]+([\\/]*)/gi, "<user>/")
    .replace(/(\/Users\/)[^/]+(\/*)/g, "<user>/")
    .replace(/(\/home\/)[^/]+(\/*)/g, "<user>/");

  // If the entire string looks like a path, strip leading local roots/drives cleanly
  const normalized = cleaned.replace(/\\/g, "/");
  if (normalized.startsWith("<user>/")) {
    const rest = normalized.slice("<user>/".length).replace(/^\/+/, "");
    return rest || "unknown-file";
  }
  if (/^[A-Za-z]:\//.test(normalized)) {
    const rest = normalized.slice(3).replace(/^\/+/, "");
    return rest || "unknown-file";
  }
  if (normalized.startsWith("/")) {
    const parts = normalized.split("/").filter(Boolean);
    if (parts.length === 0) return "unknown-file";
    if (parts.length === 1) return parts[0];
    return parts.slice(-2).join("/");
  }

  return normalized;
}

/**
 * Extracts structured decoder hints (chunk 4CC, byte offset, expected vs actual sizes)
 * from decoder error messages without touching binary parser modules.
 */
export function parseDecoderDiagnosticDetails(
  message?: string
): ExtractedDecoderDetails {
  const text = (message ?? "").trim();
  if (!text) return {};

  const out: ExtractedDecoderDetails = {};

  const chunkMatch = text.match(
    /(?:chunk|form|list|tag|header|signature)\s+["']?([A-Za-z0-9 _-]{2,8})["']?/i
  );
  if (chunkMatch?.[1]) {
    out.chunkTag = chunkMatch[1].trim();
  }

  const offsetHexMatch = text.match(/\b0x[0-9a-fA-F]+\b/);
  const offsetDecMatch = text.match(
    /(?:offset|at\s+byte|@)\s*(\d+)/i
  );
  if (offsetHexMatch) {
    out.offsetHex = offsetHexMatch[0];
  } else if (offsetDecMatch?.[1]) {
    const val = Number.parseInt(offsetDecMatch[1], 10);
    if (Number.isFinite(val)) {
      out.offsetHex = `0x${val.toString(16)}`;
    }
  }

  const expGotMatch = text.match(
    /expected\s+([^,.;()]+?)\s*(?:,|;|got|found)\s*(?:got|found)?\s*([^.;()]+)/i
  );
  if (expGotMatch) {
    out.expected = expGotMatch[1].trim();
    out.actual = expGotMatch[2].trim();
  } else {
    const needGotMatch = text.match(
      /(?:need(?:ed)?|requires?)\s+(\d+\s*bytes?)\s*,?\s*(?:got|found|only|available)\s+(\d+\s*bytes?)/i
    );
    if (needGotMatch) {
      out.expected = needGotMatch[1].trim();
      out.actual = needGotMatch[2].trim();
    }
  }

  return out;
}

function getFileExtension(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name;
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "none";
  return base.slice(dot).toLowerCase();
}

/**
 * Formats a privacy-sanitized, local-only Markdown diagnostic summary
 * for failed cursor decode items (ready to paste into a GitHub issue).
 */
export function formatDiagnosticIssueReport(
  failedItems: LoadedCursorItem[]
): string {
  const lines = [
    "### NekoCurX Decode Diagnostic Report",
    `- **App:** NekoCurX v${APP_VERSION}`,
    `- **Failed files:** ${failedItems.length}`,
    "",
  ];

  if (failedItems.length === 0) {
    lines.push("No decode errors reported.");
    return lines.join("\n");
  }

  failedItems.forEach((item, index) => {
    const safePath = sanitizeDiagnosticPath(item.relativePath || item.fileName);
    const ext = getFileExtension(item.fileName || safePath);
    const safeBytes = Number.isFinite(item.fileSize) && item.fileSize >= 0 ? item.fileSize : 0;
    const rawMsg = item.errorMessage?.trim() || "Unknown decode error";
    const safeMsg = rawMsg
      .replace(/([A-Za-z]:[\\/]+Users[\\/]+)[^\\/]+([\\/]*)/gi, "<user>/")
      .replace(/(\/Users\/)[^/]+(\/*)/g, "<user>/")
      .replace(/(\/home\/)[^/]+(\/*)/g, "<user>/");
    const details = parseDecoderDiagnosticDetails(rawMsg);
    const hex = item.diagnosticHeaderHex?.trim() ?? "";
    const ascii = hex ? formatHeaderAscii(hex) : "";

    lines.push(`#### ${index + 1}. \`${safePath}\``);
    lines.push(`- **Extension:** \`${ext}\``);
    lines.push(`- **Size:** ${safeBytes} bytes`);
    lines.push(`- **Error code:** \`${item.errorCode ?? "UNKNOWN"}\``);
    lines.push(`- **Message:** ${safeMsg}`);
    lines.push(
      hex
        ? `- **Header (first <=16B):** \`${hex}\` (\`${ascii}\`)`
        : "- **Header (first <=16B):** unavailable"
    );
    if (details.chunkTag || details.offsetHex || details.expected || details.actual) {
      const parts: string[] = [];
      if (details.chunkTag) parts.push(`tag=${details.chunkTag}`);
      if (details.offsetHex) parts.push(`offset=${details.offsetHex}`);
      if (details.expected) parts.push(`expected=${details.expected}`);
      if (details.actual) parts.push(`actual=${details.actual}`);
      lines.push(`- **Decoder details:** ${parts.join(", ")}`);
    }
    lines.push("");
  });

  lines.push("_Generated locally in your browser. Zero files or personal paths were uploaded._");
  return lines.join("\n");
}
