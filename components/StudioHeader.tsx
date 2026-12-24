"use client";

import Image from "next/image";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import logoWebp from "@/public/logo.webp";

interface StudioHeaderProps {
  hasItems: boolean;
  onAddFiles: () => void;
  onClearAll: () => void;
  onLoadDemo: () => void;
}

export default function StudioHeader({
  hasItems,
  onAddFiles,
  onClearAll,
  onLoadDemo,
}: StudioHeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="relative h-9 w-[124px] shrink-0">
            <Image
              src={logoWebp}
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
            Windows <span className="font-mono text-[#0b1226]">.ani/.cur</span> →
            Linux XCursor Converter
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasItems && (
            <>
              <button
                type="button"
                onClick={onAddFiles}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1226] transition hover:border-[#1677ff]/40 hover:bg-[#1677ff]/5 hover:text-[#1677ff]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Files
              </button>
              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onLoadDemo}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b1226] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1677ff]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Demo Theme
          </button>
        </div>
      </div>
    </header>
  );
}
