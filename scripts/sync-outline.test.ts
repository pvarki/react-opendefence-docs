// @vitest-environment node
import { createHash } from "node:crypto";
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { CollectionConfig } from "../config/collections";
import { UNDER_DEVELOPMENT_MARKER } from "./lib/authoring-markers";
import { getCachedDocumentInfo, syncCollection } from "./sync-outline";

// The sync fixes its content root from the working directory when it loads.
const root = vi.hoisted(() => {
  const dir = `${process.env.TMPDIR ?? "/tmp"}/sync-outline-test-${process.pid}`;
  vi.spyOn(process, "cwd").mockReturnValue(dir);
  return dir;
});
vi.mock("dotenv/config", () => ({}));

type Client = Parameters<typeof syncCollection>[0];

const clip = Buffer.from("not really a video");
const clipSrc = `/content/clips/${createHash("sha256").update(clip).digest("hex").slice(0, 16)}.mp4`;

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", // pragma: allowlist secret
  "base64",
);

const BODY = [
  UNDER_DEVELOPMENT_MARKER,
  "",
  "META: slides",
  "",
  "## One",
  "",
  "![s1](attachments/shot.png)",
  "",
  "Hi.",
  "",
  "[c.mp4](attachments/c.mp4)",
].join("\n");

const client = {
  getDocumentInfo: async () => ({
    createdAt: "t0",
    updatedAt: "t1",
    text: "",
  }),
  getDocumentAsMarkdown: async () => "",
  downloadDocumentWithImages: async () => ({
    markdown: BODY,
    images: new Map([
      ["attachments/shot.png", png],
      ["attachments/c.mp4", clip],
    ]),
  }),
} as unknown as Client;

function book(slug: string, section?: "capabilities"): CollectionConfig {
  return {
    collectionId: slug,
    label: slug,
    slug,
    description: "",
    ...(section ? { section } : {}),
  } as CollectionConfig;
}

const node = (id: string) => ({
  id,
  title: id,
  url: `/doc/${id}`,
  children: [],
});

/** One English sync of a book holding `ids`, one of them per page. */
async function sync(
  collection: CollectionConfig,
  ids: string[],
  previous: {
    id: string;
    updatedAt: string;
    underDevelopment?: boolean;
  }[] = [],
) {
  for (const id of ids) await getCachedDocumentInfo(client, id);
  const structure = {
    en: { ...node(`${collection.slug}-root`), children: ids.map(node) },
  } as unknown as Parameters<typeof syncCollection>[2];
  const { books } = await syncCollection(
    client,
    { ...collection, noLocale: true },
    structure,
    { force: false, ci: true, verbose: false },
    new Map([["en", { pages: previous } as never]]),
    new Map(),
    { keys: new Set(), relinkKeys: new Set() },
  );
  return books.get("en")!.entries;
}

async function pageJson(collection: string, slug: string) {
  const file = path.join(
    root,
    "public/content/en/pages",
    collection,
    `${slug}.json`,
  );
  return JSON.parse(await readFile(file, "utf8"));
}

beforeAll(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterAll(async () => {
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

describe("syncCollection", () => {
  it("gives a capability book's slides alt text and flags a marked page", async () => {
    const [entry] = await sync(book("capabilities/c2", "capabilities"), ["a"]);
    expect(entry.underDevelopment).toBe(true);
    const page = await pageJson("capabilities/c2", "a");
    const [slide] = page.blocks[0].slides;
    expect(slide.images[0].alt).toBe("One. Hi.");
    expect(slide.clip).toBe(clipSrc);
  });

  it("gives no alt text in another book", async () => {
    const [entry] = await sync(book("guides/tak-guide"), ["b"]);
    expect(entry.underDevelopment).toBe(true);
    const page = await pageJson("guides/tak-guide", "b");
    expect(page.blocks[0].slides[0].images[0].alt).toBeUndefined();
  });

  it("keeps a skipped page's flag from its page JSON only", async () => {
    const collection = book("guides/skipped");
    await sync(collection, ["c", "d"]);
    // "d" loses its own marker; only its old manifest entry still has a flag.
    const file = path.join(
      root,
      "public/content/en/pages/guides/skipped/d.json",
    );
    const { underDevelopment: _own, ...unmarked } = await pageJson(
      "guides/skipped",
      "d",
    );
    await writeFile(file, JSON.stringify(unmarked));

    const entries = await sync(
      collection,
      ["c", "d"],
      ["c", "d"].map((id) => ({
        id,
        updatedAt: "t1",
        underDevelopment: true,
      })),
    );
    expect(entries.map((e) => e.underDevelopment)).toEqual([true, undefined]);
  });
});
