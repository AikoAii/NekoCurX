"use client";

import { useCallback, useMemo, useState } from "react";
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
  extractCursorEntriesFromZip,
  isUnsupportedArchiveName,
  isZipFile,
} from "@/lib/nkx/zip-extractor";
import type { PipelineProgress } from "@/lib/nkx/protocol";
import { decodeCursorBatch } from "@/lib/nkx/worker-client";

export type FilterMode = "all" | "mapped" | "extras";
export type InputSourceKind = "ZIP Archive" | "Folder" | "Files" | "Demo" | null;

export interface RawFileEntry {
  name: string;
  relativePath: string;
  bytes: Uint8Array;
  mimeType?: string;
}

const DEFAULT_OPTIONS: ThemeBuildOptions = {
  themeName: "ConvertedTheme",
  comment: "Converted using NekoCurX",
  author: "",
  linuxFriendly: true,
  scaleAlgorithm: "bilinear",
};

const IGNORED_OS_FILES = new Set([".ds_store", "thumbs.db", "desktop.ini"]);

async function readEntryRecursively(
  entry: FileSystemEntry,
  parentPath = ""
): Promise<RawFileEntry[]> {
  const relativePath = parentPath ? `${parentPath}/${entry.name}` : entry.name;
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry;
    const file = await new Promise<File>((resolve, reject) => {
      fileEntry.file(resolve, reject);
    });
    return [
      {
        name: file.name,
        relativePath,
        mimeType: file.type,
        bytes: new Uint8Array(await file.arrayBuffer()),
      },
    ];
  }
  if (entry.isDirectory) {
    const dirEntry = entry as FileSystemDirectoryEntry;
    const reader = dirEntry.createReader();
    const collected: RawFileEntry[] = [];
    while (true) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => {
        reader.readEntries(resolve, reject);
      });
      if (batch.length === 0) break;
      for (const child of batch) {
        const children = await readEntryRecursively(child, relativePath);
        collected.push(...children);
      }
    }
    return collected;
  }
  return [];
}

