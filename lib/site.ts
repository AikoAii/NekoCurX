export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://nekocurx.vercel.app"
).replace(/\/$/, "");

export const REPO_URL = "https://github.com/AikoAii/NekoCurX";
export const AUTHOR_URL = "https://github.com/AikoAii";
export const TRAKTEER_URL = "https://trakteer.id/aikoaii";

export const SITE_NAME = "NekoCurX";

export const SITE_TITLE =
  "NekoCurX — Windows to Linux Cursor Converter";

export const SITE_DESCRIPTION =
  "Convert Windows .ani, .cur, .ico, and .zip cursor packs into Linux XCursor 1.0 themes for X11, Wayland, Hyprland, and Niri.";

export const ACCEPT_FILES =
  ".ani,.cur,.ico,.png,.gif,.webp,.inf,.zip,application/zip,application/x-zip-compressed";

/** Exact counts sourced from assets/compat_aliases.json */
export const COMPAT_ROLE_COUNT = 15;
export const COMPAT_SYMLINK_COUNT = 79;
