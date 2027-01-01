import { describe, expect, it } from "vitest";
import type {
  LocaleManifest,
  ManifestCollection,
} from "@shared/content-schema";
import {
  contentsSheetSections,
  hiddenBookShelf,
  parentShelf,
  siteSections,
} from "./siteSections";

const book = (
  slug: string,
  section: ManifestCollection["section"],
  order: number,
): ManifestCollection => ({ slug, label: slug, section, order });

const manifest: LocaleManifest = {
  schemaVersion: 1,
  locale: "en",
  generatedAt: "now",
  collections: [
    book("deploy-app", "deploy-app", 0),
    book("guides/tak-guide", "guides", 1),
    book("wikis/tak", "wikis", 2),
    book("capabilities/c2", "capabilities", 3),
    book("capabilities/uav", "capabilities", 4),
  ],
  pages: [],
};

describe("siteSections", () => {
  it("lists the capability books on their own shelf, first", () => {
    const sections = siteSections(manifest);
    expect(sections.map((s) => [s.titleKey, s.shelf])).toEqual([
      ["sections.capabilityGuides", "capabilities"],
      ["nav.deployApp", "guides"],
      ["sections.products", "guides"],
      ["nav.advanced", "advanced"],
    ]);
    expect(sections[0].books.map((b) => b.slug)).toEqual([
      "capabilities/c2",
      "capabilities/uav",
    ]);
  });

  it("leaves the capabilities shelf out of the guides shelf", () => {
    const guides = siteSections(manifest).filter((s) => s.shelf === "guides");
    expect(guides.flatMap((s) => s.books.map((b) => b.slug))).toEqual([
      "deploy-app",
      "guides/tak-guide",
    ]);
  });

  it("has no capabilities section where the locale has no capability book", () => {
    const without = {
      ...manifest,
      collections: manifest.collections.slice(0, 3),
    };
    expect(siteSections(without).map((s) => s.shelf)).not.toContain(
      "capabilities",
    );
  });
});

describe("contentsSheetSections", () => {
  const listed = (m: LocaleManifest) =>
    contentsSheetSections(m).map((s) => [
      s.titleKey,
      s.books.map((b) => b.slug),
    ]);

  it("lists Deploy App first under Products, with no heading of its own", () => {
    expect(listed(manifest)).toEqual([
      ["sections.capabilityGuides", ["capabilities/c2", "capabilities/uav"]],
      ["sections.products", ["deploy-app", "guides/tak-guide"]],
      ["nav.advanced", ["wikis/tak"]],
    ]);
  });

  it("keeps Deploy App under Products where there is no product book", () => {
    const without = {
      ...manifest,
      collections: manifest.collections.filter((c) => c.section !== "guides"),
    };
    expect(listed(without)[1]).toEqual(["sections.products", ["deploy-app"]]);
  });

  it("changes nothing where there is no Deploy App book", () => {
    const without = {
      ...manifest,
      collections: manifest.collections.slice(1),
    };
    expect(contentsSheetSections(without)).toEqual(siteSections(without));
  });
});

describe("parentShelf", () => {
  it("sends each section back to the shelf that lists it", () => {
    expect(parentShelf("deploy-app").to).toBe("/$locale/guides");
    expect(parentShelf("guides").to).toBe("/$locale/guides");
    expect(parentShelf("wikis").to).toBe("/$locale/advanced");
    expect(parentShelf("dev").to).toBe("/$locale/dev");
  });

  it("sends a capability book back to the Capabilities shelf", () => {
    expect(parentShelf("capabilities")).toEqual({
      to: "/$locale/capabilities",
      labelKey: "sidebar.allCapabilities",
    });
  });

  it("falls back to the guides shelf for an unknown book", () => {
    expect(parentShelf(undefined)).toEqual({
      to: "/$locale/guides",
      labelKey: "sidebar.allGuides",
    });
  });
});

describe("hiddenBookShelf", () => {
  it("sends a hidden developer book, its pages and its references Home", () => {
    expect(hiddenBookShelf("architecture")).toBe("/$locale");
    expect(hiddenBookShelf("architecture/some-page-AbCdEf1234")).toBe(
      "/$locale",
    );
    expect(hiddenBookShelf("matrix")).toBe("/$locale");
  });

  it("leaves shown books alone, lookalike slugs included", () => {
    expect(
      hiddenBookShelf("deploy-app/introduction-d1XzfzOkpz"),
    ).toBeUndefined();
    expect(hiddenBookShelf("guides/matrix-guide")).toBeUndefined();
    expect(hiddenBookShelf("wikis/tak")).toBeUndefined();
    expect(hiddenBookShelf("capabilities/c2")).toBeUndefined();
    expect(hiddenBookShelf("architectures")).toBeUndefined();
  });
});
