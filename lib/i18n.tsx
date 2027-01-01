"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type AppLocale = "en" | "id";

const STORAGE_KEY = "nekocurx-lang";

const MESSAGES = {
  en: {
    // Header
    "nav.converter": "Converter",
    "nav.features": "Features",
    "nav.install": "Install",
    "nav.faq": "FAQ",
    "header.addFiles": "Add Files",
    "header.add": "Add",
    "header.clear": "Clear",
    "header.demoTheme": "Demo Theme",
    "header.demo": "Demo",
    "header.shortcuts": "Keyboard shortcuts",
    "header.language": "Switch language",

    // Empty State Hero
    "hero.title": "Windows to Linux cursor converter",
    "hero.release": "Release to load files",
    "hero.dropPrompt": "Drop a folder, .zip, or cursor files",
    "hero.selectFolder": "Select Folder",
    "hero.selectFiles": "Select Files",
    "hero.tryDemo": "Try Demo",

    // WorkspaceBar
    "bar.back": "Back",
    "bar.undo": "Undo",
    "bar.redo": "Redo",
    "bar.restoreWorkspace": "Return to your workspace",
    "bar.cursor": "cursor",
    "bar.cursors": "cursors",
    "bar.mapped": "mapped",
    "bar.extras": "extras",
    "bar.skip": "skip",

    // Filter tabs
    "filter.all": "All",
    "filter.mapped": "Mapped",
    "filter.extras": "Extras",
    "filter.duplicates": "Duplicates",
    "filter.suggested": "Suggested",
    "filter.fallback": "Fallback",

    // Effects & Inspector
    "fx.title": "Effects",
    "fx.presets": "Presets",
    "fx.applyAll": "Apply to all",
    "fx.appliedAll": "Applied effects to all cursors",
    "fx.reset": "Reset",
    "fx.hue": "Hue",
    "fx.saturation": "Saturation",
    "fx.brightness": "Brightness",
    "fx.tint": "Tint",
    "fx.invertRgb": "Invert RGB",

    // Shortcuts Modal
    "shortcuts.title": "Keyboard Shortcuts",
    "shortcuts.subtitle": "Fast navigation and playback controls inside the workspace.",
    "shortcuts.close": "Close",
    "shortcuts.undo": "Undo last edit",
    "shortcuts.redo": "Redo edit",
    "shortcuts.playPause": "Play or pause animation",
    "shortcuts.switchCursor": "Previous / next cursor",
    "shortcuts.frameStep": "Previous / next frame (paused)",
    "shortcuts.hotspot": "Toggle hotspot crosshair",
    "shortcuts.raw": "Toggle Compare Raw source",
    "shortcuts.help": "Open or close this modal",
    "shortcuts.groupEdit": "Editing",
    "shortcuts.groupPreview": "Preview & Playback",
    "shortcuts.groupGeneral": "General",
  },
  id: {
    // Header
    "nav.converter": "Konverter",
    "nav.features": "Fitur",
    "nav.install": "Pasang",
    "nav.faq": "FAQ",
    "header.addFiles": "Tambah File",
    "header.add": "Tambah",
    "header.clear": "Hapus",
    "header.demoTheme": "Tema Demo",
    "header.demo": "Demo",
    "header.shortcuts": "Pintasan keyboard",
    "header.language": "Ganti bahasa",

    // Empty State Hero
    "hero.title": "Konverter kursor Windows ke Linux",
    "hero.release": "Lepas untuk memuat file",
    "hero.dropPrompt": "Seret folder, .zip, atau file kursor",
    "hero.selectFolder": "Pilih Folder",
    "hero.selectFiles": "Pilih File",
    "hero.tryDemo": "Coba Demo",

    // WorkspaceBar
    "bar.back": "Kembali",
    "bar.undo": "Undo",
    "bar.redo": "Redo",
    "bar.restoreWorkspace": "Kembali ke workspace",
    "bar.cursor": "kursor",
    "bar.cursors": "kursor",
    "bar.mapped": "terpetakan",
    "bar.extras": "ekstra",
    "bar.skip": "lewati",

    // Filter tabs
    "filter.all": "Semua",
    "filter.mapped": "Terpetakan",
    "filter.extras": "Ekstra",
    "filter.duplicates": "Duplikat",
    "filter.suggested": "Saran",
    "filter.fallback": "Fallback",

    // Effects & Inspector
    "fx.title": "Efek",
    "fx.presets": "Preset",
    "fx.applyAll": "Terapkan ke semua",
    "fx.appliedAll": "Efek diterapkan ke semua kursor",
    "fx.reset": "Reset",
    "fx.hue": "Hue",
    "fx.saturation": "Saturasi",
    "fx.brightness": "Kecerahan",
    "fx.tint": "Tint",
    "fx.invertRgb": "Balik RGB",

    // Shortcuts Modal
    "shortcuts.title": "Pintasan Keyboard",
    "shortcuts.subtitle": "Navigasi cepat dan kontrol pemutaran di dalam workspace.",
    "shortcuts.close": "Tutup",
    "shortcuts.undo": "Urungkan perubahan terakhir",
    "shortcuts.redo": "Ulangi perubahan",
    "shortcuts.playPause": "Putar atau jeda animasi",
    "shortcuts.switchCursor": "Kursor sebelumnya / berikutnya",
    "shortcuts.frameStep": "Frame sebelumnya / berikutnya (jeda)",
    "shortcuts.hotspot": "Tampilkan / sembunyikan hotspot",
    "shortcuts.raw": "Bandingkan sumber asli (Raw)",
    "shortcuts.help": "Buka atau tutup jendela ini",
    "shortcuts.groupEdit": "Pengeditan",
    "shortcuts.groupPreview": "Pratinjau & Pemutaran",
    "shortcuts.groupGeneral": "Umum",
  },
} as const;

export type TranslationKey = keyof typeof MESSAGES.en;

interface I18nContextValue {
  locale: AppLocale;
  setLocale: (next: AppLocale) => void;
  toggleLocale: () => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "id" || saved === "en") {
        setLocaleState(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: AppLocale = prev === "en" ? "id" : "en";
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => MESSAGES[locale][key] ?? MESSAGES.en[key],
    [locale]
  );

  const value = useMemo(
    () => ({ locale, setLocale, toggleLocale, t }),
    [locale, setLocale, toggleLocale, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (ctx) return ctx;
  return {
    locale: "en",
    setLocale: () => {},
    toggleLocale: () => {},
    t: (key: TranslationKey) => MESSAGES.en[key],
  };
}
