"use client";

import { useCallback, useSyncExternalStore } from "react";

const EVENT = "scav:flag-changed";

function read(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

/**
 * One choice from a fixed list, kept in localStorage ("how does this phone sort missions?").
 * Anything unknown or missing reads as `fallback`, as does the server render.
 */
export function useLocalChoice<T extends string>(key: string, options: readonly T[], fallback: T): [T, (value: T) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const set = useCallback(
    (v: T) => {
      try {
        localStorage.setItem(key, v);
      } catch {
        /* private mode: the choice just won't stick */
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );
  return [options.includes(raw as T) ? (raw as T) : fallback, set];
}

/**
 * A yes/no flag kept in localStorage ("has this phone seen the intro?").
 * Reads as `true` on the server so a one-time banner never flashes during hydration.
 */
export function useLocalFlag(key: string): [boolean, (value: boolean) => void] {
  const value = useSyncExternalStore(subscribe, () => read(key), () => true);
  const set = useCallback(
    (v: boolean) => {
      try {
        if (v) localStorage.setItem(key, "1");
        else localStorage.removeItem(key);
      } catch {
        /* private mode: the flag just won't stick */
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );
  return [value, set];
}
