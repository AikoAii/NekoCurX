"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  BuiltThemeSummary,
  LoadedCursorItem,
  ThemeBuildOptions,
} from "@/lib/nkx/types";
import {
  decodeInfBytes,
  detectCursorRole,
  extractSchemeNameFromInf,
  parseInfContent,
} from "@/lib/nkx/detector";
import { isNkxError } from "@/lib/nkx/errors";
import {
  IMPORT_READ_CHUNK_SIZE,
  filterImportCandidates,
  isIgnoredOsFile,
  type AcceptedImportCandidate,
} from "@/lib/nkx/import-limits";
import {
  extractCursorEntriesFromZip,
  isUnsupportedArchiveName,
  isZipFile,
} from "@/lib/nkx/zip-extractor";
import {
  applyProjectSettings,
  checkProjectSettingsFileSize,
  parseProjectSettingsJson,
  serializeProjectSettings,
} from "@/lib/nkx/project-settings";
import { safeFolderName } from "@/lib/nkx/theme-builder";
import type { PipelineProgress } from "@/lib/nkx/protocol";
import {
  cancelActiveWorkerOperations,
  decodeCursorBatch,
  isAbortError,
} from "@/lib/nkx/worker-client";

export type FilterMode = "all" | "mapped" | "extras";
export type InputSourceKind = "ZIP Archive" | "Folder" | "Files" | "Demo" | null;

export interface RawFileEntry {
  name: string;
  relativePath: string;
  bytes: Uint8Array;
  mimeType?: string;
}

interface PendingBrowserFile {
  file: File;
  name: string;
  relativePath: string;
  mimeType?: string;
  size: number;
}

export interface WorkspaceSnapshot {
  items: LoadedCursorItem[];
  infFileName: string | null;
  infMapping: Map<string, string> | null;
  selectedId: string | null;
  filterMode: FilterMode;
  inputSource: InputSourceKind;
  options: ThemeBuildOptions;
  builtSummary: BuiltThemeSummary | null;
  hasManualEdits: boolean;
  primaryByRole: Record<string, string>;
}

export interface ImportBatchOutcome {
  cancelled: boolean;
  loadedCount: number;
  skippedCount: number;
}

export type ImportSettingsOutcome =
  | {
      ok: true;
      appliedCount: number;
      unmatchedCount: number;
      clampedCount: number;
      ignoredAmbiguousCount: number;
      migratedFromVersion?: 1;
    }
  | { ok: false; error: string };

const DEFAULT_OPTIONS: ThemeBuildOptions = {
  themeName: "ConvertedTheme",
  comment: "Converted using NekoCurX",
  author: "",
  linuxFriendly: true,
  scaleAlgorithm: "bilinear",
  targetSizes: [24, 32, 48, 64],
  fitMode: "pad",
  allowUpscaling: true,
  upscaleAlgorithm: "scale2x",
  downscaleAlgorithm: "bilinear",
  mirrorLeftHanded: false,
};

function isSnapshotDirty(snap: WorkspaceSnapshot | null): boolean {
  if (!snap || snap.items.length === 0) return false;
  if (snap.inputSource === "Demo") {
    return snap.hasManualEdits && snap.builtSummary === null;
  }
  return snap.builtSummary === null;
}

async function collectEntryHandlesRecursively(
  entry: FileSystemEntry,
  parentPath = "",
  signal?: AbortSignal
): Promise<PendingBrowserFile[]> {
  if (signal?.aborted) return [];
  const relativePath = parentPath ? `${parentPath}/${entry.name}` : entry.name;
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry;
    const file = await new Promise<File>((resolve, reject) => {
      fileEntry.file(resolve, reject);
    });
    return [
      {
        file,
        name: file.name,
        relativePath,
        mimeType: file.type,
        size: file.size,
      },
    ];
  }
  if (entry.isDirectory) {
    const dirEntry = entry as FileSystemDirectoryEntry;
    const reader = dirEntry.createReader();
    const collected: PendingBrowserFile[] = [];
    while (true) {
      if (signal?.aborted) break;
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => {
        reader.readEntries(resolve, reject);
      });
      if (batch.length === 0) break;
      for (const child of batch) {
        if (signal?.aborted) break;
        const children = await collectEntryHandlesRecursively(
          child,
          relativePath,
          signal
        );
        collected.push(...children);
      }
    }
    return collected;
  }
  return [];
}

