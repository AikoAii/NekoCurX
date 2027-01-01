export const MAX_IMPORT_FILES = 512;
export const MAX_SINGLE_FILE_BYTES = 16 * 1024 * 1024; // 16 MB
export const MAX_SINGLE_ZIP_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_TOTAL_IMPORT_BYTES = 128 * 1024 * 1024; // 128 MB
export const IMPORT_READ_CHUNK_SIZE = 6;

export const IGNORED_OS_BASENAMES = new Set([
  ".ds_store",
  "thumbs.db",
  "desktop.ini",
]);

export const CURSOR_EXTENSIONS = new Set([
  ".ani",
  ".cur",
  ".ico",
  ".png",
  ".gif",
  ".webp",
  ".xcur",
]);
export const UNSUPPORTED_ARCHIVE_EXTENSIONS = new Set([".rar", ".7z"]);
export const SUPPORTED_EXTENSIONS = new Set([
  ".ani",
  ".cur",
  ".ico",
  ".png",
  ".gif",
  ".webp",
  ".xcur",
  ".inf",
  ".zip",
]);

export interface ImportLimits {
  maxFiles: number;
  maxSingleFileBytes: number;
  maxSingleZipBytes: number;
  maxTotalBytes: number;
}

export const DEFAULT_IMPORT_LIMITS: ImportLimits = {
  maxFiles: MAX_IMPORT_FILES,
  maxSingleFileBytes: MAX_SINGLE_FILE_BYTES,
  maxSingleZipBytes: MAX_SINGLE_ZIP_BYTES,
  maxTotalBytes: MAX_TOTAL_IMPORT_BYTES,
};

export type ImportCandidateKind = "zip" | "inf" | "cursor";

export interface ImportCandidateMeta {
  name: string;
  size: number;
  mimeType?: string;
}

export interface AcceptedImportCandidate<T> {
  item: T;
  kind: ImportCandidateKind;
  size: number;
}

export interface FilterImportCandidatesResult<T> {
  accepted: Array<AcceptedImportCandidate<T>>;
  warnings: string[];
  skippedUnsupportedCount: number;
  skippedArchiveCount: number;
  rejectedForLimitsCount: number;
  totalAcceptedBytes: number;
}

export function getFileExtension(name: string): string {
  const slash = Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\"));
  const base = slash >= 0 ? name.slice(slash + 1) : name;
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot).toLowerCase() : "";
}

