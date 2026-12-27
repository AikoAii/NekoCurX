export interface ParsedThemeNameResult {
  themeName: string;
  suggestedAuthor?: string;
}

const TRAILING_NOISE_TAG_RE =
  /[\s_-]*(?:\(\s*(?:windows(?:\s*\d+)?|win\s*\d+|v?\d+(?:\.\d+)*(?:[a-z])?|animated|ani\s*[\/&,+-]?\s*cur|cur\s*[\/&,+-]?\s*ani|cursors?|cursor[\s_-]+(?:pack|theme|set)|free|original)\s*\)|\[\s*(?:windows(?:\s*\d+)?|win\s*\d+|v?\d+(?:\.\d+)*(?:[a-z])?|animated|ani\s*[\/&,+-]?\s*cur|cur\s*[\/&,+-]?\s*ani|cursors?|cursor[\s_-]+(?:pack|theme|set)|free|original)\s*\])\s*$/i;

const TRAILING_BY_PAREN_RE =
  /^(.*?)[\s_-]+\(\s*(?:made\s+by|created\s+by|by)\s+([^)]+?)\s*\)\s*$/i;

const TRAILING_BY_AUTHOR_RE =
  /^(.*?)[\s_-]+(?:made[\s_-]+by|created[\s_-]+by|by)[\s_-]+(.+?)\s*$/i;

const TRAILING_NOISE_PHRASE_RE =
  /(?:[\s_-]+the)?[\s_-]+(?:cursors?[\s_-]+(?:pack|theme|set)|cursors?)\s*$/i;

function trimSeparators(value: string): string {
  return value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s_-]+|[\s_-]+$/g, "");
}

function stripTrailingNoiseTags(value: string): string {
  let current = trimSeparators(value);
  for (let i = 0; i < 6; i++) {
    const next = trimSeparators(current.replace(TRAILING_NOISE_TAG_RE, ""));
    if (next === current) break;
    current = next;
  }
  return current;
}

function cleanAuthorName(rawAuthor: string): string | undefined {
  let cleaned = stripTrailingNoiseTags(rawAuthor);
  cleaned = cleaned.replace(/^[\s_-]+|[\s_-]+$/g, "");
  if (!cleaned) return undefined;
  if (/^(?:unknown|none|n\/a|anonymous)$/i.test(cleaned)) {
    return undefined;
  }
  return cleaned;
}

/**
 * Conservatively cleans imported archive/folder names (`Shima-Rin-Cursor-Pack.zip`,
 * `Sakura Cursor Theme by AikoAii (Windows) [v1.0]`) without mutating normal
 * display names (`Shima Rin`, `The Cat`, `Catppuccin Mocha`).
 */
export function parseImportedThemeName(
  rawInput: string | null | undefined
): ParsedThemeNameResult {
  const rawBase = trimSeparators(
    (rawInput ?? "")
      .replace(/[\\/]+$/g, "")
      .replace(/\.zip$/i, "")
  );

  if (!rawBase) {
    return { themeName: "ConvertedTheme" };
  }

  let working = stripTrailingNoiseTags(rawBase);
  let suggestedAuthor: string | undefined;

  // Extract trailing "(by Author)" or "by Author"
  const parenMatch = working.match(TRAILING_BY_PAREN_RE);
  if (parenMatch && parenMatch[1]?.trim()) {
    const candidate = cleanAuthorName(parenMatch[2]);
    if (candidate) {
      suggestedAuthor = candidate;
      working = trimSeparators(parenMatch[1]);
    }
  } else {
    const byMatch = working.match(TRAILING_BY_AUTHOR_RE);
    if (byMatch && byMatch[1]?.trim()) {
      const prefix = trimSeparators(byMatch[1]);
      const candidate = cleanAuthorName(byMatch[2]);
      // Guard against ordinary two-word phrases unless candidate is clean and prefix stays meaningful
      if (candidate && prefix.length >= 2) {
        suggestedAuthor = candidate;
        working = prefix;
      }
    }
  }

  // Strip any noise tags exposed before "by <author>" (e.g. "Sakura [v1.0] by Aiko")
  working = stripTrailingNoiseTags(working);

  // Conservatively strip trailing cursor pack / cursor theme / cursors noise
  for (let i = 0; i < 4; i++) {
    const next = trimSeparators(working.replace(TRAILING_NOISE_PHRASE_RE, ""));
    if (!next || next === working) break;
    working = next;
  }

  // Strip trailing hanging "the" only if a cursor phrase was stripped right after it
  // (already handled by `(?:[\s_-]+the)?` above; preserve leading `"The Cat"` untouched).
  const finalName = trimSeparators(working);

  if (!finalName || /^the$/i.test(finalName)) {
    return {
      themeName: rawBase,
      ...(suggestedAuthor ? { suggestedAuthor } : {}),
    };
  }

  return {
    themeName: finalName,
    ...(suggestedAuthor ? { suggestedAuthor } : {}),
  };
}
