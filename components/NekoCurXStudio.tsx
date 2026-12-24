"use client";

import { useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Upload } from "lucide-react";
import { useCursorTheme } from "@/hooks/useCursorTheme";
import StudioHeader from "./StudioHeader";
import EmptyStateHero from "./EmptyStateHero";
import CursorListPane from "./CursorListPane";
import CursorInspector from "./CursorInspector";
import ExportPanel from "./ExportPanel";

export default function NekoCurXStudio() {
  const theme = useCursorTheme();
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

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
        await theme.handleDropDataTransfer(e.dataTransfer);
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
        onClearAll={theme.handleClearAll}
        onLoadDemo={theme.handleLoadDemo}
      />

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
        {theme.items.length === 0 ? (
          <EmptyStateHero
            onSelectFolder={() => folderInputRef.current?.click()}
            onSelectFiles={() => fileInputRef.current?.click()}
            onLoadDemo={theme.handleLoadDemo}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <CursorListPane
              items={theme.filteredItems}
              selectedId={theme.selectedItem?.id ?? null}
              filterMode={theme.filterMode}
              counts={theme.counts}
              infFileName={theme.infFileName}
              isLoading={theme.isLoading}
              decodeProgress={theme.decodeProgress}
              onFilterChange={theme.setFilterMode}
              onSelectItem={theme.setSelectedId}
              onRoleChange={theme.handleRoleChange}
              onRemoveItem={theme.handleRemoveItem}
              onSelectFolder={() => folderInputRef.current?.click()}
            />

            <aside className="space-y-4 lg:col-span-5">
              <CursorInspector
                item={theme.selectedItem}
                linuxFriendly={theme.options.linuxFriendly}
                scaleAlgorithm={theme.options.scaleAlgorithm ?? "bilinear"}
                onHotspotChange={theme.handleHotspotChange}
              />
              <ExportPanel
                items={theme.items}
                options={theme.options}
                onOptionsChange={theme.updateOptions}
                builtSummary={theme.builtSummary}
                onBuilt={theme.setBuiltSummary}
              />
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
