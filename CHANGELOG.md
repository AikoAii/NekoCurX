# Changelog

All notable changes to **NekoCurX** are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.0] - 2026-12-27

### Added
- **Floating Picture-in-Picture (PiP) Preview Enhancements** (`components/CursorPipPreview.tsx`, `components/NekoCurXStudio.tsx`, `lib/pip-preview.ts`):
  - Displays automatically when scrolled past `CursorCanvas` inside `Inspect` and stays active seamlessly when switching to `Slot Board` (updating live when selecting slots, reassigning roles, or clicking **Set as primary**), while jumping back cleanly to `List` + `Inspect` on **Scroll back to preview**.
  - Syncs 1:1 with **Compare Raw** mode (showing a `RAW` badge inside the PiP stage) without spawning any duplicate playback timer.
- **Inline Effects Backdrop Switcher & Contrast Hint** (`components/AnimationEditorControls.tsx`):
  - Quick `Checker | Light | Dark` backdrop controls directly inside **Effects** synced 1:1 with `CursorCanvas` and PiP, plus a 1-line contrast hint with a 1-click switch button when a light/dark outline blends into its backdrop.
- **Before / After Raw Comparison** (`components/CursorInspector.tsx`):
  - Supports both press-and-hold and click/keyboard toggle (`aria-pressed`) to inspect unedited source frames with a `RAW` badge without mutating raw pixels, hotspots, or Undo history.
- **Clean Archive Theme Name & Author Extraction** (`lib/nkx/theme-name-parser.ts`, `hooks/useCursorTheme.ts`):
  - Strips `.zip`, noise tags (`(Windows)`, `[v1.0]`, `Cursor Pack`), and extracts trailing `by <author>` cleanly into the **Author** field when empty while leaving regular display names untouched.
- **DE-Aware Activation Hints in `install.sh` & Niri / Wayland Support** (`lib/nkx/theme-builder.ts`, `lib/nkx/shell-utils.ts`, `lib/install-guides.ts`, `lib/faq.ts`):
  - Prints `Available sizes:` and copy-ready activation commands tailored to Hyprland, Niri (`NIRI_SOCKET` / `XDG_CURRENT_DESKTOP` with `~/.config/niri/config.kdl` snippet and `niri validate`), GNOME, KDE Plasma (`plasma-apply-cursortheme` / `kwriteconfig6`), or generic multi-DE fallbacks with deterministic default sizing, `shQuote()`, and `quoteKdlString()` escaping.
  - Adds the dedicated **Niri / Wayland** tab across the Install Guide and Export Quick Install switcher (7 targets total) plus a Niri FAQ entry.
- **1-Click `.ani` Duplicate Resolution in Pre-flight** (`lib/nkx/preflight.ts`, `components/PreflightReportPanel.tsx`):
  - Detects mixed `.ani` + static `.cur`/`.ico` duplicate roles and provides atomic **Prefer .ani (set primary)** and confirmed **Remove duplicate .cur** actions (both `1× Undo` reversible).
- **Desktop Simulator Size (`24 | 32 | 48 | 64`) & Mirror Controls** (`components/DesktopSimulator.tsx`, `lib/nkx/desktop-sim.ts`):
  - Tests cursors at `24px`, `32px`, `48px`, or `64px` (marking sizes outside Export targets with `(preview)`) and toggles **Left-Handed Mirror** directly from the simulator toolbar.
- **Persistent Collapsible Inspect Accordions** (`components/InspectorSection.tsx`, `lib/inspector-sections.ts`):
  - Collapses `XCursor Binary` and `Aliases` by default while keeping primary workspace tools open and saving state in `localStorage`.

### Fixed
- **IndexedDB Session Recovery Race Condition** (`lib/nkx/session-store.ts`, `hooks/useCursorTheme.ts`): Serialized IndexedDB read/write/delete operations via `sessionOpChain` with a monotonic `sessionWriteGeneration` counter and `cancelled` save outcome so toggling **Remember Session** `OFF` cancels any in-flight save and awaits deletion cleanly before reload.
- **Desktop Inner Scroll Containment**: Added `overscroll-contain` on desktop scroll containers (`CursorListPane`, `SlotBoard`, `#panel-inspect`, `#panel-export`, modals, and `<pre>` previews) to eliminate scroll chaining to the window while preserving touch swiping on mobile viewports.

