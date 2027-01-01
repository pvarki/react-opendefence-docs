import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { rebuildLocaleManifest } from "./rebuild-metadata";
import { writeJson } from "./lib/sync-helpers";
import type {
  LocaleManifest,
  PageDoc,
  SidebarConfig,
} from "../shared/content-schema";

const NOW = "2026-01-01T00:00:00.000Z";

function page(over: Partial<PageDoc> & Pick<PageDoc, "id" | "slug">): PageDoc {
  return {
    schemaVersion: 1,
    collection: "deploy-app",
    locale: "en",
    title: over.slug,
    breadcrumb: [over.slug],
    createdAt: NOW,
    updatedAt: NOW,
    headings: [],
    blocks: [],
    ...over,
  } as PageDoc;
}

describe("rebuildLocaleManifest", () => {
  let publicDir: string;
  let manifest: LocaleManifest | undefined;

  beforeAll(async () => {
    publicDir = await fs.mkdtemp(path.join(os.tmpdir(), "rebuild-meta-"));
    const en = path.join(publicDir, "content", "en");
    const pages = path.join(en, "pages", "deploy-app");

    await writeJson(
      path.join(pages, "a-Aa11111111.json"),
      page({ id: "id-a", slug: "a-Aa11111111" }),
    );
    await writeJson(
      path.join(pages, "b-Bb22222222.json"),
      page({ id: "id-b", slug: "b-Bb22222222" }),
    );
    await writeJson(
      path.join(pages, "c-Cc33333333.json"),
      page({ id: "id-c", slug: "c-Cc33333333", underDevelopment: true }),
    );
    // Invalid file is skipped with a warning, not fatal.
    await writeJson(path.join(pages, "junk.json"), { nope: 1 });

    // Sidebar puts b before a (depth-first through the group); c is absent.
    const sidebar: SidebarConfig = {
      schemaVersion: 1,
      label: "Deploy App",
      slug: "deploy-app",
      items: [
        {
          type: "group",
          id: "b-Bb22222222",
          label: "B",
          children: [
            {
              type: "doc",
              id: "b-Bb22222222",
              label: "B",
              slug: "b-Bb22222222",
            },
          ],
        },
        { type: "doc", id: "a-Aa11111111", label: "A", slug: "a-Aa11111111" },
      ],
    };
    await writeJson(path.join(en, "sidebars", "deploy-app.json"), sidebar);

    // Previous manifest provides the fallback order for c and a platform tag for a.
    const previous: LocaleManifest = {
      schemaVersion: 1,
      locale: "en",
      generatedAt: NOW,
      collections: [],
      pages: [
        {
          id: "id-a",
          slug: "a-Aa11111111",
          collection: "deploy-app",
          title: "A",
          breadcrumb: ["A"],
          path: "/content/en/pages/deploy-app/a-Aa11111111.json",
          updatedAt: NOW,
          order: 1,
          platform: "ios",
        },
        {
          id: "id-c",
          slug: "c-Cc33333333",
          collection: "deploy-app",
          title: "C",
          breadcrumb: ["C"],
          path: "/content/en/pages/deploy-app/c-Cc33333333.json",
          updatedAt: NOW,
          order: 5,
        },
      ],
    };
    await writeJson(path.join(en, "manifest.json"), previous);

    manifest = await rebuildLocaleManifest(publicDir, "en");
  });

  afterAll(async () => {
    await fs.rm(publicDir, { recursive: true, force: true });
  });

  it("orders pages by sidebar reading order, falling back to previous order", () => {
    expect(manifest).toBeDefined();
    expect(manifest!.pages.map((p) => p.slug)).toEqual([
      "b-Bb22222222", // sidebar idx 0
      "a-Aa11111111", // sidebar idx 1
      "c-Cc33333333", // not in sidebar -> previous order fallback
    ]);
    expect(manifest!.pages.map((p) => p.order)).toEqual([0, 1, 2]);
  });

  it("keeps draft pages in the reading order and carries platform", () => {
    const c = manifest!.pages.find((p) => p.slug === "c-Cc33333333");
    expect(c).toBeDefined();
    expect(c).not.toHaveProperty("hidden");
    const a = manifest!.pages.find((p) => p.slug === "a-Aa11111111");
    expect(a?.platform).toBe("ios");
  });

  it("builds collections from config order and page paths", () => {
    expect(manifest!.collections.map((c) => c.slug)).toEqual(["deploy-app"]);
    expect(manifest!.pages[0].path).toBe(
      "/content/en/pages/deploy-app/b-Bb22222222.json",
    );
  });

  it("returns undefined for a locale with no content", async () => {
    expect(await rebuildLocaleManifest(publicDir, "sv")).toBeUndefined();
  });
});

