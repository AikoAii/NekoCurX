"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  AlertTriangle,
  Film,
  LayoutGrid,
  List,
  Loader2,
  Monitor,
  Palette,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import { useCursorTheme } from "@/hooks/useCursorTheme";
import { normalizeAnimationEdits } from "@/lib/nkx/animation-edits";
import { resolveEffectiveCursorAnimation } from "@/lib/nkx/effective-pipeline";
import { runPreflightCheck } from "@/lib/nkx/preflight";
import {
  renderPreviewSheetPng,
  triggerBlobDownload,
  type PreviewSheetSurface,
} from "@/lib/nkx/preview-sheet";
import { MIN_FRAME_DELAY_MS } from "@/lib/nkx/types";
import {
  buildWebCursorPack,
  type WebCursorSize,
} from "@/lib/nkx/web-cursor-pack";
import {
  STICKY_HEADER_OFFSET_PX,
  getPipScrollBehavior,
  shouldShowCursorPip,
  type PipSurfaceMode,
} from "@/lib/pip-preview";
import { ACCEPT_FILES } from "@/lib/site";
import StudioHeader from "./StudioHeader";
import EmptyStateHero from "./EmptyStateHero";
import ZigzagDivider from "./landing/ZigzagDivider";
import FeaturesSection from "./landing/FeaturesSection";
import InstallGuideSection, {
  type InstallGuideTabId,
} from "./landing/InstallGuideSection";
import FaqSection from "./landing/FaqSection";
import SiteFooter from "./SiteFooter";
import WorkspaceBar from "./WorkspaceBar";
import CursorListPane from "./CursorListPane";
import CursorInspector from "./CursorInspector";
import CursorPipPreview from "./CursorPipPreview";
import DesktopSimulator from "./DesktopSimulator";
import ExportPanel from "./ExportPanel";
import SlotBoard from "./SlotBoard";
import SessionRestoreBanner from "./SessionRestoreBanner";
import ToastNotification, { type ToastItem } from "./ToastNotification";
import ConfirmDialog from "./ConfirmDialog";
import ShortcutsModal from "./ShortcutsModal";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type RightTab = "inspect" | "export";
type MobileTab = "list" | "inspect" | "export";
type LeftView = "list" | "slots";
type PreviewMode = "playground" | "desktop-sim";
type WorkspaceMode = "simple" | "advanced";
type AdvancedCategory =
  | "animation"
  | "appearance"
  | "organization"
  | "preview"
  | "diagnostics";

const ADVANCED_CATEGORIES: ReadonlyArray<{
  id: AdvancedCategory;
  label: string;
  shortLabel: string;
  icon: typeof Film;
}> = [
  { id: "animation", label: "Animation Editing", shortLabel: "Animation", icon: Film },
  { id: "appearance", label: "Appearance & Scaling", shortLabel: "Appearance", icon: Palette },
  { id: "organization", label: "Cursor Organization", shortLabel: "Organize", icon: LayoutGrid },
  { id: "preview", label: "Preview & Simulation", shortLabel: "Preview", icon: Monitor },
  { id: "diagnostics", label: "Diagnostics & Utilities", shortLabel: "Diagnostics", icon: Wrench },
];

interface PendingConfirmAction {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}

