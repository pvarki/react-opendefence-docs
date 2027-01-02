import { ALL_COLLECTIONS, HIDDEN_SECTIONS } from "@config/collections";
import type {
  LocaleManifest,
  ManifestCollection,
} from "@shared/content-schema";

export interface SiteSection {
  /** i18n key for the toporg-style heading. */
  titleKey: string;
  /** Which shelf page lists this section. */
  shelf: "capabilities" | "guides" | "advanced" | "developer";
  books: ManifestCollection[];
}

/**
 * Every book in the app grouped under toporg-style sections, tagged with
 * the shelf page that owns it. The Capabilities page shows the
 * "capabilities" shelf (one guide book per capability); the Guides page
 * shows the "guides" shelf (Deploy App + Products); Advanced and Developer
 * have their own pages; the site-wide Contents sheet shows everything.
 */
export function siteSections(manifest: LocaleManifest): SiteSection[] {
  const bySection = (key: ManifestCollection["section"]) =>
    manifest.collections.filter((c) => c.section === key);
  const sections: SiteSection[] = [
    {
      titleKey: "sections.capabilityGuides",
      shelf: "capabilities",
      books: bySection("capabilities"),
    },
    {
      titleKey: "nav.deployApp",
      shelf: "guides",
      books: bySection("deploy-app"),
    },
    {
      titleKey: "sections.products",
      shelf: "guides",
      books: bySection("guides"),
    },
    { titleKey: "nav.advanced", shelf: "advanced", books: bySection("wikis") },
    {
      titleKey: "sections.developer",
      shelf: "developer",
      books: bySection("dev"),
    },
  ];
  return sections.filter((s) => s.books.length > 0);
}

/**
 * The Contents sheet's sections: as siteSections, but the Deploy App books
 * open the Products section instead of standing under their own heading.
 */
export function contentsSheetSections(manifest: LocaleManifest): SiteSection[] {
  const sections = siteSections(manifest);
  const deploy = sections.find((s) => s.titleKey === "nav.deployApp");
  if (!deploy) return sections;
  const products = sections.find((s) => s.titleKey === "sections.products");
  const merged: SiteSection = {
    titleKey: "sections.products",
    shelf: "guides",
    books: [...deploy.books, ...(products?.books ?? [])],
  };
  return sections
    .filter((s) => s !== products)
    .map((s) => (s === deploy ? merged : s));
}

export interface ParentShelf {
  to:
    | "/$locale"
    | "/$locale/capabilities"
    | "/$locale/guides"
    | "/$locale/advanced"
    | "/$locale/dev";
  labelKey: string;
}

export function parentShelf(
  section: ManifestCollection["section"] | undefined,
): ParentShelf {
  switch (section) {
    case "capabilities":
      return {
        to: "/$locale/capabilities",
        labelKey: "sidebar.allCapabilities",
      };
    case "wikis":
      return { to: "/$locale/advanced", labelKey: "nav.advanced" };
    case "dev":
      return { to: "/$locale/dev", labelKey: "nav.develop" };
    default:
      return { to: "/$locale/guides", labelKey: "sidebar.allGuides" };
  }
}

/**
 * Where a hidden book's URL leads — the book itself, a page of it or its slug
 * in a reference route — or undefined for a book that is shown. Developer
 * books go Home: their Develop shelf is hidden along with them.
 */
export function hiddenBookShelf(path: string): ParentShelf["to"] | undefined {
  const book = ALL_COLLECTIONS.find(
    (c) =>
      HIDDEN_SECTIONS.includes(c.section) &&
      (path === c.slug || path.startsWith(`${c.slug}/`)),
  );
  if (!book) return undefined;
  return book.section === "dev" ? "/$locale" : parentShelf(book.section).to;
}