describe("rebuildLocaleManifest and the repo books", () => {
  const BOOK = "capabilities/c2";
  let publicDir: string;
  let previous: LocaleManifest;
  let manifest: LocaleManifest | undefined;

  beforeAll(async () => {
    publicDir = await fs.mkdtemp(path.join(os.tmpdir(), "rebuild-repo-"));
    const fi = path.join(publicDir, "content", "fi");
    await writeJson(
      path.join(fi, "pages", "deploy-app", "a-Aa11111111.json"),
      page({ id: "id-a", slug: "a-Aa11111111", locale: "fi" }),
    );
    // The book's page on disk says one thing, its manifest entry another:
    // the manifest is what the book's own script wrote, and it stays.
    await writeJson(
      path.join(fi, "pages", BOOK, "tiimi-Tt44444444.json"),
      page({
        id: "id-tiimi-Tt44444444",
        slug: "tiimi-Tt44444444",
        collection: BOOK,
        locale: "fi",
        title: "Disk title",
      }),
    );
    const entry = (slug: string, order: number, drafting?: true) => ({
      id: `id-${slug}`,
      slug,
      collection: BOOK,
      title: `Manifest ${slug}`,
      breadcrumb: ["Kartta", `Manifest ${slug}`],
      path: `/content/fi/pages/${BOOK}/${slug}.json`,
      updatedAt: NOW,
      order,
      ...(drafting ? { underDevelopment: true as const } : {}),
    });
    previous = {
      schemaVersion: 1,
      locale: "fi",
      generatedAt: NOW,
      collections: [
        {
          slug: BOOK,
          label: "Yksikön johtaminen",
          description: "Näe ryhmäsi.",
          section: "capabilities",
          order: 7,
        },
      ],
      pages: [
        entry("tiimi-Tt44444444", 0),
        entry("tyon-alla-Uu55555555", 1, true),
      ],
    };
    await writeJson(path.join(fi, "manifest.json"), previous);
    manifest = await rebuildLocaleManifest(publicDir, "fi");
  });

  afterAll(async () => {
    await fs.rm(publicDir, { recursive: true, force: true });
  });

  it("keeps the book's entry and pages as the manifest on disk has them, drafts too", () => {
    const book = manifest!.collections.find((c) => c.slug === BOOK);
    expect(book).toEqual({ ...previous.collections[0], order: 1 });
    expect(manifest!.pages.filter((p) => p.collection === BOOK)).toEqual(
      previous.pages,
    );
    expect(
      manifest!.pages.find((p) => p.slug === "tyon-alla-Uu55555555")
        ?.underDevelopment,
    ).toBe(true);
  });

  it("still rebuilds the other books from their pages, and lists the repo book last", () => {
    expect(manifest!.collections.map((c) => c.slug)).toEqual([
      "deploy-app",
      BOOK,
    ]);
    expect(manifest!.pages.map((p) => p.slug)).toEqual([
      "a-Aa11111111",
      "tiimi-Tt44444444",
      "tyon-alla-Uu55555555",
    ]);
  });

  it("leaves the book out when the manifest has lost it, rather than guess its words", async () => {
    const lost = { ...previous, collections: [], pages: [] };
    await writeJson(
      path.join(publicDir, "content", "fi", "manifest.json"),
      lost,
    );
    const again = await rebuildLocaleManifest(publicDir, "fi");
    expect(again!.collections.map((c) => c.slug)).toEqual(["deploy-app"]);
    expect(again!.pages.map((p) => p.collection)).toEqual(["deploy-app"]);
  });
});
