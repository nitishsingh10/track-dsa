"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  applyThemeToDocument,
  DEFAULT_THEME_ID,
  getThemePreset,
  isThemeId,
  THEME_STORAGE_KEY,
  type ThemeId,
} from "@/lib/themes";

const listeners = new Set<() => void>();

function readClientTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeId(saved)) return saved;
  } catch {
    /* ignore storage errors */
  }
  const domTheme = document.documentElement.dataset.theme;
  if (isThemeId(domTheme)) return domTheme;
  return DEFAULT_THEME_ID;
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      applyThemeToDocument(readClientTheme());
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Hydrates the saved theme synchronously on the client via useSyncExternalStore
 * so refresh never flashes the default Ember (orange) theme, while avoiding
 * SSR hydration mismatches (`hydrated === false` on the server).
 */
export function useThemePreference() {
  const snapshot = useSyncExternalStore<ThemeId | "pending">(
    subscribe,
    readClientTheme,
    () => "pending",
  );

  const themeHydrated = snapshot !== "pending";
  const themeId: ThemeId = themeHydrated ? snapshot : DEFAULT_THEME_ID;
  const activeTheme = useMemo(() => getThemePreset(themeId), [themeId]);

  const handleThemeChange = useCallback((nextId: ThemeId) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextId);
    } catch {
      /* ignore storage errors */
    }
    applyThemeToDocument(nextId);
    listeners.forEach((listener) => listener());
  }, []);

  return { themeId, themeHydrated, activeTheme, handleThemeChange };
}
