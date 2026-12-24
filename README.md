<p align="center">
  <img src="public/logo.webp" width="340" alt="NekoCurX" />
</p>

<h1 align="center">NekoCurX</h1>

<p align="center">
  Convert Windows cursor packs (<code>.ani</code> / <code>.cur</code> / <code>.ico</code> / <code>.zip</code>) into Linux <strong>XCursor 1.0</strong> themes for X11, Wayland, and Hyprland.
</p>

<p align="center">
  <a href="https://github.com/AikoAii/NekoCurX/actions/workflows/ci.yml"><img src="https://github.com/AikoAii/NekoCurX/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-2563eb.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Next.js-15-14171c.svg" alt="Next.js 15" />
</p>

<p align="center">
  <a href="https://nekocurx.vercel.app"><strong>Live App</strong></a>
  ·
  <a href="https://github.com/AikoAii/NekoCurX/issues"><strong>Report an Issue</strong></a>
  ·
  <a href="public/llms.txt"><strong>llms.txt</strong></a>
</p>

---

## Preview

| Light Mode | Dark Mode |
| :---: | :---: |
| ![NekoCurX landing page in light mode](docs/screenshots/hero-light.png) | ![NekoCurX landing page in dark mode](docs/screenshots/hero-dark.png) |

| Inspect Workspace (`Busy.ani`) | Export Tab & Quick-Install Commands |
| :---: | :---: |
| ![NekoCurX Inspect workspace](docs/screenshots/workspace-inspect.png) | ![NekoCurX Export tab with Pre-flight Check and install banner](docs/screenshots/workspace-export.png) |

---

## Features

- **Binary Parsing (`ANI` / `CUR` / `ICO`)** — Reads RIFF/ACON sequences, jiffy frame delays, BMP (32/24/8/4/1-bit), and embedded PNG frames.
- **Direct Pack Import (`ZIP` / Folder / Files)** — Drop loose files, folders, or `.zip` archives with built-in limits (50 MB archive / 512 entries / 16 MB per entry / 128 MB extracted), skipping `__MACOSX/` and OS junk files, with clear warnings for `.rar`/`.7z` or nested archives.
- **Role & Alias Detection** — Parses `install.inf` mappings and creates **79** X11/Wayland compatibility symlinks from `assets/compat_aliases.json`.
- **Multi-Size Scaling** — Builds `32`, `48`, and `64px` sizes with **Nearest**, **Bilinear**, or **Bicubic** filtering and proportional hotspots.
- **Hotspot & CSS Preview** — Step through animation frames (`Space` to play/pause, `↑`/`↓` to switch cursors), switch stage backdrops (`Mist` / `Light` / `Dark` / `Grid`), click to adjust hotspots, and copy CSS cursor rules.
- **Install-Ready Archive** — Outputs XCursor 1.0 binaries (not native Hyprcursor), `index.theme`, `metadata.json`, optional `extras/` (only created when there are unmapped cursors or duplicate-role overflows), and a safe **Bash** `install.sh` script (`#!/usr/bin/env bash`).

---

## Quick Start: Install Exported Theme on Linux

Extract the downloaded archive and run `install.sh` so compatibility symlinks are preserved:

```bash
unzip "MyTheme-Linux.zip" && cd "MyTheme-Linux"
bash ./install.sh
```

Themes install to `${XDG_DATA_HOME:-$HOME/.local/share}/icons/<ThemeName>/`. `install.sh` is a Bash script that validates the destination path, prompts `[y/N]` before overwriting, saves timestamped backups in `${ICONS_DIR}/.nekocurx-backups/`, swaps files safely via a staging directory with `trap` cleanup, and supports `-f`/`--force` and `-h`/`--help`.

### Hyprland / Wayland

```bash
hyprctl setcursor "MyTheme" 32
```

Persist in `~/.config/hypr/hyprland.conf`:

```ini
env = XCURSOR_THEME,MyTheme
env = XCURSOR_SIZE,32
```

### GNOME / GTK / Flatpak

```bash
gsettings set org.gnome.desktop.interface cursor-theme 'MyTheme'
gsettings set org.gnome.desktop.interface cursor-size 32
flatpak override --user --filesystem=xdg-data/icons:ro
```

### KDE Plasma

```bash
plasma-apply-cursortheme "MyTheme" --size 32
```

---

## Local Development & Testing

```bash
npm install
npm run dev
```

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js dev server on port `3000` |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest unit & integration tests |
| `npm run build` | Build static export into `out/` |
| `npm run test:e2e` | Run Playwright E2E tests against `out/` |

Validate an exported archive on Linux (from a clone of this repository — this helper script is not bundled inside the exported ZIP):

```bash
./scripts/verify-xcursor-native.sh "MyTheme-Linux.zip"
```

---

## Deployment

NekoCurX exports statically (`output: "export"`, `trailingSlash: true`, `images: { unoptimized: true }`) in `next.config.ts`.

- **Vercel:** Import the repository with the default **Next.js** preset (no `NEXT_PUBLIC_BASE_PATH` needed). Optionally set `NEXT_PUBLIC_SITE_URL` for a custom domain.
- **GitHub Pages (optional):** Build with `NEXT_PUBLIC_BASE_PATH=/<repo-name> npm run build` and deploy `out/` (`public/.nojekyll` is already included).

`.github/workflows/ci.yml` runs two jobs: `verify` (lint, typecheck, Vitest unit/integration tests, and the static production build) and `e2e` (Playwright tests against the built `out/` export).

## Privacy

Conversion runs directly in your browser and files are not uploaded to a server.

To verify locally:

1. Open Browser DevTools → **Network** → filter by **Fetch/XHR** and enable **Preserve log**.
2. Import your cursor files, inspect/edit hotspots, and export the theme ZIP — confirm **0** external requests contain your files.
3. The only legitimate `fetch` request is `GET /demo/demo-theme.zip` when you click **Try Demo** / **Demo Theme**.

## License

MIT License. See [LICENSE](LICENSE) for details.
