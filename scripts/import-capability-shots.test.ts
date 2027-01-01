/// <reference types="node" />
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_CLIP_BYTES,
  clipProblem,
  correctionOf,
  importShoot,
  mp4Tracks,
} from "./import-capability-shots";
import {
  jsonText,
  parseShots,
  parseStories,
  readShots,
  readStories,
  type Stories,
} from "./lib/capability-stories";
import { webpSize } from "./build-capability-books";

// ---------------------------------------------------------------------------
// A shoot folder and a tree to import it into, made fresh for each test
// ---------------------------------------------------------------------------

const STORIES: Stories = parseStories({
  "c2.map.team": [
    { id: "c2-map-team-1", title: "Your team", text: "One.", phone: "ALPHA1" },
    {
      id: "c2-map-team-2",
      title: "Open details",
      text: "Two.",
      phone: "ALPHA1",
    },
    {
      id: "c2-map-team-3",
      title: "Who and where",
      text: "Three.",
      phone: "ALPHA1",
    },
  ],
  "c2.picture.know": [
    {
      id: "c2-picture-know-1",
      title: "Ask what we know",
      text: "Drawn.",
      phone: "drawn",
      drawn: "Know's Ask page",
    },
  ],
});

// Converting pictures of a phone's size is slow on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const pngs = new Map<string, Promise<Buffer>>();

/** A PNG of `width` x `height`, made once. */
const png = (width: number, height: number): Promise<Buffer> => {
  const key = `${width}x${height}`;
  const made =
    pngs.get(key) ??
    sharp({
      create: {
        width,
        height,
        channels: 3,
        background: { r: 30, g: 20, b: 40 },
      },
    })
      .png()
      .toBuffer();
  pngs.set(key, made);
  return made;
};

const box = (type: string, ...children: Buffer[]): Buffer => {
  const body = Buffer.concat(children);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + body.length, 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
};

/** An MP4 that is boxes only: the import reads the tracks and nothing more. */
const mp4 = (...handlers: string[]): Buffer =>
  Buffer.concat([
    box("ftyp", Buffer.from("isom\0\0\0\0isom", "latin1")),
    box(
      "moov",
      ...handlers.map((h) =>
        box(
          "trak",
          box(
            "mdia",
            box(
              "hdlr",
              Buffer.concat([
                Buffer.alloc(8),
                Buffer.from(h, "latin1"),
                Buffer.alloc(13),
              ]),
            ),
          ),
        ),
      ),
    ),
    box("mdat", Buffer.alloc(64)),
  ]);

let dir: string;
let folder: string;
let root: string;

const entry = (over: Record<string, unknown>) => ({
  id: "c2-map-team-1",
  file: "shots/c2-map-team-1.png",
  width: 1080,
  height: 2340,
  tap: null,
  phone: "ALPHA1",
  clip: null,
  ...over,
});

const shoot = async (
  entries: Record<string, unknown>[],
  pictures: Record<string, Buffer> = {},
) => {
  mkdirSync(path.join(folder, "shots"), { recursive: true });
  mkdirSync(path.join(folder, "clips"), { recursive: true });
  const phone = await png(1080, 2340);
  for (const e of entries) {
    if (typeof e.file === "string") {
      writeFileSync(path.join(folder, e.file), pictures[e.file] ?? phone);
    }
  }
  writeFileSync(path.join(folder, "shots.json"), JSON.stringify(entries));
};

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "import-shots-"));
  folder = path.join(dir, "folder");
  root = path.join(dir, "root");
  mkdirSync(folder);
  mkdirSync(path.join(root, "src", "lib", "capabilityStories"), {
    recursive: true,
  });
  writeFileSync(
    path.join(root, "src", "lib", "capabilityStories", "en.json"),
    jsonText(STORIES),
  );
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

const at = (...parts: string[]) => path.join(root, ...parts);

// ---------------------------------------------------------------------------

