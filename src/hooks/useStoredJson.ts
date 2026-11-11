"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

// Values written in this visit win over storage, so a blocked localStorage still works for the visit.
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readRaw(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * A per-browser preference kept in localStorage as JSON. `parse` validates the
 * stored value and falls back to defaults; the server render always uses them.
 */
export function useStoredJson<T>(key: string, parse: (raw: unknown) => T): [T, (next: T) => void] {
  const raw = useSyncExternalStore(subscribe, () => readRaw(key), () => null);
  const value = useMemo(() => {
    try {
      return parse(raw === null ? null : JSON.parse(raw));
    } catch {
      return parse(null);
    }
  }, [raw, parse]);
  const set = useCallback((next: T) => {
    const text = JSON.stringify(next);
    memory.set(key, text);
    try {
      localStorage.setItem(key, text);
    } catch {
      // Storage may be blocked; the in-memory copy keeps the choice for this visit.
    }
    listeners.forEach((listener) => listener());
  }, [key]);
  return [value, set];
}

/** Forgets the in-memory copies (tests). */
export const resetStoredJson = () => memory.clear();
