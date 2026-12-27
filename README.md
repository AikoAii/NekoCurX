<div align="center">
  <img src="public/nekocurx-logo.svg" width="380" alt="NekoCurX" />

  <p>
    Convert Windows <code>.ani</code>, <code>.cur</code>, <code>.ico</code>, and <code>.zip</code> cursor themes to Linux <strong>XCursor 1.0</strong> — entirely in your browser.
  </p>

  <p>
    <a href="https://nekocurx.vercel.app"><img src="https://img.shields.io/badge/Live_Demo-nekocurx.vercel.app-2B59FF?style=flat-square&labelColor=111318" alt="Live Demo" /></a>
    <a href="https://github.com/AikoAii/NekoCurX/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/AikoAii/NekoCurX/ci.yml?branch=main&style=flat-square&label=CI&labelColor=111318" alt="CI" /></a>
    <a href="https://github.com/AikoAii/NekoCurX/releases"><img src="https://img.shields.io/github/v/release/AikoAii/NekoCurX?style=flat-square&color=FFD23F&labelColor=111318" alt="Release" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-2B59FF?style=flat-square&labelColor=111318" alt="License: MIT" /></a>
    <img src="https://img.shields.io/badge/Next.js_15-TypeScript-111318?style=flat-square&labelColor=111318" alt="Next.js 15 & TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-2B59FF?style=flat-square&labelColor=111318" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Privacy-Client--Side_·_Zero_Uploads-E11D48?style=flat-square&labelColor=111318" alt="Client-Side Zero Uploads" />
    <img src="https://img.shields.io/badge/Tests-144_Unit%2FInt_·_24_E2E-FFD23F?style=flat-square&labelColor=111318" alt="144 Unit & Integration, 24 E2E Tests" />
  </p>

  <p>
    <a href="https://nekocurx.vercel.app">Live Demo</a> ·
    <a href="#features">Features</a> ·
    <a href="#quick-install">Install</a> ·
    <a href="#privacy--security">Privacy</a> ·
    <a href="#development-testing--benchmarks">Development</a> ·
    <a href="https://github.com/AikoAii/NekoCurX/issues">Issues</a>
  </p>
</div>

---

## Preview

| Landing Hero (Light & Dark) | Inspect Workspace (`Busy.ani`) |
| :---: | :---: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/hero-dark.png" /><source media="(prefers-color-scheme: light)" srcset="docs/screenshots/hero-light.png" /><img src="docs/screenshots/hero-light.png" alt="NekoCurX landing hero with drag-and-drop converter" /></picture> | <img src="docs/screenshots/workspace-inspect.png" alt="NekoCurX Inspect workspace showing Busy.ani animation frames, multi-size chips, hotspot editor, and live CSS preview" /> |

| Light Mode Hero | Dark Mode Hero | Export & Pre-flight Check |
| :---: | :---: | :---: |
| ![NekoCurX landing page in light mode](docs/screenshots/hero-light.png) | ![NekoCurX landing page in dark mode](docs/screenshots/hero-dark.png) | ![NekoCurX Export tab showing Pre-flight Check summary, target sizes, and scaling filters](docs/screenshots/workspace-export.png) |

| Slot Board (15 Core Roles) | Desktop Simulator (All 15 Roles Live) |
| :---: | :---: |
| ![NekoCurX Slot Board view displaying 15 canonical XCursor role cards with status badges](docs/screenshots/slot-board.png) | ![NekoCurX Desktop Simulator testing 15 live XCursor roles over interactive widgets](docs/screenshots/desktop-sim.png) |

---

## Features