describe("importing a shoot", () => {
  it("converts the pictures, writes the taps as fractions and keeps a clip as it is", async () => {
    const clip = mp4("vide");
    const desk = await png(1440, 900);
    await shoot(
      [
        entry({ tap: { x: 540, y: 1170 } }),
        entry({
          id: "c2-map-team-2",
          file: "shots/c2-map-team-2.png",
          clip: "clips/c2-map-team-2.mp4",
        }),
        entry({
          id: "c2-map-team-3",
          file: "shots/c2-map-team-3.png",
          width: 1440,
          height: 900,
        }),
      ],
      { "shots/c2-map-team-3.png": desk },
    );
    writeFileSync(path.join(folder, "clips", "c2-map-team-2.mp4"), clip);

    const report = await importShoot({ folder, root });
    expect(report.failures).toEqual([]);
    expect(report.clean).toBe(3);
    expect(report.wrote).toBe(true);

    const shots = readShots(root);
    expect(shots["c2-map-team-1"]).toEqual({
      file: "/images/capabilities/story/c2-map-team-1.webp",
      width: 1080,
      height: 2340,
      tap: { x: 0.5, y: 0.5 },
      clip: null,
    });
    expect(shots["c2-map-team-2"].clip).toBe(
      "/videos/capabilities/story/c2-map-team-2.mp4",
    );
    expect(shots["c2-map-team-3"]).toMatchObject({ width: 1440, height: 900 });

    // At its own size, as WebP.
    expect(
      webpSize(
        at("public", "images", "capabilities", "story", "c2-map-team-1.webp"),
      ),
    ).toEqual({ width: 1080, height: 2340 });
    expect(
      webpSize(
        at("public", "images", "capabilities", "story", "c2-map-team-3.webp"),
      ),
    ).toEqual({ width: 1440, height: 900 });
    // The clip is copied byte for byte.
    expect(
      readFileSync(
        at("public", "videos", "capabilities", "story", "c2-map-team-2.mp4"),
      ),
    ).toEqual(clip);
  });

  it("writes a slide that could not be shot as file null, and keeps it in the story", async () => {
    await shoot([
      entry({ file: null, width: null, height: null, phone: null }),
    ]);
    const report = await importShoot({ folder, root });
    expect(report.failures).toEqual([]);
    expect(readShots(root)["c2-map-team-1"]).toEqual({
      file: null,
      width: null,
      height: null,
      tap: null,
      clip: null,
    });
    expect(existsSync(at("public", "images", "capabilities", "story"))).toBe(
      false,
    );
    expect(readStories(root, "en")["c2.map.team"]).toHaveLength(3);
    expect(report.changes.join("\n")).toContain(
      "c2-map-team-1: could not be shot",
    );
  });

  it("corrects a title and text from the entry's fields, or from its note", async () => {
    await shoot([
      entry({
        id: "c2-map-team-1",
        title: "Your team on the map",
        text: "Tap CHARLIE3.",
      }),
      entry({
        id: "c2-map-team-2",
        file: "shots/c2-map-team-2.png",
        note: "Differs: one extra ring. Corrected title: Open the ring. Corrected text: Tap the pin at the bottom.",
      }),
    ]);
    const report = await importShoot({ folder, root });
    expect(report.failures).toEqual([]);
    const slides = readStories(root, "en")["c2.map.team"];
    expect(slides[0]).toMatchObject({
      title: "Your team on the map",
      text: "Tap CHARLIE3.",
    });
    expect(slides[1]).toMatchObject({
      title: "Open the ring",
      text: "Tap the pin at the bottom.",
    });
    // The slide the shoot did not name is as it was.
    expect(slides[2]).toEqual(STORIES["c2.map.team"][2]);
    expect(report.changes).toContain(
      'story c2-map-team-2: title "Open details" -> "Open the ring"',
    );
    // The translators are told which slides have new English words.
    expect(report.warnings).toContain(
      "fi and sv need new words for 2 slide(s): c2-map-team-1, c2-map-team-2",
    );
  });

  it("adds a slide the stories lack, in its place by number", async () => {
    await shoot([
      entry({
        id: "c2-map-team-4",
        file: "shots/c2-map-team-4.png",
        title: "One more",
        text: "Tap it.",
        phone: "BRAVO2",
      }),
    ]);
    // A slide between two: number 2 exists, so the new one is a later number.
    const report = await importShoot({ folder, root });
    expect(report.failures).toEqual([]);
    expect(readStories(root, "en")["c2.map.team"].map((s) => s.id)).toEqual([
      "c2-map-team-1",
      "c2-map-team-2",
      "c2-map-team-3",
      "c2-map-team-4",
    ]);
    expect(readStories(root, "en")["c2.map.team"][3]).toEqual({
      id: "c2-map-team-4",
      title: "One more",
      text: "Tap it.",
      phone: "BRAVO2",
    });
  });

  it("keeps what a story slide carries besides the words, and the slides it is not told about", async () => {
    await shoot([entry({ title: "Your team now" })]);
    const file = at("src", "lib", "capabilityStories", "en.json");
    const stories = JSON.parse(readFileSync(file, "utf8"));
    stories["c2.map.team"][0].map = true;
    stories["c2.map.team"][0].diagram = { key: "team-x", labels: { a: "A" } };
    writeFileSync(file, jsonText(stories));
    await importShoot({ folder, root });
    const slide = readStories(root, "en")["c2.map.team"][0];
    expect(slide).toMatchObject({
      title: "Your team now",
      map: true,
      diagram: { key: "team-x", labels: { a: "A" } },
    });
    expect(readStories(root, "en")["c2.picture.know"]).toEqual(
      STORIES["c2.picture.know"],
    );
  });

  it("changes nothing on a second run, and nothing at all in a dry run", async () => {
    await shoot([
      entry({ tap: { x: 10, y: 20 }, title: "Your team now" }),
      entry({
        id: "c2-map-team-2",
        file: null,
        width: null,
        height: null,
      }),
    ]);
    const dry = await importShoot({ folder, root, dryRun: true });
    expect(dry.failures).toEqual([]);
    expect(dry.files.length).toBeGreaterThan(0);
    expect(dry.wrote).toBe(false);
    expect(existsSync(at("src", "lib", "capabilityShots.json"))).toBe(false);
    expect(existsSync(at("public"))).toBe(false);

    const first = await importShoot({ folder, root });
    expect(first.wrote).toBe(true);
    const second = await importShoot({ folder, root });
    expect(second.files).toEqual([]);
    expect(second.wrote).toBe(false);
  });

  it("takes a slide back to not shot: its picture and clip go", async () => {
    const clip = mp4("vide");
    await shoot([entry({ clip: "clips/c2-map-team-1.mp4" })]);
    writeFileSync(path.join(folder, "clips", "c2-map-team-1.mp4"), clip);
    await importShoot({ folder, root });
    const image = at(
      "public",
      "images",
      "capabilities",
      "story",
      "c2-map-team-1.webp",
    );
    const video = at(
      "public",
      "videos",
      "capabilities",
      "story",
      "c2-map-team-1.mp4",
    );
    expect(existsSync(image) && existsSync(video)).toBe(true);

    await shoot([entry({ file: null, width: null, height: null })]);
    const report = await importShoot({ folder, root });
    expect(report.failures).toEqual([]);
    expect(existsSync(image) || existsSync(video)).toBe(false);
    expect(readShots(root)["c2-map-team-1"].file).toBeNull();
  });

  it("keeps the slides of an earlier shoot that this one lacks, and orders the file by the stories", async () => {
    await shoot([
      entry({ id: "c2-map-team-3", file: "shots/c2-map-team-3.png" }),
    ]);
    await importShoot({ folder, root });
    await shoot([entry({})]);
    await importShoot({ folder, root });
    expect(Object.keys(readShots(root))).toEqual([
      "c2-map-team-1",
      "c2-map-team-3",
    ]);
  });

  it("says where the shoot stands: a job it has not answered for keeps its stills", async () => {
    await shoot([entry({})]);
    const report = await importShoot({ folder, root });
    expect(report.warnings.join("\n")).toContain(
      "c2.map.team waits for c2-map-team-2, c2-map-team-3",
    );
    expect(report.changes.at(-1)).toBe(
      "jobs: 0 answered (the books tell their story), 1 partly, 1 not reached",
    );
  });

  it("warns of a title and text outside the rules, and of a picture for a drawn slide", async () => {
    await shoot([
      entry({
        id: "c2-picture-know-1",
        file: "shots/c2-picture-know-1.png",
        title: "Far too many words for a title",
        text: "x".repeat(151),
      }),
    ]);
    const report = await importShoot({ folder, root });
    expect(report.failures).toEqual([]);
    const text = report.warnings.join("\n");
    expect(text).toContain("is 7 words");
    expect(text).toContain("151 characters");
    expect(text).toContain("a drawn slide has a picture");
  });
});

