import { describe, it, expect } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import {
  parseSyncArgs,
  collectionMatchesFilter,
  splitCollectionsByFilter,
  repoBooksLine,
  shouldSyncDoc,
  buildBookManifestPages,
  buildLocaleManifest,
  buildTranslationsFile,
  buildSlugRouteMap,
  addCarriedOverRoutes,
  groupErrorMessages,
  syncShouldFail,
  staleSlugs,
  runWithConcurrency,
  writeJson,
  keepGeneratedAtIfUnchanged,
  writeJsonKeepingTimestamp,
  type BookEntryInput,
} from "./sync-helpers";
import type { BookPageRef } from "./sidebar-generator";
import type { LocaleManifest, ManifestPage } from "../../shared/content-schema";
import type { CollectionConfig } from "../../config/collections";

const DEPLOY: CollectionConfig = {
  collectionId: "00000000-0000-4000-8000-00000000aaaa",
  label: "Deploy App",
  slug: "deploy-app",
  section: "deploy-app",
  description: "",
};
const TAK: CollectionConfig = {
  collectionId: "00000000-0000-4000-8000-00000000bbbb",
  label: "TAK Guide",
  slug: "guides/tak-guide",
  section: "guides",
  description: "",
};

const CAPABILITY: CollectionConfig = {
  collectionId: "0c2b0a11-6f1e-4c55-9d3a-5b7e2a9c1c20",
  label: "Unit command and control",
  slug: "capabilities/c2",
  section: "capabilities",
  description: "See your team.",
  source: "repo",
};

function ref(slug: string, title = slug): BookPageRef {
  return { docId: `id-${slug}`, slug, title, breadcrumb: [title] };
}

function manifestPage(
  over: Partial<ManifestPage> & Pick<ManifestPage, "id" | "slug">,
): ManifestPage {
  return {
    collection: "deploy-app",
    title: over.slug,
    breadcrumb: [over.slug],
    path: `/content/en/pages/deploy-app/${over.slug}.json`,
    updatedAt: "2026-01-01T00:00:00.000Z",
    order: 0,
    ...over,
  } as ManifestPage;
}

describe("parseSyncArgs", () => {
  it("parses flags and both --collection forms", () => {
    expect(parseSyncArgs(["--force", "--collection=guides"], {})).toMatchObject(
      {
        force: true,
        collection: "guides",
        ci: false,
      },
    );
    expect(parseSyncArgs(["--collection", "tak", "-v"], {})).toMatchObject({
      collection: "tak",
      verbose: true,
    });
  });

  it("auto-detects CI from the environment", () => {
    expect(parseSyncArgs([], { CI: "true" }).ci).toBe(true);
    expect(parseSyncArgs([], { CI: "1" }).ci).toBe(true);
    expect(parseSyncArgs(["--ci"], {}).ci).toBe(true);
    expect(parseSyncArgs([], {}).ci).toBe(false);
  });
});

describe("collectionMatchesFilter", () => {
  it("matches exact slug, prefix, substring and label", () => {
    expect(collectionMatchesFilter(DEPLOY, "deploy-app")).toBe(true);
    expect(collectionMatchesFilter(TAK, "guides")).toBe(true);
    expect(collectionMatchesFilter(TAK, "tak")).toBe(true);
    expect(collectionMatchesFilter(TAK, "TAK Guide")).toBe(true);
    expect(collectionMatchesFilter(DEPLOY, "guides")).toBe(false);
  });
});