async function collectDroppedFiles(
  dataTransfer: DataTransfer
): Promise<RawFileEntry[]> {
  const dtItems = dataTransfer.items ? Array.from(dataTransfer.items) : [];
  const entries = dtItems
    .map((item) => item.webkitGetAsEntry?.() ?? null)
    .filter((entry): entry is FileSystemEntry => entry !== null);

  if (entries.length > 0) {
    const nested = await Promise.all(
      entries.map((e) => readEntryRecursively(e))
    );
    return nested.flat();
  }

  return Promise.all(
    Array.from(dataTransfer.files).map(async (file) => ({
      name: file.name,
      relativePath: file.name,
      mimeType: file.type,
      bytes: new Uint8Array(await file.arrayBuffer()),
    }))
  );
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

  const ingestFileList = useCallback(
    async (rawFiles: RawFileEntry[], replaceExisting = false) => {
      setIsLoading(true);
      setDecodeProgress(null);
      setStatusMessage(null);
      setBuiltSummary(null);

      const collectedWarnings: string[] = [];
      const expandedFiles: RawFileEntry[] = [];
      let suggestedZipThemeName: string | null = null;
      let sawZip = false;
      let sawFolder = false;

      try {
        for (const entry of rawFiles) {
          if (IGNORED_OS_FILES.has(entry.name.toLowerCase())) continue;
          if (entry.relativePath.includes("/")) sawFolder = true;

          if (isUnsupportedArchiveName(entry.name)) {
            collectedWarnings.push(
              `Archive "${entry.name}" is not supported directly — please extract it locally first or upload a .zip archive.`
            );
            continue;
          }

          if (isZipFile({ name: entry.name, type: entry.mimeType })) {
            sawZip = true;
            setStatusMessage(`Extracting ${entry.name}...`);
            try {
              const extracted = await extractCursorEntriesFromZip(
                entry.bytes,
                entry.name
              );
              collectedWarnings.push(...extracted.warnings);
              if (!suggestedZipThemeName && extracted.suggestedThemeName) {
                suggestedZipThemeName = extracted.suggestedThemeName;
              }
              expandedFiles.push(...extracted.entries);
            } catch (err) {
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

        setStatusMessage(null);

        if (expandedFiles.length === 0) {
          if (collectedWarnings.length > 0) {
            setWarnings(collectedWarnings);
          }
          return;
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
          setInfMapping(activeInfMap);
          setInfFileName(activeInfName);
        } else if (replaceExisting) {
          setInfMapping(null);
          setInfFileName(null);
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

        if (
          inferredThemeName &&
          (replaceExisting || options.themeName === "ConvertedTheme")
        ) {
          setOptions((prev) => ({ ...prev, themeName: inferredThemeName! }));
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
                setDecodeProgress
              )
            : [];

        setWarnings(collectedWarnings);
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
        }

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
      } finally {
        setIsLoading(false);
        setStatusMessage(null);
        setDecodeProgress(null);
      }
    },
    [infFileName, infMapping, options.themeName, selectedId]
  );

  const handleBrowserFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const loaded = await Promise.all(
        Array.from(fileList).map(async (file) => ({
          name: file.name,
          relativePath:
            (file as File & { webkitRelativePath?: string })
              .webkitRelativePath || file.name,
          mimeType: file.type,
          bytes: new Uint8Array(await file.arrayBuffer()),
        }))
      );
      await ingestFileList(loaded, false);
    },
    [ingestFileList]
  );

  const handleDropDataTransfer = useCallback(
    async (dataTransfer: DataTransfer) => {
      const loaded = await collectDroppedFiles(dataTransfer);
      if (loaded.length > 0) {
        await ingestFileList(loaded, false);
      }
    },
    [ingestFileList]
  );

  const handleLoadDemo = useCallback(async (): Promise<boolean> => {
    setIsLoading(true);
    setStatusMessage("Loading Shima Rin demo...");
    setWarnings([]);
    try {
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
      const demoUrl = `${basePath}/demo/demo-theme.zip`;
      const response = await fetch(demoUrl);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      await ingestFileList(
        [
          {
            name: "demo-theme.zip",
            relativePath: "demo-theme.zip",
            mimeType: "application/zip",
            bytes,
          },
        ],
        true
      );
      setOptions((prev) => ({
        ...prev,
        themeName: "Shima Rin",
        comment: "Handcrafted Pixel Art demo converted with NekoCurX",
        author: "Handcrafted Pixel Art",
        linuxFriendly: true,
        scaleAlgorithm: "nearest",
      }));
      setInputSource("Demo");
      return true;
    } catch (err) {
      const detail = err instanceof Error ? ` (${err.message})` : "";
      setWarnings([
        `Could not load the built-in Shima Rin demo archive${detail}. Please try again or upload your own cursor files.`,
      ]);
      return false;
    } finally {
      setIsLoading(false);
      setStatusMessage(null);
    }
  }, [ingestFileList]);

  const handleRoleChange = useCallback((id: string, newRole: string) => {
    setBuiltSummary(null);
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const isExtra = newRole === "extras";
        return {
          ...item,
          assignedRole: newRole,
          isExtra,
          matchSource: "manual",
        };
      })
    );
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
      setItems((prev) => {
        const next = prev.filter((item) => item.id !== id);
        if (selectedId === id) {
          setSelectedId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [selectedId]
  );

  const handleClearAll = useCallback(() => {
    setItems([]);
    setInfFileName(null);
    setInfMapping(null);
    setSelectedId(null);
    setBuiltSummary(null);
    setDecodeProgress(null);
    setStatusMessage(null);
    setWarnings([]);
    setInputSource(null);
    setOptions(DEFAULT_OPTIONS);
  }, []);

  const dismissWarnings = useCallback(() => {
    setWarnings([]);
  }, []);

  const updateOptions = useCallback((patch: Partial<ThemeBuildOptions>) => {
    setOptions((prev) => ({ ...prev, ...patch }));
  }, []);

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
    handleBrowserFiles,
    handleDropDataTransfer,
    handleLoadDemo,
    handleRoleChange,
    handleHotspotChange,
    handleRemoveItem,
    handleClearAll,
  };
}