describe("refusing", () => {
  const refused = async (
    entries: Record<string, unknown>[],
    pictures: Record<string, Buffer> = {},
  ) => {
    await shoot(entries, pictures);
    const report = await importShoot({ folder, root });
    // All or nothing.
    expect(report.wrote).toBe(false);
    expect(existsSync(at("src", "lib", "capabilityShots.json"))).toBe(false);
    expect(existsSync(at("public"))).toBe(false);
    return report;
  };

  it("a picture that is not a phone screen or a desk screen, whatever the manifest says", async () => {
    const report = await refused([entry({ width: 1080, height: 2000 })], {
      "shots/c2-map-team-1.png": await png(1080, 2000),
    });
    expect(report.clean).toBe(0);
    expect(report.failures).toEqual([
      {
        id: "c2-map-team-1",
        reason: expect.stringContaining("is 1080x2000"),
      },
    ]);
    // A landscape picture of another size, too.
    const other = await refused([entry({ width: 1440, height: 1000 })], {
      "shots/c2-map-team-1.png": await png(1440, 1000),
    });
    expect(other.failures[0].reason).toContain("1440x1000");
  });

  it("a size in the manifest that is not the file's", async () => {
    const report = await refused([entry({ width: 1440, height: 900 })]);
    expect(report.failures[0].reason).toContain("shots.json says 1440x900");
  });

  it("a tap outside the picture", async () => {
    const report = await refused([
      entry({ tap: { x: 1081, y: 100 } }),
      entry({
        id: "c2-map-team-2",
        file: "shots/c2-map-team-2.png",
        tap: { x: 10, y: -1 },
      }),
    ]);
    expect(report.clean).toBe(0);
    expect(report.failures.map((f) => f.id)).toEqual([
      "c2-map-team-1",
      "c2-map-team-2",
    ]);
    expect(report.failures[0].reason).toContain(
      "outside the 1080x2340 picture",
    );
  });

  it("a tap on the picture's edge is inside", async () => {
    await shoot([entry({ tap: { x: 1080, y: 0 } })]);
    const report = await importShoot({ folder, root });
    expect(report.failures).toEqual([]);
    expect(readShots(root)["c2-map-team-1"].tap).toEqual({ x: 1, y: 0 });
  });

  it("a clip over 600 KiB, with a sound track, or that is not an MP4", async () => {
    const big = Buffer.concat([mp4("vide"), Buffer.alloc(MAX_CLIP_BYTES)]);
    const files: Record<string, Buffer> = {
      "c2-map-team-1": big,
      "c2-map-team-2": mp4("vide", "soun"),
      "c2-map-team-3": Buffer.from("not a video at all, just text"),
    };
    await shoot(
      Object.keys(files).map((id) =>
        entry({
          id,
          file: `shots/${id}.png`,
          clip: `clips/${id}.mp4`,
        }),
      ),
    );
    for (const [id, bytes] of Object.entries(files)) {
      writeFileSync(path.join(folder, "clips", `${id}.mp4`), bytes);
    }
    const report = await importShoot({ folder, root });
    expect(report.wrote).toBe(false);
    expect(report.failures.map((f) => f.reason)).toEqual([
      expect.stringContaining("over 614400"),
      "the clip has a sound track",
      expect.stringContaining("not a readable MP4"),
    ]);
  });

  it("a file outside the folder, a missing file, an unknown slide, a twin and a broken entry", async () => {
    writeFileSync(path.join(dir, "outside.png"), await png(1080, 2340));
    await shoot([
      entry({ file: "../outside.png" }),
      entry({
        id: "c2-map-team-2",
        file: "shots/missing.png",
      }),
      entry({ id: "c9-nothing-here-1", file: "shots/c9.png" }),
      entry({
        id: "c2-map-team-4",
        file: "shots/c2-map-team-4.png",
      }),
      entry({ id: "c2-map-team-3" }),
      entry({ id: "c2-map-team-3" }),
      { id: "c2-map-team-2" },
    ]);
    rmSync(path.join(folder, "shots", "missing.png"));
    const report = await importShoot({ folder, root });
    expect(report.wrote).toBe(false);
    const byId = (id: string) =>
      report.failures.filter((f) => f.id === id).map((f) => f.reason);
    expect(byId("c2-map-team-1")[0]).toContain("leaves the folder");
    expect(byId("c2-map-team-2")).toEqual([
      "shots/missing.png is not in the folder",
      expect.stringContaining("not a manifest entry"),
    ]);
    expect(byId("c9-nothing-here-1")[0]).toContain("no job of the stories");
    // A slide the stories lack needs its own title and text.
    expect(byId("c2-map-team-4")[0]).toContain("brings no title and text");
    expect(byId("c2-map-team-3")).toEqual(["the id is in the manifest twice"]);
  });

  it("a shoot folder with no manifest", async () => {
    await expect(importShoot({ folder, root })).rejects.toThrow(/shots\.json/);
  });
});

