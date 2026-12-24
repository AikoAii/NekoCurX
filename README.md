# NekoCurX

Convert Windows cursor themes (`.ani` / `.cur` / `.ico`) into Linux XCursor themes directly in the browser.

<p align="center">
  <img src="public/logo.webp" width="372" alt="NekoCurX">
</p>

NekoCurX is a 100% client-side **Next.js 15** web application migrated from the original C++20 CLI (`libXcursor`/CMake). It parses Windows binary cursor files locally in your browser, detects cursor roles from `install.inf` (UTF-8, UTF-16LE/BE, or Windows-1252 with `%key%` variable substitution) and filename aliases, normalizes High-DPI cursors (`32`, `48`, `64px`), encodes valid **XCursor 1.0** premultiplied ARGB32 binaries, and exports a ready-to-install `.zip` archive with an idempotent POSIX `install.sh` script.

---

## Features

- **Binary `.ani` (RIFF/ACON) & `.cur`/`.ico` parsing** — 32/24/8/4/1-bit BMP (bottom-up & top-down, legacy alpha-0 AND-mask fallback) and embedded PNG frames
- **Automatic role detection** — `install.inf` `[Strings]` / `[Strings.*]` mapping + Windows filename heuristics via `assets/compat_aliases.json`
- **Live animated inspector** — frame timeline, backdrop switcher, hotspot reticle, pixel grid toggle, and standalone XCursor binary download
- **High-DPI normalization** — `--linux-friendly` multi-size downscaling (`32`, `48`, `64px`) with proportional clamped hotspots
- **Linux XCursor 1.0 export** — generates `cursors/`, `extras/` (when unmapped cursors exist), `index.theme`, `metadata.json`, and `install.sh` supporting `XDG_DATA_HOME`
- **Built-in Demo Theme** — loads synthetic real binary `.cur`/`.ani` cursors + `install.inf` to exercise the full pipeline immediately

---

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js dev server on `0.0.0.0:3000` |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest unit & integration pipeline tests |
| `npm run test:e2e` | Run Playwright E2E tests against static export `out/` |
| `npm run build` | Build static export into `out/` |

---

## Static Export & GitHub Pages

`next.config.ts` is configured with `output: "export"`, `trailingSlash: true`, and `images: { unoptimized: true }`.

- **Local / root domain:** leave `NEXT_PUBLIC_BASE_PATH` unset (`""`).
- **GitHub Pages subpath:** set `NEXT_PUBLIC_BASE_PATH` to match your repository path casing (for example, `https://aikoaii.github.io/NekoCurX/`):

```bash
NEXT_PUBLIC_BASE_PATH=/NekoCurX npm run build
```

Deploy the generated `out/` directory to GitHub Pages.

---

## Installing an Exported Theme on Linux

Extract the downloaded `.zip` archive and run `install.sh` so all compatibility symlinks and permissions are applied reliably (even if extracted with a non-POSIX archive tool):

```bash
unzip MyTheme-Linux.zip
cd MyTheme-Linux
chmod +x install.sh
./install.sh
```

Themes are installed to `${XDG_DATA_HOME:-$HOME/.local/share}/icons/<ThemeName>/`.

---

## Native Linux Cross-Check (Optional)

You can validate any exported archive on Linux with:

```bash
./scripts/verify-xcursor-native.sh MyTheme-Linux.zip
```

It checks archive permissions (`unzip -l`), binary magic (`file`), and optionally inspects image chunks with `xcur2png` if installed.

---

## License

MIT License. See `LICENSE` for details.