## [1.2.1] - 2026-12-27

### Added
- **Floating Picture-in-Picture (PiP) Preview** (`components/CursorPipPreview.tsx`):
  - Appears automatically when scrolling below the main `CursorCanvas` stage inside the `Inspect` tab (`IntersectionObserver` with sticky-header offset) and hides automatically when returning to the preview or switching to `Export`, `Slot Board`, or `Desktop Sim`.
  - Synchronizes 1:1 with the active Inspector playback frame, surface backdrop, hotspot crosshair, effective pixel effects, animation speed/loop/trim edits, and Play/Pause state without spawning a duplicate playback timer.
  - Includes quick **Play/Pause**, **Scroll back to preview** (`prefers-reduced-motion` aware), and **Dismiss** controls (with automatic reset once the main preview returns to view).

## [1.2.0] - 2026-12-27

### Added
- **Non-Destructive Animation Micro-Editor** (`lib/nkx/animation-edits.ts`, `components/AnimationEditorControls.tsx`):
  - Playback speed presets (`0.5×`, `0.75×`, `1×`, `1.25×`, `1.5×`, `2×`).
  - Loop modes: `normal`, `reverse`, and `ping-pong` (no duplicated endpoint frames).
  - Raw-frame exclusion and restore (guards against excluding the last active frame).
  - Per-frame delay overrides with a `16 ms` minimum floor for animated XCursor output.
  - Union bounding-box **Auto-Trim** across all active frames with automatic hotspot offset adjustment.
  - Inspector **Onion-Skin** toggle (previous/next frame ghosting) and per-cursor scaling algorithm override.
- **Effective Pipeline & Dark-Mode Survival** (`lib/nkx/effective-pipeline.ts`, `lib/nkx/pixel-effects.ts`):
  - Single deterministic pipeline shared by Canvas preview, Live CSS Playground, Desktop Simulator, Pre-flight estimates, Preview Sheet PNG, Web Cursor Pack, and XCursor 1.0 export.
  - Per-cursor **Invert RGB** and **Auto Outline** (`1–2 px`, 4/8-way connectivity, Light/Dark/Custom hex color, clipped inside the original canvas).
- **Multi-Select Batch Actions & Opt-In Auto-Fill** (`lib/nkx/batch-actions.ts`, `lib/nkx/auto-fill.ts`, `components/BatchActionBar.tsx`):
  - Atomic multi-cursor role assignment, hotspot nudge, scaling override, and pixel effect actions recorded as a single Undo step.
  - Opt-in **Fill missing roles** (`smart`, `borrow`, or `geometric` fallback strategies) marked with `Fallback` badges and reversible via **Clear fallback**.
- **15-Role Slot Board & Live Desktop Simulator** (`components/SlotBoard.tsx`, `components/DesktopSimulator.tsx`):
  - Visual 15-role **Slot Board** toggle alongside the classic List pane with drag-and-drop and click-to-assign, duplicate resolution, and left-handed swap hints.
  - Interactive **Desktop Simulator** testing all 15 canonical XCursor roles live over Light/Dark wallpapers, including a draggable mini window with 8 resize handles, buttons, text input, crosshair target, and `prefers-reduced-motion` support.
- **Export Tools & Share, Settings v3, and Local Recovery**:
  - Collapsible **Tools & Share** accordion (`components/ExportToolsAccordion.tsx`) with **Preview Sheet PNG** (`Light` / `Dark` / `Checker` surfaces) and **Web Cursor Pack** ZIP (`cursors/`, `cursors.css`, `cursors-animate.js`, HTML-escaped `demo.html`, `README.txt`).
  - **Project Settings JSON `v3`** (`lib/nkx/project-settings.ts`) storing animation edits, per-cursor scaling overrides, and pixel effects with automatic `v1 → v2 → v3` migration.
  - Opt-in local **IndexedDB Session Recovery** (`lib/nkx/session-store.ts`, `components/SessionRestoreBanner.tsx`): `OFF` by default, `50 MB` limit, ignores Demo Theme, resets Undo stack on reload, and deletes stored data immediately when disabled.
