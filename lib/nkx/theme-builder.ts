import JSZip from "jszip";
import { compatAliases, sanitizeExtraName } from "./detector";
import { resolveEffectiveCursorAnimation } from "./effective-pipeline";
import { resolvePrimaryItemsByRole } from "./role-matcher";
import {
  quoteKdlString,
  safeFolderName,
  shQuote,
  stripIniLineBreaks,
} from "./shell-utils";
import { buildUninstallScript } from "./uninstall-script";
import { writeXcursor } from "./xcursor-writer";
import type {
  BuiltThemeSummary,
  LoadedCursorItem,
  ThemeBuildOptions,
} from "./types";

export { safeFolderName, shQuote };

function buildIndexTheme(
  name: string,
  comment: string,
  author: string,
  inherits?: string
): string {
  const finalName = stripIniLineBreaks(name) || "ConvertedTheme";
  const finalComment =
    stripIniLineBreaks(comment) || "Converted using NekoCurX";
  const cleanAuthor = stripIniLineBreaks(author);
  const cleanInherits = stripIniLineBreaks(inherits ?? "");

  const lines = [
    "[Icon Theme]",
    `Name=${finalName}`,
    `Comment=${finalComment}`,
  ];
  if (cleanInherits) {
    lines.push(`Inherits=${cleanInherits}`);
  }
  lines.push("", "[X-NekoCurX]");
  if (cleanAuthor && cleanAuthor !== "Unknown") {
    lines.push(`Author=${cleanAuthor}`);
  }
  lines.push("Generator=NekoCurX", "");
  return lines.join("\n");
}