async function collectDroppedFileHandles(
  dataTransfer: DataTransfer,
  signal?: AbortSignal
): Promise<PendingBrowserFile[]> {
  const dtItems = dataTransfer.items ? Array.from(dataTransfer.items) : [];
  const entries = dtItems
    .map((item) => item.webkitGetAsEntry?.() ?? null)
    .filter((entry): entry is FileSystemEntry => entry !== null);

  if (entries.length > 0) {
    const collected: PendingBrowserFile[] = [];
    for (const entry of entries) {
      if (signal?.aborted) break;
      const children = await collectEntryHandlesRecursively(entry, "", signal);
      collected.push(...children);
    }
    return collected;
  }

  return Array.from(dataTransfer.files).map((file) => ({
    file,
    name: file.name,
    relativePath: file.name,
    mimeType: file.type,
    size: file.size,
  }));
}

async function readAcceptedFilesInChunks(
  accepted: Array<AcceptedImportCandidate<PendingBrowserFile>>,
  signal: AbortSignal,
  onProgress: (progress: PipelineProgress) => void
): Promise<RawFileEntry[]> {
  const total = accepted.length;
  const loaded: RawFileEntry[] = [];

  for (let start = 0; start < total; start += IMPORT_READ_CHUNK_SIZE) {
    if (signal.aborted) {
      const err = new Error("Import cancelled");
      err.name = "AbortError";
      throw err;
    }

    const end = Math.min(total, start + IMPORT_READ_CHUNK_SIZE);
    onProgress({
      phase: "read",
      current: start,
      total,
      label: `Reading ${start}/${total} files…`,
    });

    const chunk = accepted.slice(start, end);
    const chunkResults = await Promise.all(
      chunk.map(async ({ item }) => ({
        name: item.name,
        relativePath: item.relativePath,
        mimeType: item.mimeType,
        bytes: new Uint8Array(await item.file.arrayBuffer()),
      }))
    );

    if (signal.aborted) {
      const err = new Error("Import cancelled");
      err.name = "AbortError";
      throw err;
    }

    loaded.push(...chunkResults);
    onProgress({
      phase: "read",
      current: end,
      total,
      label: `Reading ${end}/${total} files…`,
    });
  }

  return loaded;
}

function getDepth(relPath: string): number {
  let count = 0;
  for (let i = 0; i < relPath.length; i++) {
    if (relPath[i] === "/") count += 1;
  }
  return count;
}

