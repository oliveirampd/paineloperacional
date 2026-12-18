import { useSyncExternalStore } from "react";

export type PanelTheme = "dark" | "light";
const STORAGE_KEY = "painel:theme";
const CHANGED = "panel-theme-change";

// Executed in <head> before the first paint, including the availability check.
export const panelThemeScript = `try {
  if (localStorage.getItem("${STORAGE_KEY}") === "dark") {
    document.documentElement.dataset.panelTheme = "dark";
  }
} catch {}`;

function currentTheme(): PanelTheme {
  return document.documentElement.dataset.panelTheme === "dark" ? "dark" : "light";
}

function subscribe(notify: () => void) {
  function storage(event: StorageEvent) {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    document.documentElement.dataset.panelTheme = event.newValue === "dark" ? "dark" : "light";
    notify();
  }
  window.addEventListener(CHANGED, notify);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(CHANGED, notify);
    window.removeEventListener("storage", storage);
  };
}

function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.panelTheme = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Private browsing may only allow a preference for the current document.
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function usePanelTheme() {
  const theme = useSyncExternalStore(subscribe, currentTheme, () => "light" as const);
  return { theme, isDark: theme === "dark", toggleTheme };
}
