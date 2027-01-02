import { describe, expect, it, vi } from "vitest";
import type { LocaleManifest } from "@shared/content-schema";
import { applySectionStatus, loadPage } from "./loader";

// The site under a sub-path, as the pull request preview serves it.
vi.mock("@/lib/base", () => ({
  withBase: (path: string) => (path.startsWith("/") ? `/sub${path}` : path),
}));

const book = (slug: string, section: "guides" | "wikis" | "dev") => ({
  slug,
  label: slug,
  section,
  order: 0,
});

const page = (slug: string, collection: string) => ({
  id: slug,
  slug,
  collection,
  title: slug,
  breadcrumb: [slug],
  path: `/content/en/pages/${collection}/${slug}.json`,
  updatedAt: "2026-01-01T00:00:00.000Z",
  order: 0,
});

const manifest: LocaleManifest = {
  schemaVersion: 1,
  locale: "en",
  generatedAt: "2026-01-01T00:00:00.000Z",
  collections: [
    book("guides/tak-guide", "guides"),
    book("wikis/tak", "wikis"),
    book("architecture", "dev"),
  ],
  pages: [
    page("guide-page", "guides/tak-guide"),
    page("wiki-page", "wikis/tak"),
    page("dev-page", "architecture"),
  ],
};

describe("applySectionStatus", () => {
  const seen = applySectionStatus(manifest);

  it("drops the books and pages of hidden sections", () => {
    expect(seen.collections.map((c) => c.slug)).toEqual([
      "guides/tak-guide",
      "wikis/tak",
    ]);
    expect(seen.pages.map((p) => p.slug)).toEqual(["guide-page", "wiki-page"]);
  });

  it("flags books and pages of sections under construction, only those", () => {
    expect(seen.collections.map((c) => !!c.underDevelopment)).toEqual([
      false,
      true,
    ]);
    expect(seen.pages.map((p) => !!p.underDevelopment)).toEqual([false, true]);
  });
});

describe("loadPage under a sub-path", () => {
  it("puts the base path in front of a slide's picture and clip", async () => {
    const doc = {
      schemaVersion: 1,
      id: "p",
      slug: "p",
      collection: "guides/tak-guide",
      locale: "en",
      title: "P",
      breadcrumb: ["P"],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      headings: [],
      blocks: [
        {
          type: "slideset",
          source: "canonical",
          slides: [
            {
              layout: "image-left",
              html: "",
              images: [{ src: "/content/images/a.webp" }],
              clip: "/content/clips/a.mp4",
            },
          ],
        },
      ],
    };
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(doc)));
    const page = await loadPage("/content/en/pages/p.json");
    vi.unstubAllGlobals();

    expect(page.blocks[0]).toMatchObject({
      slides: [
        {
          images: [{ src: "/sub/content/images/a.webp" }],
          clip: "/sub/content/clips/a.mp4",
        },
      ],
    });
  });
});
