import { useSyncExternalStore } from "react";

export type Theme = "dark" | "light";

/** localStorage key. The inline script in `src/app/layout.tsx` reads the same key. */
export const THEME_STORAGE_KEY = "theme";

/** Theme currently applied to the page (the init script sets it before hydration). */
export function readAppliedTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** Theme applied to the page. The server render and hydration use "dark", the real value follows. */
export function useAppliedTheme(): Theme {
  return useSyncExternalStore(subscribe, readAppliedTheme, () => "dark");
}

/** Applies a theme to the page and remembers it. Storage errors (private mode) are ignored. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // The choice still applies for this page view.
  }
}
