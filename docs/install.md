[← Back to README](../README.md)

# Installation Guide

NekoCurX exports **XCursor 1.0** binary themes (**not** native Hyprcursor format) covering **15** canonical roles and **79** compatibility symlinks defined in [`assets/compat_aliases.json`](../assets/compat_aliases.json).

All examples below use the demo theme slug **`Shima-Rin`**. Replace it with your own normalized **Folder / CLI ID** if different.

---

## Standard Install & Uninstall

Every exported `<id>-Linux.zip` includes hardened Bash scripts (`#!/usr/bin/env bash`) that install to `${XDG_DATA_HOME:-$HOME/.local/share}/icons/<id>/` with symlinks intact:

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh
```

`install.sh` prints available sizes, backs up any existing installation under `.nekocurx-backups/`, performs an atomic staging swap (`mktemp -d`), and prints desktop-specific activation commands tailored to Hyprland, Niri, GNOME, KDE Plasma, or a multi-DE fallback.

To remove a theme or roll back to the newest backup snapshot:

```bash
bash ./uninstall.sh                  # Interactive uninstall (prompts [y/N])
bash ./uninstall.sh --restore-backup # Atomically restore newest .nekocurx-backups/ snapshot
bash ./uninstall.sh --force          # Non-interactive uninstall
bash ./uninstall.sh --help           # Show installer/uninstaller CLI options
```

Both `install.sh` and `uninstall.sh` support `-f` / `--force` and `-h` / `--help`.

---

## Desktop Environment Setup (7 Targets)

### Hyprland / Wayland

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh

# Apply immediately in the current session
hyprctl setcursor "Shima-Rin" 32
```

Persist in `~/.config/hypr/hyprland.conf`:

```ini
env = XCURSOR_THEME,Shima-Rin
env = XCURSOR_SIZE,32
```

Match the theme in `nwg-look` so GTK applications follow the same cursor.

> **Note:** Hyprland prioritizes `HYPRCURSOR_THEME` over `XCURSOR_THEME`. If another theme stays active, unset `HYPRCURSOR_THEME` or match cursor sizes across GTK/Qt.

### Niri / Wayland

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh
```

Add the `cursor` block to `~/.config/niri/config.kdl`:

```kdl
cursor {
    xcursor-theme "Shima-Rin"
    xcursor-size 32
}
```

Validate syntax before saving/reloading (Niri reloads `config.kdl` automatically on save):

```bash
niri validate
```

> **Note:** Niri loads XCursor themes directly from `cursor { ... }` in `config.kdl`. Set the same theme via `gsettings` or `nwg-look` if GTK or XWayland apps show a different cursor.

### GNOME / GTK

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh

gsettings set org.gnome.desktop.interface cursor-theme 'Shima-Rin'
gsettings set org.gnome.desktop.interface cursor-size 32
```

You can also select the theme in **GNOME Tweaks** or `nwg-look`. Log out and back in if open apps keep the previous cursor cached.

> **Note:** For X11/XWayland fallback apps, also set `Inherits=Shima-Rin` inside `~/.icons/default/index.theme`. If Flatpak apps show the default cursor, see [Flatpak](#flatpak) below.

### KDE Plasma

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh

plasma-apply-cursortheme "Shima-Rin" --size 32
```

Alternatively, open **System Settings → Colors & Themes → Cursors** and select the theme.

> **Note:** Set the `Inherits` field in the Export tab (for example `Breeze` or `Adwaita`) so any missing cursor shapes fall back cleanly.

### X11 / General

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh

printf 'Xcursor.theme: %s\nXcursor.size: 32\n' 'Shima-Rin' >> ~/.Xresources
xrdb -merge ~/.Xresources
```

Configure `~/.icons/default/index.theme` with `Inherits=Shima-Rin` for apps that read the default fallback theme, then log out and back in.

> **Note:** From a clone of this repository on Linux, you can verify any exported archive with:
> `./scripts/verify-xcursor-native.sh "Shima-Rin-Linux.zip"`
> (This verification script is a repo helper and is not bundled inside the exported ZIP.)

### Flatpak

Sandboxed Flatpak apps cannot read `~/.local/share/icons` unless granted read-only access:

```bash
unzip Shima-Rin-Linux.zip && cd Shima-Rin-Linux
bash ./install.sh

# Grant sandboxed Flatpak apps read-only access to user icons
flatpak override --user --filesystem=xdg-data/icons:ro

# Revert this override later if needed
flatpak override --user --nofilesystem=xdg-data/icons:ro
```

Restart open Flatpak apps after applying the override. Useful on Ubuntu, Fedora, SteamOS, Bazzite, and Silverblue whenever browsers or apps fall back to Adwaita.

### NixOS / Immutable

On immutable distros (**Fedora Silverblue**, **Kinoite**, **Bazzite**), `~/.local/share/icons` is writable — run `bash ./install.sh` and apply the Flatpak override above.

On **NixOS** with Home Manager (`home.nix`):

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

Run `home-manager switch` to activate the declarative store path across GTK, X11, and Wayland apps.

---

## Troubleshooting

- **Cursor reverts in Firefox, Discord, Electron, or Flatpak apps:** XWayland, GTK, Qt, and Flatpak read cursor configuration independently. Set `Inherits=<id>` in `~/.icons/default/index.theme`, run the matching `gsettings` command, and apply the [Flatpak](#flatpak) override.
- **Blurry or mismatched cursor size on Wayland / HiDPI:** Enable **Linux-Friendly Scaling** in the Export tab to synthesize `24`, `32`, `48`, `64`, and optional `96px` chunks (with opt-in upscaling and `Pad` / `Stretch` fit), then match `XCURSOR_SIZE` across compositor, GTK, and Qt configs.
- **Hyprland ignores the XCursor theme:** Hyprland checks `HYPRCURSOR_THEME` before `XCURSOR_THEME`. Unset `HYPRCURSOR_THEME` or match theme name and size.
- **Niri rejects config changes:** Run `niri validate` to check `~/.config/niri/config.kdl` syntax and confirm the `xcursor-theme` string matches the folder name inside `~/.local/share/icons/`.
- **Clicks feel slightly offset:** Toggle **Edit** on the preview stage inside the **Inspect** tab and click the exact tip or center pixel (or enter X/Y coordinates), then re-export.
- **Old cursor persists after reinstalling:** Log out and back in, or restart running apps that cache XCursor bitmaps.