- **Folder / CLI ID Normalization**:
  - `safeFolderName()` converts whitespace runs to single hyphens (`-`), collapses repeated hyphens, trims leading/trailing hyphens (preventing CLI flag ambiguity), preserves manual underscores (`_`), and separates Display Name (`index.theme` `Name=`, Preview Sheet title, `demo.html` `<h1>`) from Folder/ZIP/CLI ID (`Shima-Rin`).
  - Added a 1-line `Folder / CLI ID:` hint below the Theme Name input in `ExportPanel.tsx` whenever the sanitized ID differs from the display name.

### Fixed
- Resolved a JSX prop-order issue in `DesktopSimulator` where inline `style` props overwrote `cursor: url(...)` on interactive zones, and tightened role preview cache keys to invalidate cleanly on theme edits, source/fallback changes, geometry/hotspot/delay changes, `Invert RGB`, and `Left-handed` mirroring.
- Kept `MIN_FRAME_DELAY_MS` (`16 ms`) validation scoped to explicit `frameDelayOverrides` so static `.cur` frames with `delayMs: 0` continue to validate and round-trip cleanly.
- Ensured system theme collision checks in `preflight.ts` match normalized hyphen slugs (e.g., `"DMZ White"` → `"DMZ-White"`).

## [1.1.0] - 2026-12-20

### Added
- **3-Layer Role Detection & Duplicate Management**:
  - Combines `install.inf` parsing (`UTF-8`, `UTF-16LE/BE`, `Windows-1252`), exact filename stems, and multilingual EN/ID/JP/CN keyword suggestions (`Suggested` badges).
  - Always-on search filter and explicit **Set as primary** duplicate selection.
- **Expanded Scaling & Accessibility**:
  - Multi-size target selection (`24`, `32`, `48`, `64`, `96px`) with opt-in upscaling, `Pad` / `Stretch` fit modes, `Scale2x` (EPX 2×) split upscale/downscale filters, and **Left-handed (mirror)** flipping with diagonal swap (`fd_double_arrow ↔ bd_double_arrow`).
  - Bounded lightweight **Undo/Redo** history (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`, `Ctrl+Y`).
  - Frame-timed **Live CSS Playground** respecting `prefers-reduced-motion`.
- **Pre-flight, Diagnostics & Safer Linux Scripts**:
  - Uncompressed XCursor payload estimation (`20 MB` / `30 MB` non-blocking warnings) and local path-sanitized **Copy report** forensic summaries.
  - Added `uninstall.sh` (`--restore-backup`, `--force`, `--help`), `.nekocurx-backups/` snapshots, staging swaps in `install.sh`, and **Flatpak** / **NixOS / Immutable** install guides.
  - **Project Settings JSON `v2`** with automatic `v1 → v2` migration.

## [1.0.0] - 2026-12-10

### Added
- Initial browser-based Next.js 15 static converter migrated from the C++20 `libXcursor` CLI utility.
- Binary decoding for Windows `.ani` (`RIFF/ACON`), `.cur`, and `.ico` (`32/24/8/4/1-bit` BMP + embedded PNG frames) and direct `.zip` / folder import with pre-read guardrails.
- XCursor 1.0 binary encoder with premultiplied ARGB32 output, 15 canonical roles, and 79 compatibility symlinks (`assets/compat_aliases.json`).
- Web Worker batch pipeline, Soft Neo-Brutalism UI (Light/Dark modes), interactive hotspot editor, Pre-flight check, `install.sh`, **Project Settings JSON `v1`**, and built-in **Shima Rin** demo theme.