export function formatBytesMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(bytes % (1024 * 1024) === 0 ? 0 : 1)} MB`;
}

export function isZipCandidate(file: {
  name: string;
  type?: string;
  mimeType?: string;
}): boolean {
  const mime = (file.mimeType ?? file.type ?? "").toLowerCase();
  return (
    file.name.toLowerCase().endsWith(".zip") ||
    mime === "application/zip" ||
    mime === "application/x-zip-compressed"
  );
}

export function isUnsupportedArchiveExtension(name: string): boolean {
  return UNSUPPORTED_ARCHIVE_EXTENSIONS.has(getFileExtension(name));
}

const IGNORED_EXTENSIONLESS_NAMES = new Set([
  "license",
  "readme",
  "changelog",
  "makefile",
  "copying",
  "notice",
  "authors",
  "index",
]);

export function isExtensionlessCursorCandidate(name: string): boolean {
  const slash = Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\"));
  const base = (slash >= 0 ? name.slice(slash + 1) : name).trim();
  if (!base || base.startsWith(".")) return false;
  if (getFileExtension(base) !== "") return false;
  if (IGNORED_EXTENSIONLESS_NAMES.has(base.toLowerCase())) return false;
  return true;
}

export function isCursorExtension(name: string): boolean {
  return CURSOR_EXTENSIONS.has(getFileExtension(name));
}

export function isIgnoredOsFile(name: string): boolean {
  return IGNORED_OS_BASENAMES.has(name.toLowerCase());
}

/**
 * Validates file extension and byte size BEFORE calling `file.arrayBuffer()`,
 * aggregating unsupported non-cursor files and unsupported archives (.rar/.7z)
 * into compact warning messages.
 */
export function filterImportCandidates<T>(
  candidates: T[],
  getMeta: (item: T) => ImportCandidateMeta,
  limitOverrides?: Partial<ImportLimits>
): FilterImportCandidatesResult<T> {
  const limits: ImportLimits = {
    ...DEFAULT_IMPORT_LIMITS,
    ...limitOverrides,
  };

  const accepted: Array<AcceptedImportCandidate<T>> = [];
  const warnings: string[] = [];
  const unsupportedExts = new Set<string>();
  const unsupportedArchives: string[] = [];
  const oversizedFiles: string[] = [];
  let skippedUnsupportedCount = 0;
  let skippedArchiveCount = 0;
  let rejectedForLimitsCount = 0;
  let hitFileLimit = false;
  let hitTotalBytesLimit = false;
  let totalAcceptedBytes = 0;

  for (const item of candidates) {
    const meta = getMeta(item);
    const trimmedName = meta.name.trim();
    if (!trimmedName || isIgnoredOsFile(trimmedName)) {
      continue;
    }

    const ext = getFileExtension(trimmedName);

    if (UNSUPPORTED_ARCHIVE_EXTENSIONS.has(ext)) {
      skippedArchiveCount += 1;
      unsupportedArchives.push(trimmedName);
      continue;
    }

    let kind: ImportCandidateKind | null = null;
    if (isZipCandidate({ name: trimmedName, mimeType: meta.mimeType })) {
      kind = "zip";
    } else if (ext === ".inf") {
      kind = "inf";
    } else if (
      CURSOR_EXTENSIONS.has(ext) ||
      (ext === "" &&
        isExtensionlessCursorCandidate(trimmedName) &&
        /(^|\/)cursors\//i.test(trimmedName.replace(/\\/g, "/")))
    ) {
      kind = "cursor";
    }

    if (!kind) {
      skippedUnsupportedCount += 1;
      unsupportedExts.add(ext ? ext.slice(1) : "no extension");
      continue;
    }

    if (accepted.length >= limits.maxFiles) {
      rejectedForLimitsCount += 1;
      hitFileLimit = true;
      continue;
    }

    const safeSize = Number.isFinite(meta.size) && meta.size > 0 ? meta.size : 0;
    const perFileLimit =
      kind === "zip" ? limits.maxSingleZipBytes : limits.maxSingleFileBytes;

    if (safeSize > perFileLimit) {
      rejectedForLimitsCount += 1;
      oversizedFiles.push(
        `${trimmedName} (${formatBytesMb(safeSize)} > ${formatBytesMb(perFileLimit)})`
      );
      continue;
    }

    if (totalAcceptedBytes + safeSize > limits.maxTotalBytes) {
      rejectedForLimitsCount += 1;
      hitTotalBytesLimit = true;
      continue;
    }

    totalAcceptedBytes += safeSize;
    accepted.push({ item, kind, size: safeSize });
  }

  if (skippedArchiveCount > 0) {
    const sample =
      unsupportedArchives.length <= 3
        ? unsupportedArchives.join(", ")
        : `${unsupportedArchives.slice(0, 3).join(", ")} +${unsupportedArchives.length - 3} more`;
    warnings.push(
      `Skipped ${skippedArchiveCount} unsupported archive${skippedArchiveCount === 1 ? "" : "s"} (${sample}). Extract locally first or upload a .zip archive.`
    );
  }

  if (skippedUnsupportedCount > 0) {
    const extList = Array.from(unsupportedExts).sort();
    const extSample =
      extList.length <= 5
        ? extList.join(", ")
        : `${extList.slice(0, 5).join(", ")} +${extList.length - 5} more`;
    warnings.push(
      `Skipped ${skippedUnsupportedCount} unsupported file${skippedUnsupportedCount === 1 ? "" : "s"} (${extSample}).`
    );
  }

  if (oversizedFiles.length > 0) {
    const sample =
      oversizedFiles.length <= 3
        ? oversizedFiles.join(", ")
        : `${oversizedFiles.slice(0, 3).join(", ")} +${oversizedFiles.length - 3} more`;
    warnings.push(
      `Skipped ${oversizedFiles.length} oversized file${oversizedFiles.length === 1 ? "" : "s"}: ${sample}.`
    );
  }

  if (hitFileLimit) {
    warnings.push(
      `Import limit reached: maximum ${limits.maxFiles} files per import batch. Extra files were skipped.`
    );
  }

  if (hitTotalBytesLimit) {
    warnings.push(
      `Total import size limit reached (${formatBytesMb(limits.maxTotalBytes)}). Remaining files were skipped.`
    );
  }

  return {
    accepted,
    warnings,
    skippedUnsupportedCount,
    skippedArchiveCount,
    rejectedForLimitsCount,
    totalAcceptedBytes,
  };
}
