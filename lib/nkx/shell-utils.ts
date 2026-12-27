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
