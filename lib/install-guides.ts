import { safeFolderName } from "@/lib/nkx/theme-builder";

export type InstallTargetId = "hyprland" | "gnome" | "kde" | "x11";

export interface InstallTargetDefinition {
  id: InstallTargetId;
  label: string;
  shortLabel: string;
  steps: string[];
  note: string;
  buildQuickCommands: (safeName: string) => string[];
  buildGuideCode: (safeName: string) => string;
}

/** Double-quote escaping for bash snippets shown in UI copy blocks. */
export function quoteShellArg(value: string): string {
  return `"${value.replace(/(["\\$`])/g, "\\$1")}"`;
}

/** Single-quote escaping for gsettings literal strings shown in UI copy blocks. */
function quoteSingleShellArg(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function unzipAndEnterLines(safeName: string): string[] {
  const folderName = `${safeName}-Linux`;
  const zipFileName = `${folderName}.zip`;
  return [
    `unzip ${quoteShellArg(zipFileName)} && cd ${quoteShellArg(folderName)}`,
    "bash ./install.sh",
  ];
}

export const INSTALL_TARGETS: InstallTargetDefinition[] = [
  {
    id: "hyprland",
    label: "Hyprland / Wayland",
    shortLabel: "Hyprland",
    steps: [
      "Extract the ZIP archive and run install.sh to copy files into ~/.local/share/icons/ with symlinks intact.",
      "Apply immediately with hyprctl setcursor, then save XCURSOR_THEME and XCURSOR_SIZE in hyprland.conf.",
      "Match the theme in nwg-look so GTK apps follow the same cursor.",
    ],
    note: "Note: Hyprland prioritizes HYPRCURSOR_THEME over XCURSOR_THEME. If another theme stays active, unset HYPRCURSOR_THEME or match the cursor size across GTK/Qt.",
    buildQuickCommands: (safeName) => [
      ...unzipAndEnterLines(safeName),
      `hyprctl setcursor ${quoteShellArg(safeName)} 32`,
    ],
    buildGuideCode: (safeName) =>
      [
        ...unzipAndEnterLines(safeName),
        "",
        "# Apply immediately in the current session",
        `hyprctl setcursor ${quoteShellArg(safeName)} 32`,
        "",
        "# Persist in ~/.config/hypr/hyprland.conf",
        `env = XCURSOR_THEME,${safeName}`,
        "env = XCURSOR_SIZE,32",
      ].join("\n"),
  },
  {
    id: "gnome",
    label: "GNOME / GTK",
    shortLabel: "GNOME",
    steps: [
      "Extract the ZIP archive and run bash ./install.sh to preserve Unix symlinks.",
      "Set the active theme via gsettings, GNOME Tweaks, or nwg-look.",
      "Log out and back in if open apps keep the previous cursor cached.",
    ],
    note: "Note: For X11/XWayland fallback apps, also set Inherits=MyTheme inside ~/.icons/default/index.theme.",
    buildQuickCommands: (safeName) => [
      ...unzipAndEnterLines(safeName),
      `gsettings set org.gnome.desktop.interface cursor-theme ${quoteSingleShellArg(safeName)}`,
      "gsettings set org.gnome.desktop.interface cursor-size 32",
    ],
    buildGuideCode: (safeName) =>
      [
        ...unzipAndEnterLines(safeName),
        "",
        "# Activate via gsettings",
        `gsettings set org.gnome.desktop.interface cursor-theme ${quoteSingleShellArg(safeName)}`,
        "gsettings set org.gnome.desktop.interface cursor-size 32",
        "",
        "# Optional: allow Flatpak apps to read user icons",
        "flatpak override --user --filesystem=xdg-data/icons:ro",
      ].join("\n"),
  },
  {
    id: "kde",
    label: "KDE Plasma",
    shortLabel: "KDE",
    steps: [
      "Extract the ZIP archive and execute bash ./install.sh.",
      "Select the theme under System Settings → Colors & Themes → Cursors.",
      "Or apply from a terminal with plasma-apply-cursortheme.",
    ],
    note: "Note: Set the Inherits field in the Export tab (for example Breeze or Adwaita) so missing shapes fall back cleanly.",
    buildQuickCommands: (safeName) => [
      ...unzipAndEnterLines(safeName),
      `plasma-apply-cursortheme ${quoteShellArg(safeName)} --size 32`,
    ],
    buildGuideCode: (safeName) =>
      [
        ...unzipAndEnterLines(safeName),
        "",
        "# Apply in KDE Plasma",
        `plasma-apply-cursortheme ${quoteShellArg(safeName)} --size 32`,
      ].join("\n"),
  },
  {
    id: "x11",
    label: "X11 / General",
    shortLabel: "X11",
    steps: [
      "Extract the ZIP archive and run bash ./install.sh to install into ${XDG_DATA_HOME:-$HOME/.local/share}/icons/.",
      "Configure ~/.icons/default/index.theme and ~/.Xresources.",
      "Reload resources with xrdb -merge ~/.Xresources, then log out and back in.",
    ],
    note: "Note: From a clone of the repository on Linux, you can validate any exported archive with ./scripts/verify-xcursor-native.sh \"MyTheme-Linux.zip\" (this script is not included inside the exported ZIP).",
    buildQuickCommands: (safeName) => [
      ...unzipAndEnterLines(safeName),
      `printf 'Xcursor.theme: %s\\nXcursor.size: 32\\n' ${quoteSingleShellArg(safeName)} >> ~/.Xresources && xrdb -merge ~/.Xresources`,
    ],
    buildGuideCode: (safeName) =>
      [
        ...unzipAndEnterLines(safeName),
        "",
        "# ~/.Xresources",
        `Xcursor.theme: ${safeName}`,
        "Xcursor.size: 32",
        "",
        "xrdb -merge ~/.Xresources",
      ].join("\n"),
  },
];

export const XCURSOR_FORMAT_NOTE =
  "Exports XCursor 1.0 themes (not native Hyprcursor format).";

export function getInstallTarget(
  targetId: InstallTargetId
): InstallTargetDefinition {
  return (
    INSTALL_TARGETS.find((t) => t.id === targetId) ?? INSTALL_TARGETS[0]
  );
}

export function buildQuickInstallCommand(
  targetId: InstallTargetId,
  themeName: string
): string {
  const safeName = safeFolderName(themeName);
  return getInstallTarget(targetId).buildQuickCommands(safeName).join("\n");
}
