/// <reference types="node" />
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LOCALES, type Locale } from "../../shared/content-schema";
import { CAPABILITIES } from "../../src/lib/capabilities";
import {
  PICTURE_SIZES,
  hasStories,
  jobOfSlide,
  jobSlug,
  parseShots,
  parseStories,
  readShots,
  readStories,
  slideNumber,
  type Stories,
} from "./capability-stories";
import { webpSize } from "../build-capability-books";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

const jobIds = CAPABILITIES.flatMap((cap) =>
  cap.chapters.flatMap((chapter) =>
    chapter.points.map((point) => `${cap.key}.${chapter.key}.${point.key}`),
  ),
);
const english = readStories(ROOT, "en");
const slides = Object.values(english).flat();

describe("the English stories", () => {
  it("tell every job of the capabilities, in the order of the books, and only those", () => {
    expect(Object.keys(english)).toEqual(jobIds);
  });

  it("number their slides in their job, once each, in rising order", () => {
    for (const [jobId, list] of Object.entries(english)) {
      expect(list.length, jobId).toBeGreaterThan(0);
      for (const slide of list) {
        expect(slide.id.startsWith(`${jobSlug(jobId)}-`), slide.id).toBe(true);
      }
    }
    expect(new Set(slides.map((s) => s.id)).size).toBe(slides.length);
  });

  it("keep to the words' rules: a title of 2 to 5 words, a text of 150 characters at most", () => {
    for (const s of slides) {
      const words = s.title.split(/\s+/).length;
      expect(words, s.id).toBeGreaterThanOrEqual(2);
      expect(words, s.id).toBeLessThanOrEqual(5);
      expect(s.text.length, s.id).toBeLessThanOrEqual(150);
      // No separators that read as a machine wrote them.
      expect(`${s.title} ${s.text}`, s.id).not.toMatch(/[·;]| - | – | — /);
    }
  });

  it("say what a drawing must show for a slide without a screenshot, and only for those", () => {
    const drawn = slides.filter((s) => s.drawn !== undefined);
    expect(drawn.length).toBeGreaterThan(5);
    for (const s of drawn) {
      expect(s.drawn!.length, s.id).toBeGreaterThan(20);
      expect(s.phone, s.id).toMatch(/drawn/);
    }
    for (const s of slides.filter((s) => s.drawn === undefined)) {
      expect(s.phone, s.id).not.toMatch(/drawn/);
    }
  });

  it("flag a map only on a picture that can show one, never on a drawing", () => {
    for (const s of slides) {
      if (s.map || s.mml) expect(s.drawn, s.id).toBeUndefined();
      // Map tiles are on a phone's map; a desk screen shows the Land Survey's.
      if (s.map) expect(s.phone, s.id).not.toMatch(/desk/);
    }
    expect(slides.filter((s) => s.map).length).toBeGreaterThan(20);
    expect(slides.filter((s) => s.mml).length).toBeGreaterThan(8);
  });
});

for (const locale of LOCALES.filter(
  (l): l is Exclude<Locale, "en"> => l !== "en",
)) {
  // The words part delivers these files; until a file is there, its test is skipped.
  describe.skipIf(!hasStories(ROOT, locale))(`the ${locale} stories`, () => {
    const own = hasStories(ROOT, locale) ? readStories(ROOT, locale) : {};

    it("tell the same jobs, with the same slide ids in the same order, as English", () => {
      expect(Object.keys(own)).toEqual(Object.keys(english));
      for (const [jobId, list] of Object.entries(english)) {
        expect(
          own[jobId].map((s) => s.id),
          jobId,
        ).toEqual(list.map((s) => s.id));
      }
    });

    it("have words for every slide, and a drawing wherever English has one", () => {
      for (const [jobId, list] of Object.entries(english)) {
        list.forEach((en, i) => {
          const s = own[jobId][i];
          expect(s.title.trim(), s.id).not.toBe("");
          expect(s.text.trim(), s.id).not.toBe("");
          expect(s.drawn === undefined, s.id).toBe(en.drawn === undefined);
          expect(s.diagram?.key, s.id).toBe(en.diagram?.key);
        });
      }
    });
  });
}

