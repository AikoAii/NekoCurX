import JSZip from "jszip";
import { NkxError } from "./errors";
import {
  CURSOR_EXTENSIONS,
  IGNORED_OS_BASENAMES,
  MAX_IMPORT_FILES,
  MAX_SINGLE_FILE_BYTES,
  MAX_SINGLE_ZIP_BYTES,
  MAX_TOTAL_IMPORT_BYTES,
  formatBytesMb,
  getFileExtension,
  isExtensionlessCursorCandidate,
  isUnsupportedArchiveExtension,
  isZipCandidate,
} from "./import-limits";
import { isXcursorBytes } from "./xcursor-reader";

export const MAX_ZIP_FILE_BYTES = MAX_SINGLE_ZIP_BYTES;
export const MAX_ZIP_ENTRIES = MAX_IMPORT_FILES;
export const MAX_SINGLE_ENTRY_BYTES = MAX_SINGLE_FILE_BYTES;
export const MAX_TOTAL_UNCOMPRESSED_BYTES = MAX_TOTAL_IMPORT_BYTES;

export interface ZipExtractionLimits {
  maxZipFileBytes: number;
  maxZipEntries: number;
  maxSingleEntryBytes: number;
  maxTotalUncompressedBytes: number;
}

export const DEFAULT_ZIP_LIMITS: ZipExtractionLimits = {
  maxZipFileBytes: MAX_ZIP_FILE_BYTES,
  maxZipEntries: MAX_ZIP_ENTRIES,
  maxSingleEntryBytes: MAX_SINGLE_ENTRY_BYTES,
  maxTotalUncompressedBytes: MAX_TOTAL_UNCOMPRESSED_BYTES,
};

export interface ExtractedZipEntry {
  name: string;
  relativePath: string;
  bytes: Uint8Array;
}

export interface ZipExtractionResult {
  entries: ExtractedZipEntry[];
  infEntry: ExtractedZipEntry | null;
  suggestedThemeName: string | null;
  warnings: string[];
}

const IGNORED_BASENAMES = IGNORED_OS_BASENAMES;
const NESTED_ARCHIVE_EXTENSIONS = new Set([".zip", ".rar", ".7z"]);

function getExtension(name: string): string {
  return getFileExtension(name);
}

function getBasename(relPath: string): string {
  const slash = relPath.lastIndexOf("/");
  return slash >= 0 ? relPath.slice(slash + 1) : relPath;
}

function getDepth(relPath: string): number {
  let count = 0;
  for (let i = 0; i < relPath.length; i++) {
    if (relPath[i] === "/") count += 1;
  }
  return count;
}

function normalizeRelativePath(rawName: string): {
  safe: boolean;
  path: string;
} {
  const unified = rawName.replace(/\\/g, "/").replace(/^\/+/, "");
  const segments = unified.split("/").filter((s) => s.length > 0 && s !== ".");
  if (segments.some((s) => s === "..")) {
    return { safe: false, path: unified };
  }
  return { safe: true, path: segments.join("/") };
}

function isMacOsJunk(relPath: string): boolean {
  const parts = relPath.split("/");
  return parts.some((seg) => seg.toLowerCase() === "__macosx");
}

function formatMb(bytes: number): string {
  return formatBytesMb(bytes);
}

function stripZipExtension(fileName: string): string | null {
  const base = getBasename(fileName.replace(/\\/g, "/"));
  const stripped = base.replace(/\.zip$/i, "").trim();
  return stripped.length > 0 ? stripped : null;
}

function inferRootFolder(paths: string[]): string | null {
  if (paths.length === 0) return null;
  let shared: string | null = null;
  for (const p of paths) {
    const slash = p.indexOf("/");
    if (slash <= 0) return null;
    const root = p.slice(0, slash);
    if (shared === null) {
      shared = root;
    } else if (shared !== root) {
      return null;
    }
  }
  return shared;
}

function isEncryptedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /encrypt|password/i.test(msg);
}

function getMetadataUncompressedSize(entry: JSZip.JSZipObject): number | null {
  const internal = entry as unknown as {
    _data?: { uncompressedSize?: unknown };
  };
  const size = internal._data?.uncompressedSize;
  return typeof size === "number" && Number.isFinite(size) && size >= 0
    ? size
    : null;
}

function getMetadataCompressedSize(entry: JSZip.JSZipObject): number | null {
  const internal = entry as unknown as {
    _data?: { compressedSize?: unknown };
  };
  const size = internal._data?.compressedSize;
  return typeof size === "number" && Number.isFinite(size) && size >= 0
    ? size
    : null;
}

const MAX_COMPRESSION_RATIO = 1000;
const RATIO_CHECK_MIN_UNCOMPRESSED_BYTES = 1024 * 1024; // 1 MB

export function isZipFile(file: { name: string; type?: string }): boolean {
  return isZipCandidate(file);
}

export function isUnsupportedArchiveName(name: string): boolean {
  return isUnsupportedArchiveExtension(name);
}

