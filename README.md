<div align="center">
  <img src="public/nekocurx-logo.svg" width="360" alt="NekoCurX" />

  <p>
    Convert Windows <code>.ani</code>, <code>.cur</code>, <code>.ico</code>, and <code>.zip</code> cursor themes to Linux <strong>XCursor 1.0</strong> — with a non-destructive micro-editor, entirely in your browser.
  </p>

  <p>
    <a href="https://nekocurx.vercel.app"><img src="https://img.shields.io/badge/Live_Demo-nekocurx.vercel.app-2B59FF?style=flat-square&labelColor=111318" alt="Live Demo" /></a>
    <a href="https://github.com/AikoAii/NekoCurX/actions/workflows/ci.yml"><img src="https://github.com/AikoAii/NekoCurX/actions/workflows/ci.yml/badge.svg?style=flat-square" alt="CI" /></a>
    <a href="https://github.com/AikoAii/NekoCurX/releases"><img src="https://img.shields.io/github/v/release/AikoAii/NekoCurX?style=flat-square&color=FFD23F&labelColor=111318" alt="Release" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-115E59?style=flat-square&labelColor=111318" alt="License: MIT" /></a>
    <img src="https://img.shields.io/badge/Next.js_15-App_Router-111318?style=flat-square&labelColor=111318" alt="Next.js 15" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-2B59FF?style=flat-square&labelColor=111318" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-115E59?style=flat-square&labelColor=111318" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Client--Side-Zero_Uploads-E11D48?style=flat-square&labelColor=111318" alt="Client-Side Zero Uploads" />
    <img src="https://img.shields.io/badge/Tests-153_Unit%2FInt_·_27_E2E-FFD23F?style=flat-square&labelColor=111318" alt="153 Unit & Integration, 27 E2E Tests" />
  </p>

  <p>
    <a href="https://nekocurx.vercel.app">Live Demo</a> ·
    <a href="#preview">Preview</a> ·
    <a href="#features">Features</a> ·
    <a href="#processing-pipeline">Pipeline</a> ·
    <a href="#quick-install">Install</a> ·
    <a href="#privacy--security">Privacy</a> ·
    <a href="#development-testing--benchmarks">Development</a> ·
    <a href="CHANGELOG.md">Changelog</a>
  </p>
</div>

---

## Preview

| Landing Hero (Auto Light / Dark) | Inspect Workspace (`Busy.ani`) |
| :---: | :---: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/hero-dark.png" /><source media="(prefers-color-scheme: light)" srcset="docs/screenshots/hero-light.png" /><img src="docs/screenshots/hero-light.png" alt="NekoCurX landing hero with drag-and-drop converter in Light and Dark mode" /></picture> | <img src="docs/screenshots/workspace-inspect.png" alt="NekoCurX Inspect workspace showing 24/32/48/64px chips, Scale2x filter, Onion-Skin preview, animation micro-editor, and Undo/Redo" /> |
| *Drop folders, `.zip` packs, or loose cursor files locally.* | *24/32/48/64px preview, `Scale2x` upscaling, Onion-Skin, and micro-editor.* |

| Export, Pre-flight & Tools & Share | 15-Role Slot Board |
| :---: | :---: |
| <img src="docs/screenshots/workspace-export.png" alt="NekoCurX Export panel displaying Folder / CLI ID Shima-Rin, Pre-flight uncompressed size estimate, and expanded Tools & Share accordion" /> | <img src="docs/screenshots/slot-board.png" alt="NekoCurX 15-Role Slot Board showing mapped cursor cards and status badges" /> |
| *`Folder / CLI ID: Shima-Rin`, Pre-flight size check, and Tools & Share.* | *Visual 15-role board with drag-and-drop, duplicate assignment, and status badges.* |

| Desktop Simulator (Dark Wallpaper, All 15 Roles Live) | Hero Dark Mode |
| :---: | :---: |
| <img src="docs/screenshots/desktop-simulator.png" alt="NekoCurX Desktop Simulator testing all 15 XCursor roles live over dark wallpaper" /> | <img src="docs/screenshots/hero-dark.png" alt="NekoCurX landing hero in Dark mode" /> |
| *Full-width interactive stage testing all 15 roles over dark/light wallpaper.* | *WCAG AA dark palette with hard borders and offset shadows.* |

