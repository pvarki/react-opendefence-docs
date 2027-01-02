import { HIDDEN_SECTIONS } from "@config/collections";

/**
 * The "bookshelf-level" landing pages, in swipe order. Swiping (or arrow
 * keys / wheel) on any of these moves to the adjacent one — Home ⇄
 * Capabilities ⇄ Guides ⇄ Advanced ⇄ Develop — a separate gesture from the
 * in-book reader, which swipes page by page through its own book.
 *
 * Each is a dedicated shelf/home route. Book covers (Deploy App's too) are
 * not stops, so reading hands off to the reader's own swipe. The Capabilities
 * stop is the shelf page `/capabilities` alone: a capability's book
 * (`/capabilities/c2`, its pages) is read like any other book.
 *
 * Develop is left out while its section is hidden (HIDDEN_SECTIONS).
 */
export type ShelfStopId =
  | "home"
  | "capabilities"
  | "guides"
  | "advanced"
  | "dev";

export interface ShelfStop {
  id: ShelfStopId;
  /** Path after the locale segment, base- and slash-free. "" is Home. */
  path: string;
}

/** False while the Develop shelf and its books are hidden from visitors. */
export const DEV_SHELF_SHOWN = !HIDDEN_SECTIONS.includes("dev");

const ALL_SHELF_STOPS: ShelfStop[] = [
  { id: "home", path: "" },
  { id: "capabilities", path: "capabilities" },
  { id: "guides", path: "guides" },
  { id: "advanced", path: "advanced" },
  { id: "dev", path: "dev" },
];

export const SHELF_STOPS: ShelfStop[] = ALL_SHELF_STOPS.filter(
  (s) => DEV_SHELF_SHOWN || s.id !== "dev",
);

export const SHELF_LABEL_KEYS: Record<ShelfStopId, string> = {
  home: "nav.home",
  capabilities: "nav.capabilities",
  guides: "nav.guides",
  advanced: "nav.advanced",
  dev: "nav.develop",
};

/**
 * Index of the landing stop the pathname is *exactly* on, or -1 elsewhere
 * (incl. book covers and content pages like /deploy-app, /guides/tak-guide or
 * /capabilities/c2, which keep their own swipe). `pathname` must already be
 * base-stripped.
 */
export function shelfStopIndex(pathname: string, locale: string): number {
  const clean = pathname.replace(/\/+$/, "");
  const prefix = `/${locale}`;
  if (clean === prefix) return 0; // Home (path "")
  if (!clean.startsWith(`${prefix}/`)) return -1;
  const rest = clean.slice(prefix.length + 1);
  return SHELF_STOPS.findIndex((s) => s.path !== "" && s.path === rest);
}
