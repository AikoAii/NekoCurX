import JSZip from "jszip";
import { compatAliases, sanitizeExtraName } from "./detector";
import { normalizeCursorAnimation } from "./types";
import { writeXcursor } from "./xcursor-writer";
import type {
  BuiltThemeSummary,
  LoadedCursorItem,
  ThemeBuildOptions,
} from "./types";

function safeFolderName(name: string): string {
  const trimmed = name.trim() || "ConvertedTheme";
  return trimmed.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-");
}

function buildIndexTheme(name: string, comment: string, author: string): string {
  const finalName = name.trim() || "ConvertedTheme";
  const finalComment = comment.trim() || "Converted using NekoCurX";
  const lines = [
    "[Icon Theme]",
    `Name=${finalName}`,
    `Comment=${finalComment}`,
    "",
    "[X-NekoCurX]",
  ];
  if (author.trim() && author.trim() !== "Unknown") {
    lines.push(`Author=${author.trim()}`);
  }
  lines.push("Generator=NekoCurX", "");
  return lines.join("\n");
}

function buildInstallScript(
  themeName: string,
  symlinkEntries: Array<{ primary: string; alias: string }>
): string {
  const safeName = safeFolderName(themeName);
  const lines = [
    "#!/usr/bin/env bash",
    "set -euo pipefail",
    "",
    `THEME_NAME="${safeName}"`,
    'DEST="${HOME}/.local/share/icons/${THEME_NAME}"',
    'SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"',
    "",
    'echo "Installing ${THEME_NAME} to ${DEST}..."',
    'rm -rf "${DEST}"',
    'mkdir -p "${HOME}/.local/share/icons"',
    'cp -a "${SCRIPT_DIR}" "${DEST}"',
    'cd "${DEST}/cursors"',
    "",
  ];

  for (const { primary, alias } of symlinkEntries) {
    lines.push(`ln -sf "${primary}" "${alias}"`);
  }

  lines.push(
    "",
    'echo "Installed ${THEME_NAME} with ' +
      symlinkEntries.length +
      ' compatibility symlinks!"',
    'echo "Select it in your desktop environment cursor settings."',
    ""
  );

  return lines.join("\n");
}

/**
 * Builds a complete Linux XCursor theme archive (ZIP) replicating
 * build_theme() from src/theme/builder.cpp.
 */
export async function buildThemeArchive(
  items: LoadedCursorItem[],
  options: ThemeBuildOptions
): Promise<BuiltThemeSummary> {
  const themeName = options.themeName.trim() || "ConvertedTheme";
  const comment = options.comment.trim() || "Converted using NekoCurX";
  const author = options.author.trim() || "Unknown";
  const folderName = `${safeFolderName(themeName)}-Linux`;

  const zip = new JSZip();
  const root = zip.folder(folderName);
  if (!root) {
    throw new Error("Failed to create ZIP archive root directory");
  }

  const cursorsFolder = root.folder("cursors");
  const extrasFolder = root.folder("extras");

  const cursorsList: string[] = [];
  const extrasList: string[] = [];
  const cursorsSet = new Set<string>();
  const extrasSet = new Set<string>();
  const generatedFiles: BuiltThemeSummary["generatedFiles"] = [];
  let totalBytes = 0;

  for (const item of items) {
    if (item.status !== "parsed" || !item.animation) continue;

    const normalized = normalizeCursorAnimation(
      item.animation,
      options.linuxFriendly
    );
    const xcursorBytes = writeXcursor(normalized);

    if (!item.isExtra && item.assignedRole && item.assignedRole !== "extras") {
      const role = item.assignedRole;
      if (cursorsSet.has(role)) {
        // Avoid silently overwriting an existing mapped cursor; put duplicate in extras
        const fallbackName = sanitizeExtraName(item.fileName);
        if (extrasFolder) {
          extrasFolder.file(fallbackName, xcursorBytes);
        }
        if (!extrasSet.has(fallbackName)) {
          extrasSet.add(fallbackName);
          extrasList.push(fallbackName);
        }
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
      const extraName = sanitizeExtraName(item.fileName);
      if (extrasFolder) {
        extrasFolder.file(extraName, xcursorBytes);
      }
      if (!extrasSet.has(extraName)) {
        extrasSet.add(extraName);
        extrasList.push(extraName);
      }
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

  const indexThemeContent = buildIndexTheme(themeName, comment, author);
  const metadataObj = {
    theme_name: themeName,
    comment,
    author,
    generator: "NekoCurX",
    version: "1.0.0",
    linux_friendly: options.linuxFriendly,
    cursor_count: cursorsList.length,
    extra_count: extrasList.length,
    symlink_count: symlinkEntries.length,
    cursors: cursorsList,
    extras: extrasList,
  };
  const metadataJsonContent = JSON.stringify(metadataObj, null, 2) + "\n";
  const installScriptContent = buildInstallScript(themeName, symlinkEntries);

  root.file("index.theme", indexThemeContent);
  root.file("metadata.json", metadataJsonContent);
  root.file("install.sh", installScriptContent, { unixPermissions: "755" });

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
    }
  );

  // Also include symlinks as actual Unix symlink entries when supported by unzip
  // while keeping install.sh for guaranteed cross-platform reliability.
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
    zipBlob,
    generatedFiles,
  };
}
