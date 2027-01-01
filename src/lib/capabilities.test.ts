/// <reference types="node" />
import { readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import en from "@/locales/en.json";
import fi from "@/locales/fi.json";
import sv from "@/locales/sv.json";
import {
  ART_KEYS,
  CAPABILITIES,
  capabilityByKey,
  sceneAt,
  scenePoint,
} from "./capabilities";

const LOCALES = { en, fi, sv };

/** The string at a dotted path, or undefined. */
function lookup(bundle: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown> | undefined)?.[key],
      bundle,
    );
}

/** Every dotted path under `node`, in file order. */
function paths(node: unknown, prefix = ""): string[] {
  if (typeof node !== "object" || node === null) return [prefix];
  return Object.entries(node).flatMap(([key, child]) =>
    paths(child, prefix ? `${prefix}.${key}` : key),
  );
}

const SECTION = [
  "eyebrow",
  "title",
  "open",
  "credit",
  "creditMml",
  "demo.play",
  "demo.pause",
  "demo.soon",
  "book.fullGuide",
];

/** The strings of the Capabilities shelf and of the capability books around it. */
const SHELF = [
  "capabilities.shelf.intro",
  "capabilities.shelf.openGuide",
  "capabilities.shelf.seoDescription",
  "sections.capabilityGuides",
  "sidebar.allCapabilities",
  "cover.eyebrow.capabilities",
];

/** A picture's path on disk, from the site-root path the page uses. */
const onDisk = (src: string) =>
  join(dirname(fileURLToPath(import.meta.url)), "../../public", src);

/** The size in pixels a WebP file declares (lossy, lossless or extended). */
function webpSize(file: string): { width: number; height: number } {
  const b = readFileSync(file);
  expect(b.toString("ascii", 0, 4), file).toBe("RIFF");
  expect(b.toString("ascii", 8, 12), file).toBe("WEBP");
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8 ") {
    return {
      width: b.readUInt16LE(26) & 0x3fff,
      height: b.readUInt16LE(28) & 0x3fff,
    };
  }
  if (kind === "VP8X") {
    return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  }
  expect(kind, file).toBe("VP8L");
  return {
    width: 1 + (b[21] | ((b[22] & 0x3f) << 8)),
    height: 1 + ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)),
  };
}

/** No picture is over this many bytes: the page loads on a phone. */
const MAX_PICTURE_BYTES = 300_000;

/** What an MP4's headers declare: the video's size in pixels, its length in seconds, an audio track. */
function mp4Info(file: string) {
  const b = readFileSync(file);
  expect(b.toString("ascii", 4, 8), file).toBe("ftyp");
  const mdat = b.indexOf("mdat", 0, "ascii");
  const moov = b.indexOf("moov", 0, "ascii");
  // `+faststart`: the index comes first, so the video starts before it is all loaded.
  expect(moov, `${file} has its moov box first`).toBeGreaterThan(0);
  expect(moov, `${file} has its moov box first`).toBeLessThan(mdat);
  const head = b.subarray(0, mdat);
  const payload = (type: string) => {
    const i = head.indexOf(type, 0, "ascii");
    expect(i, `${file} has a ${type} box`).toBeGreaterThan(0);
    return i + 4;
  };
  const mvhd = payload("mvhd");
  const tkhd = payload("tkhd");
  expect(b[mvhd], "mvhd version").toBe(0);
  expect(b[tkhd], "tkhd version").toBe(0);
  return {
    width: b.readUInt32BE(tkhd + 76) / 65536,
    height: b.readUInt32BE(tkhd + 80) / 65536,
    seconds: b.readUInt32BE(mvhd + 16) / b.readUInt32BE(mvhd + 12),
    h264: head.includes("avc1"),
    audio: head.includes("soun"),
  };
}

/** A demo video is at most this big: the home page may start it on a phone. */
const MAX_VIDEO_BYTES = 2.5 * 1024 * 1024;

/** The English manifest as synced: the books and pages the guides may point at. */
const manifest = JSON.parse(
  readFileSync(onDisk("/content/en/manifest.json"), "utf8"),
) as {
  collections: { slug: string }[];
  pages: { collection: string; slug: string }[];
};

