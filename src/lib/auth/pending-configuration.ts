import type { FormValues } from "@/lib/configurator/model";

/**
 * Keeps the parameter values a visitor chose while they log in, so the product page can restore
 * them afterwards. Only the product parameters go in (never the destination or any personal data).
 * It lives in sessionStorage: same tab only, gone when the tab closes, and it expires quickly.
 */
const KEY = "nexora:pending-configuration";
const MAX_AGE_MS = 30 * 60 * 1000;
const MAX_ENTRIES = 50;
const MAX_VALUE_LENGTH = 200;

interface Stored {
  productId: string;
  values: FormValues;
  savedAt: number;
}

export function savePendingConfiguration(productId: string, values: FormValues): void {
  try {
    const stored: Stored = { productId, values, savedAt: Date.now() };
    window.sessionStorage.setItem(KEY, JSON.stringify(stored));
  } catch {
    // Storage can be unavailable (private mode, quota). The visitor just re-enters the values.
  }
}

export function clearPendingConfiguration(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

/** The saved values for this product, or null when none, expired, for another product or invalid. */
export function peekPendingConfiguration(productId: string, now = Date.now()): FormValues | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (raw === null) return null;
    const stored = JSON.parse(raw) as Partial<Stored> | null;
    if (!stored || stored.productId !== productId) return null;
    if (typeof stored.savedAt !== "number" || now - stored.savedAt > MAX_AGE_MS) return null;
    const entries = Object.entries(stored.values ?? {});
    if (entries.length === 0 || entries.length > MAX_ENTRIES) return null;
    const values: FormValues = {};
    for (const [name, value] of entries) {
      if (typeof value === "boolean") values[name] = value;
      else if (typeof value === "string" && value.length <= MAX_VALUE_LENGTH) values[name] = value;
      else return null;
    }
    return values;
  } catch {
    return null;
  }
}
