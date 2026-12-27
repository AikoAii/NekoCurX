[← Back to README](../README.md)

# User Guide (`v1.3.0`)

NekoCurX converts Windows cursor themes into **XCursor 1.0** Linux archives directly in your browser using client-side TypeScript and Web Workers.

---

## Features

### Import & Binary Engine
- **RIFF/ACON & Container Decoding:** Parses `.ani` animations (honoring `seq` frame order and per-step `rate` jiffies rounded to ms with a `16 ms` floor), `.cur`/`.ico` multi-size containers (`32/24/8/4/1-bit` BMP including legacy AND masks, plus embedded PNG frames), and Windows `install.inf` (`UTF-8`, `UTF-16LE/BE`, `Windows-1252` with `%key%` substitution).
- **Direct Folder & `.zip` Import:** Accepts folders (`webkitdirectory` / drag-and-drop), `.zip` packs, and individual files with pre-read guardrails (`512` files, `16 MB` per file, `50 MB` per `.zip`, `128 MB` total extracted), OS junk filtering (`__MACOSX/`, `.DS_Store`, `Thumbs.db`, `desktop.ini`), clean archive Theme Name & Author extraction (`lib/nkx/theme-name-parser.ts`), explicit `.rar`/`.7z` notices, and an in-flight **Cancel Import** button.
- **3-Layer Role Detection:** Combines `install.inf`, exact filenames (`Auto`), and normalized multilingual keywords across **EN / ID / JP / CN** (`Suggested` badges) covering **15** canonical roles and **79** compatibility symlinks from [`assets/compat_aliases.json`](../assets/compat_aliases.json).

### Scaling & Non-Destructive Micro-Editor
- **Multi-Size & Split Filters:** Generates `24`, `32`, `48`, `64`, and optional `96px` sizes with opt-in upscaling, **`Pad` / `Stretch`** square fitting, **`Scale2x` (EPX 2×)** paired with split **Upscale / Downscale** filters (**Nearest**, **Bilinear**, **Bicubic**), and per-cursor scaling overrides.
- **Animation Micro-Editor, Compare Raw & Onion-Skin:** Speed presets (`0.5×–2×`), `normal` / `reverse` / `ping-pong` loops (without duplicate endpoints), raw-frame exclusion/restore (minimum 1 active frame), per-frame delay overrides (`≥ 16 ms`), union bounding-box **Auto-Trim** with automatic hotspot shift, previous/next frame **Onion-Skin** overlays, and **Compare Raw** (`Before / After` click toggle or press-and-hold) with a `RAW` badge.
- **Dark-Mode Survival & Handedness:** Per-cursor **Invert RGB**, **Auto Outline** (`1–2 px`, 4/8-way connectivity, light/dark/custom color clipped inside the original canvas), inline **`Checker | Light | Dark`** surface switcher with a 1-click outline contrast hint, and one-click **Left-handed (mirror)** flipping (`fd_double_arrow ↔ bd_double_arrow`).