function createAbortError(message = "Import cancelled"): Error {
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw createAbortError();
  }
}

export async function extractCursorEntriesFromZip(
  bytes: Uint8Array,
  zipFileName: string,
  limitOverrides?: Partial<ZipExtractionLimits>,
  signal?: AbortSignal
): Promise<ZipExtractionResult> {
  throwIfAborted(signal);
  const limits: ZipExtractionLimits = {
    ...DEFAULT_ZIP_LIMITS,
    ...limitOverrides,
  };

  if (bytes.byteLength === 0) {
    throw new NkxError(
      "EMPTY_ZIP",
      `Archive "${zipFileName}" is empty.`
    );
  }

  if (bytes.byteLength > limits.maxZipFileBytes) {
    throw new NkxError(
      "ZIP_TOO_LARGE",
      `Archive "${zipFileName}" exceeds the ${formatMb(limits.maxZipFileBytes)} limit.`,
      `Got ${formatMb(bytes.byteLength)}`
    );
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch (err) {
    if (isEncryptedError(err)) {
      throw new NkxError(
        "ZIP_ENCRYPTED",
        `Archive "${zipFileName}" is password-protected or encrypted.`,
        "Extract it locally first or upload an unencrypted .zip."
      );
    }
    throw new NkxError(
      "INVALID_ZIP",
      `Could not read ZIP archive "${zipFileName}".`,
      err instanceof Error ? err.message : String(err)
    );
  }

  const allObjects = Object.values(zip.files);
  if (allObjects.length > limits.maxZipEntries * 4) {
    throw new NkxError(
      "ZIP_TOO_LARGE",
      `Archive "${zipFileName}" contains too many entries (limit: ${limits.maxZipEntries}).`
    );
  }

  const warnings: string[] = [];
  const cursorEntries: ExtractedZipEntry[] = [];
  const infEntries: ExtractedZipEntry[] = [];
  const seenNormalizedPaths = new Set<string>();
  let nonDirCount = 0;
  let totalUncompressed = 0;
  let skippedTraversal = 0;
  let skippedDuplicates = 0;

  for (const zipObj of allObjects) {
    throwIfAborted(signal);
    if (zipObj.dir) continue;

    const rawEntryName =
      (zipObj as unknown as { unsafeOriginalName?: string }).unsafeOriginalName ??
      zipObj.name;
    const normalized = normalizeRelativePath(rawEntryName);
    if (!normalized.safe) {
      skippedTraversal += 1;
      continue;
    }

    const relPath = normalized.path;
    if (!relPath || isMacOsJunk(relPath)) continue;

    const dedupeKey = relPath.toLowerCase();
    if (seenNormalizedPaths.has(dedupeKey)) {
      skippedDuplicates += 1;
      continue;
    }
    seenNormalizedPaths.add(dedupeKey);

    const baseName = getBasename(relPath);
    if (IGNORED_BASENAMES.has(baseName.toLowerCase())) continue;

    nonDirCount += 1;
    if (nonDirCount > limits.maxZipEntries) {
      throw new NkxError(
        "ZIP_TOO_LARGE",
        `Archive "${zipFileName}" exceeds the ${limits.maxZipEntries}-file limit.`
      );
    }

    const ext = getExtension(baseName);
    if (NESTED_ARCHIVE_EXTENSIONS.has(ext)) {
      warnings.push(
        `Skipped nested archive "${relPath}" inside "${zipFileName}". Extract it separately if needed.`
      );
      continue;
    }

    const maybeExtensionlessXcur =
      ext === "" &&
      isExtensionlessCursorCandidate(baseName) &&
      /(^|\/)cursors\//i.test(relPath);
    if (!CURSOR_EXTENSIONS.has(ext) && ext !== ".inf" && !maybeExtensionlessXcur) {
      continue;
    }

    const declaredSize = getMetadataUncompressedSize(zipObj);
    const compressedSize = getMetadataCompressedSize(zipObj);
    // Pre-decompression metadata checks act as an initial filter before JSZip buffers the entry.
    // Note: JSZip v3 exposes sizes via internal `_data` and lacks streaming byte-capped inflate,
    // so spoofed metadata can still cause transient allocation during `async("uint8array")`.
    if (declaredSize !== null) {
      if (declaredSize > limits.maxSingleEntryBytes) {
        throw new NkxError(
          "ZIP_TOO_LARGE",
          `File "${relPath}" exceeds the ${formatMb(limits.maxSingleEntryBytes)} per-file limit.`
        );
      }
      if (totalUncompressed + declaredSize > limits.maxTotalUncompressedBytes) {
        throw new NkxError(
          "ZIP_TOO_LARGE",
          `Archive "${zipFileName}" exceeds the ${formatMb(limits.maxTotalUncompressedBytes)} extracted size limit.`
        );
      }
      if (
        declaredSize >= RATIO_CHECK_MIN_UNCOMPRESSED_BYTES &&
        compressedSize !== null &&
        (compressedSize === 0 ||
          declaredSize / compressedSize > MAX_COMPRESSION_RATIO)
      ) {
        throw new NkxError(
          "ZIP_TOO_LARGE",
          `Entry "${relPath}" has a suspicious compression ratio and was rejected for safety.`
        );
      }
    }

    let entryBytes: Uint8Array;
    try {
      entryBytes = await zipObj.async("uint8array");
    } catch (err) {
      if (isEncryptedError(err)) {
        throw new NkxError(
          "ZIP_ENCRYPTED",
          `Entry "${relPath}" in "${zipFileName}" is encrypted or password-protected.`,
          "Extract it locally first or upload an unencrypted .zip."
        );
      }
      throw new NkxError(
        "INVALID_ZIP",
        `Failed to extract "${relPath}" from "${zipFileName}".`,
        err instanceof Error ? err.message : String(err)
      );
    }
    throwIfAborted(signal);

    // Defensive post-decompression checks: reject oversized/suspicious payloads from further
    // processing or retention (these do NOT prevent peak allocation during JSZip inflation).
    if (entryBytes.byteLength > limits.maxSingleEntryBytes) {
      throw new NkxError(
        "ZIP_TOO_LARGE",
        `File "${relPath}" exceeds the ${formatMb(limits.maxSingleEntryBytes)} per-file limit.`,
        `Actual size: ${formatMb(entryBytes.byteLength)}`
      );
    }

    if (
      entryBytes.byteLength >= RATIO_CHECK_MIN_UNCOMPRESSED_BYTES &&
      compressedSize !== null &&
      (compressedSize === 0 ||
        entryBytes.byteLength / compressedSize > MAX_COMPRESSION_RATIO)
    ) {
      throw new NkxError(
        "ZIP_TOO_LARGE",
        `Entry "${relPath}" has a suspicious compression ratio and was rejected for safety.`
      );
    }

    if (declaredSize !== null && declaredSize !== entryBytes.byteLength) {
      warnings.push(
        `Entry "${relPath}" metadata size (${declaredSize} B) did not match extracted size (${entryBytes.byteLength} B).`
      );
    }

    // Count all actually decompressed bytes so discarded entries cannot bypass total budget
    totalUncompressed += entryBytes.byteLength;
    if (totalUncompressed > limits.maxTotalUncompressedBytes) {
      throw new NkxError(
        "ZIP_TOO_LARGE",
        `Archive "${zipFileName}" exceeds the ${formatMb(limits.maxTotalUncompressedBytes)} extracted size limit.`
      );
    }

    if (maybeExtensionlessXcur && !isXcursorBytes(entryBytes)) {
      continue;
    }

    const extracted: ExtractedZipEntry = {
      name: baseName,
      relativePath: relPath,
      bytes: entryBytes,
    };

    if (ext === ".inf") {
      infEntries.push(extracted);
    } else {
      cursorEntries.push(extracted);
    }
  }

  if (skippedDuplicates > 0) {
    warnings.push(
      `Skipped ${skippedDuplicates} duplicate archive entr${skippedDuplicates === 1 ? "y" : "ies"}.`
    );
  }

  if (skippedTraversal > 0) {
    warnings.push(
      `Ignored ${skippedTraversal} unsafe path entr${skippedTraversal === 1 ? "y" : "ies"} containing "..".`
    );
  }

  if (cursorEntries.length === 0 && infEntries.length === 0) {
    throw new NkxError(
      "EMPTY_ZIP",
      `No cursor files (.ani, .cur, .ico) or .inf found in "${zipFileName}".`
    );
  }

  let selectedInf: ExtractedZipEntry | null = null;
  if (infEntries.length > 0) {
    const sortedInf = [...infEntries].sort((a, b) => {
      const aIsInstall = a.name.toLowerCase() === "install.inf" ? 0 : 1;
      const bIsInstall = b.name.toLowerCase() === "install.inf" ? 0 : 1;
      if (aIsInstall !== bIsInstall) return aIsInstall - bIsInstall;
      const depthDiff = getDepth(a.relativePath) - getDepth(b.relativePath);
      if (depthDiff !== 0) return depthDiff;
      return a.relativePath.localeCompare(b.relativePath);
    });
    selectedInf = sortedInf[0];
    if (sortedInf.length > 1) {
      const skipped = sortedInf.slice(1).map((e) => e.relativePath).join(", ");
      warnings.push(
        `Multiple .inf variants found in "${zipFileName}". Using "${selectedInf.relativePath}" and skipping: ${skipped}.`
      );
    }
  }

  const allSelectedPaths = [
    ...cursorEntries.map((e) => e.relativePath),
    ...(selectedInf ? [selectedInf.relativePath] : []),
  ];
  const suggestedThemeName =
    inferRootFolder(allSelectedPaths) ?? stripZipExtension(zipFileName);

  const entries = selectedInf ? [selectedInf, ...cursorEntries] : cursorEntries;

  return {
    entries,
    infEntry: selectedInf,
    suggestedThemeName,
    warnings,
  };
}