---

## Features

### Import & Binary Engine
- **RIFF/ACON & Container Decoding** — Parses `.ani` animations (honoring `seq` frame order and per-step `rate` jiffies rounded to ms with a `16 ms` floor), `.cur`/`.ico` multi-size containers (`32/24/8/4/1-bit` BMP including legacy AND masks, plus embedded PNG frames), and Windows `install.inf` (`UTF-8`, `UTF-16LE/BE`, `Windows-1252` with `%key%` substitution).
- **Direct Folder & `.zip` Import** — Accepts folders (`webkitdirectory` / drag-and-drop), `.zip` packs, and individual files with pre-read guardrails (`512` files, `16 MB` per file, `50 MB` per `.zip`, `128 MB` total extracted), OS junk filtering (`__MACOSX/`, `.DS_Store`, `Thumbs.db`, `desktop.ini`), automatic archive name cleanup & Author extraction (`lib/nkx/theme-name-parser.ts`), explicit `.rar`/`.7z` notices, and an in-flight **Cancel Import** button.
- **3-Layer Role Detection** — Combines `install.inf`, exact filenames (`Auto`), and normalized multilingual keywords across **EN / ID / JP / CN** (`Suggested` badges) covering **15** canonical roles and **79** compatibility symlinks from [`assets/compat_aliases.json`](assets/compat_aliases.json).

### Scaling & Non-Destructive Micro-Editor
- **Multi-Size & Split Filters** — Generates `24`, `32`, `48`, `64`, and optional `96px` sizes with opt-in upscaling, **`Pad` / `Stretch`** square fitting, **`Scale2x` (EPX 2×)** paired with split **Upscale / Downscale** filters (**Nearest**, **Bilinear**, **Bicubic**), and per-cursor scaling overrides.
- **Animation Micro-Editor, Compare Raw & Onion-Skin** — Speed presets (`0.5×–2×`), `normal` / `reverse` / `ping-pong` loops (without duplicate endpoints), raw-frame exclusion/restore (minimum 1 active frame), per-frame delay overrides (`≥ 16 ms`), union bounding-box **Auto-Trim** with automatic hotspot shift, previous/next frame **Onion-Skin** overlays, and **Compare Raw** (`Before / After` click toggle or press-and-hold) with a `RAW` badge.
- **Dark-Mode Survival & Handedness** — Per-cursor **Invert RGB**, **Auto Outline** (`1–2 px`, 4/8-way connectivity, light/dark/custom color clipped inside the original canvas), inline **`Checker | Light | Dark`** surface switcher with a 1-click outline contrast hint, and one-click **Left-handed (mirror)** flipping (`fd_double_arrow ↔ bd_double_arrow`).

