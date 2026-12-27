export function stripIniLineBreaks(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export function safeFolderName(name: string): string {
  const sanitized = stripIniLineBreaks(name)
    .replace(/[<>:"/\\|?*\x00-\x1f$`]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/^\.+$/, "");
  if (!sanitized || sanitized === "." || sanitized === "..") {
    return "ConvertedTheme";
  }
  return sanitized;
}

/** POSIX single-quote escaping so arbitrary characters cannot execute or break paths. */
export function shQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

/** Escapes a string safely for use inside double-quoted KDL literals (e.g. Niri config.kdl). */
export function quoteKdlString(value: string): string {
  const escaped = value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
  return `"${escaped}"`;
}

