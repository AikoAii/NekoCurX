import rawCompatAliases from "@/assets/compat_aliases.json";
import type { CompatAliasesMap } from "./types";

export const compatAliases: CompatAliasesMap = rawCompatAliases;

export const linuxCursorRoles: string[] = Object.keys(compatAliases);

/**
 * Maps standard Windows .inf cursor roles to internal stem aliases
 * (matches inf_role_to_alias in src/theme/detector.cpp).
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
  for (const alias of data.windows_names) {
    stemToLinuxName.set(alias.toLowerCase(), linuxName);
  }
}

/**
 * Parses Windows install.inf [Strings] section into filename -> alias map.
 * Matches CursorDetector::parse_inf in src/theme/detector.cpp.
 */
export function parseInfContent(content: string): Map<string, string> {
  const fileToAlias = new Map<string, string>();
  const lines = content.split(/\r?\n/);
  const stringsSectionRe = /^\[Strings\]/i;
  const keyValRe = /^\s*([^=]+?)\s*=\s*"?([^"]+?)"?\s*$/;
  let inStrings = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith(";")) continue;

    if (line.startsWith("[")) {
      inStrings = stringsSectionRe.test(line);
      continue;
    }

    if (inStrings) {
      const match = line.match(keyValRe);
      if (match) {
        const role = match[1];
        const filename = match[2].trim().toLowerCase();
        // Strip optional directory prefix from .inf paths
        const baseName = filename.split(/[\\/]/).pop() ?? filename;
        fileToAlias.set(baseName, infRoleToAlias(role));
      }
    }
  }

  return fileToAlias;
}

export function extractSchemeNameFromInf(content: string): string | null {
  const match = content.match(/^\s*SCHEME_NAME\s*=\s*"?([^"\r\n]+?)"?\s*$/im);
  return match ? match[1].trim() : null;
}

export function detectCursorRole(
  fileName: string,
  infMapping: Map<string, string> | null
): {
  linuxName?: string;
  matchSource: "inf" | "filename" | "unmapped";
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
