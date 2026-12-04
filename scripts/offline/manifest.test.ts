import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildOfflineManifest } from "./manifest";

let dir: string;

function write(file: string, body: string | Buffer) {
  const full = path.join(dir, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, body);
}

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "offline-manifest-"));
  write(
    "content/en/manifest.json",
    JSON.stringify({
      schemaVersion: 1,
      locale: "en",
      generatedAt: "2026-12-01T00:00:00Z",
      collections: [
        { slug: "tak", section: "guides" },
        { slug: "api", section: "dev" },
      ],
      pages: [
        { collection: "tak", path: "/content/en/pages/tak/a.json" },
        { collection: "api", path: "/content/en/pages/api/b.json" },
      ],
    }),
  );
  write(
    "content/en/pages/tak/a.json",
    JSON.stringify({
      blocks: [
        { type: "image", src: "/content/images/en/one.webp" },
        {
          type: "html",
          html: '<p><img src="/content/images/en/two.webp"><a href="/content/files/guide.pdf">PDF</a></p>',
        },
        // Listed twice, downloaded once.
        { type: "image", src: "/content/images/en/one.webp" },
        // Gone from disk: left out.
        { type: "image", src: "/content/images/en/missing.webp" },
      ],
    }),
  );
  write(
    "content/en/pages/api/b.json",
    JSON.stringify({
      blocks: [{ type: "image", src: "/content/images/en/hidden.webp" }],
    }),
  );
  write("content/images/en/one.webp", Buffer.alloc(100));
  write("content/images/en/two.webp", Buffer.alloc(50));
  write("content/images/en/hidden.webp", Buffer.alloc(10));
  write("content/files/guide.pdf", Buffer.alloc(1000));
  write("images/logos/tak.webp", Buffer.alloc(7));
  write("api-specs/manifest.json", "{}");
  write("api-specs/deploy/openapi.json", "{}");
});

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("buildOfflineManifest", () => {
  it("lists the shown books' images and files, and the site's own", () => {
    const manifest = buildOfflineManifest(dir, "en");
    expect(manifest.assets).toEqual([
      { url: "/content/files/guide.pdf", bytes: 1000 },
      { url: "/content/images/en/one.webp", bytes: 100 },
      { url: "/content/images/en/two.webp", bytes: 50 },
      { url: "/images/logos/tak.webp", bytes: 7 },
      { url: "/api-specs/deploy/openapi.json", bytes: 2 },
    ]);
    expect(manifest.bytes).toBe(1159);
  });

  it("versions the file set", () => {
    const before = buildOfflineManifest(dir, "en").version;
    expect(buildOfflineManifest(dir, "en").version).toBe(before);
    write("images/new.webp", Buffer.alloc(3));
    expect(buildOfflineManifest(dir, "en").version).not.toBe(before);
  });
});
