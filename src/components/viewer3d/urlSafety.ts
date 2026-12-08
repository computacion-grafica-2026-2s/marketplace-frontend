import { ViewerLoadError } from "./viewerErrors";

function currentOrigin(): string {
  return typeof window !== "undefined" ? window.location.origin : "http://localhost";
}

/**
 * Resolves `value` (absolute, or relative to the page origin) and returns it only when the scheme
 * is http or https. Anything else (javascript:, data:, blob:, file:, ...) returns `null`.
 */
export function safeHttpUrl(value: string, base: string = currentOrigin()): string | null {
  try {
    const url = new URL(value, base);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** Same as `safeHttpUrl`, but throws the error that is shown to the user. */
export function requireModelUrl(value: string): string {
  const safe = safeHttpUrl(value);
  if (!safe) throw new ViewerLoadError("invalid-url", value.slice(0, 80));
  return safe;
}
