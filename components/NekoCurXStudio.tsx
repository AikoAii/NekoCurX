"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { AlertTriangle, Loader2, Upload, X } from "lucide-react";
import { useCursorTheme } from "@/hooks/useCursorTheme";
import { runPreflightCheck } from "@/lib/nkx/preflight";
import StudioHeader from "./StudioHeader";
import EmptyStateHero from "./EmptyStateHero";
import CursorListPane from "./CursorListPane";
import CursorInspector from "./CursorInspector";
import ExportPanel from "./ExportPanel";
import { cn } from "@/lib/utils";

type RightTab = "inspect" | "export";
type MobileTab = "list" | "inspect" | "export";

export default function NekoCurXStudio() {
  const theme = useCursorTheme();
  const [isDragging, setIsDragging] = useState(false);
  const [rightTab, setRightTab] = useState<RightTab>("inspect");
  const [mobileTab, setMobileTab] = useState<MobileTab>("list");

  const dragDepthRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const preflight = useMemo(
    () => runPreflightCheck(theme.items, theme.options),
    [theme.items, theme.options]
  );

  const handleRightTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      setRightTab((prev) => (prev === "inspect" ? "export" : "inspect"));
    }
  };

  const handleMobileTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const order: MobileTab[] = ["list", "inspect", "export"];
    const idx = order.indexOf(mobileTab);
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setMobileTab(order[(idx + 1) % order.length]);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setMobileTab(order[(idx - 1 + order.length) % order.length]);
    }
  };

  const hasIssues = preflight.warningCount > 0 || preflight.errorCount > 0;
  const exportBadgeLabel =
    preflight.errorCount > 0
      ? `${preflight.errorCount} err`
      : preflight.warningCount > 0
      ? `${preflight.warningCount} warn`
      : `${preflight.mappedCount} ready`;

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="flex min-h-screen flex-col"
        onDragEnter={(e) => {
          e.preventDefault();
          dragDepthRef.current += 1;
          setIsDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
          if (dragDepthRef.current === 0) setIsDragging(false);
        }}
        onDrop={async (e) => {
          e.preventDefault();
          dragDepthRef.current = 0;
          setIsDragging(false);
          await theme.handleDropDataTransfer(e.dataTransfer);
        }}
      >
        {/* Hidden File Inputs */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".ani,.cur,.ico,.inf,.zip,application/zip,application/x-zip-compressed"
          className="hidden"
          onChange={async (e) => {
            await theme.handleBrowserFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          {...({
            webkitdirectory: "",
          } as React.InputHTMLAttributes<HTMLInputElement>)}
          className="hidden"
          onChange={async (e) => {
            await theme.handleBrowserFiles(e.target.files);
            e.target.value = "";
          }}
        />

        <StudioHeader
          hasItems={theme.items.length > 0}
          onAddFiles={() => fileInputRef.current?.click()}
          onClearAll={() => {
            theme.handleClearAll();
            setRightTab("inspect");
            setMobileTab("list");
          }}
          onLoadDemo={async () => {
            await theme.handleLoadDemo();
            setRightTab("inspect");
            setMobileTab("list");
          }}
        />

        {/* Flicker-free Drag Overlay */}
        <AnimatePresence>
          {isDragging && theme.items.length > 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#122033]/25 backdrop-blur-[2px]"
            >
              <div
                className="flex flex-col items-center rounded-3xl border-2 border-dashed bg-[var(--bg-surface)] px-10 py-8 text-center"
                style={{
                  borderColor: "var(--accent)",
                  boxShadow: "var(--shadow-cloud)",
                }}
              >
                <Upload className="mb-3 h-9 w-9 text-[var(--accent-ink)]" />
                <p className="text-base font-bold text-[var(--ink-primary)]">
                  Drop cursor files here
                </p>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  Supports <span className="font-mono">.ani</span>,{" "}
                  <span className="font-mono">.cur</span>,{" "}
                  <span className="font-mono">.zip</span>, and{" "}
                  <span className="font-mono">install.inf</span>
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-6">
          {theme.statusMessage && (
            <div
              role="status"
              aria-live="polite"
              className="mx-auto mb-4 flex max-w-3xl items-center gap-2 rounded-xl border bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs font-medium text-[var(--ink-primary)]"
              style={{
                borderColor: "var(--border-hairline)",
                boxShadow: "var(--shadow-cloud)",
              }}
            >
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#2563eb]" />
              <span className="truncate">{theme.statusMessage}</span>
            </div>
          )}

          {theme.warnings.length > 0 && (
            <div
              role="alert"
              className={cn(
                "mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-950",
                theme.items.length === 0 && "mx-auto max-w-3xl"
              )}
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
              <ul className="min-w-0 flex-1 space-y-1">
                {theme.warnings.map((msg, idx) => (
                  <li key={`${idx}-${msg.slice(0, 24)}`} className="leading-relaxed">
                    {msg}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={theme.dismissWarnings}
                aria-label="Dismiss warnings"
                className="shrink-0 rounded-md p-0.5 text-amber-800 transition-colors hover:bg-amber-200/60"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {theme.items.length === 0 ? (
            <EmptyStateHero
              isDragging={isDragging}
              onSelectFolder={() => folderInputRef.current?.click()}
              onSelectFiles={() => fileInputRef.current?.click()}
              onLoadDemo={async () => {
                await theme.handleLoadDemo();
                setRightTab("inspect");
                setMobileTab("list");
              }}
            />
          ) : (
            <>
              {/* Mobile 3-view switcher (< 1024px) */}
              <div
                role="tablist"
                aria-label="Workspace views"
                onKeyDown={handleMobileTabKeyDown}
                className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 lg:hidden"
              >
                {(
                  [
                    { id: "list", label: `List (${theme.counts.total})` },
                    { id: "inspect", label: "Inspect" },
                    {
                      id: "export",
                      label: "Export",
                      showWarn: hasIssues,
                    },
                  ] as const
                ).map((tab) => {
                  const active = mobileTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      id={`mobile-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-controls={
                        tab.id === "list"
                          ? "mobile-panel-list"
                          : tab.id === "inspect"
                          ? "panel-inspect"
                          : "panel-export"
                      }
                      tabIndex={active ? 0 : -1}
                      onClick={() => {
                        setMobileTab(tab.id);
                        if (tab.id === "inspect" || tab.id === "export") {
                          setRightTab(tab.id);
                        }
                      }}
                      className={cn(
                        "inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-semibold tabular-nums transition-all duration-150 ease-out active:scale-[0.98]",
                        active
                          ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(18,32,51,0.08)]"
                          : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                      )}
                    >
                      <span>{tab.label}</span>
                      {"showWarn" in tab && tab.showWarn && (
                        <AlertTriangle
                          className="h-3 w-3 text-amber-700"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Balanced 2-Column Workspace */}
              <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                {/* Left: Scrollable Cursor List */}
                <div
                  id="mobile-panel-list"
                  className={cn(
                    "lg:col-span-7 lg:block",
                    mobileTab === "list" ? "block" : "hidden"
                  )}
                >
                  <CursorListPane
                    items={theme.filteredItems}
                    selectedId={theme.selectedItem?.id ?? null}
                    filterMode={theme.filterMode}
                    counts={theme.counts}
                    infFileName={theme.infFileName}
                    isLoading={theme.isLoading}
                    decodeProgress={theme.decodeProgress}
                    onFilterChange={theme.setFilterMode}
                    onSelectItem={(id) => {
                      theme.setSelectedId(id);
                      setRightTab("inspect");
                      setMobileTab("inspect");
                    }}
                    onRoleChange={theme.handleRoleChange}
                    onRemoveItem={theme.handleRemoveItem}
                    onSelectFolder={() => folderInputRef.current?.click()}
                  />
                </div>

                {/* Right: Sticky Tabbed Panel (Inspect | Export) */}
                <aside
                  className={cn(
                    "lg:sticky lg:top-[4.5rem] lg:col-span-5 lg:block lg:self-start",
                    mobileTab === "inspect" || mobileTab === "export"
                      ? "block"
                      : "hidden"
                  )}
                >
                  <div
                    className="overflow-hidden rounded-2xl border bg-[var(--bg-surface)]"
                    style={{
                      borderColor: "var(--border-hairline)",
                      boxShadow: "var(--shadow-cloud)",
                    }}
                  >
                    {/* Desktop Right Panel Tablist */}
                    <div
                      role="tablist"
                      aria-label="Inspector and Export"
                      onKeyDown={handleRightTabKeyDown}
                      className="hidden border-b px-4 py-2.5 lg:block"
                      style={{ borderColor: "var(--border-hairline)" }}
                    >
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-subtle)] p-1">
                        <button
                          id="tab-inspect"
                          type="button"
                          role="tab"
                          aria-selected={rightTab === "inspect"}
                          aria-controls="panel-inspect"
                          tabIndex={rightTab === "inspect" ? 0 : -1}
                          onClick={() => setRightTab("inspect")}
                          className={cn(
                            "inline-flex h-8 items-center justify-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-all duration-150 ease-out active:scale-[0.98]",
                            rightTab === "inspect"
                              ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(18,32,51,0.08)]"
                              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          )}
                        >
                          Inspect
                        </button>
                        <button
                          id="tab-export"
                          type="button"
                          role="tab"
                          aria-selected={rightTab === "export"}
                          aria-controls="panel-export"
                          tabIndex={rightTab === "export" ? 0 : -1}
                          onClick={() => setRightTab("export")}
                          className={cn(
                            "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-all duration-150 ease-out active:scale-[0.98]",
                            rightTab === "export"
                              ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(18,32,51,0.08)]"
                              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          )}
                        >
                          <span>Export</span>
                          <span
                            className={cn(
                              "font-mono text-[11px] font-medium tabular-nums",
                              preflight.errorCount > 0
                                ? "text-rose-700"
                                : preflight.warningCount > 0
                                ? "text-amber-800"
                                : rightTab === "export"
                                ? "text-[var(--accent-ink)]"
                                : "text-[var(--ink-secondary)]"
                            )}
                          >
                            {exportBadgeLabel}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Tab Panel Content with fast compositor-only transition */}
                    <AnimatePresence mode="wait" initial={false}>
                      {rightTab === "inspect" ? (
                        <motion.div
                          key="inspect"
                          id="panel-inspect"
                          role="tabpanel"
                          aria-labelledby="tab-inspect"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -2 }}
                          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                          className="cloud-scroll lg:max-h-[calc(100vh-10.5rem)] lg:overflow-y-auto"
                        >
                          <CursorInspector
                            item={theme.selectedItem}
                            linuxFriendly={theme.options.linuxFriendly}
                            scaleAlgorithm={
                              theme.options.scaleAlgorithm ?? "bilinear"
                            }
                            onHotspotChange={theme.handleHotspotChange}
                          />
                        </motion.div>
                      ) : (
                        <motion.div
                          key="export"
                          id="panel-export"
                          role="tabpanel"
                          aria-labelledby="tab-export"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -2 }}
                          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                          className="cloud-scroll lg:max-h-[calc(100vh-10.5rem)] lg:overflow-y-auto"
                        >
                          <ExportPanel
                            items={theme.items}
                            options={theme.options}
                            onOptionsChange={theme.updateOptions}
                            builtSummary={theme.builtSummary}
                            onBuilt={theme.setBuiltSummary}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </aside>
              </div>
            </>
          )}
        </main>

        {/* Quiet 1-line Footer */}
        <footer
          className="border-t px-4 py-3 sm:px-6"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 text-xs text-[var(--ink-secondary)]">
            <span>
              NekoCurX <span aria-hidden="true">·</span> Client-side XCursor Converter
            </span>
            <a
              href="https://github.com/AikoAii/NekoCurX"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--accent-ink)]"
            >
              GitHub
            </a>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
