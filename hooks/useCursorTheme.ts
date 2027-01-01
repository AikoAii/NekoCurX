"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  BuiltThemeSummary,
  LoadedCursorItem,
  PixelEffectSettings,
  ThemeBuildOptions,
} from "@/lib/nkx/types";
import {
  clearFallbackRoles,
  generateFallbackItems,
  type AutoFillResult,
  type AutoFillStrategy,
} from "@/lib/nkx/auto-fill";
import {
  applyScalingAndEffectsToSelected,
  nudgeSelectedHotspots,
  removeUnmappedItems,
  resetSelectedRoles,
  type BatchScalingEffectPatch,
} from "@/lib/nkx/batch-actions";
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
  isCursorExtension,
  isIgnoredOsFile,
  type AcceptedImportCandidate,
} from "@/lib/nkx/import-limits";
import {
  extractCursorEntriesFromZip,
  isUnsupportedArchiveName,
  isZipFile,
} from "@/lib/nkx/zip-extractor";
import { isXcursorBytes } from "@/lib/nkx/xcursor-reader";
import {
  applyProjectSettings,
  checkProjectSettingsFileSize,
  parseProjectSettingsJson,
  serializeProjectSettings,
} from "@/lib/nkx/project-settings";
import {
  preferAniForDuplicateRoles,
  removeStaticDuplicatesPreferringAni,
} from "@/lib/nkx/preflight";
import { parseImportedThemeName } from "@/lib/nkx/theme-name-parser";
import { safeFolderName } from "@/lib/nkx/theme-builder";
import type { PipelineProgress } from "@/lib/nkx/protocol";
import {
  cancelActiveWorkerOperations,
  decodeCursorBatch,
  isAbortError,
} from "@/lib/nkx/worker-client";
import {
  canRedo as canRedoStack,
  canUndo as canUndoStack,
  clearUndoStack,
  createUndoStack,
  pushUndoState,
  redo as redoStack,
  shouldCoalesceEdit,
  undo as undoStackStep,
  type UndoStack,
} from "@/lib/nkx/undo-stack";
import {
  clearPersistedSession,
  extractSessionMeta,
  loadPersistedSession,
  readRememberSessionPref,
  savePersistedSession,
  writeRememberSessionPref,
  type PersistedInputSource,
  type PersistedSessionMeta,
} from "@/lib/nkx/session-store";
import {
  applyHistoryState,
  captureHistoryState,
  hasTrackedOptionChange,
  historyFingerprint,
  type WorkspaceHistoryState,
} from "@/lib/nkx/workspace-history";

