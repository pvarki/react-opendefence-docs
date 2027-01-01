/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LOCALES } from "../../shared/content-schema";
import { diagram, DIAGRAM_KEYS } from "./capability-diagrams";
import { textWidth, C } from "./capability-diagram-kit";
import { WORDS } from "./capability-diagram-words";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

/** The drawings of jobs that are under construction: they carry the dashed look. */
const UNDER_CONSTRUCTION = [
  "c2-picture-desk",
  "c2-picture-know",
  "c2-manage-next",
  "c2-more-build",
  "uav-browser-browser",
  "uav-browser-desk",
];

interface Label {
  content: string;
  size: number;
  left: number;
  right: number;
}

const unescape = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Every `<text>` of a drawing: its words, its size and the span it covers. */
function labelsOf(svg: string): Label[] {
  const out: Label[] = [];
  const re =
    /<text x="([\d.-]+)" y="[\d.-]+" font-size="(\d+)" font-weight="(\d+)" fill="[^"]+" text-anchor="(\w+)">([^<]*)<\/text>/g;
  for (const m of svg.matchAll(re)) {
    const x = Number(m[1]);
    const size = Number(m[2]);
    const content = unescape(m[5]);
    const width = textWidth(content, size, Number(m[3]));
    const anchor = m[4];
    const left =
      anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
    out.push({ content, size, left, right: left + width });
  }
  return out;
}

/** The words of a drawing: a mark like "?" is no word. */
const wordsIn = (svg: string): string[] =>
  labelsOf(svg).flatMap((l) =>
    l.content.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)),
  );

const cases = DIAGRAM_KEYS.flatMap((key) =>
  LOCALES.map((locale) => ({ key, locale, svg: diagram(key, locale) })),
);

describe("the capability drawings", () => {
  it("draw every key the generator asks for", () => {
    const wanted = new Set<string>();
    for (const locale of LOCALES) {
      const dir = path.join(
        ROOT,
        "public/content",
        locale,
        "pages/capabilities",
      );
      const walk = (d: string) => {
        for (const e of readdirSync(d, { withFileTypes: true })) {
          const p = path.join(d, e.name);
          if (e.isDirectory()) walk(p);
          else if (e.name.endsWith(".json")) {
            for (const m of readFileSync(p, "utf8").matchAll(
              /\/images\/capabilities\/diagrams\/([A-Za-z0-9-]+)\.(?:en|fi|sv)\.svg/g,
            )) {
              wanted.add(m[1]);
            }
          }
        }
      };
      if (existsSync(dir)) walk(dir);
    }
    // Each import of a shoot turns a job's diagram into pictures, so only the
    // count of jobs that still show one shrinks: at least one proves the walk.
    expect(wanted.size).toBeGreaterThan(0);
    for (const key of wanted) expect(DIAGRAM_KEYS, key).toContain(key);
  });

  it("draw the slides of the stories that have no screenshot", () => {
    const stories = JSON.parse(
      readFileSync(
        path.join(ROOT, "src/lib/capabilityStories/en.json"),
        "utf8",
      ),
    ) as Record<
      string,
      { id: string; drawn?: string; diagram?: { key: string } }[]
    >;
    const drawn = Object.values(stories)
      .flat()
      .filter((s) => s.drawn !== undefined);
    expect(drawn.length).toBeGreaterThan(5);
    for (const slide of drawn) {
      expect(DIAGRAM_KEYS, slide.id).toContain(slide.diagram?.key ?? slide.id);
    }
  });

  it.each(cases)(
    "is a 1080 x 1440 svg in whole numbers: $key $locale",
    ({ svg }) => {
      expect(svg).toMatch(
        /^<svg [^>]*viewBox="0 0 1080 1440" width="1080" height="1440"/,
      );
      expect(svg.trimEnd().endsWith("</svg>")).toBe(true);
      // Nothing that reads the page, loads anything or runs.
      expect(svg).not.toMatch(
        /var\(--|currentColor|<script|<image|<foreignObject|href=|url\(http/,
      );
      // The ground is the theme's own.
      expect(svg).toContain(`fill="${C.bg}"`);
    },
  );

  it.each(cases)(
    "is the same every time: $key $locale",
    ({ key, locale, svg }) => {
      expect(diagram(key, locale)).toBe(svg);
    },
  );

  it.each(cases)("keeps its words few and big: $key $locale", ({ svg }) => {
    const words = wordsIn(svg);
    expect(words.length).toBeGreaterThan(0);
    expect(words.length, words.join(" ")).toBeLessThanOrEqual(12);
    for (const l of labelsOf(svg))
      expect(l.size, l.content).toBeGreaterThanOrEqual(36);
  });

  it.each(cases)(
    "keeps every word inside the picture: $key $locale",
    ({ svg }) => {
      for (const l of labelsOf(svg)) {
        expect(l.left, l.content).toBeGreaterThanOrEqual(36);
        expect(l.right, l.content).toBeLessThanOrEqual(1080 - 36);
      }
    },
  );

  it("has the same words in the same places in every language", () => {
    for (const key of DIAGRAM_KEYS) {
      const counts = LOCALES.map(
        (locale) => labelsOf(diagram(key, locale)).length,
      );
      expect(new Set(counts).size, key).toBe(1);
    }
  });

  it("gives a part that is not built the dashed look of the Yours brick", () => {
    for (const key of UNDER_CONSTRUCTION) {
      const svg = diagram(key, "en");
      expect(svg, key).toContain(`stroke="${C.warning}"`);
      expect(svg, key).toMatch(/stroke-dasharray="[\d ]+"/);
    }
    // A part that is built has none of it.
    expect(diagram("c2-manage-server", "en")).not.toContain(
      `stroke="${C.warning}"`,
    );
  });

  it("writes fi and sv words of their own where the words are not product names", () => {
    for (const key of [
      "c2-comms-ways",
      "c2-manage-users",
      "c2-manage-next",
      "uav-browser-browser",
    ]) {
      expect(diagram(key, "fi"), key).not.toBe(diagram(key, "en"));
      expect(diagram(key, "sv"), key).not.toBe(diagram(key, "en"));
    }
  });

  it("uses no separator the site's copy rules forbid", () => {
    for (const [id, forms] of Object.entries(WORDS)) {
      for (const s of Object.values(forms)) {
        expect(s, id).not.toMatch(/[·;–—]| - /);
        expect(s.trim(), id).toBe(s);
        expect(s.length, id).toBeGreaterThan(0);
      }
    }
  });

  it("draws a plain stand-in for a key it has no drawing for", () => {
    const svg = diagram("no-such-drawing", "en");
    expect(svg).toContain('viewBox="0 0 1080 1440"');
    expect(svg).toContain("no drawing for no-such-drawing en");
    expect(DIAGRAM_KEYS).not.toContain("no-such-drawing");
  });
});