function NekoCurXStudioContent() {
  const { t } = useI18n();
  const theme = useCursorTheme();
  const [isDragging, setIsDragging] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>("simple");
  const [advancedCategory, setAdvancedCategory] =
    useState<AdvancedCategory>("animation");
  const [rightTab, setRightTab] = useState<RightTab>("inspect");
  const [mobileTab, setMobileTab] = useState<MobileTab>("list");
  const [leftView, setLeftView] = useState<LeftView>("list");
  const [previewMode, setPreviewMode] = useState<PreviewMode>("playground");
  const [guideTab, setGuideTab] = useState<InstallGuideTabId>("hyprland");
  const [toast, setToast] = useState<ToastItem | null>(null);
  const [confirmState, setConfirmState] = useState<PendingConfirmAction | null>(
    null
  );
  const [isLgViewport, setIsLgViewport] = useState(true);
  const [previewSurface, setPreviewSurface] = useState<PipSurfaceMode>("mist");
  const [compareRaw, setCompareRaw] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [frameIndex, setFrameIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState<number | null>(null);
  const [showHotspot, setShowHotspot] = useState(true);
  const [isCanvasScrolledOut, setIsCanvasScrolledOut] = useState(false);
  const [pipDismissed, setPipDismissed] = useState(false);
  const [pipFrameIndex, setPipFrameIndex] = useState(0);

  const dragDepthRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastIdRef = useRef(0);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const liveFrameRef = useRef(0);
  const pipVisibleRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsLgViewport(mq.matches);
    update();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
    return undefined;
  }, []);

  const showToast = useCallback(
    (message: string, tone: "success" | "info" = "success") => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastIdRef.current += 1;
      setToast({ id: toastIdRef.current, message, tone });
      toastTimerRef.current = setTimeout(() => setToast(null), 2600);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const {
    items: themeItems,
    filteredItems: themeFilteredItems,
    selectedItem: themeSelectedItem,
    setSelectedId: setThemeSelectedId,
  } = theme;

  const {
    handleUndo: runUndo,
    handleRedo: runRedo,
  } = theme;

  // Keyboard shortcuts when workspace is active:
  // Ctrl/Cmd+Z (Undo), Ctrl/Cmd+Shift+Z or Ctrl+Y (Redo), ArrowUp/ArrowDown switch cursors, Space toggles Play/Pause
  useEffect(() => {
    if (themeItems.length === 0 || confirmState) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isEditable =
        tag === "input" ||
        tag === "select" ||
        tag === "textarea" ||
        target?.isContentEditable;

      if (isEditable) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const lowerKey = e.key.toLowerCase();
        if (lowerKey === "z" && !e.shiftKey) {
          e.preventDefault();
          runUndo();
          return;
        }
        if (
          (lowerKey === "z" && e.shiftKey) ||
          (lowerKey === "y" && !e.shiftKey)
        ) {
          e.preventDefault();
          runRedo();
          return;
        }
      }

      if (tag === "button") {
        return;
      }

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (themeFilteredItems.length === 0) return;
        e.preventDefault();
        const currentIdx = themeFilteredItems.findIndex(
          (item) => item.id === (themeSelectedItem?.id ?? null)
        );
        const nextIdx =
          e.key === "ArrowDown"
            ? (currentIdx + 1) % themeFilteredItems.length
            : (currentIdx - 1 + themeFilteredItems.length) %
              themeFilteredItems.length;
        setThemeSelectedId(themeFilteredItems[nextIdx].id);
      } else if (e.key === " ") {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (e.key === "?") {
        e.preventDefault();
        setShowShortcuts((prev) => !prev);
      } else if (e.key === "[" || e.key === "]") {
        e.preventDefault();
        setIsPlaying(false);
        setFrameIndex((prev) =>
          e.key === "]" ? prev + 1 : Math.max(0, prev - 1)
        );
      } else if (e.key.toLowerCase() === "h" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setShowHotspot((prev) => !prev);
      } else if (e.key.toLowerCase() === "r" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setCompareRaw((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    confirmState,
    runRedo,
    runUndo,
    themeItems.length,
    themeFilteredItems,
    themeSelectedItem?.id,
    setThemeSelectedId,
  ]);

  const exportOptions = useMemo(
    () => ({
      ...theme.options,
      primaryByRole: theme.primaryByRole,
    }),
    [theme.options, theme.primaryByRole]
  );

  const preflight = useMemo(
    () => runPreflightCheck(theme.items, exportOptions),
    [theme.items, exportOptions]
  );

  const duplicateRolesSet = useMemo(
    () => new Set(preflight.duplicateRoles),
    [preflight.duplicateRoles]
  );

  const selectedEffective = useMemo(() => {
    if (!theme.selectedItem?.animation) return null;
    return resolveEffectiveCursorAnimation(theme.selectedItem, {
      themeName: "",
      comment: "",
      author: "",
      linuxFriendly: theme.options.linuxFriendly,
      scaleAlgorithm: theme.options.scaleAlgorithm ?? "bilinear",
      targetSizes: theme.options.targetSizes,
      fitMode: theme.options.fitMode ?? "pad",
      allowUpscaling: Boolean(theme.options.allowUpscaling),
      upscaleAlgorithm: theme.options.upscaleAlgorithm,
      downscaleAlgorithm: theme.options.downscaleAlgorithm,
      mirrorLeftHanded: Boolean(theme.options.mirrorLeftHanded),
    });
  }, [
    theme.selectedItem,
    theme.options.linuxFriendly,
    theme.options.scaleAlgorithm,
    theme.options.targetSizes,
    theme.options.fitMode,
    theme.options.allowUpscaling,
    theme.options.upscaleAlgorithm,
    theme.options.downscaleAlgorithm,
    theme.options.mirrorLeftHanded,
  ]);

  const selectedNormalized = selectedEffective?.animation ?? null;

  useEffect(() => {
    if (!selectedNormalized || selectedNormalized.sizes.length === 0) {
      setSelectedSize(null);
      setFrameIndex(0);
      setPipFrameIndex(0);
      liveFrameRef.current = 0;
      setIsPlaying(true);
      return;
    }
    const preferred =
      selectedNormalized.sizes.find((s) => s.nominalSize === 64) ??
      selectedNormalized.sizes[selectedNormalized.sizes.length - 1];
    setSelectedSize(preferred.nominalSize);
    setFrameIndex(0);
    setPipFrameIndex(0);
    liveFrameRef.current = 0;
    setIsPlaying(preferred.frames.length > 1);
  }, [theme.selectedItem?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedNormalized || selectedNormalized.sizes.length === 0) return;
    if (
      selectedSize !== null &&
      selectedNormalized.sizes.some((s) => s.nominalSize === selectedSize)
    ) {
      return;
    }
    const preferred =
      selectedNormalized.sizes.find((s) => s.nominalSize === 64) ??
      selectedNormalized.sizes[selectedNormalized.sizes.length - 1];
    setSelectedSize(preferred.nominalSize);
  }, [selectedNormalized, selectedSize]);

  const activeInspectSizeObj = useMemo(() => {
    if (!selectedNormalized || selectedNormalized.sizes.length === 0) return null;
    return (
      selectedNormalized.sizes.find((s) => s.nominalSize === selectedSize) ??
      selectedNormalized.sizes[selectedNormalized.sizes.length - 1]
    );
  }, [selectedNormalized, selectedSize]);

  const inspectFrames = useMemo(
    () => activeInspectSizeObj?.frames ?? [],
    [activeInspectSizeObj]
  );
  const safeInspectFrameIdx =
    inspectFrames.length > 0 ? frameIndex % inspectFrames.length : 0;
  const activeInspectFrame = inspectFrames[safeInspectFrameIdx] ?? null;
  const activeInspectSizeMeta = activeInspectSizeObj
    ? selectedEffective?.sizeMetaByNominal[activeInspectSizeObj.nominalSize]
    : undefined;
  const activeRawFrameIdx =
    activeInspectSizeMeta?.rawFrameIndices[safeInspectFrameIdx] ?? 0;
  const rawSourceSize =
    theme.selectedItem?.animation?.sizes.find(
      (s) => s.nominalSize === activeInspectSizeMeta?.rawNominalSize
    ) ?? theme.selectedItem?.animation?.sizes[0];
  const rawFrames = useMemo(
    () => rawSourceSize?.frames ?? inspectFrames,
    [rawSourceSize, inspectFrames]
  );
  const safeRawFrameIdx =
    rawFrames.length > 0
      ? Math.max(0, Math.min(activeRawFrameIdx, rawFrames.length - 1))
      : 0;
  const pipFrames = compareRaw ? rawFrames : inspectFrames;

  const isExportTabActive =
    workspaceMode === "simple"
      ? isLgViewport
        ? rightTab === "export"
        : mobileTab === "export"
      : advancedCategory === "diagnostics";
  const isMainCanvasVisible =
    theme.items.length > 0 &&
    ((workspaceMode === "simple" &&
      previewMode === "playground" &&
      (isLgViewport ? rightTab === "inspect" : mobileTab === "inspect")) ||
      (workspaceMode === "advanced" &&
        (advancedCategory === "animation" ||
          advancedCategory === "appearance" ||
          (advancedCategory === "organization" && leftView === "list"))));
  const isInspectPipEligible = isMainCanvasVisible && !isExportTabActive;
  const isSlotBoardPipEligible =
    theme.items.length > 0 &&
    workspaceMode === "advanced" &&
    advancedCategory === "organization" &&
    leftView === "slots";
  const hasValidSelectedCursor = Boolean(
    theme.selectedItem &&
      selectedNormalized &&
      activeInspectSizeObj &&
      activeInspectFrame &&
      pipFrames.length > 0
  );

  const pipVisible =
    hasValidSelectedCursor &&
    shouldShowCursorPip({
      isInspectActive: isInspectPipEligible,
      isSlotBoardActive: isSlotBoardPipEligible,
      isExportActive: isExportTabActive,
      isIntersecting: !isCanvasScrolledOut,
      boundingTop: isCanvasScrolledOut ? 0 : STICKY_HEADER_OFFSET_PX + 100,
      boundingWidth: 1,
      boundingHeight: 1,
      headerHeight: STICKY_HEADER_OFFSET_PX,
      dismissed: pipDismissed,
    });

  useEffect(() => {
    pipVisibleRef.current = pipVisible;
    if (pipVisible) {
      setPipFrameIndex(
        isPlaying
          ? liveFrameRef.current
          : compareRaw
          ? safeRawFrameIdx
          : safeInspectFrameIdx
      );
    }
  }, [pipVisible, isPlaying, compareRaw, safeRawFrameIdx, safeInspectFrameIdx]);

  // Single fallback ticker ONLY when the main Inspect CursorCanvas is hidden (e.g. mobile Slot Board)
  useEffect(() => {
    if (isMainCanvasVisible || !pipVisible || !isPlaying || pipFrames.length <= 1) {
      return;
    }
    const prefersReduced =
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    if (prefersReduced) return;

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let current = liveFrameRef.current % pipFrames.length;

    const tick = () => {
      if (cancelled) return;
      liveFrameRef.current = current;
      setPipFrameIndex(current);
      const delay = Math.max(
        MIN_FRAME_DELAY_MS,
        pipFrames[current]?.delayMs || 100
      );
      current = (current + 1) % pipFrames.length;
      timerId = setTimeout(tick, delay);
    };

    tick();
    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [isMainCanvasVisible, pipVisible, isPlaying, pipFrames]);

  const handleCanvasFrameTick = useCallback((idx: number) => {
    liveFrameRef.current = idx;
    if (pipVisibleRef.current) {
      setPipFrameIndex(idx);
    }
  }, []);

  const handleResetPipDismiss = useCallback(() => {
    setPipDismissed(false);
  }, []);

  const scrollToPreviewStageNow = useCallback(() => {
    const stage = previewStageRef.current;
    if (!stage) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    const behavior = getPipScrollBehavior(reducedMotion);
    const headerHeight =
      document.querySelector("header")?.getBoundingClientRect().height ??
      STICKY_HEADER_OFFSET_PX;

    const scrollParent = stage.closest<HTMLElement>(".nb-scroll");
    if (scrollParent && scrollParent.scrollHeight > scrollParent.clientHeight + 2) {
      if (scrollParent.scrollTop > 0) {
        scrollParent.scrollTo({ top: 0, behavior });
      }
      const parentRect = scrollParent.getBoundingClientRect();
      if (parentRect.top < headerHeight + 12) {
        const targetTop = Math.max(
          0,
          window.scrollY + parentRect.top - (headerHeight + 16)
        );
        window.scrollTo({ top: targetTop, behavior });
      }
      return;
    }

    const rect = stage.getBoundingClientRect();
    if (rect.top < headerHeight + 12) {
      const targetTop = Math.max(
        0,
        window.scrollY + rect.top - (headerHeight + 16)
      );
      window.scrollTo({ top: targetTop, behavior });
    } else {
      stage.scrollIntoView({ behavior, block: "nearest" });
    }
  }, []);

  const handleJumpToPreviewFromPip = useCallback(() => {
    const needsViewSwitch =
      leftView !== "list" ||
      rightTab !== "inspect" ||
      (!isLgViewport && mobileTab !== "inspect");

    if (needsViewSwitch) {
      setLeftView("list");
      setRightTab("inspect");
      setMobileTab("inspect");
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          scrollToPreviewStageNow();
        });
      });
      return;
    }

    scrollToPreviewStageNow();
  }, [isLgViewport, leftView, mobileTab, rightTab, scrollToPreviewStageNow]);

  const openAdvancedTools = useCallback((category?: AdvancedCategory) => {
    setWorkspaceMode("advanced");
    if (category) {
      setAdvancedCategory(category);
      setPreviewMode(category === "preview" ? "desktop-sim" : "playground");
    } else {
      setPreviewMode((prev) =>
        prev === "desktop-sim" ? "desktop-sim" : "playground"
      );
    }
  }, []);

  const returnToSimpleWorkspace = useCallback(() => {
    setWorkspaceMode("simple");
    setPreviewMode("playground");
    setLeftView("list");
  }, []);

  const performClearAll = useCallback(
    (scrollTargetId?: string) => {
      theme.handleClearAll();
      setWorkspaceMode("simple");
      setAdvancedCategory("animation");
      setRightTab("inspect");
      setMobileTab("list");
      setLeftView("list");
      setPreviewMode("playground");
      setCompareRaw(false);
      setPipDismissed(false);
      setIsCanvasScrolledOut(false);
      if (scrollTargetId) {
        setTimeout(() => {
          document
            .getElementById(scrollTargetId)
            ?.scrollIntoView({ behavior: "smooth" });
        }, 80);
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [theme]
  );

  const requestLeaveWorkspace = useCallback(
    (options?: { scrollTargetId?: string; actionLabel?: string }) => {
      const actionLabel = options?.actionLabel ?? "Clear workspace";
      const scrollTargetId = options?.scrollTargetId;

      if (!theme.isDirty) {
        performClearAll(scrollTargetId);
        return;
      }

      const description =
        theme.inputSource === "Demo" && theme.hasSavedWorkspace
          ? theme.isActiveDirty
            ? "You have unsaved edits in the Demo Theme and an unexported workspace saved in memory. Leaving will discard both."
            : "Your saved workspace has unexported changes. Leaving the Demo Theme now will discard your saved workspace too — use \"Return to your workspace\" first if you want to keep it."
          : theme.inputSource === "Demo"
          ? "You have unsaved edits in the Demo Theme. Leaving now will discard those changes."
          : "You have loaded cursors or edits that have not been exported yet. Leaving now will discard your current workspace.";

      setConfirmState({
        title: "Discard unexported workspace?",
        description,
        confirmLabel: actionLabel,
        onConfirm: () => {
          setConfirmState(null);
          performClearAll(scrollTargetId);
        },
      });
    },
    [performClearAll, theme.hasSavedWorkspace, theme.inputSource, theme.isActiveDirty, theme.isDirty]
  );

  const handleLoadDemo = useCallback(async () => {
    const hadUserWorkspace =
      theme.items.length > 0 && theme.inputSource !== "Demo";
    const ok = await theme.handleLoadDemo();
    if (!ok) {
      if (theme.warnings.length === 0) {
        showToast("Could not load demo theme", "info");
      }
      return;
    }
    setWorkspaceMode("simple");
    setRightTab("inspect");
    setMobileTab("list");
    setLeftView("list");
    setPreviewMode("playground");
    window.scrollTo({ top: 0, behavior: "smooth" });
    showToast(
      hadUserWorkspace
        ? "Demo loaded — your workspace is saved"
        : "Shima Rin demo loaded (15 cursors)"
    );
  }, [theme, showToast]);

  const handleRestoreWorkspace = useCallback(() => {
    theme.handleRestoreWorkspace();
    setWorkspaceMode("simple");
    setRightTab("inspect");
    setMobileTab("list");
    setLeftView("list");
    setPreviewMode("playground");
    window.scrollTo({ top: 0, behavior: "smooth" });
    showToast("Returned to your workspace", "info");
  }, [theme, showToast]);

  const handleCancelImport = useCallback(() => {
    theme.handleCancelImport();
    showToast("Import cancelled", "info");
  }, [theme, showToast]);

  const handleExportPreviewSheet = useCallback(
    async (surface: PreviewSheetSurface) => {
      try {
        const res = await renderPreviewSheetPng(
          theme.items,
          exportOptions,
          surface
        );
        triggerBlobDownload(res.blob, res.fileName);
        showToast(`Downloaded ${res.fileName}`, "success");
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : "Could not render preview sheet PNG",
          "info"
        );
      }
    },
    [exportOptions, showToast, theme.items]
  );

  const handleExportWebCursorPack = useCallback(
    async (sizePx: WebCursorSize) => {
      try {
        const res = await buildWebCursorPack(
          theme.items,
          exportOptions,
          sizePx
        );
        triggerBlobDownload(res.zipBlob, res.fileName);
        showToast(`Exported ${res.fileName} (${sizePx}px)`, "success");
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Could not build web cursor pack",
          "info"
        );
      }
    },
    [exportOptions, showToast, theme.items]
  );

  const handleRestorePersisted = useCallback(async () => {
    const ok = await theme.handleRestorePersistedSession();
    if (ok) {
      setWorkspaceMode("simple");
      setRightTab("inspect");
      setMobileTab("list");
      setLeftView("list");
      setPreviewMode("playground");
      showToast("Saved session restored (Undo reset)", "info");
    } else {
      showToast("Could not restore saved session", "info");
    }
  }, [showToast, theme]);

  const handleDiscardPersisted = useCallback(async () => {
    await theme.handleDiscardPersistedSession();
    showToast("Saved session discarded", "info");
  }, [showToast, theme]);

  const handleClearAll = useCallback(() => {
    requestLeaveWorkspace({ actionLabel: "Clear workspace" });
  }, [requestLeaveWorkspace]);

  const handleScrollToSection = useCallback(
    (sectionId: string) => {
      if (theme.items.length > 0) {
        requestLeaveWorkspace({
          scrollTargetId: sectionId,
          actionLabel: "Leave workspace",
        });
      } else {
        document
          .getElementById(sectionId)
          ?.scrollIntoView({ behavior: "smooth" });
      }
    },
    [requestLeaveWorkspace, theme.items.length]
  );

  const handleSelectGuideTab = useCallback(
    (tab: InstallGuideTabId) => {
      setGuideTab(tab);
      handleScrollToSection("install");
    },
    [handleScrollToSection]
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

  const handleAdvancedTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = ADVANCED_CATEGORIES.findIndex((c) => c.id === advancedCategory);
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = ADVANCED_CATEGORIES[(idx + 1) % ADVANCED_CATEGORIES.length].id;
      openAdvancedTools(next);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const next =
        ADVANCED_CATEGORIES[
          (idx - 1 + ADVANCED_CATEGORIES.length) % ADVANCED_CATEGORIES.length
        ].id;
      openAdvancedTools(next);
    }
  };

  const isPartialExport = preflight.failedCount > 0 && preflight.validCount > 0;
  const hasIssues = preflight.warningCount > 0 || preflight.errorCount > 0;
  const exportBadgeLabel =
    preflight.errorCount > 0
      ? preflight.validCount === 0
        ? "0 valid"
        : `${preflight.errorCount} err`
      : isPartialExport
      ? "partial"
      : preflight.warningCount > 0
      ? `${preflight.warningCount} warn`
      : `${preflight.mappedCount} ready`;

  const exportBadgeTitle =
    preflight.errorCount > 0
      ? "No valid cursors ready for export"
      : isPartialExport
      ? `${preflight.failedCount} file(s) failed to decode and will be skipped; ${preflight.validCount} valid cursor(s) can be exported.`
      : undefined;

  const renderCursorListPane = () => (
    <CursorListPane
      items={theme.filteredItems}
      allItems={theme.items}
      selectedId={theme.selectedItem?.id ?? null}
      filterMode={theme.filterMode}
      counts={theme.counts}
      duplicateRoles={duplicateRolesSet}
      primaryByRole={theme.primaryByRole}
      infFileName={theme.infFileName}
      isLoading={theme.isLoading}
      statusMessage={theme.statusMessage}
      decodeProgress={theme.decodeProgress}
      scaleAlgorithm={theme.options.scaleAlgorithm ?? "bilinear"}
      mirrorLeftHanded={Boolean(theme.options.mirrorLeftHanded)}
      onFilterChange={theme.setFilterMode}
      onFocusItem={theme.setSelectedId}
      onSelectItem={(id) => {
        theme.setSelectedId(id);
        setRightTab("inspect");
        setMobileTab("inspect");
      }}
      onRoleChange={theme.handleRoleChange}
      onSetPrimary={theme.handleSetPrimary}
      onRemoveItem={theme.handleRemoveItem}
      onBatchNudgeHotspots={(ids, dx, dy) => {
        const count = theme.handleBatchNudgeHotspots(ids, dx, dy);
        if (count > 0) {
          showToast(
            `Nudged hotspot on ${count} cursor${count === 1 ? "" : "s"}`,
            "info"
          );
        }
      }}
      onBatchRemoveUnmapped={(ids, count) => {
        setConfirmState({
          title: `Remove ${count} unmapped cursor${count === 1 ? "" : "s"}?`,
          description:
            "Selected unmapped cursors will be removed from the workspace. You can restore them with 1× Undo.",
          confirmLabel: "Remove unmapped",
          onConfirm: () => {
            setConfirmState(null);
            const removed = theme.handleBatchRemoveUnmapped(ids);
            if (removed > 0) {
              showToast(
                `Removed ${removed} unmapped cursor${removed === 1 ? "" : "s"}`,
                "info"
              );
            }
          },
        });
      }}
      onBatchResetRoles={(ids, count) => {
        setConfirmState({
          title: `Reset roles for ${count} cursor${count === 1 ? "" : "s"}?`,
          description:
            "Selected cursors will revert to their auto-detected roles (or unmapped if none matched). You can restore previous assignments with 1× Undo.",
          confirmLabel: "Reset roles",
          onConfirm: () => {
            setConfirmState(null);
            const changed = theme.handleBatchResetRoles(ids);
            if (changed > 0) {
              showToast(
                `Reset ${changed} role${changed === 1 ? "" : "s"}`,
                "info"
              );
            }
          },
        });
      }}
      onBatchApplyScalingEffect={(ids, patch) => {
        const changed = theme.handleBatchApplyScalingEffect(ids, patch);
        if (changed > 0) {
          showToast(
            `Updated ${changed} cursor${changed === 1 ? "" : "s"}`,
            "success"
          );
        }
      }}
      onSelectFolder={() => folderInputRef.current?.click()}
      onCancelImport={handleCancelImport}
    />
  );

  const renderInspector = (
    viewMode: "simple" | "advanced",
    advancedSection:
      | "all"
      | "animation"
      | "appearance"
      | "hotspot"
      | "preview"
      | "diagnostics" = "all"
  ) => (
    <CursorInspector
      item={theme.selectedItem}
      linuxFriendly={theme.options.linuxFriendly}
      scaleAlgorithm={theme.options.scaleAlgorithm ?? "bilinear"}
      targetSizes={theme.options.targetSizes}
      fitMode={theme.options.fitMode}
      allowUpscaling={theme.options.allowUpscaling}
      upscaleAlgorithm={theme.options.upscaleAlgorithm}
      downscaleAlgorithm={theme.options.downscaleAlgorithm}
      mirrorLeftHanded={theme.options.mirrorLeftHanded}
      previewSurface={previewSurface}
      onPreviewSurfaceChange={setPreviewSurface}
      compareRaw={compareRaw}
      onCompareRawChange={setCompareRaw}
      isPlaying={isPlaying}
      onIsPlayingChange={setIsPlaying}
      frameIndex={frameIndex}
      onFrameIndexChange={setFrameIndex}
      selectedSize={selectedSize}
      onSelectedSizeChange={setSelectedSize}
      showHotspot={showHotspot}
      onShowHotspotChange={setShowHotspot}
      isMainCanvasPlaying={isPlaying && isMainCanvasVisible}
      isInspectActive={isInspectPipEligible}
      panelVisibleHint={`${workspaceMode}:${advancedCategory}:${mobileTab}:${leftView}:${isLgViewport}`}
      previewStageRef={previewStageRef}
      onCanvasScrolledOutChange={setIsCanvasScrolledOut}
      onCanvasVisibleResetDismiss={handleResetPipDismiss}
      onFrameTick={handleCanvasFrameTick}
      onHotspotChange={theme.handleHotspotChange}
      onAnimationEditChange={theme.handleAnimationEditChange}
      onScalingOverrideChange={theme.handleScalingOverrideChange}
      onPixelEffectsChange={theme.handlePixelEffectsChange}
      onApplyPixelEffectsToAll={(nextEffects) => {
        const count = theme.handleApplyPixelEffectsToAll(nextEffects);
        if (count > 0) {
          showToast(`${t("fx.appliedAll")} (${count})`, "success");
        }
      }}
      onNotify={showToast}
      onOpenDesktopSim={() => openAdvancedTools("preview")}
      viewMode={viewMode}
      advancedSection={advancedSection}
      onOpenAdvanced={openAdvancedTools}
    />
  );

  const renderExportPanel = (
    mode: "simple" | "advanced" | "appearance" | "diagnostics"
  ) => (
    <ExportPanel
      items={theme.items}
      options={exportOptions}
      onOptionsChange={theme.updateOptions}
      builtSummary={theme.builtSummary}
      onBuilt={theme.setBuiltSummary}
      onExportSettings={theme.handleExportSettings}
      onImportSettings={theme.handleImportSettings}
      onAutoFillMissingRoles={(strategy) => {
        const res = theme.handleAutoFillMissingRoles(strategy);
        if (res.addedItems.length === 0) {
          showToast(
            res.skippedCount > 0
              ? "No matching theme cursors to borrow"
              : "All standard roles are already mapped",
            "info"
          );
        } else {
          const parts: string[] = [];
          if (res.borrowedCount > 0) parts.push(`${res.borrowedCount} borrowed`);
          if (res.geometricCount > 0)
            parts.push(`${res.geometricCount} procedural`);
          showToast(
            `Added ${res.addedItems.length} fallback role${
              res.addedItems.length === 1 ? "" : "s"
            } (${parts.join(", ")})`,
            "success"
          );
        }
      }}
      onClearFallbackRoles={() => {
        const removed = theme.handleClearFallbackRoles();
        if (removed > 0) {
          showToast(
            `Cleared ${removed} fallback role${removed === 1 ? "" : "s"}`,
            "info"
          );
        }
      }}
      onPreferAniDuplicates={() => {
        const changed = theme.handlePreferAniDuplicates();
        if (changed > 0) {
          showToast(
            `Set animated .ani primary for ${changed} role${
              changed === 1 ? "" : "s"
            }`,
            "success"
          );
        } else {
          showToast("Animated .ani cursors are already primary", "info");
        }
      }}
      onRemoveStaticDuplicates={() => {
        const dupCount = preflight.aniDuplicateRoles.reduce(
          (sum, entry) => sum + entry.staticDuplicateIds.length,
          0
        );
        if (dupCount === 0) return;
        setConfirmState({
          title: `Remove ${dupCount} duplicate static cursor${
            dupCount === 1 ? "" : "s"
          }?`,
          description:
            "Static .cur/.ico duplicates in roles that already have an animated .ani cursor will be removed. Animated .ani cursors will remain primary and you can restore removed files with 1× Undo.",
          confirmLabel: "Remove duplicate .cur",
          onConfirm: () => {
            setConfirmState(null);
            const removed = theme.handleRemoveStaticDuplicates();
            if (removed > 0) {
              showToast(
                `Removed ${removed} duplicate static cursor${
                  removed === 1 ? "" : "s"
                }`,
                "info"
              );
            }
          },
        });
      }}
      onExportPreviewSheet={handleExportPreviewSheet}
      onExportWebCursorPack={handleExportWebCursorPack}
      rememberSession={theme.rememberSession}
      sessionByteSize={theme.sessionByteSize}
      sessionWarning={theme.sessionWarning}
      hasSavedSession={theme.hasPersistedSession}
      onToggleRememberSession={(enabled) => {
        theme.handleToggleRememberSession(enabled);
        showToast(
          enabled
            ? "Local session recovery enabled"
            : "Session recovery off — local copy cleared",
          "info"
        );
      }}
      onClearSavedSession={() => {
        void theme.handleClearSavedSession().then(() => {
          showToast("Saved session cleared", "info");
        });
      }}
      onNotify={showToast}
      mode={mode}
      onOpenAdvanced={openAdvancedTools}
    />
  );

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={cn(
          "flex min-h-screen flex-col",
          theme.items.length > 0 ? "bg-[var(--bg-workspace)]" : "bg-[var(--bg-hero)]"
        )}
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
          const outcome = await theme.handleDropDataTransfer(e.dataTransfer);
          if (outcome.cancelled) return;
          if (outcome.loadedCount > 0) {
            setWorkspaceMode("simple");
            setPreviewMode("playground");
            showToast(
              `Processed ${outcome.loadedCount} cursor file${
                outcome.loadedCount === 1 ? "" : "s"
              }`
            );
          } else if (outcome.skippedCount > 0) {
            showToast("No supported cursor files found", "info");
          }
        }}
      >
        {/* Hidden File Inputs */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPT_FILES}
          className="hidden"
          onChange={async (e) => {
            const outcome = await theme.handleBrowserFiles(e.target.files);
            e.target.value = "";
            if (outcome.cancelled) return;
            if (outcome.loadedCount > 0) {
              setWorkspaceMode("simple");
              setPreviewMode("playground");
              showToast(
                `Loaded ${outcome.loadedCount} cursor file${
                  outcome.loadedCount === 1 ? "" : "s"
                }`
              );
            } else if (outcome.skippedCount > 0) {
              showToast("No supported cursor files found", "info");
            }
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
            const outcome = await theme.handleBrowserFiles(e.target.files);
            e.target.value = "";
            if (outcome.cancelled) return;
            if (outcome.loadedCount > 0) {
              setWorkspaceMode("simple");
              setPreviewMode("playground");
              showToast(
                `Imported ${outcome.loadedCount} cursor file${
                  outcome.loadedCount === 1 ? "" : "s"
                }`
              );
            } else if (outcome.skippedCount > 0) {
              showToast("No supported cursor files found", "info");
            }
          }}
        />

        <StudioHeader
          hasItems={theme.items.length > 0}
          onAddFiles={() => fileInputRef.current?.click()}
          onClearAll={handleClearAll}
          onLoadDemo={handleLoadDemo}
          onOpenShortcuts={() => setShowShortcuts(true)}
        />

        {/* Drag Overlay (flat solid tint, no blur) */}
        <AnimatePresence>
          {isDragging && theme.items.length > 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#111318]/65"
            >
              <div className="neo-panel flex flex-col items-center border-dashed !border-[var(--accent)] px-10 py-8 text-center">
                <Upload className="mb-3 h-8 w-8 text-[var(--accent-link)]" />
                <p className="text-base font-bold text-[var(--ink-primary)]">
                  Drop cursor files or .zip here
                </p>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  Supports <span className="font-mono">.ani</span>,{" "}
                  <span className="font-mono">.cur</span>,{" "}
                  <span className="font-mono">.ico</span>,{" "}
                  <span className="font-mono">.zip</span>, and{" "}
                  <span className="font-mono">install.inf</span>
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Content */}
        <main id="main-content" className="flex-1">
          {/* Status / Archive Warnings Banner */}
          {(theme.statusMessage || theme.isLoading || theme.warnings.length > 0) && (
            <div className="page-container pt-4">
              {(theme.statusMessage || theme.isLoading) && (
                <div
                  role="status"
                  aria-live="polite"
                  className={cn(
                    "neo-card mb-3 flex items-center justify-between gap-2 px-3.5 py-2.5 text-[13px] font-semibold text-[var(--ink-primary)]",
                    theme.items.length > 0 && "lg:hidden"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent-link)]" />
                    <span className="truncate">
                      {theme.statusMessage ?? "Processing files…"}
                    </span>
                  </div>
                  {theme.isLoading && (
                    <button
                      type="button"
                      onClick={handleCancelImport}
                      className="neo-btn-sm inline-flex h-7 shrink-0 items-center bg-[var(--bg-btn-secondary)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[#ffe4e6] hover:text-[#be123c] dark:hover:bg-[#3f1d24] dark:hover:text-[#fda4af]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              )}

              {theme.warnings.length > 0 && (
                <div
                  role="alert"
                  className="neo-card mb-3 flex items-start gap-2.5 bg-[var(--accent-warn)] px-3.5 py-2.5 text-[13px] text-[var(--accent-warn-ink)]"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <ul className="min-w-0 flex-1 space-y-1">
                    {theme.warnings.map((msg, idx) => (
                      <li
                        key={`${idx}-${msg.slice(0, 24)}`}
                        className="leading-relaxed font-medium"
                      >
                        {msg}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={theme.dismissWarnings}
                    aria-label="Dismiss warnings"
                    className="shrink-0 rounded p-0.5 hover:bg-black/10"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {theme.items.length === 0 ? (
            <>
              {theme.savedSessionMeta && (
                <SessionRestoreBanner
                  meta={theme.savedSessionMeta}
                  isRestoring={theme.isRestoringSession}
                  onRestore={handleRestorePersisted}
                  onDiscard={handleDiscardPersisted}
                />
              )}
              <EmptyStateHero
                isDragging={isDragging}
                onSelectFolder={() => folderInputRef.current?.click()}
                onSelectFiles={() => fileInputRef.current?.click()}
                onLoadDemo={handleLoadDemo}
              />
              <ZigzagDivider />
              <FeaturesSection />
              <InstallGuideSection
                activeTab={guideTab}
                onTabChange={setGuideTab}
                onCopySuccess={(msg) => showToast(msg, "success")}
              />
              <FaqSection />
            </>
          ) : (
            <div className="page-container py-5 sm:py-6">
              <WorkspaceBar
                themeName={theme.options.themeName}
                inputSource={theme.inputSource}
                counts={theme.counts}
                canUndo={theme.canUndo}
                canRedo={theme.canRedo}
                onUndo={theme.handleUndo}
                onRedo={theme.handleRedo}
                hasSavedWorkspace={theme.hasSavedWorkspace}
                onRestoreWorkspace={handleRestoreWorkspace}
                workspaceMode={workspaceMode}
                onToggleWorkspaceMode={() =>
                  workspaceMode === "simple"
                    ? openAdvancedTools()
                    : returnToSimpleWorkspace()
                }
                onBackHome={handleClearAll}
              />

              {workspaceMode === "simple" ? (
                <>
                  {/* Mobile 3-view switcher (< 1024px) */}
                  <div
                    role="tablist"
                    aria-label="Workspace views"
                    onKeyDown={handleMobileTabKeyDown}
                    className="neo-card mb-4 grid grid-cols-3 gap-1.5 bg-[var(--bg-subtle)] p-1.5 lg:hidden"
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
                            "inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-2 text-[13px] font-semibold tabular-nums transition-colors",
                            active
                              ? "neo-btn-sm bg-[var(--accent-note)] text-[#111318] hover:bg-[var(--accent-note-hover)]"
                              : "border-2 border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          )}
                        >
                          <span>{tab.label}</span>
                          {"showWarn" in tab && tab.showWarn && (
                            <AlertTriangle
                              className="h-3.5 w-3.5 text-[var(--accent-warn-ink)]"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Balanced 2-Column Simple Workspace */}
                  <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                    <div
                      id="mobile-panel-list"
                      className={cn(
                        "lg:col-span-7 lg:block",
                        mobileTab === "list" ? "block" : "hidden"
                      )}
                    >
                      {renderCursorListPane()}
                    </div>

                    <aside
                      className={cn(
                        "lg:sticky lg:top-[5rem] lg:col-span-5 lg:block lg:self-start",
                        mobileTab === "inspect" || mobileTab === "export"
                          ? "block"
                          : "hidden"
                      )}
                    >
                      <div className="neo-panel overflow-hidden">
                        {/* Desktop Right Panel Tablist */}
                        <div
                          role="tablist"
                          aria-label="Inspector and Export"
                          onKeyDown={handleRightTabKeyDown}
                          className="hidden border-b-2 bg-[var(--bg-subtle)] p-2.5 lg:block"
                          style={{ borderColor: "var(--border-color)" }}
                        >
                          <div className="grid grid-cols-2 gap-2.5 pb-1 pr-1">
                            <button
                              id="tab-inspect"
                              type="button"
                              role="tab"
                              aria-selected={rightTab === "inspect"}
                              aria-controls="panel-inspect"
                              tabIndex={rightTab === "inspect" ? 0 : -1}
                              onClick={() => setRightTab("inspect")}
                              className={cn(
                                "inline-flex h-9 items-center justify-center whitespace-nowrap rounded-[7px] px-3 text-[13px] font-semibold transition-colors",
                                rightTab === "inspect"
                                  ? "neo-btn-sm bg-[var(--bg-btn-secondary)] text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
                                  : "border-2 border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/70 hover:text-[var(--ink-primary)]"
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
                                "inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-3 text-[13px] font-semibold transition-colors",
                                rightTab === "export"
                                  ? "neo-btn-sm bg-[var(--bg-btn-secondary)] text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
                                  : "border-2 border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/70 hover:text-[var(--ink-primary)]"
                              )}
                            >
                              <span>Export</span>
                              <span
                                title={exportBadgeTitle}
                                className={cn(
                                  "font-mono text-[11px] font-semibold tabular-nums",
                                  preflight.errorCount > 0
                                    ? "text-[var(--accent-danger)]"
                                    : preflight.warningCount > 0
                                    ? "text-[var(--accent-warn-ink)]"
                                    : "text-[var(--accent-link)]"
                                )}
                              >
                                {exportBadgeLabel}
                              </span>
                            </button>
                          </div>
                        </div>

                        <AnimatePresence mode="wait" initial={false}>
                          {rightTab === "inspect" ? (
                            <motion.div
                              key="inspect-simple"
                              id="panel-inspect"
                              role="tabpanel"
                              aria-labelledby="tab-inspect"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.12 }}
                              className="nb-scroll overscroll-contain lg:max-h-[calc(100vh-12rem)] lg:overflow-y-auto"
                            >
                              {renderInspector("simple", "all")}
                            </motion.div>
                          ) : (
                            <motion.div
                              key="export-simple"
                              id="panel-export"
                              role="tabpanel"
                              aria-labelledby="tab-export"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.12 }}
                              className="nb-scroll overscroll-contain lg:max-h-[calc(100vh-12rem)] lg:overflow-y-auto"
                            >
                              {renderExportPanel("simple")}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </aside>
                  </div>
                </>
              ) : (
                /* Dedicated Advanced Tools View (5 grouped categories) */
                <div className="space-y-4">
                  <div
                    role="tablist"
                    aria-label="Advanced tool categories"
                    onKeyDown={handleAdvancedTabKeyDown}
                    className="nb-scroll neo-card flex items-center gap-1.5 overflow-x-auto bg-[var(--bg-subtle)] p-1.5"
                  >
                    {ADVANCED_CATEGORIES.map((cat) => {
                      const active = advancedCategory === cat.id;
                      const Icon = cat.icon;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="tab"
                          data-testid={`advanced-tab-${cat.id}`}
                          aria-selected={active}
                          aria-controls={`advanced-panel-${cat.id}`}
                          tabIndex={active ? 0 : -1}
                          onClick={() => openAdvancedTools(cat.id)}
                          className={cn(
                            "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[7px] px-3 text-xs font-semibold transition-colors",
                            active
                              ? "neo-btn-sm bg-[var(--accent-note)] text-[#111318] hover:bg-[var(--accent-note-hover)]"
                              : "border-2 border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/70 hover:text-[var(--ink-primary)]"
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">{cat.label}</span>
                          <span className="sm:hidden">{cat.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  {advancedCategory === "animation" && (
                    <div
                      id="advanced-panel-animation"
                      role="tabpanel"
                      className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12"
                    >
                      <div className="lg:col-span-7">{renderCursorListPane()}</div>
                      <div
                        id="panel-inspect"
                        className="neo-panel overflow-hidden lg:sticky lg:top-[5rem] lg:col-span-5"
                      >
                        <div className="nb-scroll overscroll-contain lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto">
                          {renderInspector("advanced", "animation")}
                        </div>
                      </div>
                    </div>
                  )}

                  {advancedCategory === "appearance" && (
                    <div
                      id="advanced-panel-appearance"
                      role="tabpanel"
                      className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12"
                    >
                      <div
                        id="panel-inspect"
                        className="neo-panel overflow-hidden lg:col-span-7"
                      >
                        {renderInspector("advanced", "appearance")}
                      </div>
                      <div
                        id="panel-export"
                        className="neo-panel overflow-hidden lg:sticky lg:top-[5rem] lg:col-span-5"
                      >
                        {renderExportPanel("appearance")}
                      </div>
                    </div>
                  )}

                  {advancedCategory === "organization" && (
                    <div
                      id="advanced-panel-organization"
                      role="tabpanel"
                      className="space-y-3"
                    >
                      <div
                        role="tablist"
                        aria-label="Cursor organizer view"
                        className="inline-flex items-center gap-1 rounded-[9px] border-[1.5px] bg-[var(--bg-surface)] p-1"
                        style={{ borderColor: "var(--border-color)" }}
                      >
                        <button
                          type="button"
                          role="tab"
                          data-testid="view-toggle-list"
                          aria-selected={leftView === "list"}
                          onClick={() => setLeftView("list")}
                          className={cn(
                            "inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-semibold transition-colors",
                            leftView === "list"
                              ? "bg-[var(--accent-note)] text-[#111318]"
                              : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                          )}
                        >
                          <List className="h-3.5 w-3.5" aria-hidden="true" />
                          List
                        </button>
                        <button
                          type="button"
                          role="tab"
                          data-testid="view-toggle-slots"
                          aria-selected={leftView === "slots"}
                          onClick={() => setLeftView("slots")}
                          className={cn(
                            "inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-semibold transition-colors",
                            leftView === "slots"
                              ? "bg-[var(--accent-note)] text-[#111318]"
                              : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                          )}
                        >
                          <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                          Slot Board
                        </button>
                      </div>

                      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                        <div className="lg:col-span-7">
                          {leftView === "slots" ? (
                            <SlotBoard
                              items={theme.items}
                              selectedId={theme.selectedItem?.id ?? null}
                              primaryByRole={theme.primaryByRole}
                              linuxFriendly={theme.options.linuxFriendly}
                              scaleAlgorithm={
                                theme.options.scaleAlgorithm ?? "bilinear"
                              }
                              targetSizes={theme.options.targetSizes}
                              fitMode={theme.options.fitMode}
                              allowUpscaling={theme.options.allowUpscaling}
                              upscaleAlgorithm={theme.options.upscaleAlgorithm}
                              downscaleAlgorithm={theme.options.downscaleAlgorithm}
                              mirrorLeftHanded={Boolean(
                                theme.options.mirrorLeftHanded
                              )}
                              onSelectItem={(id) => theme.setSelectedId(id)}
                              onRoleChange={(id, newRole) => {
                                theme.handleRoleChange(id, newRole);
                                theme.setSelectedId(id);
                              }}
                              onSetPrimary={(role, itemId) => {
                                theme.handleSetPrimary(role, itemId);
                                theme.setSelectedId(itemId);
                              }}
                              onNotify={showToast}
                            />
                          ) : (
                            renderCursorListPane()
                          )}
                        </div>
                        <div
                          id="panel-inspect"
                          className="neo-panel overflow-hidden lg:sticky lg:top-[5rem] lg:col-span-5"
                        >
                          <div className="nb-scroll overscroll-contain lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto">
                            {renderInspector("advanced", "hotspot")}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {advancedCategory === "preview" && (
                    <div
                      id="advanced-panel-preview"
                      role="tabpanel"
                      className="space-y-5"
                    >
                      <DesktopSimulator
                        items={theme.items}
                        primaryByRole={theme.primaryByRole}
                        options={exportOptions}
                        onToggleMirror={() => {
                          const nextMirror = !theme.options.mirrorLeftHanded;
                          theme.updateOptions({ mirrorLeftHanded: nextMirror });
                          showToast(
                            nextMirror
                              ? "Left-Handed mirror enabled"
                              : "Left-Handed mirror disabled",
                            "info"
                          );
                        }}
                        onClose={returnToSimpleWorkspace}
                        onNotify={showToast}
                      />
                      <div
                        id="panel-inspect"
                        className="neo-panel overflow-hidden"
                      >
                        {renderInspector("advanced", "preview")}
                      </div>
                    </div>
                  )}

                  {advancedCategory === "diagnostics" && (
                    <div
                      id="advanced-panel-diagnostics"
                      role="tabpanel"
                      className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12"
                    >
                      <div
                        id="panel-export"
                        className="neo-panel overflow-hidden lg:col-span-7"
                      >
                        {renderExportPanel("diagnostics")}
                      </div>
                      <div
                        id="panel-inspect"
                        className="neo-panel overflow-hidden lg:sticky lg:top-[5rem] lg:col-span-5"
                      >
                        {renderInspector("advanced", "diagnostics")}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>

        <SiteFooter
          onLoadDemo={handleLoadDemo}
          onSelectGuideTab={handleSelectGuideTab}
          onScrollToSection={handleScrollToSection}
        />

        <ConfirmDialog
          open={confirmState !== null}
          title={confirmState?.title ?? ""}
          description={confirmState?.description ?? ""}
          confirmLabel={confirmState?.confirmLabel ?? "Confirm"}
          cancelLabel="Keep editing"
          tone="danger"
          onConfirm={() => confirmState?.onConfirm()}
          onCancel={() => setConfirmState(null)}
        />

        <ToastNotification toast={toast} onDismiss={() => setToast(null)} />

        {theme.selectedItem && activeInspectFrame && (
          <CursorPipPreview
            visible={pipVisible}
            fileName={theme.selectedItem.fileName}
            frames={pipFrames}
            frameIndex={
              isPlaying
                ? pipFrameIndex
                : compareRaw
                ? safeRawFrameIdx
                : safeInspectFrameIdx
            }
            isPlaying={isPlaying}
            speedMultiplier={
              normalizeAnimationEdits(theme.selectedItem.animationEdits)
                .speedMultiplier
            }
            showHotspot={showHotspot}
            hotspot={{
              x: (
                pipFrames[
                  (isPlaying
                    ? pipFrameIndex
                    : compareRaw
                    ? safeRawFrameIdx
                    : safeInspectFrameIdx) % pipFrames.length
                ] ?? activeInspectFrame
              ).hotspotX,
              y: (
                pipFrames[
                  (isPlaying
                    ? pipFrameIndex
                    : compareRaw
                    ? safeRawFrameIdx
                    : safeInspectFrameIdx) % pipFrames.length
                ] ?? activeInspectFrame
              ).hotspotY,
            }}
            surface={previewSurface}
            isRawMode={compareRaw}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onJumpToPreview={handleJumpToPreviewFromPip}
            onDismiss={() => setPipDismissed(true)}
          />
        )}
        <ShortcutsModal
          open={showShortcuts}
          onClose={() => setShowShortcuts(false)}
        />
      </div>
    </MotionConfig>
  );
}

export default function NekoCurXStudio() {
  return (
    <I18nProvider>
      <NekoCurXStudioContent />
    </I18nProvider>
  );
}