function buildInstallScript(
  themeName: string,
  symlinkEntries: Array<{ primary: string; alias: string }>,
  exportedSizes: number[] = [32]
): string {
  const safeName = safeFolderName(themeName);
  const quotedId = shQuote(safeName);
  const kdlId = quoteKdlString(safeName);
  const uniqueSizes = Array.from(
    new Set(exportedSizes.filter((s) => Number.isFinite(s) && s > 0))
  ).sort((a, b) => a - b);
  const sizesListLabel =
    uniqueSizes.length > 0
      ? uniqueSizes.map((s) => `${s}px`).join(", ")
      : "32px";
  const defaultSize = uniqueSizes.includes(32)
    ? 32
    : uniqueSizes.includes(24)
    ? 24
    : uniqueSizes[0] ?? 32;
  const lines = [
    "#!/usr/bin/env bash",
    "set -euo pipefail",
    "",
    `THEME_NAME=${shQuote(safeName)}`,
    'ICONS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/icons"',
    'BACKUP_ROOT="${ICONS_DIR}/.nekocurx-backups"',
    'DEST="${ICONS_DIR}/${THEME_NAME}"',
    'SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"',
    "FORCE=0",
    "",
    "usage() {",
    '  cat <<\'EOF\'',
    `Usage: bash ./install.sh [OPTIONS]`,
    "",
    "Install this XCursor theme into ${XDG_DATA_HOME:-$HOME/.local/share}/icons/.",
    "",
    "Options:",
    "  -f, --force   Overwrite an existing installation without prompting (still creates a backup)",
    "  -h, --help    Show this help message and exit",
    "EOF",
    "}",
    "",
    "while [[ $# -gt 0 ]]; do",
    '  case "$1" in',
    "    -f|--force)",
    "      FORCE=1",
    "      shift",
    "      ;;",
    "    -h|--help)",
    "      usage",
    "      exit 0",
    "      ;;",
    "    *)",
    '      echo "Unknown option: $1" >&2',
    '      usage >&2',
    "      exit 1",
    "      ;;",
    "  esac",
    "done",
    "",
    'if [[ -z "${THEME_NAME}" || "${THEME_NAME}" == "." || "${THEME_NAME}" == ".." || -z "${DEST}" || "${DEST}" == "/" || "${DEST}" == "${ICONS_DIR}" || "${DEST}" == "${ICONS_DIR}/" ]]; then',
    '  echo "Refusing to install to unsafe destination: ${DEST}" >&2',
    "  exit 1",
    "fi",
    "",
    'STAGING_DIR=""',
    'BACKUP_DIR=""',
    "SWAPPED=0",
    "cleanup() {",
    "  local status=$?",
    '  if [[ "${SWAPPED}" -eq 0 && -n "${BACKUP_DIR}" && -e "${BACKUP_DIR}" && ! -e "${DEST}" && ! -L "${DEST}" ]]; then',
    '    mv -- "${BACKUP_DIR}" "${DEST}" || true',
    "  fi",
    '  if [[ -n "${STAGING_DIR}" && -d "${STAGING_DIR}" ]]; then',
    '    rm -rf -- "${STAGING_DIR}" || true',
    "  fi",
    "  exit ${status}",
    "}",
    "trap cleanup EXIT INT TERM",
    "",
    'if [[ -e "${DEST}" || -L "${DEST}" ]]; then',
    '  if [[ "${FORCE}" -eq 0 ]]; then',
    "    if [[ ! -t 0 ]]; then",
    '      echo "Destination already exists at ${DEST}. Re-run with --force in non-interactive shells." >&2',
    "      exit 1",
    "    fi",
    '    read -r -p "Overwrite existing theme at ${DEST}? A backup will be saved in ${BACKUP_ROOT}. [y/N] " REPLY || true',
    '    case "${REPLY}" in',
    "      [Yy]|[Yy][Ee][Ss]) ;;",
    "      *)",
    '        echo "Installation cancelled."',
    "        exit 0",
    "        ;;",
    "    esac",
    "  fi",
    "fi",
    "",
    'echo "Installing ${THEME_NAME} to ${DEST}..."',
    'mkdir -p -- "${ICONS_DIR}"',
    'STAGING_DIR="$(mktemp -d "${ICONS_DIR}/.nekocurx-stage.XXXXXX")"',
    'cp -a -- "${SCRIPT_DIR}/." "${STAGING_DIR}/"',
    'mkdir -p -- "${STAGING_DIR}/cursors"',
    "",
    "(",
    '  cd -- "${STAGING_DIR}/cursors"',
  ];

  for (const { primary, alias } of symlinkEntries) {
    lines.push(`  ln -sfn -- ${shQuote(primary)} ${shQuote(alias)}`);
  }

  lines.push(
    ")",
    "",
    'if [[ -e "${DEST}" || -L "${DEST}" ]]; then',
    '  mkdir -p -- "${BACKUP_ROOT}"',
    '  STAMP="$(date +%Y%m%d-%H%M%S)"',
    '  BACKUP_DIR="${BACKUP_ROOT}/${THEME_NAME}-${STAMP}"',
    "  SEQ=2",
    '  while [[ -e "${BACKUP_DIR}" || -L "${BACKUP_DIR}" ]]; do',
    '    BACKUP_DIR="${BACKUP_ROOT}/${THEME_NAME}-${STAMP}-${SEQ}"',
    "    SEQ=$((SEQ + 1))",
    "  done",
    '  mv -- "${DEST}" "${BACKUP_DIR}"',
    "fi",
    "",
    'mv -- "${STAGING_DIR}" "${DEST}"',
    "SWAPPED=1",
    'STAGING_DIR=""',
    "",
    'if [[ -n "${BACKUP_DIR}" ]]; then',
    '  echo "Backed up previous theme to ${BACKUP_DIR}"',
    "fi",
    `echo "Installed \${THEME_NAME} with ${symlinkEntries.length} compatibility symlinks!"`,
    `echo "Available sizes: ${sizesListLabel}"`,
    'if [[ -n "${HYPRLAND_INSTANCE_SIGNATURE:-}" ]]; then',
    '  echo "Detected Hyprland session. Apply immediately:"',
    `  printf '%s\\n' ${shQuote(`  hyprctl setcursor ${quotedId} ${defaultSize}`)}`,
    `  echo "Tip: ensure XCURSOR_SIZE=${defaultSize} is set in ~/.config/hypr/hyprland.conf if needed."`,
    'elif [[ -n "${NIRI_SOCKET:-}" || "${XDG_CURRENT_DESKTOP:-}" == *[Nn]iri* ]]; then',
    '  echo "Detected Niri session. Add this block to ~/.config/niri/config.kdl:"',
    `  printf '%s\\n' '  cursor {'`,
    `  printf '%s\\n' ${shQuote(`      xcursor-theme ${kdlId}`)}`,
    `  printf '%s\\n' '      xcursor-size ${defaultSize}'`,
    `  printf '%s\\n' '  }'`,
    '  echo "Then validate your config with: niri validate"',
    'elif [[ "${XDG_CURRENT_DESKTOP:-}" == *GNOME* ]]; then',
    '  echo "Detected GNOME session. Apply immediately:"',
    `  printf '%s\\n' ${shQuote(`  gsettings set org.gnome.desktop.interface cursor-theme ${quotedId}`)}`,
    `  printf '%s\\n' ${shQuote(`  gsettings set org.gnome.desktop.interface cursor-size ${defaultSize}`)}`,
    'elif [[ "${XDG_CURRENT_DESKTOP:-}" == *KDE* || "${KDE_FULL_SESSION:-}" == "true" ]]; then',
    '  echo "Detected KDE Plasma session. Apply immediately:"',
    `  printf '%s\\n' ${shQuote(`  plasma-apply-cursortheme ${quotedId} --size ${defaultSize}`)}`,
    `  printf '%s\\n' ${shQuote(`  kwriteconfig6 --file kcminputrc --group Mouse --key cursorTheme ${quotedId}`)}`,
    "else",
    '  echo "Activate in your desktop environment:"',
    `  printf '%s\\n' ${shQuote(`  Hyprland: hyprctl setcursor ${quotedId} ${defaultSize}`)}`,
    `  printf '%s\\n' ${shQuote(`  Niri:     add cursor { xcursor-theme ${kdlId}; xcursor-size ${defaultSize}; } to ~/.config/niri/config.kdl`)}`,
    `  printf '%s\\n' ${shQuote(`  GNOME:    gsettings set org.gnome.desktop.interface cursor-theme ${quotedId}`)}`,
    `  printf '%s\\n' ${shQuote(`  KDE:      plasma-apply-cursortheme ${quotedId} --size ${defaultSize}`)}`,
    "fi",
    ""
  );

  return lines.join("\n");
}