### Workflow & Interactive Testing
- **List, 15-Role Slot Board & Persistent Accordions** — Switch between the desktop scroll-contained cursor list (with multi-select checkboxes and `Primary` / `Duplicate` controls + **Set as primary**) and the visual **Slot Board** (drag-and-drop or click-to-assign, left-handed swap hints), plus collapsible Inspector sections backed by `localStorage`.
- **Atomic Batch Actions & Bounded Undo/Redo** — Multi-cursor role changes, hotspot nudges, scaling overrides, and pixel effects apply as a single Undo step alongside bounded 50-step lightweight **Undo/Redo** (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`, `Ctrl+Y`).
- **Floating PiP Preview** — Synchronized Picture-in-Picture mini preview appears when scrolling below `CursorCanvas` in `Inspect` and remains active seamlessly in `Slot Board`, mirroring live frame/speed/loop/effects/`RAW` edits with Play/Pause, Scroll-back (jumping back to `List` + `Inspect`), and Dismiss controls without extra playback timers.
- **Live CSS Playground & Desktop Simulator** — Frame-timed CSS cursor testing in the Inspector plus a full-width **Desktop Simulator** testing all 15 roles live over Light/Dark wallpapers with live **`24 | 32 | 48 | 64px`** sizing, **`Mirror`** toggle, and draggable window handles, respecting `prefers-reduced-motion`.

### Export, Sharing & Local Recovery
- **XCursor 1.0 Theme ZIP** — Packages premultiplied ARGB32 cursors, `79` compatibility symlinks, optional `extras/` overflow folder, `index.theme`, `metadata.json`, `install.sh` (with `Available sizes:` and DE-aware Hyprland / GNOME / KDE activation commands), and `uninstall.sh` (`--restore-backup`, `--force`, `--help`).
- **Tools & Share Accordion** — Opt-in **Fill missing roles** (`smart` / `borrow` / `geometric` with `Fallback` badge), **Preview Sheet PNG** (`Light` / `Dark` / `Checker`), and **Web Cursor Pack ZIP** (`cursors/`, `cursors.css`, `cursors-animate.js`, HTML-escaped `demo.html`).
- **Settings v3, Pre-flight & Opt-In Recovery** — Project Settings JSON (`version: 3` with automatic `v1 → v2 → v3` migration); Pre-flight checks for transparent frames, `0 ms` / `> 2000 ms` delays, 1-click **Prefer .ani (set primary)** / confirmed **Remove duplicate .cur**, system theme collisions, and uncompressed size (`20 MB` / `30 MB` warnings); local sanitized **Copy report** diagnostics; and optional **IndexedDB Session Recovery** (`OFF` by default, `50 MB` limit, Undo reset on reload).

### Accessibility & Design
- **Soft Neo-Brutalism** — High-contrast Light and Dark themes validated against **WCAG AA (`>= 4.5:1`)** in [`tests/unit/contrast.test.ts`](tests/unit/contrast.test.ts), full keyboard navigation, static frame-0 list thumbnails for smooth scrolling, and `0px` horizontal overflow from `375px` to `1440px`.

---

## Processing Pipeline

All live previews and exports share a single non-destructive pipeline (`lib/nkx/effective-pipeline.ts`):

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

## Output Structure, Naming & Supported Formats

NekoCurX exports **XCursor 1.0** binary themes (**not** native Hyprcursor format) covering **15** canonical roles and **79** compatibility symlinks defined in [`assets/compat_aliases.json`](assets/compat_aliases.json).

### Display Name vs. Folder / CLI ID

- **Display Name** (`Shima Rin`) is preserved cleanly inside `index.theme` (`Name=Shima Rin`), **Preview Sheet PNG** titles, and `demo.html` headings.
- **Folder / Archive / CLI ID** (`Shima-Rin`) normalizes spaces to single hyphens (`-`), collapses repeated hyphens, trims leading/trailing hyphens (avoiding CLI flag ambiguity), and keeps manually entered underscores (`_`) intact. Whenever the ID differs from your Display Name, `ExportPanel` displays a `Folder / CLI ID:` hint directly under the Theme Name field.

### Supported Input Formats

| Input | Support Notes |
| :--- | :--- |
| `.ani` | Windows RIFF/ACON animated cursors (`anih`, optional `rate`, `seq`, `LIST/fram`) |
| `.cur` / `.ico` | Single or multi-size containers with `32/24/8/4/1-bit` BMP or embedded PNG frames |
| `.inf` | Windows `install.inf` `[Strings]` / `[Strings.*]` role definitions |
| `.zip` | Direct theme archives (nested archives & `.rar`/`.7z` trigger explicit notices; extract `.rar`/`.7z` locally first) |

### Exported Archive Layouts

```text
<id>-Linux/                          # e.g. Shima-Rin-Linux/
├── cursors/                         # XCursor 1.0 ARGB32 binaries + 79 compatibility symlinks
├── extras/                          # Optional: unmapped cursors & duplicate-role overflows (only created if needed)
├── index.theme                      # Freedesktop cursor metadata (Name=Shima Rin)
├── metadata.json                    # Export summary (sizes, scaling mode, roles, symlinks, generator)
├── install.sh                       # Safe Bash installer targeting ${XDG_DATA_HOME:-$HOME/.local/share}/icons/
└── uninstall.sh                     # Safe Bash uninstaller (--restore-backup, --force, --help)
```

```text
<id>-Web/                            # e.g. Shima-Rin-Web/
├── cursors/                         # Rendered PNG cursor assets (respecting pipeline edits & hotspots)
├── cursors.css                      # Static & base CSS cursor role selectors
├── cursors-animate.js               # Frame-timed animator for multi-frame cursors (prefers-reduced-motion aware)
├── demo.html                        # Self-contained local preview page (HTML-escaped theme metadata)
└── README.txt                       # Usage notes for embedding CSS/JS cursors on the web
```

---

## Quick Install

Commands below match the generated scripts and the in-app Install Guide (shown using the demo slug **`Shima-Rin`** — no quotes needed when spaces are normalized to hyphens):

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh
```

To uninstall cleanly or restore the newest snapshot saved under `.nekocurx-backups/`:

```bash
bash ./uninstall.sh                  # Interactive uninstall (prompts [y/N])
bash ./uninstall.sh --restore-backup # Atomically restore newest .nekocurx-backups/ snapshot
bash ./uninstall.sh --force          # Non-interactive uninstall
bash ./uninstall.sh --help           # Show installer/uninstaller CLI options
```

### Hyprland / Wayland

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh
hyprctl setcursor Shima-Rin 32
```

To persist in `~/.config/hypr/hyprland.conf` (note: Hyprland prioritizes `HYPRCURSOR_THEME` over `XCURSOR_THEME` if both are set):

```ini
env = XCURSOR_THEME,Shima-Rin
env = XCURSOR_SIZE,32
```

### Niri / Wayland

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh
```

Add or update the top-level `cursor` block in `~/.config/niri/config.kdl` (live-reloaded automatically on save; run `niri validate` to verify syntax):

```kdl
cursor {
    xcursor-theme "Shima-Rin"
    xcursor-size 32
}
```

### GNOME / GTK

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh
gsettings set org.gnome.desktop.interface cursor-theme 'Shima-Rin'
gsettings set org.gnome.desktop.interface cursor-size 32
```

### KDE Plasma

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh
plasma-apply-cursortheme Shima-Rin --size 32
```

### X11 / General

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh
printf 'Xcursor.theme: %s\nXcursor.size: 32\n' 'Shima-Rin' >> ~/.Xresources && xrdb -merge ~/.Xresources
```

### Flatpak

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh
flatpak override --user --filesystem=xdg-data/icons:ro
# Revert later if needed:
# flatpak override --user --nofilesystem=xdg-data/icons:ro
```

### NixOS / Immutable

On immutable distros (`Silverblue`, `Kinoite`, `Bazzite`), `~/.local/share/icons` is writable so `bash ./install.sh` + `flatpak override --user --filesystem=xdg-data/icons:ro` work directly. On NixOS with Home Manager:

```nix
home.pointerCursor = {
  package = pkgs.runCommand "shima-rin-cursors" {} ''
    mkdir -p $out/share/icons
    cp -r ${./Shima-Rin-Linux} "$out/share/icons/Shima-Rin"
  '';
  name = "Shima-Rin";
  size = 32;
  gtk.enable = true;
  x11.enable = true;
};
```

---

## Privacy & Security

- **100% Client-Side Execution:** All parsing, scaling, effects, XCursor encoding, Preview Sheet rendering, Web Cursor Pack bundling, and forensic diagnostics run inside your browser using TypeScript and Web Workers. Zero files or metadata leave your device.
- **Opt-In Local Session Recovery:** Disabled (`OFF`) by default under Export → **Tools & Share**. When enabled manually, non-demo workspace state is stored strictly in your browser's local **IndexedDB** (`50 MB` limit, Undo history reset on reload); Demo Theme never overwrites your saved session, and turning Session Recovery off wipes stored data immediately.
- **Script & Output Hardening:** Generated `install.sh` and `uninstall.sh` use POSIX single-quote escaping (`shQuote()`), timestamped `.nekocurx-backups/` snapshots, and `mktemp -d` staging swaps; `demo.html` escapes untrusted theme/author text; and **Copy report** strips local OS home paths (`/home/...`, `/Users/...`, `C:\Users\...`) before copying.

Verify locally in 3 steps:

1. Open Browser DevTools → **Network**, filter by **Fetch/XHR**, and enable **Preserve log**.
2. Drop files or `.zip` archives, edit cursors, generate a Preview Sheet or Web Pack, and export the XCursor ZIP — confirm **0** requests contain your files.
3. The only legitimate network request is `GET /demo/demo-theme.zip` when loading the built-in **Demo Theme**.

---

## Development, Testing & Benchmarks

Requires **Node.js 22+** (`32` Vitest unit & integration test files / `153` tests and `27` Playwright E2E tests).

```bash
npm ci
npm run dev
```

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server on `0.0.0.0:3000` |
| `npm run typecheck` | Run TypeScript strict type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint (`next lint`) |
| `npm test` | Run Vitest suite (`32` files / `153` unit & integration tests) |
| `npm run build` | Build static export into `out/` (`output: "export"`) |
| `npm run test:e2e` | Run `27` Playwright end-to-end tests against `out/` |
| `bash ./scripts/verify-xcursor-native.sh Shima-Rin-Linux.zip` | Validate ZIP symlinks, `bash -n` on scripts, and `file` X11 magic (clone-only helper) |
| `node scripts/bench-pipeline.mjs` | Benchmark decoding and ZIP packaging across 10 / 50 / 100 cursor batches |

### Pipeline Benchmark (`node scripts/bench-pipeline.mjs`, Node v22.24.0)

| Batch | Accepted | Skipped | Filter (ms) | Parse (ms) | Build ZIP (ms) | ZIP Size | Delta Heap |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Small (10) | 10 | 0 | 0.59 | 8.3 | 102.1 | 0.07 MB | -18.49 MB |
| Medium (50) | 50 | 0 | 0.40 | 28.4 | 379.9 | 1.21 MB | +0.29 MB |
| Large (100+5) | 100 | 3 | 0.55 | 27.7 | 518.1 | 2.40 MB | +0.96 MB |

### Repository Structure

```text
.
├── app/                # Next.js App Router pages, layout, JSON-LD, icons, global styles
├── assets/             # X11/Wayland canonical role & 79-symlink map (compat_aliases.json)
├── components/         # Studio workspace, Slot Board, Desktop Simulator, inspector, export & landing
├── docs/screenshots/   # Light/Dark hero, inspect, export, Slot Board, and Desktop Simulator previews
├── hooks/              # Client-side theme state, animated CSS cursor cache, and snapshot helpers
├── lib/                # Pure TypeScript RIFF/ANI/CUR/ICO/XCursor/ZIP engine, guides, and FAQ data
├── public/             # Logo SVG, OpenGraph card, llms.txt, .nojekyll, and bundled demo-theme.zip
├── scripts/            # Static preview server, Linux XCursor verification helper, and pipeline benchmark
├── tests/              # Vitest unit/integration tests and Playwright E2E suite
├── workers/            # Off-thread Web Worker for batch decoding and ZIP packaging
├── CHANGELOG.md        # Release history (v1.3.0, v1.2.1, v1.2.0, v1.1.0, v1.0.0)
└── DESIGN.md           # Soft Neo-Brutalism design tokens and UI specifications
```

---

## Credits, Browser Notes & License

- **Browser Notes:** Recursive folder drag-and-drop and directory picking rely on `webkitdirectory` / `webkitGetAsEntry` (supported in modern desktop Chromium, Firefox, and Safari). Mobile browsers and restricted environments can import `.zip` archives or individual cursor files directly.
- **Demo Theme Credit:** Built-in **Shima Rin** pixel-art cursor pack (`15` animated `.ani` cursors) by [AikoAii](https://github.com/AikoAii).
- **Documentation & Issues:** See [CHANGELOG.md](CHANGELOG.md), [DESIGN.md](DESIGN.md), or open a report on [GitHub Issues](https://github.com/AikoAii/NekoCurX/issues).
- **License:** [MIT License](LICENSE) © 2026 Nur Aiko.