### Workflow & Interactive Testing
- **List, 15-Role Slot Board & Persistent Accordions:** Switch between the scroll-contained cursor list (with multi-select checkboxes and `Primary` / `Duplicate` controls + **Set as primary**) and the visual **Slot Board** (drag-and-drop or click-to-assign, left-handed swap hints), plus collapsible Inspector sections backed by `localStorage`.
- **Atomic Batch Actions & Bounded Undo/Redo:** Multi-cursor role changes, hotspot nudges, scaling overrides, and pixel effects apply as a single Undo step alongside bounded 50-step lightweight **Undo/Redo** (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`, `Ctrl+Y`).
- **Floating PiP Preview:** Synchronized Picture-in-Picture mini preview appears when scrolling below `CursorCanvas` in `Inspect` and remains active seamlessly in `Slot Board`, mirroring live frame, speed, loop, effects, and `RAW` state with Play/Pause, Scroll-back (jumping back to `List` + `Inspect`), and Dismiss controls without spawning duplicate timers.
- **Live CSS Playground & Desktop Simulator:** Frame-timed CSS cursor testing in the Inspector plus a full-width **Desktop Simulator** testing all 15 roles live over Light/Dark wallpapers with live **`24 | 32 | 48 | 64px`** sizing, **`Mirror`** toggle, and draggable window handles, respecting `prefers-reduced-motion`.

### Export, Sharing & Local Recovery
- **XCursor 1.0 Theme ZIP:** Packages premultiplied ARGB32 cursors, `79` compatibility symlinks, optional `extras/` overflow folder, `index.theme`, `metadata.json`, `install.sh` (with `Available sizes:` and DE-aware Hyprland / Niri / GNOME / KDE activation commands), and `uninstall.sh` (`--restore-backup`, `--force`, `--help`).
- **Tools & Share Accordion:** Opt-in **Fill missing roles** (`smart` / `borrow` / `geometric` with `Fallback` badge), **Preview Sheet PNG** (`Light` / `Dark` / `Checker`), and **Web Cursor Pack ZIP** (`cursors/`, `cursors.css`, `cursors-animate.js`, HTML-escaped `demo.html`).
- **Settings v3, Pre-flight & Opt-In Recovery:** Project Settings JSON (`version: 3` with automatic `v1 → v2 → v3` migration); Pre-flight checks for transparent frames, `0 ms` / `> 2000 ms` delays, 1-click **Prefer .ani (set primary)** / confirmed **Remove duplicate .cur**, system theme collisions, and uncompressed size (`20 MB` / `30 MB` warnings); local sanitized **Copy report** diagnostics; and optional **IndexedDB Session Recovery** (`OFF` by default, `50 MB` limit, Undo reset on reload).

### Accessibility & Design
- **Soft Neo-Brutalism:** High-contrast Light and Dark themes validated against **WCAG AA (`>= 4.5:1`)** in [`tests/unit/contrast.test.ts`](../tests/unit/contrast.test.ts), full keyboard navigation, static frame-0 list thumbnails, and `0px` horizontal overflow from `375px` to `1440px`.

---

## Processing Pipeline

All live previews and exports share a single deterministic pipeline (`lib/nkx/effective-pipeline.ts`):

```mermaid
flowchart LR
  Raw["Raw Frames<br/>(Immutable Source)"] --> Anim["Animation Edits<br/>Speed · Loop · Exclude · Auto-Trim"]
  Anim --> Scale["Per-Item Scaling<br/>24/32/48/64/96px · Pad/Stretch · Scale2x"]
  Scale --> Effects["Pixel Effects<br/>Invert RGB · Auto Outline (Clipped)"]
  Effects --> Mirror["Handedness Mirror<br/>Flip X · Swap fd ↔ bd"]

  Mirror --> Canvas["Inspector Canvas & Onion-Skin"]
  Mirror --> Sim["CSS Playground & Desktop Sim"]
  Mirror --> Preflight["Pre-flight & Uncompressed Size Est."]
  Mirror --> Sheet["Preview Sheet PNG"]
  Mirror --> WebPack["Web Cursor Pack ZIP"]
  Mirror --> XCursor["XCursor 1.0 Linux ZIP"]
```

---

## Supported Input Formats

| Input | Support Notes |
| :--- | :--- |
| `.ani` | Windows RIFF/ACON animated cursors (`anih`, optional `rate`, `seq`, `LIST/fram`) |
| `.cur` / `.ico` | Single or multi-size containers with `32/24/8/4/1-bit` BMP or embedded PNG frames |
| `.inf` | Windows `install.inf` `[Strings]` / `[Strings.*]` role definitions |
| `.zip` | Direct theme archives (nested archives & `.rar`/`.7z` trigger explicit notices; extract `.rar`/`.7z` locally first) |

---

## Display Name vs. Folder / CLI ID

- **Display Name** (`Shima Rin`) is preserved inside `index.theme` (`Name=Shima Rin`), **Preview Sheet PNG** titles, and `demo.html` headings.
- **Folder / Archive / CLI ID** (`Shima-Rin`) normalizes whitespace runs to single hyphens (`-`), collapses repeated hyphens, trims leading/trailing hyphens (avoiding CLI flag ambiguity), and preserves manual underscores (`_`). When the sanitized ID differs from the Display Name, `ExportPanel` displays a `Folder / CLI ID:` hint directly beneath the Theme Name field.

---

## Exported Archive Layouts

### Linux XCursor Archive (`<id>-Linux/`)

```text
<id>-Linux/                          # e.g. Shima-Rin-Linux/
├── cursors/                         # XCursor 1.0 ARGB32 binaries + 79 compatibility symlinks
├── extras/                          # Optional: unmapped cursors & duplicate-role overflows (only created if needed)
├── index.theme                      # Freedesktop cursor metadata (Name=Shima Rin)
├── metadata.json                    # Export summary (sizes, scaling mode, roles, symlinks, generator)
├── install.sh                       # Safe Bash installer targeting ${XDG_DATA_HOME:-$HOME/.local/share}/icons/
└── uninstall.sh                     # Safe Bash uninstaller (--restore-backup, --force, --help)
```

### Web Cursor Pack (`<id>-Web/`)

```text
<id>-Web/                            # e.g. Shima-Rin-Web/
├── cursors/                         # Rendered PNG cursor assets (respecting pipeline edits & hotspots)
├── cursors.css                      # Static & base CSS cursor role selectors
├── cursors-animate.js               # Frame-timed animator for multi-frame cursors (prefers-reduced-motion aware)
├── demo.html                        # Self-contained local preview page (HTML-escaped theme metadata)
└── README.txt                       # Usage notes for embedding CSS/JS cursors on the web
```

---

## Privacy & Security

- **100% Client-Side Execution:** All parsing, scaling, effects, XCursor encoding, Preview Sheet rendering, Web Cursor Pack bundling, and diagnostics run locally inside your browser using TypeScript and Web Workers. Zero cursor files or metadata leave your device.
- **Opt-In Local Session Recovery:** Disabled (`OFF`) by default under Export → **Tools & Share**. When enabled manually, non-demo workspace state is stored strictly in your browser's local **IndexedDB** (`50 MB` cap, Undo history reset on reload). Demo Theme never overwrites a saved session. Toggling Session Recovery **OFF** cancels any in-flight save and awaits deletion before reporting cleared status (`0.00 MB / 50 MB`).
- **Script & Output Hardening:** Generated `install.sh` and `uninstall.sh` use POSIX single-quote escaping (`shQuote()`), KDL double-quote escaping (`quoteKdlString()` for Niri snippets), timestamped `.nekocurx-backups/` snapshots, and `mktemp -d` staging swaps. `demo.html` escapes untrusted theme/author metadata. **Copy report** strips local OS home paths (`/home/...`, `/Users/...`, `C:\Users\...`) before copying.

### Verify Zero Uploads Locally

1. Open Browser DevTools → **Network**, filter by **Fetch/XHR**, and enable **Preserve log**.
2. Drop files or `.zip` archives, edit cursors, generate a Preview Sheet or Web Pack, and export the XCursor ZIP — confirm **0** requests contain your files.
3. The only network request made by the workspace is `GET /demo/demo-theme.zip` when loading the built-in **Demo Theme**.

---

## Browser Compatibility

- **Folder import:** Recursive folder drag-and-drop and directory picking rely on `webkitdirectory` and `webkitGetAsEntry`, supported in recent desktop versions of Chromium (Chrome, Edge, Brave), Firefox, and Safari.
- **Mobile & fallback:** Importing `.zip` archives or individual cursor files, previewing animations, editing hotspots, and exporting ZIPs work on modern mobile browsers. Folder import and installing the exported theme with `install.sh` require a Linux desktop.
- **Offline usage:** Once loaded in your browser, conversion runs completely offline without contacting a server. Reopening offline depends on your browser cache (NekoCurX is a static web app without a Service Worker or PWA install mode).