function reserveUniqueName(baseName: string, used: Set<string>): string {
  if (!used.has(baseName)) {
    used.add(baseName);
    return baseName;
  }
  let n = 2;
  while (used.has(`${baseName}_${n}`)) {
    n++;
  }
  const unique = `${baseName}_${n}`;
  used.add(unique);
  return unique;
}

function reserveDuplicateExtraName(
  baseName: string,
  primaryStem: string | undefined,
  used: Set<string>
): string {
  if (baseName !== primaryStem) {
    return reserveUniqueName(baseName, used);
  }
  let n = 2;
  while (used.has(`${baseName}_${n}`)) {
    n++;
  }
  const unique = `${baseName}_${n}`;
  used.add(unique);
  return unique;
}

/**
 * Builds a complete Linux XCursor theme archive (ZIP).
 */
export async function buildThemeArchive(
  items: LoadedCursorItem[],
  options: ThemeBuildOptions
): Promise<BuiltThemeSummary> {
  const themeName = stripIniLineBreaks(options.themeName) || "ConvertedTheme";
  const comment =
    stripIniLineBreaks(options.comment) || "Converted using NekoCurX";
  const author = stripIniLineBreaks(options.author) || "Unknown";
  const folderName = `${safeFolderName(themeName)}-Linux`;

  const zip = new JSZip();
  const root = zip.folder(folderName);
  if (!root) {
    throw new Error("Failed to create ZIP archive root directory");
  }

  const cursorsFolder = root.folder("cursors");
  let extrasFolder: JSZip | null = null;

  const ensureExtrasFolder = () => {
    if (!extrasFolder) {
      extrasFolder = root.folder("extras");
    }
    return extrasFolder;
  };

  const cursorsList: string[] = [];
  const extrasList: string[] = [];
  const cursorsSet = new Set<string>();
  const extrasSet = new Set<string>();
  const exportedSizesSet = new Set<number>();
  const generatedFiles: BuiltThemeSummary["generatedFiles"] = [];
  let totalBytes = 0;

  const mirrorLeftHanded = Boolean(options.mirrorLeftHanded);
  const fitMode = options.fitMode ?? "pad";
  const allowUpscaling = Boolean(options.allowUpscaling);

  const parsedItems = items.filter((i) => i.status === "parsed" && i.animation);
  const dupResolution = resolvePrimaryItemsByRole(
    parsedItems,
    options.primaryByRole
  );
  const primaryStemByRole = new Map<string, string>();
  const itemById = new Map<string, LoadedCursorItem>();
  for (const it of parsedItems) itemById.set(it.id, it);
  for (const [logicalRole, winnerId] of dupResolution.primaryItemIdByRole) {
    const winner = itemById.get(winnerId);
    if (winner) {
      primaryStemByRole.set(logicalRole, sanitizeExtraName(winner.fileName));
    }
  }

  for (const item of parsedItems) {
    if (!item.animation) continue;

    const effective = resolveEffectiveCursorAnimation(item, options);
    if (!effective) continue;
    for (const sz of effective.animation.sizes) {
      exportedSizesSet.add(sz.nominalSize);
    }
    const xcursorBytes = writeXcursor(effective.animation);

    if (!item.isExtra && item.assignedRole && item.assignedRole !== "extras") {
      const logicalRole = item.assignedRole;
      const isPrimaryWinner =
        dupResolution.primaryItemIdByRole.get(logicalRole) === item.id;
      const role = effective.role;
      if (!isPrimaryWinner || cursorsSet.has(role)) {
        // Non-primary duplicates move to extras/ deterministically with unique suffix
        const fallbackName = reserveDuplicateExtraName(
          sanitizeExtraName(item.fileName),
          primaryStemByRole.get(logicalRole),
          extrasSet
        );
        const folder = ensureExtrasFolder();
        if (folder) {
          folder.file(fallbackName, xcursorBytes);
        }
        extrasList.push(fallbackName);
        generatedFiles.push({
          path: `${folderName}/extras/${fallbackName}`,
          bytes: xcursorBytes.byteLength,
          kind: "extra",
        });
      } else {
        if (cursorsFolder) {
          cursorsFolder.file(role, xcursorBytes);
        }
        cursorsSet.add(role);
        cursorsList.push(role);
        generatedFiles.push({
          path: `${folderName}/cursors/${role}`,
          bytes: xcursorBytes.byteLength,
          kind: "xcursor",
        });
      }
      totalBytes += xcursorBytes.byteLength;
    } else {
      const extraName = reserveUniqueName(
        sanitizeExtraName(item.fileName),
        extrasSet
      );
      const folder = ensureExtrasFolder();
      if (folder) {
        folder.file(extraName, xcursorBytes);
      }
      extrasList.push(extraName);
      generatedFiles.push({
        path: `${folderName}/extras/${extraName}`,
        bytes: xcursorBytes.byteLength,
        kind: "extra",
      });
      totalBytes += xcursorBytes.byteLength;
    }
  }

  // Compute compatibility symlinks from compat_aliases.json
  const symlinkEntries: Array<{ primary: string; alias: string }> = [];
  const createdAliases = new Set<string>(cursorsSet);

  for (const [primary, data] of Object.entries(compatAliases)) {
    if (!cursorsSet.has(primary)) continue;
    for (const alias of data.symlinks) {
      if (createdAliases.has(alias)) continue;
      createdAliases.add(alias);
      symlinkEntries.push({ primary, alias });
    }
  }

  cursorsList.sort();
  extrasList.sort();

  const indexThemeContent = buildIndexTheme(
    themeName,
    comment,
    author,
    options.inherits
  );
  const metadataObj = {
    theme_name: themeName,
    comment,
    author,
    generator: "NekoCurX",
    version: "1.0.0",
    linux_friendly: options.linuxFriendly,
    fit_mode: fitMode,
    allow_upscaling: allowUpscaling,
    mirror_left_handed: mirrorLeftHanded,
    ...(options.targetSizes ? { target_sizes: options.targetSizes } : {}),
    cursor_count: cursorsList.length,
    extra_count: extrasList.length,
    symlink_count: symlinkEntries.length,
    cursors: cursorsList,
    extras: extrasList,
  };
  const metadataJsonContent = JSON.stringify(metadataObj, null, 2) + "\n";
  const installScriptContent = buildInstallScript(
    themeName,
    symlinkEntries,
    Array.from(exportedSizesSet)
  );
  const uninstallScriptContent = buildUninstallScript(themeName);

  root.file("index.theme", indexThemeContent);
  root.file("metadata.json", metadataJsonContent);
  root.file("install.sh", installScriptContent, { unixPermissions: "755" });
  root.file("uninstall.sh", uninstallScriptContent, { unixPermissions: "755" });

  generatedFiles.push(
    {
      path: `${folderName}/index.theme`,
      bytes: new TextEncoder().encode(indexThemeContent).byteLength,
      kind: "meta",
    },
    {
      path: `${folderName}/metadata.json`,
      bytes: new TextEncoder().encode(metadataJsonContent).byteLength,
      kind: "meta",
    },
    {
      path: `${folderName}/install.sh`,
      bytes: new TextEncoder().encode(installScriptContent).byteLength,
      kind: "meta",
    },
    {
      path: `${folderName}/uninstall.sh`,
      bytes: new TextEncoder().encode(uninstallScriptContent).byteLength,
      kind: "meta",
    }
  );

  // Include Unix symlink entries for POSIX unzip while keeping install.sh for guaranteed cross-platform reliability.
  for (const { primary, alias } of symlinkEntries) {
    if (cursorsFolder) {
      cursorsFolder.file(alias, primary, {
        unixPermissions: "120777",
      });
    }
  }

  const zipBlob = await zip.generateAsync({
    type: "blob",
    platform: "UNIX",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  return {
    themeName,
    comment,
    author,
    cursorCount: cursorsList.length,
    extraCount: extrasList.length,
    symlinkCount: symlinkEntries.length,
    cursors: cursorsList,
    extras: extrasList,
    totalBytes,
    indexThemeContent,
    metadataJsonContent,
    installScriptContent,
    uninstallScriptContent,
    zipBlob,
    generatedFiles,
  };
}