describe("reading the stories", () => {
  const ok = {
    "c2.map.team": [
      { id: "c2-map-team-1", title: "A", text: "B", phone: "ALPHA1" },
      { id: "c2-map-team-3", title: "C", text: "D", phone: "ALPHA1" },
    ],
  };

  it("takes a job's slides in rising order, gaps allowed, and keeps the file's own keys", () => {
    const raw = JSON.parse(JSON.stringify(ok));
    raw["c2.map.team"][0].later = { key: "kept" };
    const stories = parseStories(raw);
    expect(stories).toBe(raw);
    expect(Object.keys(stories["c2.map.team"][0])).toEqual([
      "id",
      "title",
      "text",
      "phone",
      "later",
    ]);
  });

  it("refuses a slide of another job, one twice or out of order, and a shape that is not a story", () => {
    const one = (id: string) => ({
      "c2.map.team": [{ id, title: "A", text: "B", phone: "x" }],
    });
    expect(() => parseStories(one("c2-map-mark-1"))).toThrow(/not a slide of/);
    const twice = one("c2-map-team-2") as Stories;
    twice["c2.map.team"].push(twice["c2.map.team"][0]);
    expect(() => parseStories(twice)).toThrow(/out of order or twice/);
    const back = JSON.parse(JSON.stringify(ok)) as Stories;
    back["c2.map.team"].reverse();
    expect(() => parseStories(back)).toThrow(/out of order or twice/);
    expect(() => parseStories({ "c2.map": [] })).toThrow();
    expect(() =>
      parseStories({ "c2.map.team": [{ id: "c2-map-team-1" }] }),
    ).toThrow();
    expect(() => parseStories([])).toThrow();
  });

  it("finds the job of a slide id and its number", () => {
    const ids = ["c2.map.team", "c2.map.mark"];
    expect(jobOfSlide("c2-map-mark-12", ids)).toBe("c2.map.mark");
    expect(jobOfSlide("c2-map-mark", ids)).toBeUndefined();
    expect(jobOfSlide("c2-map-markx-1", ids)).toBeUndefined();
    expect(slideNumber("c2-map-mark-12")).toBe(12);
    expect(jobSlug("uav.plan.plan")).toBe("uav-plan-plan");
  });
});

describe("the shots file", () => {
  const shots = readShots(ROOT);

  it("names slides the stories have, pictures that are on disk at the size it says, and clips that are", () => {
    const known = new Set(slides.map((s) => s.id));
    for (const [id, shot] of Object.entries(shots)) {
      expect(known.has(id), id).toBe(true);
      if (shot.file === null) continue;
      const file = path.join(ROOT, "public", ...shot.file.split("/"));
      expect(existsSync(file), shot.file).toBe(true);
      expect(webpSize(file), shot.file).toEqual({
        width: shot.width,
        height: shot.height,
      });
      expect(
        PICTURE_SIZES.some(
          (s) => s.width === shot.width && s.height === shot.height,
        ),
        id,
      ).toBe(true);
      if (shot.clip) {
        const clip = path.join(ROOT, "public", ...shot.clip.split("/"));
        expect(existsSync(clip), shot.clip).toBe(true);
        expect(readFileSync(clip).length, shot.clip).toBeLessThanOrEqual(
          600 * 1024,
        );
      }
    }
  });

  it("is a shape the generator accepts, and refuses one it does not", () => {
    const picture = {
      file: "/images/capabilities/story/c2-map-team-1.webp",
      width: 1080,
      height: 2340,
      tap: { x: 0.5, y: 0.5 },
      clip: null,
    };
    const none = {
      file: null,
      width: null,
      height: null,
      tap: null,
      clip: null,
    };
    expect(() =>
      parseShots({ "c2-map-team-1": picture, "c2-map-team-2": none }),
    ).not.toThrow();
    expect(() => parseShots({})).not.toThrow();
    const bad = (shot: unknown) => () => parseShots({ "c2-map-team-1": shot });
    expect(bad({ ...picture, tap: { x: 1.2, y: 0 } })).toThrow();
    expect(bad({ ...picture, width: null })).toThrow();
    expect(
      bad({ ...none, clip: "/videos/capabilities/story/x.mp4" }),
    ).toThrow();
    expect(bad({ ...none, tap: { x: 0, y: 0 } })).toThrow();
    expect(bad({ ...picture, file: "/images/elsewhere/x.webp" })).toThrow();
    expect(bad({ ...picture, clip: "/videos/elsewhere/x.mp4" })).toThrow();
    expect(bad({ ...picture, extra: 1 })).toThrow();
  });
});
