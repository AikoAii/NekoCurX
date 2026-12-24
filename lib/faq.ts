export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "privacy-uploads",
    question: "Are my files uploaded anywhere?",
    answer:
      "No. Conversion runs directly in your browser and files are not uploaded to a server.",
  },
  {
    id: "zip-rar-7z",
    question: "Can I drop a .zip pack directly? What about .rar or .7z?",
    answer:
      "Yes. You can drop or select .zip archives directly, with built-in limits of 50 MB archive size, 512 entries, 16 MB per entry, and 128 MB total extracted size while skipping __MACOSX/ and OS junk files. For .rar or .7z packs, extract them locally first and drop the folder or re-pack as .zip.",
  },
  {
    id: "apps-revert-cursor",
    question:
      "My cursor works on the desktop, so why does it revert in Firefox, Discord, Electron, or Flatpak apps?",
    answer:
      "XWayland, GTK, Qt, and Flatpak apps read cursor settings separately. Set the fallback theme in ~/.icons/default/index.theme, run gsettings set org.gnome.desktop.interface cursor-theme 'MyTheme' for GTK, and for Flatpak run flatpak override --user --filesystem=xdg-data/icons:ro. Log out and back in if running apps keep the old cursor cached.",
  },
  {
    id: "blurry-wayland-hidpi",
    question:
      "Why is my cursor blurry, too small, or oversized on Wayland / HiDPI?",
    answer:
      "Many Windows packs only contain a single 32px bitmap, which compositors scale unevenly under fractional or HiDPI scaling. Enabling multi-size scaling in Export generates 32, 48, and 64px sizes; match XCURSOR_SIZE across Hyprland, GTK, and Qt so apps render the same size.",
  },
  {
    id: "scaling-filter-choice",
    question: "Which scaling filter should I use: Nearest, Bilinear, or Bicubic?",
    answer:
      "Use Nearest for pixel-art or retro cursors to keep hard pixel edges. Use Bilinear as the default for smooth anti-aliased icons, or Bicubic for illustrated cursors when you want sharper edge definition.",
  },
  {
    id: "hyprland-ignore-adwaita",
    question:
      "Does NekoCurX export native Hyprcursor themes, and why might Hyprland ignore my new theme?",
    answer:
      "No — NekoCurX exports XCursor 1.0 themes, not native Hyprcursor format. Hyprland checks hyprcursor themes before XCursor, so an active HYPRCURSOR_THEME can override XCURSOR_THEME. Unset HYPRCURSOR_THEME or match the theme name and size when using XCursor packs; missing cursor shapes fall back to the Inherits field on the Export tab.",
  },
  {
    id: "hotspot-offset",
    question: "My clicks feel slightly off after converting. How do I fix the hotspot?",
    answer:
      "Open the cursor in the Inspect tab, toggle Edit on the preview stage, and click the exact tip or center pixel (or type X/Y coordinates). Re-export the theme archive after adjusting.",
  },
  {
    id: "extras-install-variants",
    question: "Why does the ZIP include extras/ and install.sh?",
    answer:
      "Unmapped cursor files are converted and kept in extras/ instead of being dropped, and extras/ is only created when unmapped cursors or duplicate-role overflows exist — those files are not automatically assigned to standard Linux roles. install.sh is a Bash script (#!/usr/bin/env bash) included because browsers cannot write to ~/.local/share/icons/ and unzip tools can lose Unix symlinks; it prompts before overwriting, backs up old themes to .nekocurx-backups/, uses a staging swap, and supports --force and --help. For multi-variant .zip packs with several .inf files, NekoCurX loads the shallowest variant — extract a subfolder manually to convert another.",
  },
  {
    id: "ani-animation-preserved",
    question: "Are .ani animations and frame timings preserved?",
    answer:
      "Yes. NekoCurX decodes RIFF/ACON animation chunks, honors optional seq frame ordering and per-step rate delays (falling back to the header jifRate or 10 jiffies if unset), converts Windows jiffies (1/60s) to rounded milliseconds with a minimum delay of 16 ms per frame, and writes each delay directly into the XCursor 1.0 binary.",
  },
  {
    id: "duplicate-roles",
    question: "What happens when two files share the same Linux cursor role?",
    answer:
      "Neither file is silently overwritten. The first valid cursor is written to cursors/<role>, while duplicates are saved in extras/ with a unique numeric suffix (such as _2, _3) and flagged in Pre-flight Check so you can reassign or remove them before exporting.",
  },
  {
    id: "offline-usage",
    question: "Can I use NekoCurX offline?",
    answer:
      "Yes, once the page finishes loading, conversion runs entirely inside your browser without contacting a server. To reopen it without an internet connection, rely on your browser cache or save the page locally — NekoCurX is a static web app without a Service Worker or PWA offline mode.",
  },
  {
    id: "folder-import-browsers",
    question: "Which browsers support folder import?",
    answer:
      "Folder picking and drag-and-drop rely on webkitdirectory and webkitGetAsEntry, which are supported in recent desktop versions of Chromium (Chrome, Edge, Brave), Firefox, and Safari. If folder selection is unavailable in your browser, pack the theme as a .zip archive as a universal fallback.",
  },
  {
    id: "mobile-compatibility",
    question: "Does NekoCurX work on mobile browsers?",
    answer:
      "Importing .zip archives or individual cursor files, previewing animations, editing hotspots, and exporting ZIPs all work in modern mobile browsers. Folder import and installing the exported XCursor theme with install.sh still need to be done on a Linux desktop.",
  },
];
