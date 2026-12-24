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
      "Why does Hyprland ignore my new theme or show Adwaita on some shapes?",
    answer:
      "Hyprland checks hyprcursor themes before XCursor, so an active HYPRCURSOR_THEME can override XCURSOR_THEME. Unset it or match the theme when using XCursor packs. Missing cursor shapes fall back to whatever theme is set in the Inherits field on the Export tab.",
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
      "Unmapped cursor files are converted and kept in extras/ instead of being dropped. install.sh is included because browsers cannot write directly to ~/.local/share/icons/ and unzip tools can lose POSIX symlinks. For multi-variant .zip packs containing several .inf files, NekoCurX loads the shallowest variant — extract a subfolder manually to convert a different one.",
  },
];