describe("splitCollectionsByFilter", () => {
  const all = [DEPLOY, TAK, CAPABILITY];

  it("drops repo books from what Outline syncs, with or without a filter", () => {
    expect(splitCollectionsByFilter(all).outline).toEqual([DEPLOY, TAK]);
    expect(splitCollectionsByFilter(all, "guides").outline).toEqual([TAK]);
    expect(splitCollectionsByFilter(all, "capabilities").outline).toEqual([]);
  });

  it("names the repo books a filter matches, and none without a filter", () => {
    expect(splitCollectionsByFilter(all).repo).toEqual([]);
    expect(splitCollectionsByFilter(all, "c2").repo).toEqual([CAPABILITY]);
    expect(splitCollectionsByFilter(all, "capabilities").repo).toEqual([
      CAPABILITY,
    ]);
    expect(splitCollectionsByFilter(all, "tak").repo).toEqual([]);
  });

  it("says where a repo book is built, in one line", () => {
    expect(repoBooksLine([CAPABILITY])).toBe(
      "capabilities/c2 is built by `pnpm build:capability-books`, not synced from Outline.",
    );
    expect(repoBooksLine([CAPABILITY, CAPABILITY])).toContain(" are built by ");
  });
});

describe("shouldSyncDoc (incremental check)", () => {
  const t1 = "2026-01-01T00:00:00.000Z";
  const t2 = "2026-02-01T00:00:00.000Z";

  it("forces re-download with --force", () => {
    expect(shouldSyncDoc(t1, t1, true)).toBe(true);
  });
  it("downloads when there is no local state", () => {
    expect(shouldSyncDoc(t1, undefined, false)).toBe(true);
  });
  it("skips when timestamps match", () => {
    expect(shouldSyncDoc(t1, t1, false)).toBe(false);
  });
  it("re-downloads on any drift, including remote rollback", () => {
    expect(shouldSyncDoc(t2, t1, false)).toBe(true);
    expect(shouldSyncDoc(t1, t2, false)).toBe(true);
  });
});

