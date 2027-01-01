export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "supported-files",
    question: "What files can I convert?",
    answer:
      "You can import Windows cursor files (.ani, .cur, .ico), install.inf files, folders, and .zip archives, plus PNG, GIF, WebP images and existing Linux XCursor files. For .rar or .7z packs, extract them locally first.",
  },
  {
    id: "privacy-uploads",
    question: "Are my files uploaded anywhere?",
    answer:
      "No. Everything runs locally in your browser and your files never leave your device. Optional Session Recovery is off by default and only saves a copy in your browser if you turn it on.",
  },
  {
    id: "animations-preserved",
    question: "Are animations preserved?",
    answer:
      "Yes. Animated cursors keep their frame order and timing during conversion. If you want to adjust playback speed, loops, or individual frames, open Advanced Tools.",
  },
  {
    id: "how-to-install",
    question: "How do I install my cursor theme?",
    answer:
      "Download the exported .zip, extract it, and run bash ./install.sh inside the folder. Check the Install Guide above for setup commands on Hyprland, Niri, GNOME, KDE Plasma, X11, Flatpak, and NixOS.",
  },
  {
    id: "blurry-or-large",
    question: "Why does my cursor look blurry or too large?",
    answer:
      "Many Windows cursor packs only include a single 32px size, which can scale unevenly on high-resolution screens. Keep Linux-Friendly Scaling enabled and match your desktop's cursor size setting, or tune scaling options in Advanced Tools.",
  },
  {
    id: "apps-old-cursor",
    question: "Why do some applications still show the old cursor?",
    answer:
      "Apps such as Firefox, Electron, and Flatpak can read separate cursor settings from your desktop. Follow the Install Guide to set your default theme and overrides, then restart already-open apps.",
  },
  {
    id: "offline-and-mobile",
    question: "Can I use NekoCurX offline or on mobile?",
    answer:
      "Once loaded in your browser, conversion works offline using your browser cache (no Service Worker or app install required). Mobile browsers support importing and exporting .zip or single files, while folder import and install.sh require a Linux desktop.",
  },
];