describe("capabilities strings", () => {
  it.each(Object.entries(LOCALES))("has the section's in %s", (_l, bundle) => {
    for (const key of SECTION) {
      expect(lookup(bundle, `home.capabilities.${key}`), key).toEqual(
        expect.any(String),
      );
    }
  });

  it.each(Object.entries(LOCALES))(
    "has the shelf's strings in %s",
    (_l, bundle) => {
      for (const key of SHELF) {
        expect(lookup(bundle, key), key).toEqual(expect.any(String));
      }
    },
  );

  it("has the same keys in the same order in en, fi and sv", () => {
    const keys = paths(en.home.capabilities);
    expect(paths(fi.home.capabilities)).toEqual(keys);
    expect(paths(sv.home.capabilities)).toEqual(keys);
  });

  it("has no key a page no longer reads", () => {
    for (const bundle of Object.values(LOCALES)) {
      const section = bundle.home.capabilities as Record<string, unknown>;
      for (const gone of [
        "prev",
        "position",
        "legend",
        "switch",
        "chapters",
        "points",
        "capGuide",
        "chapterGuide",
        "contents",
        "enlarge",
        "roles",
        "diagrams",
      ]) {
        expect(section, gone).not.toHaveProperty(gone);
      }
    }
  });

  it.each(Object.entries(LOCALES))(
    "labels every icon of the drawings in %s",
    (_locale, bundle) => {
      for (const keys of Object.values(ART_KEYS)) {
        for (const key of keys) {
          expect(lookup(bundle, `home.capabilities.art.${key}`), key).toEqual(
            expect.any(String),
          );
        }
      }
    },
  );

  it.each(Object.entries(LOCALES))(
    "names the Capabilities stop in %s",
    (_locale, bundle) => {
      expect(lookup(bundle, "nav.capabilities")).toEqual(expect.any(String));
    },
  );

  describe.each(CAPABILITIES)("$key", (cap) => {
    it.each(Object.entries(LOCALES))(
      "has every title, chapter, text and alt in %s",
      (_locale, bundle) => {
        const at = (path: string) =>
          lookup(bundle, `home.capabilities.${cap.key}.${path}`);
        for (const key of ["title", "desc"]) {
          expect(at(key), key).toEqual(expect.any(String));
        }
        expect(at("seoDescription")).toBeUndefined();
        for (const { key, points } of cap.chapters) {
          expect(at(`chapters.${key}.label`), key).toEqual(expect.any(String));
          for (const point of points) {
            for (const part of ["title", "text"]) {
              expect(
                at(`points.${point.key}.${part}`),
                `${point.key} ${part}`,
              ).toEqual(expect.any(String));
            }
          }
        }
      },
    );
  });
});

describe("capabilities data", () => {
  describe.each(CAPABILITIES)("$key", (cap) => {
    const points = cap.chapters.flatMap((c) => c.points);

    it("keeps point and chapter keys unique", () => {
      const chapters = cap.chapters.map((c) => c.key);
      const keys = points.map((p) => p.key);
      expect(new Set(chapters).size).toBe(chapters.length);
      expect(new Set(keys).size).toBe(keys.length);
    });

    it("holds a point in each chapter", () => {
      for (const { points } of cap.chapters) {
        expect(points.length).toBeGreaterThanOrEqual(1);
      }
    });

    it("lists its guides in order, each one a page or a book its manifest has", () => {
      const books = new Set(manifest.collections.map((c) => c.slug));
      const pages = new Set(
        manifest.pages.map((p) => `${p.collection}/${p.slug}`),
      );
      const lists = [
        ...cap.chapters.map((c) => ({ key: c.key, guides: c.guides })),
        ...points.map((p) => ({ key: p.key, guides: p.guides })),
      ];
      for (const { key, guides } of lists) {
        expect(new Set(guides).size, `${key} lists a splat twice`).toBe(
          guides.length,
        );
        for (const guide of guides) {
          if (books.has(guide) || pages.has(guide)) continue;
          // A book this manifest lacks (still in another branch) is not judged.
          const book = guide.slice(0, guide.lastIndexOf("/"));
          expect(books.has(book), `${key}: ${guide}`).toBe(false);
        }
      }
    });
  });

  it("finds a capability by its key, and only by its key", () => {
    expect(capabilityByKey("uav")?.key).toBe("uav");
    expect(capabilityByKey("c2")?.key).toBe("c2");
    expect(capabilityByKey("video")).toBeUndefined();
    expect(capabilityByKey("")).toBeUndefined();
  });

  it("keeps the order the page was drawn in", () => {
    const chapters = (key: string) =>
      capabilityByKey(key)?.chapters.map((c) => c.key);
    expect(chapters("c2")).toEqual([
      "map",
      "picture",
      "comms",
      "video",
      "files",
      "manage",
      "more",
    ]);
    expect(chapters("uav")).toEqual(["request", "plan", "fly", "browser"]);
  });

  it("puts the points of the new chapters in their order", () => {
    const points = (cap: string, chapter: string) =>
      capabilityByKey(cap)
        ?.chapters.find((c) => c.key === chapter)
        ?.points.map((p) => p.key);
    expect(points("c2", "picture")).toEqual([
      "inbox",
      "layers",
      "desk",
      "know",
    ]);
    expect(points("c2", "video")).toEqual(["send", "uas", "browser", "atak"]);
    expect(points("c2", "files")).toEqual(["files", "share"]);
    // HQ draws the corridors, the drone team lists its drones, then it plans:
    // the plan names Lake North and Scout after the reader has seen them made.
    expect(points("uav", "plan")).toEqual(["corridors", "drones", "plan"]);
    expect(
      capabilityByKey("uav")
        ?.demo?.scenes.filter((scene) => scene.point.startsWith("plan."))
        .map((scene) => [scene.point, scene.at]),
    ).toEqual([
      ["plan.corridors", 28],
      ["plan.drones", 37],
      ["plan.plan", 46],
    ]);
    expect(points("uav", "fly")).toEqual(["watch", "report"]);
    expect(points("uav", "browser")).toEqual(["browser", "desk"]);
  });

  it("is prerendered: the build lists the Capabilities shelf, and the books come from the manifest", () => {
    const script = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        "../../scripts/seo/prerender.ts",
      ),
      "utf8",
    );
    expect(script).toMatch(
      /"capabilities",\s*"nav\.capabilities",\s*"capabilities\.shelf\.seoDescription"/,
    );
    // The capability pages are books: no route of their own to keep in step.
    expect(script).not.toContain("home.capabilities.");
  });

  it("builds only the parts that are not in a release", () => {
    const building = (cap: string) =>
      capabilityByKey(cap)
        ?.chapters.flatMap((c) => c.points)
        .filter((p) => p.status === "building")
        .map((p) => p.key);
    expect(building("c2")).toEqual(["desk", "know", "next", "build"]);
    expect(building("uav")).toEqual(["browser", "desk"]);
  });
});