describe("buildBookManifestPages", () => {
  it("assembles entries in reading order with statuses applied", () => {
    const previous = manifestPage({
      id: "id-b",
      slug: "b",
      updatedAt: "old",
      order: 7,
    });
    const failedPrev = manifestPage({ id: "id-c", slug: "c", order: 9 });

    const inputs: BookEntryInput[] = [
      { ref: ref("a"), updatedAt: "t-a", status: "processed" },
      { ref: ref("b"), updatedAt: "t-b", status: "skipped", previous },
      {
        ref: ref("c"),
        updatedAt: "t-c",
        status: "failed",
        previous: failedPrev,
      },
      { ref: ref("d"), updatedAt: "t-d", status: "failed" }, // no previous -> dropped
    ];

    const pages = buildBookManifestPages("en", "deploy-app", inputs);
    expect(pages.map((p) => p.slug)).toEqual(["a", "b", "c"]);
    expect(pages.map((p) => p.order)).toEqual([0, 1, 2]);

    // processed: fresh updatedAt
    expect(pages[0]).toMatchObject({
      id: "id-a",
      updatedAt: "t-a",
      path: "/content/en/pages/deploy-app/a.json",
    });
    // skipped: previous entry's fields, fresh updatedAt
    expect(pages[1]).toMatchObject({ id: "id-b", updatedAt: "t-b" });
    // failed: previous entry preserved (retried next run), reordered
    expect(pages[2]).toMatchObject({
      id: "id-c",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
  });

  it("carries the platform tag", () => {
    const pages = buildBookManifestPages("en", "deploy-app", [
      {
        ref: { ...ref("a"), platform: "android" },
        updatedAt: "t",
        status: "processed",
      },
    ]);
    expect(pages[0].platform).toBe("android");
  });
});

describe("buildBookManifestPages under-development pages", () => {
  it("copies the flag from the page ref", () => {
    const pages = buildBookManifestPages("en", "deploy-app", [
      {
        ref: { ...ref("a"), underDevelopment: true },
        updatedAt: "t",
        status: "processed",
      },
      { ref: ref("b"), updatedAt: "t", status: "processed" },
    ]);
    expect(pages.map((p) => p.underDevelopment)).toEqual([true, undefined]);
  });

  it("adds the page's own marker to the flag from its organizers", () => {
    const pages = buildBookManifestPages("en", "deploy-app", [
      {
        ref: ref("a"),
        updatedAt: "t",
        status: "processed",
        ownUnderDevelopment: true,
      },
      {
        ref: ref("b"),
        updatedAt: "t",
        status: "skipped",
        previous: manifestPage({ id: "id-b", slug: "b" }),
        ownUnderDevelopment: true,
      },
    ]);
    expect(pages.map((p) => p.underDevelopment)).toEqual([true, true]);
  });
});

describe("buildLocaleManifest book names", () => {
  it("uses the locale's name, else the label", () => {
    const named = { ...TAK, labels: { fi: "TAK-opas" } };
    const label = (locale: "en" | "fi" | "sv") =>
      buildLocaleManifest({
        locale,
        collections: [named],
        syncedPages: new Map([
          [
            named.slug,
            [manifestPage({ id: "1", slug: "p", collection: named.slug })],
          ],
        ]),
        previous: undefined,
        generatedAt: "now",
      }).collections[0].label;
    expect([label("en"), label("fi"), label("sv")]).toEqual([
      "TAK Guide",
      "TAK-opas",
      "TAK Guide",
    ]);
  });
});

describe("buildLocaleManifest", () => {
  const previous: LocaleManifest = {
    schemaVersion: 1,
    locale: "en",
    generatedAt: "then",
    collections: [],
    pages: [
      manifestPage({ id: "1", slug: "old-deploy", collection: "deploy-app" }),
      manifestPage({
        id: "2",
        slug: "old-tak",
        collection: "guides/tak-guide",
      }),
    ],
  };

  it("uses synced entries and carries over non-synced collections", () => {
    const synced = new Map([
      ["deploy-app", [manifestPage({ id: "3", slug: "new-deploy" })]],
    ]);
    const manifest = buildLocaleManifest({
      locale: "en",
      collections: [DEPLOY, TAK],
      syncedPages: synced,
      previous,
      generatedAt: "now",
    });

    expect(manifest.pages.map((p) => p.slug)).toEqual([
      "new-deploy",
      "old-tak",
    ]);
    expect(manifest.collections.map((c) => c.slug)).toEqual([
      "deploy-app",
      "guides/tak-guide",
    ]);
    expect(manifest.collections.map((c) => c.order)).toEqual([0, 1]);
  });

  it("drops a synced collection's previous pages when it produced none", () => {
    const synced = new Map([["deploy-app", [] as ManifestPage[]]]);
    const manifest = buildLocaleManifest({
      locale: "en",
      collections: [DEPLOY, TAK],
      syncedPages: synced,
      previous,
      generatedAt: "now",
    });
    expect(manifest.pages.map((p) => p.slug)).toEqual(["old-tak"]);
    // deploy-app has no pages anymore -> not listed
    expect(manifest.collections.map((c) => c.slug)).toEqual([
      "guides/tak-guide",
    ]);
  });
});

describe("buildLocaleManifest repo books", () => {
  const fiEntry = {
    slug: "capabilities/c2",
    label: "Yksikön johtaminen",
    description: "Seuraa ryhmääsi.",
    section: "capabilities" as const,
    order: 2,
    underDevelopment: true,
  };
  const previous: LocaleManifest = {
    schemaVersion: 1,
    locale: "fi",
    generatedAt: "then",
    collections: [
      {
        slug: "deploy-app",
        label: "Deploy App",
        section: "deploy-app",
        order: 0,
      },
      {
        slug: "guides/tak-guide",
        label: "TAK Guide",
        section: "guides",
        order: 1,
      },
      fiEntry,
    ],
    pages: [
      manifestPage({ id: "1", slug: "old-deploy" }),
      manifestPage({
        id: "2",
        slug: "old-tak",
        collection: "guides/tak-guide",
      }),
      manifestPage({
        id: "3",
        slug: "kartta-aB3dE5fG7h",
        collection: "capabilities/c2",
        path: "/content/fi/pages/capabilities/c2/kartta-aB3dE5fG7h.json",
        underDevelopment: true,
      }),
    ],
  };

  it("passes a repo book's entry and pages through as written", () => {
    const manifest = buildLocaleManifest({
      locale: "fi",
      collections: [DEPLOY, TAK, CAPABILITY],
      syncedPages: new Map(),
      previous,
      generatedAt: "now",
    });
    expect(manifest.collections.map((c) => c.slug)).toEqual([
      "deploy-app",
      "guides/tak-guide",
      "capabilities/c2",
    ]);
    expect(manifest.collections[2]).toEqual(fiEntry);
    expect(manifest.pages).toEqual(previous.pages);
  });

  it("keeps the repo book's own label and description while Outline books sync", () => {
    const manifest = buildLocaleManifest({
      locale: "fi",
      collections: [DEPLOY, TAK, CAPABILITY],
      syncedPages: new Map([
        ["deploy-app", [manifestPage({ id: "4", slug: "new-deploy" })]],
      ]),
      previous,
      generatedAt: "now",
    });
    expect(manifest.collections[2]).toEqual(fiEntry);
    expect(manifest.pages.map((p) => p.slug)).toEqual([
      "new-deploy",
      "old-tak",
      "kartta-aB3dE5fG7h",
    ]);
  });

  it("only renumbers the repo book when an Outline book leaves the manifest", () => {
    const manifest = buildLocaleManifest({
      locale: "fi",
      collections: [DEPLOY, TAK, CAPABILITY],
      syncedPages: new Map([["guides/tak-guide", [] as ManifestPage[]]]),
      previous,
      generatedAt: "now",
    });
    expect(manifest.collections.map((c) => [c.slug, c.order])).toEqual([
      ["deploy-app", 0],
      ["capabilities/c2", 1],
    ]);
    expect(manifest.collections[1]).toEqual({ ...fiEntry, order: 1 });
  });
});

describe("buildLocaleManifest under-development books", () => {
  it("flags synced books by their locale root and carries the flag over", () => {
    const previous: LocaleManifest = {
      schemaVersion: 1,
      locale: "en",
      generatedAt: "then",
      collections: [
        {
          slug: "guides/tak-guide",
          label: "TAK Guide",
          section: "guides",
          order: 0,
          underDevelopment: true,
        },
      ],
      pages: [
        manifestPage({
          id: "2",
          slug: "old-tak",
          collection: "guides/tak-guide",
        }),
      ],
    };
    const manifest = buildLocaleManifest({
      locale: "en",
      collections: [DEPLOY, TAK],
      syncedPages: new Map([
        ["deploy-app", [manifestPage({ id: "3", slug: "new" })]],
      ]),
      syncedBookDrafts: new Set(["deploy-app"]),
      previous,
      generatedAt: "now",
    });
    expect(
      manifest.collections.map((c) => [c.slug, c.underDevelopment ?? false]),
    ).toEqual([
      ["deploy-app", true],
      ["guides/tak-guide", true],
    ]);
  });

  it("clears the flag when a synced book's root lost the marker", () => {
    const manifest = buildLocaleManifest({
      locale: "en",
      collections: [DEPLOY],
      syncedPages: new Map([
        ["deploy-app", [manifestPage({ id: "3", slug: "new" })]],
      ]),
      syncedBookDrafts: new Set(),
      previous: {
        schemaVersion: 1,
        locale: "en",
        generatedAt: "then",
        collections: [
          {
            slug: "deploy-app",
            label: "Deploy App",
            section: "deploy-app",
            order: 0,
            underDevelopment: true,
          },
        ],
        pages: [],
      },
      generatedAt: "now",
    });
    expect(manifest.collections[0].underDevelopment).toBeUndefined();
  });
});

describe("buildTranslationsFile", () => {
  const slugRoutes = new Map([
    ["sivu-Fi1234567", "/fi/deploy-app/sivu-Fi1234567"],
    ["page-En1234567", "/en/deploy-app/page-En1234567"],
  ]);

  it("enriches bare slugs into route paths and drops unresolvable targets", () => {
    const out = buildTranslationsFile({
      newLinks: new Map([
        ["page-En1234567", { fi: "sivu-Fi1234567", sv: "missing-Sv1234567" }],
      ]),
      slugRoutes,
      validSlugs: new Set(["page-En1234567"]),
      processedSlugs: new Set(["page-En1234567"]),
      previous: undefined,
    });
    expect(out).toEqual({
      "page-En1234567": { fi: "/fi/deploy-app/sivu-Fi1234567" },
    });
  });

  it("carries previous entries unless reprocessed or gone from the manifest", () => {
    const previous = {
      "kept-Aa1234567": { fi: "/fi/deploy-app/x" },
      "reprocessed-Bb1234567": { fi: "/fi/deploy-app/stale" },
      "removed-Cc1234567": { fi: "/fi/deploy-app/y" },
    };
    const out = buildTranslationsFile({
      newLinks: new Map(), // reprocessed page no longer declares translations
      slugRoutes,
      validSlugs: new Set(["kept-Aa1234567", "reprocessed-Bb1234567"]),
      processedSlugs: new Set(["reprocessed-Bb1234567"]),
      previous,
    });
    expect(out).toEqual({ "kept-Aa1234567": { fi: "/fi/deploy-app/x" } });
  });
});

describe("buildSlugRouteMap / staleSlugs", () => {
  it("maps slugs to locale+collection routes", () => {
    const manifest: LocaleManifest = {
      schemaVersion: 1,
      locale: "fi",
      generatedAt: "now",
      collections: [],
      pages: [
        manifestPage({
          id: "1",
          slug: "sivu-Fi1234567",
          collection: "guides/tak-guide",
        }),
      ],
    };
    expect(buildSlugRouteMap([manifest]).get("sivu-Fi1234567")).toBe(
      "/fi/guides/tak-guide/sivu-Fi1234567",
    );
  });

  it("identifies files to delete", () => {
    expect(staleSlugs(["a", "b", "c"], new Set(["b"]))).toEqual(["a", "c"]);
  });
});

describe("addCarriedOverRoutes", () => {
  const manifest: LocaleManifest = {
    schemaVersion: 1,
    locale: "en",
    generatedAt: "now",
    collections: [],
    pages: [
      manifestPage({
        id: "a1",
        slug: "arch-Aa11111111",
        collection: "architecture",
      }),
      manifestPage({ id: "d1", slug: "deploy-D1", collection: "deploy-app" }),
    ],
  };

  it("indexes pages of collections not synced this run by slug, id and urlId", () => {
    const index = new Map<string, string>();
    addCarriedOverRoutes(index, [manifest, undefined], new Set(["deploy-app"]));
    expect(index).toEqual(
      new Map([
        ["arch-Aa11111111", "/en/architecture/arch-Aa11111111"],
        ["a1", "/en/architecture/arch-Aa11111111"],
        ["Aa11111111", "/en/architecture/arch-Aa11111111"],
      ]),
    );
  });

  it("keeps routes already indexed from this run", () => {
    const index = new Map([
      ["arch-Aa11111111", "/en/architecture/moved-Aa11111111"],
    ]);
    addCarriedOverRoutes(index, [manifest], new Set());
    expect(index.get("arch-Aa11111111")).toBe(
      "/en/architecture/moved-Aa11111111",
    );
    expect(index.get("d1")).toBe("/en/deploy-app/deploy-D1");
  });
});

describe("runWithConcurrency", () => {
  it("returns settled results in input order", async () => {
    const tasks = [1, 2, 3, 4].map((n) => async () => {
      if (n === 3) throw new Error("boom");
      return n * 10;
    });
    const results = await runWithConcurrency(tasks, 2);
    expect(results.map((r) => r.status)).toEqual([
      "fulfilled",
      "fulfilled",
      "rejected",
      "fulfilled",
    ]);
    expect(results[3]).toMatchObject({ value: 40 });
  });
});

describe("keepGeneratedAtIfUnchanged", () => {
  const OLD = "2026-10-31T19:30:39.474Z";
  const NEW = "2026-10-31T22:24:10.118Z";

  it("keeps the previous timestamp when nothing else changed", () => {
    const next = { generatedAt: NEW, pages: [{ slug: "a", n: 1 }] };
    const previous = { pages: [{ n: 1, slug: "a" }], generatedAt: OLD };
    expect(keepGeneratedAtIfUnchanged(next, previous).generatedAt).toBe(OLD);
  });

  it("uses the new timestamp when the content changed", () => {
    const next = { generatedAt: NEW, pages: [{ slug: "a" }, { slug: "b" }] };
    const previous = { generatedAt: OLD, pages: [{ slug: "a" }] };
    expect(keepGeneratedAtIfUnchanged(next, previous)).toBe(next);
  });

  it("uses the new timestamp when there is no usable previous file", () => {
    const next = { generatedAt: NEW };
    expect(keepGeneratedAtIfUnchanged(next, undefined)).toBe(next);
    expect(keepGeneratedAtIfUnchanged(next, { other: 1 })).toBe(next);
  });
});

describe("writeJsonKeepingTimestamp", () => {
  it("leaves an unchanged file byte for byte as it was", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "sync-helpers-"));
    const file = path.join(dir, "manifest.json");
    await writeJson(file, { generatedAt: "2026-10-31T19:30:39.474Z", a: 1 });
    const before = await fs.readFile(file, "utf-8");

    const written = await writeJsonKeepingTimestamp(file, {
      generatedAt: "2026-10-31T22:24:10.118Z",
      a: 1,
    });

    expect(written.generatedAt).toBe("2026-10-31T19:30:39.474Z");
    expect(await fs.readFile(file, "utf-8")).toBe(before);
    await fs.rm(dir, { recursive: true, force: true });
  });
});