export type FilterMode =
  | "all"
  | "mapped"
  | "extras"
  | "duplicates"
  | "suggested"
  | "fallback";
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
  undoStack: UndoStack<WorkspaceHistoryState>;
  itemPool: Map<string, LoadedCursorItem>;
  cleanHistoryKey: string;
  hasTextEdits: boolean;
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
      migratedFromVersion?: 1 | 2;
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
  const [undoStackState, setUndoStackState] = useState<
    UndoStack<WorkspaceHistoryState>
  >(() => createUndoStack(captureHistoryState([], {}, DEFAULT_OPTIONS)));
  const [rememberSession, setRememberSession] = useState(false);
  const [savedSessionMeta, setSavedSessionMeta] =
    useState<PersistedSessionMeta | null>(null);
  const [hasPersistedSession, setHasPersistedSession] = useState(false);
  const [sessionByteSize, setSessionByteSize] = useState(0);
  const [sessionWarning, setSessionWarning] = useState<string | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState(false);

  const sessionSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rememberSessionRef = useRef(false);
  const sessionOpGenRef = useRef(0);
  const importRunIdRef = useRef(0);
  const importAbortRef = useRef<AbortController | null>(null);
  // Holds item object references (including deleted items) so Undo restores them without cloning pixel buffers
  const itemPoolRef = useRef<Map<string, LoadedCursorItem>>(new Map());
  const itemsRef = useRef<LoadedCursorItem[]>([]);
  const primaryByRoleRef = useRef<Record<string, string>>({});
  const optionsRef = useRef<ThemeBuildOptions>(DEFAULT_OPTIONS);
  const undoStackRef = useRef<UndoStack<WorkspaceHistoryState>>(undoStackState);
  const cleanHistoryKeyRef = useRef<string>(
    historyFingerprint(undoStackState.present)
  );
  const hasTextEditsRef = useRef(false);
  const lastCoalesceRef = useRef<{ key: string | null; at: number }>({
    key: null,
    at: 0,
  });

  itemsRef.current = items;
  primaryByRoleRef.current = primaryByRole;
  optionsRef.current = options;
  undoStackRef.current = undoStackState;

  const commitHistoryState = useCallback(
    (
      nextItems: LoadedCursorItem[],
      nextPrimaryByRole: Record<string, string>,
      nextOptions: ThemeBuildOptions,
      coalesceKey: string | null = null
    ) => {
      const nextSnapshot = captureHistoryState(
        nextItems,
        nextPrimaryByRole,
        nextOptions
      );
      const now = Date.now();
      const replacePresent = shouldCoalesceEdit(
        lastCoalesceRef.current.key,
        lastCoalesceRef.current.at,
        coalesceKey,
        now
      );
      lastCoalesceRef.current = { key: coalesceKey, at: now };
      const nextStack = pushUndoState(undoStackRef.current, nextSnapshot, {
        replacePresent,
      });
      undoStackRef.current = nextStack;
      setUndoStackState(nextStack);
    },
    []
  );

  const resetHistoryState = useCallback(
    (
      nextItems: LoadedCursorItem[],
      nextPrimaryByRole: Record<string, string>,
      nextOptions: ThemeBuildOptions,
      markAsClean = false
    ) => {
      const baseline = captureHistoryState(
        nextItems,
        nextPrimaryByRole,
        nextOptions
      );
      const freshStack = clearUndoStack(baseline);
      undoStackRef.current = freshStack;
      setUndoStackState(freshStack);
      lastCoalesceRef.current = { key: null, at: 0 };
      if (markAsClean) {
        cleanHistoryKeyRef.current = historyFingerprint(baseline);
        hasTextEditsRef.current = false;
      }
    },
    []
  );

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

  const duplicateRoleSet = useMemo(() => {
    const roleCounts = new Map<string, number>();
    for (const item of items) {
      if (item.status !== "parsed" || item.isExtra || item.assignedRole === "extras") {
        continue;
      }
      roleCounts.set(
        item.assignedRole,
        (roleCounts.get(item.assignedRole) ?? 0) + 1
      );
    }
    const dups = new Set<string>();
    for (const [role, count] of roleCounts.entries()) {
      if (count > 1) dups.add(role);
    }
    return dups;
  }, [items]);

  const filteredItems = useMemo(() => {
    if (filterMode === "mapped") {
      return items.filter((i) => i.status === "parsed" && !i.isExtra);
    }
    if (filterMode === "extras") {
      return items.filter((i) => i.status === "parsed" && i.isExtra);
    }
    if (filterMode === "duplicates") {
      return items.filter(
        (i) =>
          i.status === "parsed" &&
          !i.isExtra &&
          duplicateRoleSet.has(i.assignedRole)
      );
    }
    if (filterMode === "suggested") {
      return items.filter(
        (i) =>
          i.status === "parsed" &&
          !i.isExtra &&
          i.matchSource === "suggested"
      );
    }
    if (filterMode === "fallback") {
      return items.filter(
        (i) =>
          i.status === "parsed" &&
          (i.matchSource === "fallback" || Boolean(i.isGeneratedFallback))
      );
    }
    return items;
  }, [items, filterMode, duplicateRoleSet]);

  const counts = useMemo(() => {
    const parsed = items.filter((i) => i.status === "parsed");
    const mapped = parsed.filter((i) => !i.isExtra).length;
    const extras = parsed.filter((i) => i.isExtra).length;
    const errors = items.length - parsed.length;
    const duplicates = parsed.filter(
      (i) => !i.isExtra && duplicateRoleSet.has(i.assignedRole)
    ).length;
    const suggested = parsed.filter(
      (i) => !i.isExtra && i.matchSource === "suggested"
    ).length;
    const fallback = parsed.filter(
      (i) => i.matchSource === "fallback" || Boolean(i.isGeneratedFallback)
    ).length;
    return {
      total: items.length,
      parsed: parsed.length,
      mapped,
      extras,
      errors,
      duplicates,
      suggested,
      fallback,
    };
  }, [items, duplicateRoleSet]);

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
              entry.name,
              undefined,
              signal
            );
            if (isStale()) return 0;
            collectedWarnings.push(...extracted.warnings);
            if (!suggestedZipThemeName && extracted.suggestedThemeName) {
              suggestedZipThemeName = extracted.suggestedThemeName;
            }
            expandedFiles.push(...extracted.entries);
          } catch (err) {
            if (isStale() || isAbortError(err)) return 0;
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

      const cursorEntries = expandedFiles.filter(
        (f) => isCursorExtension(f.name) || isXcursorBytes(f.bytes)
      );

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

      const parsedImported =
        !demoMeta && inferredThemeName
          ? parseImportedThemeName(inferredThemeName)
          : null;

      let nextOptions = optionsRef.current;
      if (demoMeta) {
        nextOptions = demoMeta.options;
      } else if (parsedImported) {
        const shouldSetThemeName =
          replaceExisting || optionsRef.current.themeName === "ConvertedTheme";
        const shouldSetAuthor =
          !optionsRef.current.author.trim() &&
          Boolean(parsedImported.suggestedAuthor);
        if (shouldSetThemeName || shouldSetAuthor) {
          nextOptions = {
            ...optionsRef.current,
            ...(shouldSetThemeName
              ? { themeName: parsedImported.themeName }
              : {}),
            ...(shouldSetAuthor
              ? { author: parsedImported.suggestedAuthor! }
              : {}),
          };
        }
      }

      if (demoMeta) {
        optionsRef.current = demoMeta.options;
        setOptions(demoMeta.options);
        setInputSource(demoMeta.inputSource);
        setHasManualEdits(false);
        setFilterMode("all");
      } else {
        if (nextOptions !== optionsRef.current) {
          optionsRef.current = nextOptions;
          setOptions(nextOptions);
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
          if (!replaceExisting && itemsRef.current.length > 0) {
            setHasManualEdits(true);
          }
        }
      }

      const baseItems = replaceExisting ? [] : itemsRef.current;
      const updatedBase =
        infEntry && activeInfMap
          ? baseItems.map((item) => {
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
          : baseItems;

      const combined = [...updatedBase, ...parsedItems];
      const nextPrimary = replaceExisting ? {} : primaryByRoleRef.current;

      // Populate item pool by reference (zero pixel duplication)
      if (replaceExisting) {
        itemPoolRef.current = new Map();
      }
      for (const item of combined) {
        itemPoolRef.current.set(item.id, item);
      }

      itemsRef.current = combined;
      primaryByRoleRef.current = nextPrimary;
      if (replaceExisting) {
        setPrimaryByRole(nextPrimary);
      }
      setBuiltSummary(null);
      setWarnings(collectedWarnings);
      setItems(combined);
      if (!selectedId || replaceExisting) {
        const firstValid = combined.find((i) => i.status === "parsed");
        setSelectedId(firstValid?.id ?? combined[0]?.id ?? null);
      }

      resetHistoryState(
        combined,
        nextPrimary,
        nextOptions,
        Boolean(replaceExisting)
      );

      return parsedItems.length;
    },
    [infFileName, infMapping, resetHistoryState, selectedId]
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
    // Snapshot non-demo user workspace (including history stack & pool references) before switching to Demo Theme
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
        undoStack: undoStackRef.current,
        itemPool: new Map(itemPoolRef.current),
        cleanHistoryKey: cleanHistoryKeyRef.current,
        hasTextEdits: hasTextEditsRef.current,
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
    itemPoolRef.current = new Map(savedWorkspace.itemPool);
    itemsRef.current = savedWorkspace.items;
    primaryByRoleRef.current = savedWorkspace.primaryByRole;
    optionsRef.current = savedWorkspace.options;
    undoStackRef.current = savedWorkspace.undoStack;
    cleanHistoryKeyRef.current = savedWorkspace.cleanHistoryKey;
    hasTextEditsRef.current = savedWorkspace.hasTextEdits;
    lastCoalesceRef.current = { key: null, at: 0 };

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
    setUndoStackState(savedWorkspace.undoStack);
    setWarnings([]);
    setSavedWorkspace(null);
  }, [handleCancelImport, savedWorkspace]);

  const applyRestoredHistory = useCallback(
    (nextStack: UndoStack<WorkspaceHistoryState>) => {
      const restored = applyHistoryState(
        nextStack.present,
        itemPoolRef.current,
        optionsRef.current
      );
      undoStackRef.current = nextStack;
      itemsRef.current = restored.items;
      primaryByRoleRef.current = restored.primaryByRole;
      optionsRef.current = restored.options;
      lastCoalesceRef.current = { key: null, at: 0 };

      setUndoStackState(nextStack);
      setItems(restored.items);
      setPrimaryByRole(restored.primaryByRole);
      setOptions(restored.options);
      setBuiltSummary(null);
      setSelectedId((prevSelected) => {
        if (prevSelected && restored.items.some((i) => i.id === prevSelected)) {
          return prevSelected;
        }
        return restored.items[0]?.id ?? null;
      });
      if (inputSource === "Demo") {
        const isCleanNow =
          !hasTextEditsRef.current &&
          historyFingerprint(nextStack.present) === cleanHistoryKeyRef.current;
        setHasManualEdits(!isCleanNow);
      } else {
        setHasManualEdits(true);
      }
    },
    [inputSource]
  );

  const handleUndo = useCallback(() => {
    const current = undoStackRef.current;
    if (!canUndoStack(current)) return;
    applyRestoredHistory(undoStackStep(current));
  }, [applyRestoredHistory]);

  const handleRedo = useCallback(() => {
    const current = undoStackRef.current;
    if (!canRedoStack(current)) return;
    applyRestoredHistory(redoStack(current));
  }, [applyRestoredHistory]);

  const handleSetPrimary = useCallback(
    (role: string, itemId: string) => {
      if (!role || role === "extras") return;
      const nextPrimary = { ...primaryByRoleRef.current, [role]: itemId };
      primaryByRoleRef.current = nextPrimary;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setPrimaryByRole(nextPrimary);
      commitHistoryState(itemsRef.current, nextPrimary, optionsRef.current);
    },
    [commitHistoryState]
  );

  const handleRoleChange = useCallback(
    (id: string, newRole: string) => {
      const nextItems = itemsRef.current.map((item) => {
        if (item.id !== id) return item;
        const isExtra = newRole === "extras";
        return {
          ...item,
          assignedRole: newRole,
          isExtra,
          matchSource: "manual" as const,
          matchReason: undefined,
        };
      });
      let changedPrimary = false;
      const nextPrimary: Record<string, string> = {};
      for (const [role, winnerId] of Object.entries(primaryByRoleRef.current)) {
        if (winnerId === id && role !== newRole) {
          changedPrimary = true;
          continue;
        }
        nextPrimary[role] = winnerId;
      }
      const resolvedPrimary = changedPrimary
        ? nextPrimary
        : primaryByRoleRef.current;

      itemsRef.current = nextItems;
      primaryByRoleRef.current = resolvedPrimary;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems(nextItems);
      if (changedPrimary) {
        setPrimaryByRole(resolvedPrimary);
      }
      commitHistoryState(nextItems, resolvedPrimary, optionsRef.current);
    },
    [commitHistoryState]
  );

  const handleHotspotChange = useCallback(
    (
      id: string,
      sourceNominalSize: number,
      hotspotX: number,
      hotspotY: number
    ) => {
      if (sourceNominalSize <= 0) return;
      const nextItems = itemsRef.current.map((item) => {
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
      });

      itemsRef.current = nextItems;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems(nextItems);
      commitHistoryState(
        nextItems,
        primaryByRoleRef.current,
        optionsRef.current,
        `hotspot:${id}:${sourceNominalSize}`
      );
    },
    [commitHistoryState]
  );

  const handleAnimationEditChange = useCallback(
    (
      id: string,
      nextEdits: LoadedCursorItem["animationEdits"],
      coalesceKey?: string | null
    ) => {
      let changed = false;
      const nextItems = itemsRef.current.map((item) => {
        if (item.id !== id) return item;
        changed = true;
        return {
          ...item,
          animationEdits: nextEdits,
        };
      });
      if (!changed) return;

      itemsRef.current = nextItems;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems(nextItems);
      commitHistoryState(
        nextItems,
        primaryByRoleRef.current,
        optionsRef.current,
        coalesceKey ? `animEdit:${id}:${coalesceKey}` : null
      );
    },
    [commitHistoryState]
  );

  const handleScalingOverrideChange = useCallback(
    (id: string, override: NonNullable<LoadedCursorItem["scalingOverride"]>) => {
      let changed = false;
      const nextItems = itemsRef.current.map((item) => {
        if (item.id !== id) return item;
        if ((item.scalingOverride ?? "follow") === override) return item;
        changed = true;
        return {
          ...item,
          scalingOverride: override,
        };
      });
      if (!changed) return;

      itemsRef.current = nextItems;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems(nextItems);
      commitHistoryState(nextItems, primaryByRoleRef.current, optionsRef.current);
    },
    [commitHistoryState]
  );

  const handlePixelEffectsChange = useCallback(
    (
      id: string,
      nextEffects: PixelEffectSettings | undefined,
      coalesceKey?: string | null
    ) => {
      let changed = false;
      const nextItems = itemsRef.current.map((item) => {
        if (item.id !== id) return item;
        changed = true;
        return {
          ...item,
          pixelEffects: nextEffects,
        };
      });
      if (!changed) return;

      itemsRef.current = nextItems;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems(nextItems);
      commitHistoryState(
        nextItems,
        primaryByRoleRef.current,
        optionsRef.current,
        coalesceKey ? `pixelFx:${id}:${coalesceKey}` : null
      );
    },
    [commitHistoryState]
  );

  const handleApplyPixelEffectsToAll = useCallback(
    (nextEffects: PixelEffectSettings | undefined): number => {
      let updatedCount = 0;
      const nextItems = itemsRef.current.map((item) => {
        if (item.status !== "parsed" || !item.animation) return item;
        updatedCount += 1;
        return {
          ...item,
          pixelEffects: nextEffects ? { ...nextEffects } : undefined,
        };
      });
      if (updatedCount === 0) return 0;

      itemsRef.current = nextItems;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems(nextItems);
      commitHistoryState(
        nextItems,
        primaryByRoleRef.current,
        optionsRef.current
      );
      return updatedCount;
    },
    [commitHistoryState]
  );

  const handleBatchNudgeHotspots = useCallback(
    (selectedIds: ReadonlySet<string>, dx: number, dy: number): number => {
      const result = nudgeSelectedHotspots(
        itemsRef.current,
        primaryByRoleRef.current,
        selectedIds,
        dx,
        dy
      );
      if (result.changedCount === 0) return 0;

      itemsRef.current = result.items;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems(result.items);
      commitHistoryState(
        result.items,
        result.primaryByRole,
        optionsRef.current
      );
      return result.changedCount;
    },
    [commitHistoryState]
  );

  const handleBatchRemoveUnmapped = useCallback(
    (selectedIds?: ReadonlySet<string>): number => {
      const result = removeUnmappedItems(
        itemsRef.current,
        primaryByRoleRef.current,
        selectedIds
      );
      if (result.changedCount === 0) return 0;

      // Intentionally retain removed items in itemPoolRef so 1× Undo restores them cleanly
      itemsRef.current = result.items;
      primaryByRoleRef.current = result.primaryByRole;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems(result.items);
      setPrimaryByRole(result.primaryByRole);
      setSelectedId((prev) =>
        prev && result.items.some((i) => i.id === prev)
          ? prev
          : result.items[0]?.id ?? null
      );
      commitHistoryState(
        result.items,
        result.primaryByRole,
        optionsRef.current
      );
      return result.changedCount;
    },
    [commitHistoryState]
  );

  const handleBatchResetRoles = useCallback(
    (selectedIds: ReadonlySet<string>): number => {
      const result = resetSelectedRoles(
        itemsRef.current,
        primaryByRoleRef.current,
        selectedIds
      );
      if (result.changedCount === 0) return 0;

      const changedPrimary =
        result.primaryByRole !== primaryByRoleRef.current;
      itemsRef.current = result.items;
      primaryByRoleRef.current = result.primaryByRole;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems(result.items);
      if (changedPrimary) {
        setPrimaryByRole(result.primaryByRole);
      }
      commitHistoryState(
        result.items,
        result.primaryByRole,
        optionsRef.current
      );
      return result.changedCount;
    },
    [commitHistoryState]
  );

  const handleBatchApplyScalingEffect = useCallback(
    (
      selectedIds: ReadonlySet<string>,
      patch: BatchScalingEffectPatch
    ): number => {
      const result = applyScalingAndEffectsToSelected(
        itemsRef.current,
        primaryByRoleRef.current,
        selectedIds,
        patch
      );
      if (result.changedCount === 0) return 0;

      itemsRef.current = result.items;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems(result.items);
      commitHistoryState(
        result.items,
        result.primaryByRole,
        optionsRef.current
      );
      return result.changedCount;
    },
    [commitHistoryState]
  );

  const handleAutoFillMissingRoles = useCallback(
    (strategy: AutoFillStrategy = "smart"): AutoFillResult => {
      const result = generateFallbackItems(itemsRef.current, strategy);
      if (result.addedItems.length === 0) {
        return result;
      }

      // Store generated fallback items by reference in itemPoolRef for exact 1× Undo/Redo
      for (const added of result.addedItems) {
        itemPoolRef.current.set(added.id, added);
      }

      const nextItems = [...itemsRef.current, ...result.addedItems];
      itemsRef.current = nextItems;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems(nextItems);
      commitHistoryState(
        nextItems,
        primaryByRoleRef.current,
        optionsRef.current
      );
      return result;
    },
    [commitHistoryState]
  );

  const handleClearFallbackRoles = useCallback((): number => {
    const result = clearFallbackRoles(
      itemsRef.current,
      primaryByRoleRef.current
    );
    if (result.removedCount === 0) return 0;

    // Keep fallback items in itemPoolRef so 1× Undo restores them cleanly
    itemsRef.current = result.items;
    primaryByRoleRef.current = result.primaryByRole;
    setBuiltSummary(null);
    setHasManualEdits(true);
    setItems(result.items);
    setPrimaryByRole(result.primaryByRole);
    setSelectedId((prev) =>
      prev && result.items.some((i) => i.id === prev)
        ? prev
        : result.items[0]?.id ?? null
    );
    commitHistoryState(
      result.items,
      result.primaryByRole,
      optionsRef.current
    );
    return result.removedCount;
  }, [commitHistoryState]);

  const handlePreferAniDuplicates = useCallback((): number => {
    const result = preferAniForDuplicateRoles(
      itemsRef.current,
      primaryByRoleRef.current
    );
    if (result.changedCount === 0) return 0;

    primaryByRoleRef.current = result.primaryByRole;
    setBuiltSummary(null);
    setHasManualEdits(true);
    setPrimaryByRole(result.primaryByRole);
    commitHistoryState(
      itemsRef.current,
      result.primaryByRole,
      optionsRef.current
    );
    return result.changedCount;
  }, [commitHistoryState]);

  const handleRemoveStaticDuplicates = useCallback((): number => {
    const result = removeStaticDuplicatesPreferringAni(
      itemsRef.current,
      primaryByRoleRef.current
    );
    if (result.removedCount === 0) return 0;

    // Keep removed static items in itemPoolRef so 1× Undo restores them cleanly
    itemsRef.current = result.items;
    primaryByRoleRef.current = result.primaryByRole;
    setBuiltSummary(null);
    setHasManualEdits(true);
    setItems(result.items);
    setPrimaryByRole(result.primaryByRole);
    setSelectedId((prev) =>
      prev && result.items.some((i) => i.id === prev)
        ? prev
        : result.items[0]?.id ?? null
    );
    commitHistoryState(
      result.items,
      result.primaryByRole,
      optionsRef.current
    );
    return result.removedCount;
  }, [commitHistoryState]);

  const handleRemoveItem = useCallback(
    (id: string) => {
      const nextItems = itemsRef.current.filter((item) => item.id !== id);
      let changedPrimary = false;
      const nextPrimary: Record<string, string> = {};
      for (const [role, winnerId] of Object.entries(primaryByRoleRef.current)) {
        if (winnerId === id) {
          changedPrimary = true;
          continue;
        }
        nextPrimary[role] = winnerId;
      }
      const resolvedPrimary = changedPrimary
        ? nextPrimary
        : primaryByRoleRef.current;

      // Intentionally keep the removed item reference in itemPoolRef so Undo restores it with zero pixel cloning
      itemsRef.current = nextItems;
      primaryByRoleRef.current = resolvedPrimary;
      setBuiltSummary(null);
      setHasManualEdits(true);
      setItems(nextItems);
      if (selectedId === id) {
        setSelectedId(nextItems[0]?.id ?? null);
      }
      if (changedPrimary) {
        setPrimaryByRole(resolvedPrimary);
      }
      commitHistoryState(nextItems, resolvedPrimary, optionsRef.current);
    },
    [commitHistoryState, selectedId]
  );

  const handleClearAll = useCallback(() => {
    handleCancelImport();
    itemPoolRef.current = new Map();
    itemsRef.current = [];
    primaryByRoleRef.current = {};
    optionsRef.current = DEFAULT_OPTIONS;
    resetHistoryState([], {}, DEFAULT_OPTIONS, true);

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
  }, [handleCancelImport, resetHistoryState]);

  const dismissWarnings = useCallback(() => {
    setWarnings([]);
  }, []);

  // Load opt-in session preference and check IndexedDB for an existing recovery snapshot on mount
  useEffect(() => {
    let active = true;
    const pref = readRememberSessionPref();
    rememberSessionRef.current = pref;
    setRememberSession(pref);
    const opGen = sessionOpGenRef.current;

    void loadPersistedSession().then((res) => {
      if (!active || opGen !== sessionOpGenRef.current) return;
      if (res.ok) {
        setSavedSessionMeta(extractSessionMeta(res.record));
        setHasPersistedSession(true);
        setSessionByteSize(res.record.byteSize);
      } else if (res.reason === "corrupt" || res.reason === "version") {
        // Safely discard unreadable/old schema record without crashing
        void clearPersistedSession();
      }
    });

    return () => {
      active = false;
      if (sessionSaveTimerRef.current) {
        clearTimeout(sessionSaveTimerRef.current);
      }
    };
  }, []);

  const persistCurrentWorkspaceNow = useCallback(async () => {
    if (!rememberSessionRef.current) return;
    const currentItems = itemsRef.current;
    if (currentItems.length === 0) return;
    if (inputSource === "Demo") return;

    const safeInputSource: PersistedInputSource =
      inputSource === "ZIP Archive" ||
      inputSource === "Folder" ||
      inputSource === "Files"
        ? inputSource
        : null;

    const opGen = sessionOpGenRef.current;
    const result = await savePersistedSession({
      items: currentItems,
      options: optionsRef.current,
      primaryByRole: primaryByRoleRef.current,
      inputSource: safeInputSource,
      infFileName,
      selectedId,
    });

    if (opGen !== sessionOpGenRef.current || !rememberSessionRef.current) {
      return;
    }

    if (result.ok) {
      setHasPersistedSession(true);
      setSessionByteSize(result.byteSize);
      setSessionWarning(null);
      setSavedSessionMeta(null);
    } else if (result.reason !== "cancelled") {
      setSessionWarning(result.error);
    }
  }, [infFileName, inputSource, selectedId]);

  // Debounced auto-save (~600 ms) ONLY when opt-in is ON and NOT in Demo Mode
  useEffect(() => {
    if (!rememberSession) return;
    if (items.length === 0 || inputSource === "Demo") return;

    if (sessionSaveTimerRef.current) {
      clearTimeout(sessionSaveTimerRef.current);
    }
    sessionSaveTimerRef.current = setTimeout(() => {
      void persistCurrentWorkspaceNow();
    }, 600);

    return () => {
      if (sessionSaveTimerRef.current) {
        clearTimeout(sessionSaveTimerRef.current);
      }
    };
  }, [
    rememberSession,
    items,
    options,
    primaryByRole,
    selectedId,
    inputSource,
    infFileName,
    persistCurrentWorkspaceNow,
  ]);

  const handleToggleRememberSession = useCallback(
    (enabled: boolean) => {
      rememberSessionRef.current = enabled;
      sessionOpGenRef.current += 1;
      const opGen = sessionOpGenRef.current;
      setRememberSession(enabled);
      writeRememberSessionPref(enabled);
      if (sessionSaveTimerRef.current) {
        clearTimeout(sessionSaveTimerRef.current);
        sessionSaveTimerRef.current = null;
      }

      if (!enabled) {
        // Turning OFF immediately deletes saved local session for privacy;
        // UI usage/button state clears only after tx.oncomplete resolves.
        void clearPersistedSession().then(() => {
          if (opGen !== sessionOpGenRef.current) return;
          setHasPersistedSession(false);
          setSavedSessionMeta(null);
          setSessionByteSize(0);
          setSessionWarning(null);
        });
        return;
      }

      if (itemsRef.current.length > 0 && inputSource !== "Demo") {
        void persistCurrentWorkspaceNow();
      }
    },
    [inputSource, persistCurrentWorkspaceNow]
  );

  const handleClearSavedSession = useCallback(async () => {
    sessionOpGenRef.current += 1;
    const opGen = sessionOpGenRef.current;
    if (sessionSaveTimerRef.current) {
      clearTimeout(sessionSaveTimerRef.current);
      sessionSaveTimerRef.current = null;
    }
    await clearPersistedSession();
    if (opGen !== sessionOpGenRef.current) return;
    setHasPersistedSession(false);
    setSavedSessionMeta(null);
    setSessionByteSize(0);
    setSessionWarning(null);
  }, []);

  const handleDiscardPersistedSession = useCallback(async () => {
    await handleClearSavedSession();
  }, [handleClearSavedSession]);

  const handleRestorePersistedSession = useCallback(async (): Promise<boolean> => {
    setIsRestoringSession(true);
    try {
      const res = await loadPersistedSession();
      if (!res.ok) {
        setSavedSessionMeta(null);
        setHasPersistedSession(false);
        return false;
      }
      const record = res.record;
      const pool = new Map<string, LoadedCursorItem>();
      for (const item of record.items) {
        pool.set(item.id, item);
      }

      itemPoolRef.current = pool;
      itemsRef.current = record.items;
      primaryByRoleRef.current = record.primaryByRole;
      optionsRef.current = record.options;

      // Reset Undo/Redo history on reload; restore only main workspace state
      resetHistoryState(record.items, record.primaryByRole, record.options, false);

      setItems(record.items);
      setPrimaryByRole(record.primaryByRole);
      setOptions(record.options);
      setInfFileName(record.infFileName);
      setInfMapping(null);
      setInputSource(record.inputSource);
      setSelectedId(
        record.selectedId && record.items.some((i) => i.id === record.selectedId)
          ? record.selectedId
          : record.items[0]?.id ?? null
      );
      setFilterMode("all");
      setBuiltSummary(null);
      setHasManualEdits(true);
      setSavedWorkspace(null);
      setSavedSessionMeta(null);
      setHasPersistedSession(true);
      setSessionByteSize(record.byteSize);
      setSessionWarning(null);
      return true;
    } finally {
      setIsRestoringSession(false);
    }
  }, [resetHistoryState]);

  const updateOptions = useCallback(
    (patch: Partial<ThemeBuildOptions>) => {
      const nextOptions = { ...optionsRef.current, ...patch };
      optionsRef.current = nextOptions;
      setHasManualEdits(true);
      setOptions(nextOptions);
      if (hasTrackedOptionChange(patch)) {
        commitHistoryState(
          itemsRef.current,
          primaryByRoleRef.current,
          nextOptions
        );
      } else {
        // Free-text metadata fields are intentionally excluded from the Undo stack
        hasTextEditsRef.current = true;
      }
    },
    [commitHistoryState]
  );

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

      const result = applyProjectSettings(itemsRef.current, parsed.settings);
      const nextOptions: ThemeBuildOptions = {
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
      };
      itemsRef.current = result.items;
      primaryByRoleRef.current = result.primaryByRole;
      optionsRef.current = nextOptions;
      hasTextEditsRef.current = true;

      setItems(result.items);
      setPrimaryByRole(result.primaryByRole);
      setOptions(nextOptions);
      setBuiltSummary(null);
      setHasManualEdits(true);
      commitHistoryState(result.items, result.primaryByRole, nextOptions);

      return {
        ok: true,
        appliedCount: result.appliedCount,
        unmatchedCount: result.unmatchedCount,
        clampedCount: result.clampedCount,
        ignoredAmbiguousCount: result.ignoredAmbiguousCount,
        migratedFromVersion: parsed.migratedFromVersion,
      };
    },
    [commitHistoryState]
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
    handleAnimationEditChange,
    handleScalingOverrideChange,
    handlePixelEffectsChange,
    handleApplyPixelEffectsToAll,
    handleBatchNudgeHotspots,
    handleBatchRemoveUnmapped,
    handleBatchResetRoles,
    handleBatchApplyScalingEffect,
    handleAutoFillMissingRoles,
    handleClearFallbackRoles,
    handlePreferAniDuplicates,
    handleRemoveStaticDuplicates,
    handleRemoveItem,
    handleClearAll,
    handleExportSettings,
    handleImportSettings,
    rememberSession,
    savedSessionMeta,
    hasPersistedSession,
    sessionByteSize,
    sessionWarning,
    isRestoringSession,
    handleToggleRememberSession,
    handleClearSavedSession,
    handleRestorePersistedSession,
    handleDiscardPersistedSession,
    canUndo: canUndoStack(undoStackState),
    canRedo: canRedoStack(undoStackState),
    handleUndo,
    handleRedo,
  };
}