describe("capabilities demo videos", () => {
  const withDemo = CAPABILITIES.flatMap((cap) =>
    cap.demo ? [{ cap, demo: cap.demo }] : [],
  );

  it("has a demo for each capability that has a video", () => {
    expect(withDemo.map(({ cap }) => cap.key)).toEqual(["c2", "uav"]);
  });

  describe.each(withDemo)("$cap.key", ({ cap, demo }) => {
    const points = cap.chapters.flatMap((chapter) =>
      chapter.points.map((point) => ({
        id: `${chapter.key}.${point.key}`,
        point,
      })),
    );

    it("keeps its video and its poster beside the others, light, and as large as it says", () => {
      expect(demo.video).toBe(`/videos/capabilities/${cap.key}.mp4`);
      expect(demo.poster).toBe(`/videos/capabilities/${cap.key}.webp`);
      expect(webpSize(onDisk(demo.poster))).toEqual({
        width: demo.width,
        height: demo.height,
      });
      expect(statSync(onDisk(demo.poster)).size).toBeLessThanOrEqual(
        MAX_PICTURE_BYTES,
      );
      expect(statSync(onDisk(demo.video)).size).toBeLessThanOrEqual(
        MAX_VIDEO_BYTES,
      );
    });

    it("is a phone screen in H.264 with no sound, as long as its last scene needs", () => {
      const info = mp4Info(onDisk(demo.video));
      expect(info).toMatchObject({
        width: demo.width,
        height: demo.height,
        h264: true,
        audio: false,
      });
      expect(info.height).toBeGreaterThan(info.width);
      const last = demo.scenes[demo.scenes.length - 1];
      expect(info.seconds).toBeGreaterThan(last.at);
    });

    it("lists its scenes from the start, in time order and in the order of the points", () => {
      expect(demo.scenes[0].at).toBe(0);
      const order = demo.scenes.map((scene) =>
        points.findIndex((p) => p.id === scene.point),
      );
      expect(order.every((i) => i >= 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
      const times = demo.scenes.map((scene) => scene.at);
      expect([...new Set(times)].sort((a, b) => a - b)).toEqual(times);
    });

    it("tells which scene is on show: the last one that has started", () => {
      const [, second] = demo.scenes;
      expect(sceneAt(demo, 0)).toBe(0);
      expect(sceneAt(demo, second.at - 0.01)).toBe(0);
      expect(sceneAt(demo, second.at)).toBe(1);
      expect(sceneAt(demo, 1e6)).toBe(demo.scenes.length - 1);
    });
  });

  it("finds the point of a scene, and none for a name the data does not have", () => {
    const c2 = capabilityByKey("c2");
    if (!c2) throw new Error("no c2");
    expect(scenePoint(c2, { point: "comms.chat", at: 0 })?.point.key).toBe(
      "chat",
    );
    expect(scenePoint(c2, { point: "comms.nope", at: 0 })).toBeUndefined();
    expect(scenePoint(c2, { point: "nope.chat", at: 0 })).toBeUndefined();
    expect(scenePoint(c2, { point: "chat", at: 0 })).toBeUndefined();
  });
});
