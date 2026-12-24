# NekoCurX

Convert Windows cursor themes (`.ani` / `.cur` / `.ico`) into Linux XCursor themes directly in the browser.

<p align="center">
  <img src="public/logo.webp" width="372" alt="NekoCurX">
</p>

NekoCurX is a 100% client-side **Next.js 15** web application migrated from the original C++20 CLI (`libXcursor`/CMake). All binary parsing, High-DPI scaling, pre-flight validation, and **XCursor 1.0** encoding run locally in your browser — nothing is uploaded to a server.

---

## Features

- **Binary `.ani` (RIFF/ACON) & `.cur`/`.ico` parsing** — 32/24/8/4/1-bit BMP (bottom-up & top-down, legacy alpha-0 AND-mask fallback) and embedded PNG frames, with strict bounds checks (`MAX_ANI_STEPS` and unique frame references).
- **Automatic role detection** — reads `install.inf` (`[Strings]` / `[Strings.*]`, UTF-8, UTF-16LE/BE, or Windows-1252 with `%key%` substitution) plus Windows filename heuristics from `assets/compat_aliases.json`.
- **Tabbed `Inspect` / `Export` workspace** — desktop two-column studio with sticky tabbed panel (`Inspect | Export`) and responsive mobile switcher (`List | Inspect | Export`), quick search when loading more than 12 cursors, and accessible keyboard tab navigation.
- **Click-to-set Hotspot Editor** — live animated preview with backdrop switcher, pixel grid toggle, `#e11d48` crosshair reticle, click-to-place hotspot editing, and numeric X/Y steppers that update exported sizes proportionally.
- **Live CSS Cursor Playground** — tests the active cursor frame directly in the browser using a safe PNG `data:` URL (`<= 128px`, no timer spam).
- **Scaling Algorithm Selector (`Bilinear` / `Nearest` / `Bicubic`)** — normalizes High-DPI cursors (`32`, `48`, `64px`) using premultiplied-alpha interpolation with `[0, 255]` clamping and zeroed RGB when `alpha === 0` to prevent dark halos or overshoot.
- **Pre-flight Check** — validates mapped roles, missing standard cursors, unmapped extras, and hotspot bounds before packaging.
- **Web Worker Pipeline** — offloads batch decoding and `.zip` / XCursor encoding off the main thread with progress feedback and an automatic main-thread fallback if a Worker fails to load.
- **Linux XCursor 1.0 Export** — outputs `cursors/`, `extras/` (for unmapped cursors), `index.theme`, `metadata.json`, and an idempotent POSIX `install.sh` supporting `XDG_DATA_HOME`.
- **Built-in Demo Theme** — loads synthetic binary `.cur`/`.ani` cursors and `install.inf` so you can explore the full pipeline immediately.

---

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Scripts & Testing

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js dev server on `0.0.0.0:3000` |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest unit & integration pipeline tests (`tests/unit/*`, `tests/integration/*`) |
| `npm run test:e2e` | Run Playwright E2E tests against the static export `out/` |
| `npm run build` | Build static export into `out/` |

> **Tip:** Run `npm run build` before `npm run test:e2e` so Playwright serves the latest static export from `out/` via `scripts/serve-out.mjs`.

---

## Deployment (Vercel)

NekoCurX is configured as a static export (`output: "export"`, `trailingSlash: true`, `images: { unoptimized: true }`) in `next.config.ts`.

1. Import the repository into **Vercel**.
2. Keep the default **Next.js** Framework Preset (no `NEXT_PUBLIC_BASE_PATH` env var required).
3. Deploy — Vercel builds and serves the static export directly at your root domain.

`.github/workflows/ci.yml` runs lint, typecheck, unit/integration tests, and the production static build on every push and pull request to `main`.

> **Optional — GitHub Pages subpath:** `public/.nojekyll` is kept in the repository if you ever deploy `out/` to GitHub Pages. Build with `NEXT_PUBLIC_BASE_PATH=/<repo-name> npm run build` (matching exact repository name casing) and upload the `out/` directory.

---

## Installing an Exported Theme on Linux

Extract the downloaded `.zip` archive and run `install.sh` so all compatibility symlinks and permissions are applied reliably:

```bash
unzip MyTheme-Linux.zip
cd MyTheme-Linux
chmod +x install.sh
./install.sh
```

Themes are installed to `${XDG_DATA_HOME:-$HOME/.local/share}/icons/<ThemeName>/`.

### Activating on Hyprland (Wayland)

Apply immediately in a running session:

```bash
hyprctl setcursor MyTheme 24
```

Or persist it in `~/.config/hypr/hyprland.conf`:

```ini
env = XCURSOR_THEME,MyTheme
env = XCURSOR_SIZE,24
```

(Reload Hyprland or log back in; for GTK/Qt apps, also select `MyTheme` in your appearance settings or `gsettings set org.gnome.desktop.interface cursor-theme 'MyTheme'`.)

### Native Linux Cross-Check (Optional)

Validate any exported archive on Linux with:

```bash
./scripts/verify-xcursor-native.sh MyTheme-Linux.zip
```

It checks archive permissions (`unzip -l`), binary magic (`file`), and optionally inspects image chunks with `xcur2png` if installed.

---

## License

MIT License. See `LICENSE` for details.
