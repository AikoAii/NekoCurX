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
import type { PipelineProgress } from "@/lib/nkx/protocol";
import { decodeCursorBatch } from "@/lib/nkx/worker-client";

export type FilterMode = "all" | "mapped" | "extras";

export interface RawFileEntry {
  name: string;
  relativePath: string;
  bytes: Uint8Array;
}

const DEFAULT_OPTIONS: ThemeBuildOptions = {
  themeName: "ConvertedTheme",
  comment: "Converted using NekoCurX",
  author: "",
  linuxFriendly: true,
  scaleAlgorithm: "bilinear",
};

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

async function collectDroppedFiles(dataTransfer: DataTransfer): Promise<RawFileEntry[]> {
  const dtItems = dataTransfer.items ? Array.from(dataTransfer.items) : [];
  const entries = dtItems
    .map((item) => item.webkitGetAsEntry?.() ?? null)
    .filter((entry): entry is FileSystemEntry => entry !== null);

  if (entries.length > 0) {
    const nested = await Promise.all(entries.map((e) => readEntryRecursively(e)));
    return nested.flat();
  }

  return Promise.all(
    Array.from(dataTransfer.files).map(async (file) => ({
      name: file.name,
      relativePath: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
    }))
  );
}

export function useCursorTheme() {
  const [items, setItems] = useState<LoadedCursorItem[]>([]);
  const [infFileName, setInfFileName] = useState<string | null>(null);
  const [infMapping, setInfMapping] = useState<Map<string, string> | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [isLoading, setIsLoading] = useState(false);
  const [decodeProgress, setDecodeProgress] = useState<PipelineProgress | null>(null);
  const [builtSummary, setBuiltSummary] = useState<BuiltThemeSummary | null>(null);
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
      setBuiltSummary(null);

      try {
        let activeInfMap = replaceExisting ? null : infMapping;
        let activeInfName = replaceExisting ? null : infFileName;
        let inferredThemeName: string | null = null;

        const infEntry = rawFiles.find((f) =>
          f.name.toLowerCase().endsWith(".inf")
        );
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

        if (!inferredThemeName && rawFiles.length > 0) {
          const firstRel = rawFiles[0].relativePath;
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

        const cursorEntries = rawFiles.filter((f) => {
          const lower = f.name.toLowerCase();
          return (
            lower.endsWith(".ani") ||
            lower.endsWith(".cur") ||
            lower.endsWith(".ico")
          );
        });

        const parsedItems = await decodeCursorBatch(
          cursorEntries,
          activeInfMap,
          setDecodeProgress
        );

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
            (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
            file.name,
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

  const handleLoadDemo = useCallback(async () => {
    setIsLoading(true);
    try {
      const { generateDemoWindowsTheme } = await import("@/lib/nkx/sample-theme");
      const demo = generateDemoWindowsTheme();
      const infBytes = new TextEncoder().encode(demo.infContent);
      await ingestFileList(
        [
          {
            name: "install.inf",
            relativePath: "NekoSparkle/install.inf",
            bytes: infBytes,
          },
          ...demo.files.map((f) => ({
            name: f.name,
            relativePath: `NekoSparkle/${f.name}`,
            bytes: f.bytes,
          })),
        ],
        true
      );
      setOptions((prev) => ({
        ...prev,
        themeName: "NekoSparkle Demo",
        comment: "Converted using NekoCurX",
        author: "Aiko",
        linuxFriendly: true,
      }));
    } finally {
      setIsLoading(false);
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
    setOptions(DEFAULT_OPTIONS);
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