describe("the entry's own corrections", () => {
  it("prefers its fields to its note, and finds a note's pair", () => {
    expect(
      correctionOf({
        title: " A ",
        text: "B",
        note: "Corrected title: X. Corrected text: Y.",
      }),
    ).toEqual({ title: "A", text: "B" });
    expect(
      correctionOf({
        note: "Differs. Corrected title: Open it. Corrected text: Tap it. Then wait.",
      }),
    ).toEqual({ title: "Open it", text: "Tap it. Then wait." });
    expect(correctionOf({ note: "Nothing to correct." })).toEqual({});
    expect(correctionOf({ title: null, text: null, note: null })).toEqual({});
  });
});

describe("reading an MP4", () => {
  it("lists the handler of every track, and refuses what is not made of boxes", () => {
    expect(mp4Tracks(mp4("vide"))).toEqual(["vide"]);
    expect(mp4Tracks(mp4("vide", "soun"))).toEqual(["vide", "soun"]);
    expect(clipProblem(mp4("vide"))).toBeUndefined();
    expect(clipProblem(mp4("soun"))).toBe("the clip has a sound track");
    expect(clipProblem(mp4())).toBe("the clip has no video track");
    // Not starting with ftyp, a box larger than the file, a cut box.
    expect(() => mp4Tracks(box("moov"))).toThrow(/ftyp/);
    const wrong = mp4("vide");
    wrong.writeUInt32BE(wrong.length + 100, 0);
    expect(() => mp4Tracks(wrong)).toThrow(/wrong size/);
    expect(() =>
      mp4Tracks(
        Buffer.concat([
          box("ftyp", Buffer.from("isom", "latin1")),
          Buffer.alloc(4),
        ]),
      ),
    ).toThrow(/cut short/);
    expect(() => mp4Tracks(Buffer.alloc(0))).toThrow();
  });
});

describe("the data it writes", () => {
  it("is a shots file the generator reads", async () => {
    await shoot([entry({ tap: { x: 1, y: 2 } })]);
    await importShoot({ folder, root });
    expect(() =>
      parseShots(
        JSON.parse(
          readFileSync(at("src", "lib", "capabilityShots.json"), "utf8"),
        ),
      ),
    ).not.toThrow();
  });
});
