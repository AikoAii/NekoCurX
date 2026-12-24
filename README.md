<p align="center">
  <img src="public/logo.webp" width="360" alt="NekoCurX" />
</p>

<h1 align="center">NekoCurX</h1>

<p align="center">
  Convert Windows cursor themes (<code>.ani</code> / <code>.cur</code> / <code>.ico</code> / <code>.zip</code>) into Linux <strong>XCursor 1.0</strong> themes — 100% client-side in your browser.
</p>

<p align="center">
  <a href="https://github.com/aikoaii/nekocurx/actions/workflows/ci.yml"><img src="https://github.com/aikoaii/nekocurx/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-2563eb.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Next.js-15-122033.svg" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/100%25-Client--Side-1d4ed8.svg" alt="100% Client-Side" />
</p>

<p align="center">
  <a href="https://nekocurx.vercel.app"><strong>Live App</strong></a>
  ·
  <a href="https://github.com/aikoaii/nekocurx/issues"><strong>Report an Issue</strong></a>
  ·
  <a href="public/llms.txt"><strong>llms.txt</strong></a>
</p>

---

## Preview

| Open-Canvas Hero | Inspect Workspace (`Busy.ani`) |
| :---: | :---: |
| ![NekoCurX open-canvas hero](docs/screenshots/hero.png) | ![NekoCurX Inspect workspace showing Busy.ani](docs/screenshots/workspace.png) |

<p align="center">
  <img src="docs/screenshots/export.png" width="760" alt="NekoCurX Export tab with scaling filter selector and Pre-flight Check" />
</p>

---

## Features

- **Direct `.zip`, folder, & file import** — drop or select `.ani`, `.cur`, `.ico`, `.inf`, full theme folders, or `.zip` archives with built-in zip-bomb/memory guards (50 MB archive / 512 entries / 16 MB per file / 128 MB total), automatic `__MACOSX/` and OS junk filtering, and friendly warnings for unsupported `.rar`/`.7z` or nested archives.
- **Binary `.ani` (RIFF/ACON) & `.cur`/`.ico` parsing** — decodes 32/24/8/4/1-bit BMP frames (bottom-up and top-down, with legacy alpha-0 AND-mask fallback) and embedded PNG frames, enforcing strict sequence bounds (`MAX_ANI_STEPS` and unique frame references).
- **Automatic role detection** — reads `install.inf` (`[Strings]` / `[Strings.*]`, UTF-8, UTF-16LE/BE, or Windows-1252 with `%key%` substitution) and applies Windows filename alias heuristics from `assets/compat_aliases.json`.
- **High-DPI normalization (`Bilinear` / `Nearest` / `Bicubic`)** — synthesizes missing `32`, `48`, and `64px` sizes in premultiplied-alpha space with `[0, 255]` clamping and zeroed RGB at `alpha === 0` to prevent dark halos or overshoot.
- **Click-to-set Hotspot Editor** — live animated preview with backdrop toggle, pixel grid, crosshair reticle, click-to-place hotspot editing, and numeric X/Y steppers that update exported sizes proportionally.
- **Live CSS Cursor Playground** — preview the active cursor frame directly inside the page via a safe PNG `data:` URL (`<= 128px`, no timer spam).
- **Pre-flight Check** — validates mapped roles, missing standard cursors, unmapped extras, and hotspot bounds before packaging.
- **Web Worker Pipeline** — offloads batch decoding and `.zip` / XCursor encoding off the main thread with progress feedback and an automatic main-thread fallback if a Worker fails to load.
- **Linux XCursor 1.0 ZIP Export** — outputs `cursors/`, `extras/` (for unmapped cursors), `index.theme`, `metadata.json`, and an idempotent POSIX `install.sh` targeting `XDG_DATA_HOME`.
- **Built-in Demo Theme** — loads real synthetic binary `.cur`/`.ani` cursors and `install.inf` so you can explore the full pipeline without local files.

---

## Quick Start: Install Exported Theme on Linux / Hyprland

Extract the downloaded `.zip` archive and run `install.sh` so all compatibility symlinks and permissions are applied reliably:

```bash
unzip MyTheme-Linux.zip
cd MyTheme-Linux
bash ./install.sh
```

Themes are installed to `${XDG_DATA_HOME:-$HOME/.local/share}/icons/<ThemeName>/`.

### Hyprland (Wayland)

Apply immediately in the current session:

```bash
hyprctl setcursor MyTheme 24
```

Persist it in `~/.config/hypr/hyprland.conf`:

```ini
env = XCURSOR_THEME,MyTheme
env = XCURSOR_SIZE,24
```

### GTK / GNOME / nwg-look

- **GUI:** open **`nwg-look`** (or your desktop appearance settings) and select `MyTheme`.
- **CLI (GTK/GNOME):**

```bash
gsettings set org.gnome.desktop.interface cursor-theme 'MyTheme'
gsettings set org.gnome.desktop.interface cursor-size 24
```

---

## Local Development & Testing

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js dev server on port `3000` |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest unit & integration tests (`tests/unit/*`, `tests/integration/*`) |
| `npm run build` | Build static export into `out/` |
| `npm run test:e2e` | Run Playwright E2E tests against `out/` (via `scripts/serve-out.mjs`) |

> **Tip:** Run `npm run build` before `npm run test:e2e` so Playwright verifies the latest static export.

### Native Linux Cross-Check (Optional)

Validate any exported `.zip` archive on Linux:

```bash
./scripts/verify-xcursor-native.sh MyTheme-Linux.zip
```

Checks archive permissions (`unzip -l`), binary magic (`file`), and optionally inspects image chunks with `xcur2png` when available.

---

## Deployment

### Vercel (Recommended)

NekoCurX is configured as a static export (`output: "export"`, `trailingSlash: true`, `images: { unoptimized: true }`) in `next.config.ts`.

1. Import the repository into **Vercel**.
2. Keep the default **Next.js** Framework Preset (no `NEXT_PUBLIC_BASE_PATH` env var required).
3. *(Optional)* Set `NEXT_PUBLIC_SITE_URL` if deploying to a custom domain so canonical URLs, `sitemap.xml`, `robots.txt`, Open Graph tags, and JSON-LD point to your domain (defaults to `https://nekocurx.vercel.app`).
4. Deploy.

`.github/workflows/ci.yml` runs `npm ci`, lint, typecheck, unit/integration tests, and the production static build on every push and pull request to `main`.

> **Optional — GitHub Pages subpath:** `public/.nojekyll` is kept in the repository if you ever host `out/` on GitHub Pages. Build with `NEXT_PUBLIC_BASE_PATH=/<repo-name> npm run build` (matching exact repository name casing) and upload `out/`.

---

## Privacy

All cursor parsing, scaling, hotspot editing, pre-flight checks, and XCursor/ZIP encoding execute locally in your browser using client-side TypeScript and Web Workers. **Zero files are uploaded to any server.**

## Migration Note

NekoCurX began as a C++20 CLI utility (`libXcursor`/CMake) and was migrated to a 100% client-side Next.js 15 web studio so Windows and Linux users can convert, inspect, and verify cursor themes visually without compiling native tooling.

## License

MIT License. See [LICENSE](LICENSE) for details.