describe("writeJson", () => {
  it("writes 2-space indented JSON with a trailing LF", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "sync-helpers-"));
    const file = path.join(dir, "nested", "out.json");
    await writeJson(file, { a: 1 });
    const content = await fs.readFile(file, "utf-8");
    expect(content).toBe(`{\n  "a": 1\n}\n`);
    await fs.rm(dir, { recursive: true, force: true });
  });
});

describe("groupErrorMessages", () => {
  it("folds identical messages, most frequent first", () => {
    expect(groupErrorMessages(["b", "a", "a", "c", "a", "b"])).toEqual([
      "a (×3)",
      "b (×2)",
      "c",
    ]);
  });

  it("returns nothing for no messages", () => {
    expect(groupErrorMessages([])).toEqual([]);
  });
});

describe("syncShouldFail", () => {
  it("fails when every failure is a key or rights error", () => {
    expect(syncShouldFail({ processed: 0, failed: 1, authFailed: 1 })).toBe(
      true,
    );
    expect(syncShouldFail({ processed: 0, failed: 40, authFailed: 40 })).toBe(
      true,
    );
  });

  it("fails when several downloads were tried and all failed", () => {
    expect(syncShouldFail({ processed: 0, failed: 3, authFailed: 0 })).toBe(
      true,
    );
  });

  it("does not fail a quiet run over one or two stray failures", () => {
    // Nothing changed in Outline, then one 5xx or a page deleted mid-run.
    expect(syncShouldFail({ processed: 0, failed: 1, authFailed: 0 })).toBe(
      false,
    );
    expect(syncShouldFail({ processed: 0, failed: 2, authFailed: 1 })).toBe(
      false,
    );
  });

  it("does not fail when something was downloaded or nothing failed", () => {
    expect(syncShouldFail({ processed: 1, failed: 5, authFailed: 5 })).toBe(
      false,
    );
    expect(syncShouldFail({ processed: 0, failed: 0, authFailed: 0 })).toBe(
      false,
    );
  });
});
