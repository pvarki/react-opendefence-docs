/**
 * Opens the desktop command palette (CommandMenu) from anywhere, e.g. the
 * home hero's search field. Mobile has no palette: callers route to the
 * search page instead (see `searchOpensPalette`).
 */
export const OPEN_SEARCH_EVENT = "od:open-search";

export const HOTKEY_LABEL = /mac|iphone|ipad|ipod/i.test(navigator.userAgent)
  ? "⌘K"
  : "⌃K";

export function openSearchPalette(): void {
  window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
}

/** Matches the `md` breakpoint at which the header shows the palette. */
export function searchOpensPalette(): boolean {
  return window.matchMedia("(min-width: 768px)").matches;
}
