/** Only same-origin relative paths are allowed as post-login destinations (no open redirect). */
export function safeNextPath(value: string | null | undefined, fallback = "/"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  // URL parsers strip tabs and newlines, so "/\t/evil.com" would become "//evil.com".
  // Reject every control character and space instead of trying to normalise them.
  if (/[\u0000-\u0020\u007f]/.test(value)) return fallback;
  return value;
}

export function loginUrlFor(path: string): string {
  return `/login?next=${encodeURIComponent(path)}`;
}