export function useCursorTheme() {
  const [items, setItems] = useState<LoadedCursorItem[]>([]);
  const [infFileName, setInfFileName] = useState<string | null>(null);
  const [infMapping, setInfMapping] = useState<Map<string, string> | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [isLoading, setIsLoading] = useState(false);
  const [inputSource, setInputSource] = useState<InputSourceKind>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [decodeProgress, setDecodeProgress] = useState<PipelineProgress | null>(
    null
  );
  const [builtSummary, setBuiltSummary] = useState<BuiltThemeSummary | null>(
    null
  );
  const [options, setOptions] = useState<ThemeBuildOptions>(DEFAULT_OPTIONS);
  const [hasManualEdits, setHasManualEdits] = useState(false);
  const [primaryByRole, setPrimaryByRole] = useState<Record<string, string>>(
    {}
  );
  const [savedWorkspace, setSavedWorkspace] =
    useState<WorkspaceSnapshot | null>(null);

  const importRunIdRef = useRef(0);
  const importAbortRef = useRef<AbortController | null>(null);

  const beginImportRun = useCallback(() => {
    importRunIdRef.current += 1;
    const runId = importRunIdRef.current;
    if (importAbortRef.current) {
      importAbortRef.current.abort();
      cancelActiveWorkerOperations();
    }
    const controller = new AbortController();
    importAbortRef.current = controller;
    return { runId, controller };
  }, []);

  const finishImportRun = useCallback((runId: number) => {
    if (importRunIdRef.current === runId) {
      importAbortRef.current = null;
      setIsLoading(false);
      setStatusMessage(null);
      setDecodeProgress(null);
    }
  }, []);

  const handleCancelImport = useCallback(() => {
    importRunIdRef.current += 1;
    if (importAbortRef.current) {
      importAbortRef.current.abort();
      importAbortRef.current = null;
    }
    cancelActiveWorkerOperations();
    setIsLoading(false);
    setStatusMessage(null);
    setDecodeProgress(null);
  }, []);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedId) ?? items[0] ?? null,
    [items, selectedId]
  );

  const filteredItems = useMemo(() => {
    if (filterMode === "mapped") {
      return items.filter((i) => i.status === "parsed" && !i.isExtra);
    }
    if (filterMode === "extras") {
      return items.filter((i) => i.status === "parsed" && i.isExtra);
    }
    return items;
  }, [items, filterMode]);

  const counts = useMemo(() => {
    const parsed = items.filter((i) => i.status === "parsed");
    const mapped = parsed.filter((i) => !i.isExtra).length;
    const extras = parsed.filter((i) => i.isExtra).length;
    const errors = items.length - parsed.length;
    return { total: items.length, parsed: parsed.length, mapped, extras, errors };
  }, [items]);

  /**
   * Dirty semantics:
   * - Active non-demo workspace with loaded items not yet exported -> dirty
   * - Active Demo Theme without manual edits and without dirty savedWorkspace -> NOT dirty
   * - Active Demo Theme WITH manual edits (not yet exported) -> dirty
   * - Non-demo savedWorkspace that was not yet exported -> dirty
   */
  const isActiveDirty = useMemo(() => {
    if (items.length === 0) return false;
    if (inputSource === "Demo") {
      return hasManualEdits && builtSummary === null;
    }
    return builtSummary === null;
  }, [items.length, inputSource, hasManualEdits, builtSummary]);

  const hasSavedWorkspace = savedWorkspace !== null;
  const isSavedWorkspaceDirty = useMemo(
    () => isSnapshotDirty(savedWorkspace),
    [savedWorkspace]
  );
  const isDirty = isActiveDirty || isSavedWorkspaceDirty;

  useEffect(() => {
    if (!isDirty && !isLoading) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty, isLoading]);

  useEffect(() => {
    return () => {
      importRunIdRef.current += 1;
      importAbortRef.current?.abort();
    };
  }, []);

  const ingestRawEntries = useCallback(
    async (
      rawFiles: RawFileEntry[],
      replaceExisting: boolean,
      runId: number,
      signal: AbortSignal,
      initialWarnings: string[] = [],
      demoMeta?: {
        options: ThemeBuildOptions;
        inputSource: InputSourceKind;
      }
    ): Promise<number> => {
      const isStale = () => signal.aborted || importRunIdRef.current !== runId;

      const collectedWarnings: string[] = [...initialWarnings];
      const expandedFiles: RawFileEntry[] = [];
      let suggestedZipThemeName: string | null = null;
      let sawZip = false;
      let sawFolder = false;

      for (const entry of rawFiles) {
        if (isStale()) return 0;
        if (isIgnoredOsFile(entry.name)) continue;
        if (entry.relativePath.includes("/")) sawFolder = true;

        if (isUnsupportedArchiveName(entry.name)) {
          collectedWarnings.push(
            `Archive "${entry.name}" is not supported directly — please extract it locally first or upload a .zip archive.`
          );
          continue;
        }

        if (isZipFile({ name: entry.name, type: entry.mimeType })) {
          sawZip = true;
          setStatusMessage(`Extracting ${entry.name}…`);
          try {
            const extracted = await extractCursorEntriesFromZip(
              entry.bytes,
              entry.name
            );
            if (isStale()) return 0;
            collectedWarnings.push(...extracted.warnings);
            if (!suggestedZipThemeName && extracted.suggestedThemeName) {
              suggestedZipThemeName = extracted.suggestedThemeName;
            }
            expandedFiles.push(...extracted.entries);
          } catch (err) {
            if (isStale()) return 0;
            collectedWarnings.push(
              isNkxError(err)
                ? err.message
                : `Could not extract "${entry.name}". Please check that it is a valid, unencrypted .zip archive.`
            );
          }
          continue;
        }

        expandedFiles.push(entry);
      }

      if (isStale()) return 0;
      setStatusMessage(null);

      if (expandedFiles.length === 0) {
        if (collectedWarnings.length > 0) {
          setWarnings(collectedWarnings);
        }
        return 0;
      }

      let activeInfMap = replaceExisting ? null : infMapping;
      let activeInfName = replaceExisting ? null : infFileName;
      let inferredThemeName: string | null = null;

      const infCandidates = expandedFiles
        .filter((f) => f.name.toLowerCase().endsWith(".inf"))
        .sort((a, b) => {
          const aInstall = a.name.toLowerCase() === "install.inf" ? 0 : 1;
          const bInstall = b.name.toLowerCase() === "install.inf" ? 0 : 1;
          if (aInstall !== bInstall) return aInstall - bInstall;
          const depthDiff =
            getDepth(a.relativePath) - getDepth(b.relativePath);
          if (depthDiff !== 0) return depthDiff;
          return a.relativePath.localeCompare(b.relativePath);
        });

      const infEntry = infCandidates[0] ?? null;
      if (infCandidates.length > 1) {
        const skipped = infCandidates
          .slice(1)
          .map((e) => e.relativePath)
          .join(", ");
        collectedWarnings.push(
          `Multiple .inf files found. Using "${infEntry!.relativePath}" and skipping: ${skipped}.`
        );
      }

      if (infEntry) {
        const text = decodeInfBytes(infEntry.bytes);
        activeInfMap = parseInfContent(text);
        activeInfName = infEntry.name;
        inferredThemeName = extractSchemeNameFromInf(text);
      }

      if (!inferredThemeName && suggestedZipThemeName) {
        inferredThemeName = suggestedZipThemeName;
      }

      if (!inferredThemeName && expandedFiles.length > 0) {
        const firstRel = expandedFiles[0].relativePath;
        const folderSegment = firstRel.includes("/")
          ? firstRel.split("/")[0]
          : null;
        if (folderSegment) {
          inferredThemeName = folderSegment;
        }
      }

      const cursorEntries = expandedFiles.filter((f) => {
        const lower = f.name.toLowerCase();
        return (
          lower.endsWith(".ani") ||
          lower.endsWith(".cur") ||
          lower.endsWith(".ico")
        );
      });

      const parsedItems =
        cursorEntries.length > 0
          ? await decodeCursorBatch(
              cursorEntries,
              activeInfMap,
              (progress) => {
                if (!isStale()) {
                  setDecodeProgress(progress);
                  setStatusMessage(progress.label);
                }
              },
              signal
            )
          : [];

      if (isStale()) return 0;

      // Apply all state updates atomically once decoding finishes
      if (infEntry) {
        setInfMapping(activeInfMap);
        setInfFileName(activeInfName);
      } else if (replaceExisting) {
        setInfMapping(null);
        setInfFileName(null);
      }

      if (demoMeta) {
        setOptions(demoMeta.options);
        setInputSource(demoMeta.inputSource);
        setHasManualEdits(false);
        setFilterMode("all");
      } else {
        if (
          inferredThemeName &&
          (replaceExisting || options.themeName === "ConvertedTheme")
        ) {
          setOptions((prev) => ({ ...prev, themeName: inferredThemeName! }));
        }
        if (parsedItems.length > 0) {
          setInputSource((prev) =>
            replaceExisting || !prev
              ? sawZip
                ? "ZIP Archive"
                : sawFolder
                ? "Folder"
                : "Files"
              : prev
          );
          if (!replaceExisting && items.length > 0) {
            setHasManualEdits(true);
          }
        }
      }

      setBuiltSummary(null);
      setWarnings(collectedWarnings);

      setItems((prev) => {
        const base = replaceExisting ? [] : prev;
        const updatedBase =
          infEntry && activeInfMap
            ? base.map((item) => {
                if (item.matchSource === "manual" || item.status !== "parsed") {
                  return item;
                }
                const det = detectCursorRole(item.fileName, activeInfMap);
                return {
                  ...item,
                  detectedRole: det.linuxName,
                  assignedRole: det.linuxName ?? "extras",
                  matchSource: det.matchSource,
                  matchReason: det.matchReason,
                  isExtra: !det.linuxName,
                };
              })
            : base;

        const combined = [...updatedBase, ...parsedItems];
        if (!selectedId || replaceExisting) {
          const firstValid = combined.find((i) => i.status === "parsed");
          setSelectedId(firstValid?.id ?? combined[0]?.id ?? null);
        }
        return combined;
      });

      return parsedItems.length;
    },
    [infFileName, infMapping, items.length, options.themeName, selectedId]
  );

  const processPendingBrowserFiles = useCallback(
    async (pendingFiles: PendingBrowserFile[]): Promise<ImportBatchOutcome> => {
      if (pendingFiles.length === 0) {
        return { cancelled: false, loadedCount: 0, skippedCount: 0 };
      }

      const { runId, controller } = beginImportRun();
      setIsLoading(true);
      setDecodeProgress(null);
      setStatusMessage("Checking selected files…");
      setWarnings([]);

      try {
        const filterResult = filterImportCandidates(pendingFiles, (f) => ({
          name: f.name,
          size: f.size,
          mimeType: f.mimeType,
        }));

        const skippedCount =
          filterResult.skippedUnsupportedCount +
          filterResult.skippedArchiveCount +
          filterResult.rejectedForLimitsCount;

        if (filterResult.accepted.length === 0) {
          if (importRunIdRef.current === runId && filterResult.warnings.length > 0) {
            setWarnings(filterResult.warnings);
          }
          return { cancelled: false, loadedCount: 0, skippedCount };
        }

        const loadedEntries = await readAcceptedFilesInChunks(
          filterResult.accepted,
          controller.signal,
          (progress) => {
            if (importRunIdRef.current === runId && !controller.signal.aborted) {
              setDecodeProgress(progress);
              setStatusMessage(progress.label);
            }
          }
        );

        if (controller.signal.aborted || importRunIdRef.current !== runId) {
          return { cancelled: true, loadedCount: 0, skippedCount };
        }

        const loadedCount = await ingestRawEntries(
          loadedEntries,
          false,
          runId,
          controller.signal,
          filterResult.warnings
        );

        if (controller.signal.aborted || importRunIdRef.current !== runId) {
          return { cancelled: true, loadedCount: 0, skippedCount };
        }

        return { cancelled: false, loadedCount, skippedCount };
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted || importRunIdRef.current !== runId) {
          return { cancelled: true, loadedCount: 0, skippedCount: 0 };
        }
        setWarnings([
          err instanceof Error
            ? `Failed to read selected files: ${err.message}`
            : "Failed to read selected files.",
        ]);
        return { cancelled: false, loadedCount: 0, skippedCount: 0 };
      } finally {
        finishImportRun(runId);
      }
    },
    [beginImportRun, finishImportRun, ingestRawEntries]
  );

  const handleBrowserFiles = useCallback(
    async (fileList: FileList | null): Promise<ImportBatchOutcome> => {
      if (!fileList || fileList.length === 0) {
        return { cancelled: false, loadedCount: 0, skippedCount: 0 };
      }
      const pendingFiles: PendingBrowserFile[] = Array.from(fileList).map(
        (file) => ({
          file,
          name: file.name,
          relativePath:
            (file as File & { webkitRelativePath?: string })
              .webkitRelativePath || file.name,
          mimeType: file.type,
          size: file.size,
        })
      );
      return processPendingBrowserFiles(pendingFiles);
    },
    [processPendingBrowserFiles]
  );

  const handleDropDataTransfer = useCallback(
    async (dataTransfer: DataTransfer): Promise<ImportBatchOutcome> => {
      const pendingFiles = await collectDroppedFileHandles(dataTransfer);
      if (pendingFiles.length === 0) {
        return { cancelled: false, loadedCount: 0, skippedCount: 0 };
      }
      return processPendingBrowserFiles(pendingFiles);
    },
    [processPendingBrowserFiles]
  );

  const handleLoadDemo = useCallback(async (): Promise<boolean> => {
    // Snapshot non-demo user workspace before switching to Demo Theme
    if (items.length > 0 && inputSource !== "Demo") {
      setSavedWorkspace({
        items,
        infFileName,
        infMapping,
        selectedId,
        filterMode,
        inputSource,
        options,
        builtSummary,
        hasManualEdits,
        primaryByRole,
      });
    }

    const { runId, controller } = beginImportRun();
    setIsLoading(true);
    setDecodeProgress(null);
    setStatusMessage("Loading Shima Rin demo…");
    setWarnings([]);

    try {
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
      const demoUrl = `${basePath}/demo/demo-theme.zip`;
      const response = await fetch(demoUrl, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (controller.signal.aborted || importRunIdRef.current !== runId) {
        return false;
      }

      const loadedCount = await ingestRawEntries(
        [
          {
            name: "demo-theme.zip",
            relativePath: "demo-theme.zip",
            mimeType: "application/zip",
            bytes,
          },
        ],
        true,
        runId,
        controller.signal,
        [],
        {
          inputSource: "Demo",
          options: {
            themeName: "Shima Rin",
            comment: "Shima Rin cursor theme by AikoAii",
            author: "AikoAii",
            linuxFriendly: true,
            scaleAlgorithm: "nearest",
            targetSizes: [24, 32, 48, 64],
            fitMode: "pad",
            allowUpscaling: true,
            upscaleAlgorithm: "scale2x",
            downscaleAlgorithm: "nearest",
            mirrorLeftHanded: false,
          },
        }
      );

      if (controller.signal.aborted || importRunIdRef.current !== runId) {
        return false;
      }
      return loadedCount > 0;
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted || importRunIdRef.current !== runId) {
        return false;
      }
      const detail = err instanceof Error ? ` (${err.message})` : "";
      setWarnings([
        `Could not load the built-in Shima Rin demo archive${detail}. Please try again or upload your own cursor files.`,
      ]);
      return false;
    } finally {
      finishImportRun(runId);
    }
  }, [
    beginImportRun,
    builtSummary,
    filterMode,
    finishImportRun,
    hasManualEdits,
    infFileName,
    infMapping,
    ingestRawEntries,
    inputSource,
    items,
    options,
    primaryByRole,
    selectedId,
  ]);

  const handleRestoreWorkspace = useCallback(() => {
    if (!savedWorkspace) return;
    handleCancelImport();
    setItems(savedWorkspace.items);
    setInfFileName(savedWorkspace.infFileName);
    setInfMapping(savedWorkspace.infMapping);
    setSelectedId(savedWorkspace.selectedId);
    setFilterMode(savedWorkspace.filterMode);
    setInputSource(savedWorkspace.inputSource);
    setOptions(savedWorkspace.options);
    setBuiltSummary(savedWorkspace.builtSummary);
    setHasManualEdits(savedWorkspace.hasManualEdits);
    setPrimaryByRole(savedWorkspace.primaryByRole);
    setWarnings([]);
    setSavedWorkspace(null);
  }, [handleCancelImport, savedWorkspace]);

  const handleSetPrimary = useCallback((role: string, itemId: string) => {
    if (!role || role === "extras") return;
    setBuiltSummary(null);
    setHasManualEdits(true);
    setPrimaryByRole((prev) => ({ ...prev, [role]: itemId }));
  }, []);

  const handleRoleChange = useCallback((id: string, newRole: string) => {
    setBuiltSummary(null);
    setHasManualEdits(true);
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const isExtra = newRole === "extras";
        return {
          ...item,
          assignedRole: newRole,
          isExtra,
          matchSource: "manual",
          matchReason: undefined,
        };
      })
    );
    setPrimaryByRole((prev) => {
      let changed = false;
      const next: Record<string, string> = {};
      for (const [role, winnerId] of Object.entries(prev)) {
        if (winnerId === id && role !== newRole) {
          changed = true;
          continue;
        }
        next[role] = winnerId;
      }
      return changed ? next : prev;
    });
  }, []);

  const handleHotspotChange = useCallback(
    (
      id: string,
      sourceNominalSize: number,
      hotspotX: number,
      hotspotY: number
    ) => {
      if (sourceNominalSize <= 0) return;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== id || !item.animation) return item;
          const updatedSizes = item.animation.sizes.map((cs) => ({
            ...cs,
            frames: cs.frames.map((frame) => {
              const scaleX = frame.width / sourceNominalSize;
              const scaleY = frame.height / sourceNominalSize;
              return {
                ...frame,
                hotspotX: Math.max(
                  0,
                  Math.min(
                    Math.round(hotspotX * scaleX),
                    Math.max(0, frame.width - 1)
                  )
                ),
                hotspotY: Math.max(
                  0,
                  Math.min(
                    Math.round(hotspotY * scaleY),
                    Math.max(0, frame.height - 1)
                  )
                ),
              };
            }),
          }));
          return {
            ...item,
            animation: { ...item.animation, sizes: updatedSizes },
          };
        })
      );
    },
    []
  );

  const handleRemoveItem = useCallback(
    (id: string) => {
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems((prev) => {
        const next = prev.filter((item) => item.id !== id);
        if (selectedId === id) {
          setSelectedId(next[0]?.id ?? null);
        }
        return next;
      });
      setPrimaryByRole((prev) => {
        let changed = false;
        const next: Record<string, string> = {};
        for (const [role, winnerId] of Object.entries(prev)) {
          if (winnerId === id) {
            changed = true;
            continue;
          }
          next[role] = winnerId;
        }
        return changed ? next : prev;
      });
    },
    [selectedId]
  );

  const handleClearAll = useCallback(() => {
    handleCancelImport();
    setItems([]);
    setInfFileName(null);
    setInfMapping(null);
    setSelectedId(null);
    setFilterMode("all");
    setBuiltSummary(null);
    setDecodeProgress(null);
    setStatusMessage(null);
    setWarnings([]);
    setInputSource(null);
    setOptions(DEFAULT_OPTIONS);
    setHasManualEdits(false);
    setPrimaryByRole({});
    setSavedWorkspace(null);
  }, [handleCancelImport]);

  const dismissWarnings = useCallback(() => {
    setWarnings([]);
  }, []);

  const updateOptions = useCallback((patch: Partial<ThemeBuildOptions>) => {
    setHasManualEdits(true);
    setOptions((prev) => ({ ...prev, ...patch }));
  }, []);

  /**
   * Exports theme options and cursor overrides as a versioned JSON file.
   * Deliberately does NOT reset isDirty or builtSummary because the XCursor ZIP
   * itself may still be unexported.
   */
  const handleExportSettings = useCallback((): {
    ok: true;
    fileName: string;
  } => {
    const payload = serializeProjectSettings(items, options, primaryByRole);
    const json = JSON.stringify(payload, null, 2) + "\n";
    const fileName = `${safeFolderName(options.themeName)}-settings.json`;
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    return { ok: true, fileName };
  }, [items, options, primaryByRole]);

  /**
   * Validates file size (<= 1 MB) before reading, parses strictly, and applies
   * overrides atomically without discarding the current workspace on error.
   */
  const handleImportSettings = useCallback(
    async (file: File): Promise<ImportSettingsOutcome> => {
      const sizeCheck = checkProjectSettingsFileSize(file.size);
      if (!sizeCheck.ok) {
        return { ok: false, error: sizeCheck.error };
      }

      let rawText: string;
      try {
        rawText = await file.text();
      } catch {
        return {
          ok: false,
          error: "Could not read the selected settings file.",
        };
      }

      const parsed = parseProjectSettingsJson(rawText);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }

      const result = applyProjectSettings(items, parsed.settings);
      setItems(result.items);
      setPrimaryByRole(result.primaryByRole);
      setOptions({
        themeName: parsed.settings.options.themeName,
        author: parsed.settings.options.author,
        comment: parsed.settings.options.comment,
        inherits: parsed.settings.options.inherits,
        linuxFriendly: parsed.settings.options.linuxFriendly,
        scaleAlgorithm: parsed.settings.options.scaleAlgorithm,
        targetSizes: parsed.settings.options.targetSizes,
        fitMode: parsed.settings.options.fitMode,
        allowUpscaling: parsed.settings.options.allowUpscaling,
        upscaleAlgorithm: parsed.settings.options.upscaleAlgorithm,
        downscaleAlgorithm: parsed.settings.options.downscaleAlgorithm,
        mirrorLeftHanded: parsed.settings.options.mirrorLeftHanded,
      });
      setBuiltSummary(null);
      setHasManualEdits(true);

      return {
        ok: true,
        appliedCount: result.appliedCount,
        unmatchedCount: result.unmatchedCount,
        clampedCount: result.clampedCount,
        ignoredAmbiguousCount: result.ignoredAmbiguousCount,
        migratedFromVersion: parsed.migratedFromVersion,
      };
    },
    [items]
  );

  return {
    items,
    infFileName,
    selectedId,
    setSelectedId,
    selectedItem,
    filterMode,
    setFilterMode,
    filteredItems,
    counts,
    isLoading,
    inputSource,
    statusMessage,
    warnings,
    dismissWarnings,
    decodeProgress,
    builtSummary,
    setBuiltSummary,
    options,
    updateOptions,
    primaryByRole,
    handleSetPrimary,
    isDirty,
    isActiveDirty,
    hasSavedWorkspace,
    isSavedWorkspaceDirty,
    handleBrowserFiles,
    handleDropDataTransfer,
    handleCancelImport,
    handleLoadDemo,
    handleRestoreWorkspace,
    handleRoleChange,
    handleHotspotChange,
    handleRemoveItem,
    handleClearAll,
    handleExportSettings,
    handleImportSettings,
  };
}
