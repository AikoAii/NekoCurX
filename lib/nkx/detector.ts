import rawCompatAliases from "@/assets/compat_aliases.json";
import { matchCursorRoleByTokens } from "./role-matcher";
import type { CompatAliasesMap } from "./types";

export const compatAliases: CompatAliasesMap = rawCompatAliases;

export const linuxCursorRoles: string[] = Object.keys(compatAliases);

/**
 * Decodes raw bytes of a Windows install.inf file supporting:
 * - UTF-16LE with BOM (FF FE)
 * - UTF-16BE with BOM (FE FF)
 * - UTF-8 with or without BOM (EF BB BF)
 * - Windows-1252 fallback for legacy ANSI cursor packs
 */
export function decodeInfBytes(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  }
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf
  ) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/**
 * Maps standard Windows .inf cursor roles to internal stem aliases.
 */
export function infRoleToAlias(role: string): string {
  const r = role.trim().toLowerCase();
  if (r === "pointer" || r === "arrow") return "normal";
  if (r === "help") return "help";
  if (r === "work") return "working";
  if (r === "busy") return "busy";
  if (r === "cross") return "precision";
  if (r === "text") return "text";
  if (r === "hand" || r === "pen") return "handwriting";
  if (r === "unavailiable" || r === "unavailable") return "unavailable";
  if (r === "vert") return "vertical";
  if (r === "horz") return "horizontal";
  if (r === "dgn1") return "diagonal1";
  if (r === "dgn2") return "diagonal2";
  if (r === "move") return "move";
  if (r === "alternate") return "alternate";
  if (r === "link") return "link";
  return r;
}

const stemToLinuxName = new Map<string, string>();
for (const [linuxName, data] of Object.entries(compatAliases)) {
  stemToLinuxName.set(linuxName.toLowerCase(), linuxName);
  for (const symlink of data.symlinks) {
    stemToLinuxName.set(symlink.toLowerCase(), linuxName);
  }
  for (const alias of data.windows_names) {
    stemToLinuxName.set(alias.toLowerCase(), linuxName);
  }
}

function stripInlineComment(line: string): string {
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ";" && !inQuotes) {
      return line.slice(0, i).trim();
    }
  }
  return line.trim();
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function collectStringsTable(content: string): Map<string, string> {
  const strings = new Map<string, string>();
  const lines = content.split(/\r?\n/);
  const stringsSectionRe = /^\[Strings(?:\.[^\]]+)?\]$/i;
  let inStrings = false;

  for (const rawLine of lines) {
    const line = stripInlineComment(rawLine);
    if (!line) continue;

    if (line.startsWith("[") && line.endsWith("]")) {
      inStrings = stringsSectionRe.test(line);
      continue;
    }

    if (inStrings) {
      const eqIdx = line.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim().toLowerCase();
      const val = unquote(line.slice(eqIdx + 1));
      if (key && val) {
        strings.set(key, val);
      }
    }
  }

  return strings;
}

function resolveInfVars(
  value: string,
  strings: Map<string, string>,
  depth = 0,
  visited = new Set<string>()
): string {
  if (depth > 8 || !value.includes("%")) return value;
  return value.replace(/%([^%]+)%/g, (full, rawKey: string) => {
    const key = rawKey.trim().toLowerCase();
    if (visited.has(key)) return full;
    const replacement = strings.get(key);
    if (replacement === undefined) return full;
    const nextVisited = new Set(visited);
    nextVisited.add(key);
    return resolveInfVars(replacement, strings, depth + 1, nextVisited);
  });
}

/**
 * Parses Windows install.inf [Strings] / [Strings.*] sections into
 * a lowercase filename -> internal alias map with case-insensitive %key% resolution.
 */
export function parseInfContent(content: string): Map<string, string> {
  const strings = collectStringsTable(content);
  const fileToAlias = new Map<string, string>();

  for (const [key, rawVal] of strings.entries()) {
    if (key === "scheme_name" || key === "cur_dir" || key === "dir") continue;
    const resolved = resolveInfVars(rawVal, strings);
    const filename = resolved.trim().toLowerCase();
    if (!/\.(ani|cur|ico)$/i.test(filename)) continue;
    // Strip optional directory prefix from .inf paths
    const baseName = filename.split(/[\\/]/).pop() ?? filename;
    if (baseName) {
      fileToAlias.set(baseName, infRoleToAlias(key));
    }
  }

  return fileToAlias;
}

export function extractSchemeNameFromInf(content: string): string | null {
  const strings = collectStringsTable(content);
  const raw = strings.get("scheme_name");
  if (!raw) return null;
  const resolved = resolveInfVars(raw, strings).trim();
  return resolved || null;
}

export function detectCursorRole(
  fileName: string,
  infMapping: Map<string, string> | null
): {
  linuxName?: string;
  matchSource: "inf" | "filename" | "suggested" | "unmapped";
  matchReason?: string;
} {
  const lowerName = fileName.toLowerCase();
  const dotIdx = lowerName.lastIndexOf(".");
  const stem = dotIdx > 0 ? lowerName.slice(0, dotIdx) : lowerName;

  // 1. Try install.inf mapping first
  if (infMapping) {
    const infAlias = infMapping.get(lowerName);
    if (infAlias) {
      const mapped = stemToLinuxName.get(infAlias);
      if (mapped) {
        return { linuxName: mapped, matchSource: "inf" };
      }
    }
  }

  // 2. Exact stem lookup
  const exact = stemToLinuxName.get(stem);
  if (exact) {
    return { linuxName: exact, matchSource: "filename" };
  }

  // 3. Normalized token + EN/ID/JP/CN keyword suggestion
  const suggested = matchCursorRoleByTokens(fileName);
  if (suggested) {
    return {
      linuxName: suggested.linuxName,
      matchSource: "suggested",
      matchReason: suggested.reason,
    };
  }

  return { matchSource: "unmapped" };
}

export function getSymlinksForRole(linuxName: string): string[] {
  return compatAliases[linuxName]?.symlinks ?? [];
}

export function sanitizeExtraName(fileName: string): string {
  const dotIdx = fileName.lastIndexOf(".");
  const stem = dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName;
  return stem.toLowerCase().replace(/[^a-z0-9._-]+/g, "_") || "cursor";
}
