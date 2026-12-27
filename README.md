<div align="center">
  <img src="public/nekocurx-logo.svg" width="320" alt="NekoCurX" />

  <p>
    Convert Windows <code>.ani</code>, <code>.cur</code>, <code>.ico</code>, and <code>.zip</code> cursor themes into Linux <strong>XCursor 1.0</strong> packs with a non-destructive micro-editor, entirely in your browser.
  </p>

  <p>
    <a href="https://nekocurx.vercel.app"><img src="https://img.shields.io/badge/Live_Demo-nekocurx.vercel.app-2B59FF?style=flat-square&labelColor=111318" alt="Live Demo" /></a>
    <a href="https://github.com/AikoAii/NekoCurX/actions/workflows/ci.yml"><img src="https://github.com/AikoAii/NekoCurX/actions/workflows/ci.yml/badge.svg?style=flat-square" alt="CI" /></a>
    <a href="https://github.com/AikoAii/NekoCurX/releases/tag/v1.3.0"><img src="https://img.shields.io/badge/Release-v1.3.0-FFD23F?style=flat-square&labelColor=111318" alt="Release v1.3.0" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-115E59?style=flat-square&labelColor=111318" alt="License: MIT" /></a>
  </p>
</div>

---

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/workspace-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/workspace-light.png" />
    <img src="docs/screenshots/workspace-light.png" alt="NekoCurX workspace in Light and Dark mode with Inspect panel and Effects controls" />
  </picture>
</p>

| Slot Board & Floating PiP Preview | Desktop Simulator (`24–64px` + Mirror) |
| :---: | :---: |
| <img src="docs/screenshots/slotboard-pip.png" alt="NekoCurX 15-role Slot Board with active Floating Picture-in-Picture cursor preview" /> | <img src="docs/screenshots/desktop-sim.png" alt="NekoCurX Desktop Simulator testing all 15 XCursor roles live over dark wallpaper" /> |

## Key Features

- **Direct binary & archive import:** Decodes `.ani`, `.cur`, `.ico`, `install.inf`, folders, and `.zip` packs with clean theme/author parsing and pre-read guardrails.
- **3-layer role detection & Slot Board:** Maps **15** canonical roles and **79** compatibility symlinks (`EN/ID/JP/CN` suggestions) with drag-and-drop and 1-click `.ani` duplicate cleanup.
- **Multi-size scaling & dark-mode survival:** Synthesizes `24/32/48/64/96px` with `Pad`/`Stretch`, `Scale2x`, **Auto Outline**, **Invert RGB**, inline backdrop switcher, and contrast hints.
- **Non-destructive micro-editor:** Speed presets, `normal`/`reverse`/`ping-pong` loops, frame exclusion, delay overrides (`≥ 16 ms`), **Auto-Trim**, **Onion-Skin**, and **Compare Raw** (`Before / After`).
- **Floating PiP & Desktop Simulator:** Live Picture-in-Picture preview across `Inspect` scroll and `Slot Board`, plus a 15-role **Desktop Simulator** with `24 | 32 | 48 | 64px` and **Mirror** toggles.
- **Linux, Web & sharing exports:** Exports XCursor 1.0 ZIPs (with DE-aware `install.sh` / `uninstall.sh` for 7 targets including **Niri**), **Preview Sheet PNG**, and **Web Cursor Pack ZIP**.
- **Undo/Redo & opt-in local recovery:** Bounded 50-step Undo/Redo, Project Settings JSON `v3`, and optional **IndexedDB Session Recovery** (`OFF` by default, `50 MB` cap).

## Quick Start

1. Open [nekocurx.vercel.app](https://nekocurx.vercel.app), drop your cursor `.zip`/folder, or click **Try Demo** (`Shima Rin`).
2. Adjust hotspots, scaling, effects, or animation timing, then check **Pre-flight** in the **Export** tab and download `<id>-Linux.zip`.
3. Extract and install:

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh
```

See [docs/install.md](docs/install.md) for **Hyprland**, **Niri**, **GNOME**, **KDE Plasma**, **X11**, **Flatpak**, **NixOS / Immutable**, and `uninstall.sh --restore-backup`.

## Documentation

- [Install Guide](docs/install.md) — 7 Linux targets, rollback, and troubleshooting
- [User Guide](docs/guide.md) — Full `v1.3.0` features, pipeline diagram, formats, naming, and browser notes
- [Development & Benchmarks](docs/development.md) — Scripts, test counts, benchmark table, and repo layout
- [Changelog](CHANGELOG.md) — Release history (`v1.3.0` → `v1.0.0`)
- [Design System](DESIGN.md) — Color-blocking tokens and accessibility specs

## Privacy & Security

All parsing, previewing, and packaging run locally inside your browser with Web Workers — zero files or metadata are uploaded. Optional **Session Recovery** defaults to `OFF` and stores non-demo state solely in your browser's local IndexedDB (`50 MB` cap). Learn how to verify zero uploads in [Privacy & Security](docs/guide.md#privacy--security).

## Credits & License

Built-in **Shima Rin** demo theme (`15` animated `.ani` cursors) by [AikoAii](https://github.com/AikoAii). Questions or bugs? Open a report on [GitHub Issues](https://github.com/AikoAii/NekoCurX/issues).

Released under the [MIT License](LICENSE) © 2026 Nur Aiko.
