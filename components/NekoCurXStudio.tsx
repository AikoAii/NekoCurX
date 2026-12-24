"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FolderOpen,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  BuiltThemeSummary,
  LoadedCursorItem,
  ThemeBuildOptions,
} from "@/lib/nkx/types";
import { readCursorBytes } from "@/lib/nkx/reader";
import {
  detectCursorRole,
  extractSchemeNameFromInf,
  linuxCursorRoles,
  parseInfContent,
  sanitizeExtraName,
} from "@/lib/nkx/detector";
import { generateDemoWindowsTheme } from "@/lib/nkx/sample-theme";
import CursorCanvas from "./CursorCanvas";
import CursorInspector from "./CursorInspector";
import ExportPanel from "./ExportPanel";
import { cn } from "@/lib/utils";

type FilterMode = "all" | "mapped" | "extras";

export default function NekoCurXStudio() {
  const [items, setItems] = useState<LoadedCursorItem[]>([]);
  const [infFileName, setInfFileName] = useState<string | null>(null);
  const [infMapping, setInfMapping] = useState<Map<string, string> | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [builtSummary, setBuiltSummary] = useState<BuiltThemeSummary | null>(null);
  const [options, setOptions] = useState<ThemeBuildOptions>({
    themeName: "ConvertedTheme",
    comment: "Converted using NekoCurX",
    author: "",
    linuxFriendly: true,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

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
    async (
      rawFiles: Array<{ name: string; relativePath: string; bytes: Uint8Array }>,
      replaceExisting = false
    ) => {
      setIsLoading(true);
      setBuiltSummary(null);

      try {
        // 1. Check for .inf file first so mappings apply immediately
        let activeInfMap = replaceExisting ? null : infMapping;
        let activeInfName = replaceExisting ? null : infFileName;
        let inferredThemeName: string | null = null;

        const infEntry = rawFiles.find((f) =>
          f.name.toLowerCase().endsWith(".inf")
        );
        if (infEntry) {
          const text = new TextDecoder("utf-8").decode(infEntry.bytes);
          activeInfMap = parseInfContent(text);
          activeInfName = infEntry.name;
          inferredThemeName = extractSchemeNameFromInf(text);
          setInfMapping(activeInfMap);
          setInfFileName(activeInfName);
        } else if (replaceExisting) {
          setInfMapping(null);
          setInfFileName(null);
        }

        // Derive theme name from folder structure if none from .inf
        if (!inferredThemeName && rawFiles.length > 0) {
          const firstRel = rawFiles[0].relativePath;
          const folderSegment = firstRel.includes("/")
            ? firstRel.split("/")[0]
            : null;
          if (folderSegment) {
            inferredThemeName = folderSegment;
          }
        }

        if (inferredThemeName && (replaceExisting || options.themeName === "ConvertedTheme")) {
          setOptions((prev) => ({ ...prev, themeName: inferredThemeName! }));
        }

        // 2. Parse cursor files (.ani / .cur / .ico)
        const cursorEntries = rawFiles.filter((f) => {
          const lower = f.name.toLowerCase();
          return (
            lower.endsWith(".ani") ||
            lower.endsWith(".cur") ||
            lower.endsWith(".ico")
          );
        });

        const parsedItems: LoadedCursorItem[] = [];
        for (const entry of cursorEntries) {
          const id = `${entry.relativePath}-${entry.bytes.length}-${Math.random()
            .toString(36)
            .slice(2, 8)}`;
          const detection = detectCursorRole(entry.name, activeInfMap);
          try {
            const animation = await readCursorBytes(entry.bytes);
            const rawSizes = animation.sizes.map((s) => s.nominalSize);
            parsedItems.push({
              id,
              fileName: entry.name,
              relativePath: entry.relativePath,
              fileSize: entry.bytes.length,
              status: "parsed",
              animation,
              rawSizes,
              detectedRole: detection.linuxName,
              assignedRole: detection.linuxName ?? "extras",
              matchSource: detection.matchSource,
              isExtra: !detection.linuxName,
            });
          } catch (err) {
            parsedItems.push({
              id,
              fileName: entry.name,
              relativePath: entry.relativePath,
              fileSize: entry.bytes.length,
              status: "error",
              errorMessage:
                err instanceof Error ? err.message : "Failed to decode cursor",
              assignedRole: "extras",
              matchSource: "unmapped",
              isExtra: true,
            });
          }
        }

        setItems((prev) => {
          const base = replaceExisting ? [] : prev;
          // If a new .inf arrived, re-detect existing non-manual items too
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
      }
    },
    [infFileName, infMapping, options.themeName, selectedId]
  );

  const handleBrowserFiles = async (fileList: FileList | null) => {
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
  };

  const handleLoadDemo = async () => {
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
    setOptions({
      themeName: "NekoSparkle Demo",
      comment: "Converted using NekoCurX",
      author: "Aiko",
      linuxFriendly: true,
    });
  };

  const handleRoleChange = (id: string, newRole: string) => {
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
  };

  const handleRemoveItem = (id: string) => {
    setBuiltSummary(null);
    setItems((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleClearAll = () => {
    setItems([]);
    setInfFileName(null);
    setInfMapping(null);
    setSelectedId(null);
    setBuiltSummary(null);
    setOptions((prev) => ({ ...prev, themeName: "ConvertedTheme" }));
  };

  return (
    <div
      className="min-h-screen"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={async (e) => {
        e.preventDefault();
        setIsDragging(false);
        await handleBrowserFiles(e.dataTransfer.files);
      }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".ani,.cur,.ico,.inf"
        className="hidden"
        onChange={async (e) => {
          await handleBrowserFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        {...({ webkitdirectory: "" } as React.InputHTMLAttributes<HTMLInputElement>)}
        className="hidden"
        onChange={async (e) => {
          await handleBrowserFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="relative h-9 w-[124px] shrink-0">
              <Image
                src="/logo.png"
                alt="NekoCurX"
                fill
                priority
                sizes="124px"
                referrerPolicy="no-referrer"
                className="object-contain object-left"
              />
            </div>
            <div className="hidden h-5 w-px bg-slate-200 sm:block" />
            <p className="hidden text-xs font-medium text-slate-500 sm:block">
              Windows <span className="font-mono text-[#0b1226]">.ani/.cur</span> → Linux XCursor Converter
            </p>
          </div>

          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1226] transition hover:border-[#1677ff]/40 hover:bg-[#1677ff]/5 hover:text-[#1677ff]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Files
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Clear</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleLoadDemo}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b1226] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1677ff]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Demo Theme
            </button>
          </div>
        </div>
      </header>

      {/* Drag Overlay */}
      <AnimatePresence>
        {isDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#0b1226]/35 backdrop-blur-[2px]"
          >
            <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-[#1677ff] bg-white px-10 py-8 text-center shadow-2xl">
              <Upload className="mb-3 h-10 w-10 text-[#1677ff]" />
              <p className="text-lg font-bold text-[#0b1226]">
                Drop cursor files here
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Supports <span className="font-mono">.ani</span>,{" "}
                <span className="font-mono">.cur</span>, and{" "}
                <span className="font-mono">install.inf</span>
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {items.length === 0 ? (
          /* Hero Empty State */
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="mx-auto max-w-3xl"
          >
            <div className="mb-8 text-center">
              <h1 className="text-3xl font-extrabold tracking-tight text-[#0b1226] sm:text-5xl">
                Convert Windows cursors to{" "}
                <span className="bg-gradient-to-r from-[#1677ff] to-[#7c5cfc] bg-clip-text text-transparent">
                  Linux XCursor
                </span>
              </h1>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
                Drop a Windows cursor theme folder with{" "}
                <span className="font-mono text-[#0b1226]">.ani</span>,{" "}
                <span className="font-mono text-[#0b1226]">.cur</span>, and{" "}
                <span className="font-mono text-[#0b1226]">install.inf</span>.
                Inspect animations, normalize High-DPI sizes, and export a
                ready-to-install Linux theme ZIP entirely in your browser.
              </p>
            </div>

            <div className="rounded-3xl border-2 border-dashed border-slate-300 bg-white p-8 text-center shadow-sm transition hover:border-[#1677ff]/60 sm:p-12">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1677ff]/10 to-[#7c5cfc]/15 text-[#1677ff]">
                <Upload className="h-8 w-8" />
              </div>
              <h2 className="text-lg font-bold text-[#0b1226]">
                Drop your cursor folder or files
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                100% client-side binary parsing and XCursor encoding — nothing is
                uploaded to a server.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#1677ff] to-[#7c5cfc] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95"
                >
                  <FolderOpen className="h-4 w-4" />
                  Select Theme Folder
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-[#0b1226] transition hover:border-slate-300 hover:bg-slate-50"
                >
                  <Plus className="h-4 w-4" />
                  Choose Files
                </button>
                <button
                  type="button"
                  onClick={handleLoadDemo}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#7c5cfc]/30 bg-[#7c5cfc]/5 px-5 py-2.5 text-sm font-semibold text-[#6039f2] transition hover:bg-[#7c5cfc]/10"
                >
                  <Sparkles className="h-4 w-4" />
                  Try Demo Theme
                </button>
              </div>
            </div>

            {/* Compact capability strip */}
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                {
                  title: "ANI & CUR Parsing",
                  desc: "RIFF/ACON sequences, jiffy frame delays, BMP 32/24/8/4/1-bit & PNG frames.",
                },
                {
                  title: "Auto Role Detection",
                  desc: "Reads install.inf [Strings] mappings and Windows filename aliases with full XCursor symlinks.",
                },
                {
                  title: "High-DPI Normalization",
                  desc: "Bilinear --linux-friendly downscaling to 32, 48, and 64px with proportional hotspots.",
                },
              ].map((feat) => (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-slate-200/80 bg-white p-4"
                >
                  <h3 className="text-xs font-bold text-[#0b1226]">
                    {feat.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {feat.desc}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        ) : (
          /* Active Studio Workspace */
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left: Scanned Cursor List */}
            <section className="space-y-4 lg:col-span-7">
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-sm">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "all", label: `All (${counts.total})` },
                      { id: "mapped", label: `Mapped (${counts.mapped})` },
                      { id: "extras", label: `Extras (${counts.extras})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterMode(tab.id)}
                      className={cn(
                        "rounded-lg px-2.5 py-1 text-xs font-semibold transition",
                        filterMode === tab.id
                          ? "bg-[#0b1226] text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                  {infFileName && (
                    <span className="ml-1 inline-flex items-center gap-1 rounded-md border border-[#1677ff]/25 bg-[#1677ff]/5 px-2 py-1 font-mono text-[10px] font-semibold text-[#1677ff]">
                      <FileText className="h-3 w-3" />
                      {infFileName}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => folderInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Folder
                  </button>
                </div>
              </div>

              {/* Loading notice */}
              {isLoading && (
                <div className="rounded-xl border border-[#1677ff]/20 bg-[#1677ff]/5 px-4 py-2 text-xs font-medium text-[#1677ff]">
                  Decoding binary cursor files…
                </div>
              )}

              {/* Cursor Table Cards */}
              <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
                <div className="divide-y divide-slate-100">
                  {filteredItems.map((item) => {
                    const isSelected = selectedItem?.id === item.id;
                    const primarySize = item.animation?.sizes
                      ? item.animation.sizes[item.animation.sizes.length - 1]
                      : null;
                    const frameCount = primarySize?.frames.length ?? 0;

                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedId(item.id)}
                        className={cn(
                          "group flex cursor-pointer items-center gap-3 px-4 py-3 transition",
                          isSelected
                            ? "bg-[#1677ff]/[0.05] ring-1 ring-inset ring-[#1677ff]/30"
                            : "hover:bg-slate-50/80"
                        )}
                      >
                        {/* Live Thumbnail */}
                        <div className="checkerboard-sm flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200/80">
                          {item.status === "parsed" && primarySize ? (
                            <CursorCanvas
                              frames={primarySize.frames}
                              isPlaying={frameCount > 1}
                              displaySize={38}
                            />
                          ) : (
                            <AlertCircle className="h-5 w-5 text-rose-500" />
                          )}
                        </div>

                        {/* File Metadata */}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-[#0b1226]">
                              {item.fileName}
                            </span>
                            {item.animation && (
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                                  item.animation.sourceFormat === "ANI"
                                    ? "bg-[#7c5cfc]/10 text-[#6039f2]"
                                    : "bg-slate-100 text-slate-600"
                                )}
                              >
                                {item.animation.sourceFormat}
                              </span>
                            )}
                            {item.matchSource === "inf" && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                .inf
                              </span>
                            )}
                          </div>

                          {item.status === "parsed" && item.rawSizes ? (
                            <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                              {item.rawSizes.map((s) => `${s}px`).join(", ")}
                              {frameCount > 1
                                ? ` · ${frameCount} frames`
                                : " · static"}
                            </div>
                          ) : (
                            <div className="mt-0.5 text-[11px] text-rose-600">
                              {item.errorMessage}
                            </div>
                          )}
                        </div>

                        {/* Role Mapping Select */}
                        {item.status === "parsed" && (
                          <div
                            className="flex shrink-0 items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <select
                              aria-label={`Linux XCursor role for ${item.fileName}`}
                              value={item.isExtra ? "extras" : item.assignedRole}
                              onChange={(e) =>
                                handleRoleChange(item.id, e.target.value)
                              }
                              className={cn(
                                "rounded-lg border px-2 py-1.5 font-mono text-xs font-medium outline-none transition",
                                item.isExtra
                                  ? "border-amber-200 bg-amber-50/70 text-amber-800 focus:border-amber-400"
                                  : "border-slate-200 bg-white text-[#0b1226] focus:border-[#1677ff]"
                              )}
                            >
                              {linuxCursorRoles.map((role) => (
                                <option key={role} value={role}>
                                  {role}
                                </option>
                              ))}
                              <option value="extras">
                                extras/{sanitizeExtraName(item.fileName)}
                              </option>
                            </select>

                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.id)}
                              className="rounded-lg p-1.5 text-slate-400 opacity-60 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
                              title="Remove cursor"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {filteredItems.length === 0 && (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No cursors match this filter.
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Right: Inspector & Export */}
            <aside className="space-y-4 lg:col-span-5">
              <CursorInspector
                item={selectedItem}
                linuxFriendly={options.linuxFriendly}
              />
              <ExportPanel
                items={items}
                options={options}
                onOptionsChange={(patch) =>
                  setOptions((prev) => ({ ...prev, ...patch }))
                }
                builtSummary={builtSummary}
                onBuilt={setBuiltSummary}
              />
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