- **Direct Import with Pre-Read Guardrails** — Load loose cursor files, recursive folders, or `.zip` archives with built-in size/count checks (`512` files, `16 MB` per file, `50 MB` per `.zip`, `128 MB` total), automatic OS junk filtering (`__MACOSX/`, `.DS_Store`, `Thumbs.db`, `desktop.ini`), clear warnings for `.rar`/`.7z`, and an in-flight **Cancel Import** control.
- **Full Binary Decoding & Local Forensics** — Parses Windows `.ani` (`RIFF/ACON`) animations (`seq` ordering, per-step `rate` jiffies rounded to ms with `16 ms` floor), `.cur`/`.ico` containers (`32/24/8/4/1-bit` BMP + embedded PNG frames), and `install.inf` (`UTF-8`, `UTF-16LE/BE`, `Windows-1252` with `%key%` substitution). Unreadable files generate a local path-sanitized **Copy report** diagnostic summary (first ≤16 magic header bytes + error codes) with zero uploads.
- **3-Layer Role Detection, Slot Board & Batch Actions** — Combines `install.inf` mappings, exact filename matches (`Auto`), and normalized multilingual token suggestions across **EN / ID / JP / CN** (`Suggested` badges) covering **15** standard roles and **79** compatibility symlinks (`assets/compat_aliases.json`), with always-on search, **Set as primary** duplicate selection, a visual **Slot Board** view for all 15 roles, atomic multi-select **Batch Actions** (hotspot nudge, scaling override, pixel effects), and opt-in **Auto-Fill Missing Roles** (`Fallback` badge).
- **HiDPI Scaling, Scale2x, Dark-Mode Survival & Left-Handed Mirror** — Generate selectable `24`, `32`, `48`, `64`, and optional `96px` sizes with opt-in upscaling, **`Pad` / `Stretch`** fitting, **`Scale2x` (EPX 2×)** with split **Upscale** / **Downscale** filters (**Nearest**, **Bilinear**, **Bicubic**), per-cursor scaling overrides, **Auto Outline** (`1–2 px`, light/dark/custom clipped inside canvas) + **Invert RGB**, and one-click **Left-handed (mirror)** flipping (`fd_double_arrow ↔ bd_double_arrow`).
- **Micro-Editor, Desktop Simulator & Undo/Redo** — Animates only the active cursor while keeping list thumbnails static; includes speed presets (`0.5×–2×`), `normal`/`reverse`/`ping-pong` loops, per-frame delay overrides (`≥ 16 ms`) & raw frame exclusion, **Onion-Skin**, union-bbox **Auto-Trim**, click-to-set hotspot editing, lightweight Undo/Redo (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`, `Ctrl+Y`), a frame-timed CSS Playground, and a full **Desktop Simulator** testing all 15 roles live (honoring `prefers-reduced-motion`).
- **Pre-flight Check, Sharing Tools, Settings v3 & Recovery** — Detects transparent/empty frames, animated `0 ms` / `> 2000 ms` delays, Linux system theme name collisions, duplicate roles, and large uncompressed XCursor payloads (`20 MB` / `30 MB` non-blocking warnings); includes a collapsible **Tools & Share** accordion for **Preview Sheet PNG** (`Light`/`Dark`/`Checker`) and **Web Cursor Pack** (`.zip` with `cursors.css`, `cursors-animate.js`, `demo.html`); saves/loads validated Project Settings JSON (`version: 3`, automatic `v1 → v2 → v3` migration); offers opt-in local **IndexedDB Session Recovery** (default `OFF`, 50 MB cap); and ships the non-destructive **Shima Rin** demo pack.

---

## Output Structure & Supported Formats

NekoCurX exports **XCursor 1.0** binary themes (not native Hyprcursor format) covering **15** canonical XCursor roles and **79** compatibility symlinks defined in [`assets/compat_aliases.json`](assets/compat_aliases.json).

### Supported Input Formats

| Input | Support Notes |
| :--- | :--- |
| `.ani` | Windows RIFF/ACON animated cursors (`anih`, optional `rate`, `seq`, `LIST/fram`) |
| `.cur` / `.ico` | Single or multi-size containers with `32/24/8/4/1-bit` BMP or embedded PNG frames |
| `.inf` | Windows `install.inf` `[Strings]` / `[Strings.*]` role definitions |
| `.zip` | Direct theme archives (nested archives & `.rar`/`.7z` trigger explicit warnings) |

### Exported Archive Layout

```text
<ThemeName>-Linux/
├── cursors/          # XCursor 1.0 ARGB32 binaries + 79 X11/Wayland compatibility symlinks
├── extras/           # Optional: unmapped cursors & duplicate-role overflows (only created if needed)
├── index.theme       # Freedesktop cursor theme metadata
├── metadata.json     # Export summary (sizes, scaling mode, roles, symlinks, generator)
├── install.sh        # Safe Bash installer targeting ${XDG_DATA_HOME:-$HOME/.local/share}/icons/
└── uninstall.sh      # Safe Bash uninstaller with --restore-backup, --force, and --help
```

---

## Quick Install

Extract the downloaded archive and run `install.sh` using Bash so Unix symlinks and permissions are preserved:

```bash
unzip "MyTheme-Linux.zip" && cd "MyTheme-Linux"
bash ./install.sh
```

`install.sh` validates the target theme name and path, prompts `[y/N]` before overwriting an existing theme directory, creates a timestamped backup under `.nekocurx-backups/`, swaps files safely via a temporary staging directory, and supports `--force` (`-f`) and `--help` (`-h`).

To remove the installed theme or restore the newest backup saved by `install.sh`:

```bash
bash ./uninstall.sh                  # Interactive uninstall from ~/.local/share/icons/
bash ./uninstall.sh --restore-backup # Restore the newest .nekocurx-backups/ snapshot
```

### Hyprland / Wayland

```bash
unzip "MyTheme-Linux.zip" && cd "MyTheme-Linux"
bash ./install.sh
hyprctl setcursor "MyTheme" 32
```

To persist in `~/.config/hypr/hyprland.conf` (note: Hyprland prioritizes `HYPRCURSOR_THEME` over `XCURSOR_THEME` if both are set):

```ini
env = XCURSOR_THEME,MyTheme
env = XCURSOR_SIZE,32
```

### GNOME / GTK

```bash
unzip "MyTheme-Linux.zip" && cd "MyTheme-Linux"
bash ./install.sh
gsettings set org.gnome.desktop.interface cursor-theme 'MyTheme'
gsettings set org.gnome.desktop.interface cursor-size 32
```

### KDE Plasma

```bash
unzip "MyTheme-Linux.zip" && cd "MyTheme-Linux"
bash ./install.sh
plasma-apply-cursortheme "MyTheme" --size 32
```

### X11 / General

```bash
unzip "MyTheme-Linux.zip" && cd "MyTheme-Linux"
bash ./install.sh
printf 'Xcursor.theme: %s\nXcursor.size: 32\n' 'MyTheme' >> ~/.Xresources && xrdb -merge ~/.Xresources
```

### Flatpak

Grant sandboxed Flatpak apps read-only access to `~/.local/share/icons` after installing:

```bash
unzip "MyTheme-Linux.zip" && cd "MyTheme-Linux"
bash ./install.sh
flatpak override --user --filesystem=xdg-data/icons:ro
```

### NixOS / Immutable

On immutable distros (`Silverblue`, `Kinoite`, `Bazzite`), `~/.local/share/icons` is writable so `bash ./install.sh` + `flatpak override` work directly. On NixOS with Home Manager, declare `home.pointerCursor`:

```nix
home.pointerCursor = {
  package = pkgs.runCommand "mytheme-cursors" {} ''
    mkdir -p $out/share/icons
    cp -r ${./MyTheme-Linux} "$out/share/icons/MyTheme"
  '';
  name = "MyTheme";
  size = 32;
  gtk.enable = true;
  x11.enable = true;
};
```

---

## Privacy & Security

All decoding, scaling, pixel effects, hotspot editing, XCursor 1.0 encoding, Preview Sheet/Web Pack generation, diagnostic reports, and ZIP packaging execute locally in your browser using TypeScript and Web Workers. No cursor files, folder names, or theme metadata are ever transmitted to a server.

Optional **Session Recovery** (under Export → **Tools & Share**) is **OFF by default**. When turned on manually, your active non-demo workspace is saved only inside your browser's local **IndexedDB** (up to 50 MB, Undo stack reset on reload) and is wiped immediately when toggled off.

Verify locally in 3 steps:

1. Open Browser DevTools → **Network**, filter by **Fetch/XHR**, and enable **Preserve log**.
2. Drop cursor files or `.zip` archives, edit roles/hotspots, and export the theme ZIP — confirm **0** external requests contain your files.
3. The only legitimate network request is `GET /demo/demo-theme.zip` when clicking **Try Demo** or **Demo Theme**.

---

## Development, Testing & Benchmarks

Requires **Node.js 22+** (`30` Vitest unit/integration test files / `144` tests and `24` Playwright E2E tests).

```bash
npm ci
npm run dev
```

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server on `0.0.0.0:3000` |
| `npm run typecheck` | Run TypeScript strict type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint (`next lint`) |
| `npm test` | Run Vitest suite (`30` files / `144` unit & integration tests) |
| `npm run build` | Build static export into `out/` (`output: "export"`) |
| `npm run test:e2e` | Run `24` Playwright end-to-end tests against `out/` |
| `bash ./scripts/verify-xcursor-native.sh "MyTheme-Linux.zip"` | Validate an exported archive on Linux (clone-only helper, not bundled in user ZIPs) |
| `node scripts/bench-pipeline.mjs` | Benchmark decoding and packaging across 10 / 50 / 100 cursor batches |

### Repository Structure

```text
.
├── app/                # Next.js App Router pages, layout, metadata, icons, global styles
├── assets/             # X11/Wayland role & compatibility symlink definitions
├── components/         # Studio workspace, Slot Board, Desktop Simulator, inspector, export & landing
├── docs/screenshots/   # Current Light/Dark hero, workspace, Slot Board, and Desktop Simulator previews
├── hooks/              # Client-side theme state, animated cursor previews, and snapshot management
├── lib/                # Pure TypeScript RIFF/ANI/CUR/ICO/XCursor/ZIP engine & guides
├── public/             # Brand logo, OpenGraph card, llms.txt, and built-in demo archive
├── scripts/            # Static preview server, Linux verification helper, and pipeline benchmark
├── tests/              # Vitest unit/integration tests and Playwright E2E suite
└── workers/            # Off-thread Web Worker for batch decoding and ZIP packaging
```

---

## Credits, Browser Notes & License

- **Browser Notes:** Recursive folder drag-and-drop and directory pickers work best on desktop Chromium/Firefox/Safari; mobile browsers and restricted environments can always import `.zip` archives or individual cursor files directly.
- **Demo Theme Credit:** Built-in **Shima Rin** pixel-art cursor pack (`15` animated `.ani` cursors) by [AikoAii](https://github.com/AikoAii).
- **Issues & Contributions:** Bug reports and pull requests are welcome on [GitHub Issues](https://github.com/AikoAii/NekoCurX/issues).
- **License:** [MIT License](LICENSE) © 2026 Nur Aiko.
