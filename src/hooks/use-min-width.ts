import { useSyncExternalStore } from "react";

/**
 * True while the window is at least `px` wide. Read synchronously, so the
 * first render is already right: a guess would draw the wrong one first.
 */
export function useMinWidth(px: number): boolean {
  const query = `(min-width: ${px}px)`;
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
