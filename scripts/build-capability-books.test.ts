/// <reference types="node" />
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CAPABILITY_COLLECTIONS } from "../config/collections";
import { outlineUrlId } from "../shared/outline-url-id";
import {
  LOCALES,
  PageDocSchema,
  SidebarConfigSchema,
  type Locale,
  type LocaleManifest,
  type PageDoc,
  type SidebarItem,
  type TranslationsFile,
} from "../shared/content-schema";
import {
  buildCapabilityBooks,
  creditBlock,
  diagramSrc,
  interpolate,
  pageKey,
  repoCapabilities,
  resolveGuide,
  slidesOf,
  storyReady,
  titleSlug,
  webpSize,
} from "./build-capability-books";
import { diagram } from "./lib/capability-diagrams";
import {
  readShots,
  readStories,
  type Shots,
  type StorySlide,
} from "./lib/capability-stories";
import { baseSlug } from "./validate-docs";
import { detectPlatform } from "./lib/sidebar-generator";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const at = (...parts: string[]) => path.join(ROOT, ...parts);
const readJson = <T>(...parts: string[]): T =>
  JSON.parse(readFileSync(at(...parts), "utf8")) as T;

/** The credit lines of a locale file. */
interface Words {
  home: {
    capabilities: {
      credit: string;
      creditMml: string;
      book: { fullGuide: string };
    };
  };
}

const BOOKS = CAPABILITY_COLLECTIONS.map((c) => c.slug);
const built = buildCapabilityBooks(ROOT);

const manifests = Object.fromEntries(
  LOCALES.map((l) => [
    l,
    readJson<LocaleManifest>("public", "content", l, "manifest.json"),
  ]),
) as Record<Locale, LocaleManifest>;
const translations = Object.fromEntries(
  LOCALES.map((l) => [
    l,
    readJson<TranslationsFile>("public", "content", l, "translations.json"),
  ]),
) as Record<Locale, TranslationsFile>;

const locales = Object.fromEntries(
  LOCALES.map((l) => [l, readJson<Words>("src", "locales", `${l}.json`)]),
) as Record<Locale, Words>;

/** Every page of the books, as written on disk. */
const pages = LOCALES.flatMap((locale) =>
  repoCapabilities().flatMap((cap) =>
    readdirSync(
      at("public", "content", locale, "pages", "capabilities", cap.key),
    )
      .sort()
      .map((name) => ({
        locale,
        cap: cap.key,
        name,
        doc: readJson<PageDoc>(
          "public",
          "content",
          locale,
          "pages",
          "capabilities",
          cap.key,
          name,
        ),
      })),
  ),
);

const jobs = repoCapabilities().flatMap((cap) =>
  cap.chapters.flatMap((chapter) =>
    chapter.points.map((point) => ({
      cap,
      chapter,
      point,
      id: `${cap.key}.${chapter.key}.${point.key}`,
    })),
  ),
);

const shots = readShots(ROOT);
const stories = readStories(ROOT, "en");

describe("the capability books on disk", () => {
  it("are what the generator makes now (run `pnpm build:capability-books` after a change)", () => {
    const different = [...built.files]
      .filter(
        ([rel, text]) =>
          !existsSync(at(rel)) || readFileSync(at(rel), "utf8") !== text,
      )
      .map(([rel]) => rel);
    expect(different).toEqual([]);
    expect(built.stale).toEqual([]);
  });

  it("hold one page per job in each locale, and every page parses", () => {
    for (const locale of LOCALES) {
      for (const cap of repoCapabilities()) {
        const here = pages.filter(
          (p) => p.locale === locale && p.cap === cap.key,
        );
        expect(here, `${locale} ${cap.key}`).toHaveLength(
          jobs.filter((j) => j.cap === cap).length,
        );
      }
    }
    for (const { doc, locale, cap, name } of pages) {
      expect(PageDocSchema.safeParse(doc).success, name).toBe(true);
      expect(doc.locale).toBe(locale);
      expect(doc.collection).toBe(`capabilities/${cap}`);
      expect(`${doc.slug}.json`).toBe(name);
    }
  });

  it("give every page a slug with a urlId, unique across the three locales and the site", () => {
    const slugs = pages.map((p) => p.doc.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(pages.map((p) => p.doc.id)).size).toBe(pages.length);
    const others = new Set(
      LOCALES.flatMap((l) =>
        manifests[l].pages
          .filter((p) => !BOOKS.includes(p.collection))
          .map((p) => p.slug),
      ),
    );
    for (const slug of slugs) {
      const urlId = outlineUrlId(slug);
      expect(urlId, slug).toMatch(/^[0-9a-zA-Z]{10}$/);
      expect(urlId, slug).toMatch(/[0-9]/);
      expect(urlId, slug).toMatch(/[A-Z]/);
      // validate-docs strips exactly the urlId, leaving the title part.
      expect(baseSlug(slug), slug).toBe(slug.slice(0, -11));
      expect(others.has(slug), slug).toBe(false);
    }
  });

  it("keep every slide image on disk with the size written, and an alt text", () => {
    let count = 0;
    // The three locales share most pictures: each file is read once.
    const seen = new Set<string>();
    for (const { doc } of pages) {
      for (const block of doc.blocks) {
        if (block.type !== "slideset") continue;
        for (const slide of block.slides) {
          for (const image of slide.images) {
            count++;
            expect(image.src, doc.slug).toMatch(/^\/images\/capabilities\//);
            const file = at("public", ...image.src.split("/"));
            const once = `${image.src} ${image.width}x${image.height}`;
            if (seen.has(once)) {
              expect(image.alt, image.src).toBeTruthy();
              continue;
            }
            seen.add(once);
            expect(existsSync(file), image.src).toBe(true);
            if (image.src.endsWith(".svg")) {
              // A drawing's size is its viewBox.
              expect(readFileSync(file, "utf8"), image.src).toContain(
                `viewBox="0 0 ${image.width} ${image.height}"`,
              );
            } else {
              expect(webpSize(file), image.src).toEqual({
                width: image.width,
                height: image.height,
              });
            }
            expect(image.alt, image.src).toBeTruthy();
          }
          if (slide.clip) {
            expect(slide.clip, doc.slug).toMatch(
              /^\/videos\/capabilities\/story\/[a-z0-9-]+\.mp4$/,
            );
            expect(existsSync(at("public", ...slide.clip.split("/")))).toBe(
              true,
            );
          }
        }
      }
    }
    expect(count).toBeGreaterThan(40);
  }, 20_000);

  it("link only to pages of their own locale's manifest, by the last slide's link button", () => {
    let links = 0;
    for (const { doc, locale } of pages) {
      const routes = new Set(
        manifests[locale].pages.map(
          (p) => `/${locale}/${p.collection}/${p.slug}`,
        ),
      );
      for (const block of doc.blocks) {
        if (block.type === "html") {
          expect(block.html, doc.slug).not.toContain("href=");
          continue;
        }
        if (block.type !== "slideset") continue;
        block.slides.forEach((slide, i) => {
          // No link in a slide's words: it is a button, and only the last slide has it.
          expect(slide.html, doc.slug).not.toContain("href=");
          if (!slide.link) return;
          expect(i, doc.slug).toBe(block.slides.length - 1);
          links++;
          expect(
            routes.has(slide.link.href),
            `${doc.slug}: ${slide.link.href}`,
          ).toBe(true);
          const guide = manifests[locale].pages.find(
            (p) => `/${locale}/${p.collection}/${p.slug}` === slide.link!.href,
          )!;
          expect(slide.link.label, doc.slug).toBe(
            interpolate(locales[locale].home.capabilities.book.fullGuide, {
              title: guide.title,
            }),
          );
        });
      }
    }
    expect(links).toBeGreaterThan(20);
  });

  it("pair each page with its two translations, in the page and in translations.json", () => {
    for (const { doc, locale } of pages) {
      for (const l of LOCALES) {
        const route = doc.translations?.[l];
        expect(route, `${doc.slug} ${l}`).toBeTruthy();
        expect(
          manifests[l].pages.some(
            (p) => `/${l}/${p.collection}/${p.slug}` === route,
          ),
          route,
        ).toBe(true);
      }
      expect(translations[locale][doc.slug]).toEqual(doc.translations);
    }
  });

  it("mark the jobs still being built, on the page and in the manifest", () => {
    for (const { doc, locale } of pages) {
      const entry = manifests[locale].pages.find((p) => p.slug === doc.slug);
      expect(entry?.underDevelopment, doc.slug).toBe(doc.underDevelopment);
    }
    const building = pages.filter((p) => p.doc.underDevelopment);
    expect(building).toHaveLength(
      LOCALES.length * jobs.filter((j) => j.point.status === "building").length,
    );
  });

  it("list the books last in each manifest, with their own pages in reading order", () => {
    for (const locale of LOCALES) {
      const { collections } = manifests[locale];
      expect(collections.slice(-BOOKS.length).map((c) => c.slug)).toEqual(
        BOOKS,
      );
      collections.forEach((c, i) => expect(c.order, c.slug).toBe(i));
      for (const book of collections.slice(-BOOKS.length)) {
        expect(book.section).toBe("capabilities");
        const mine = manifests[locale].pages.filter(
          (p) => p.collection === book.slug,
        );
        expect(mine.map((p) => p.order)).toEqual(mine.map((_p, i) => i));
      }
      const lastBookPage = manifests[locale].pages.findLastIndex(
        (p) => !BOOKS.includes(p.collection),
      );
      expect(
        manifests[locale].pages
          .slice(lastBookPage + 1)
          .every((p) => BOOKS.includes(p.collection)),
      ).toBe(true);
    }
  });

  it("give each book a sidebar of one group per chapter, holding every job once", () => {
    for (const locale of LOCALES) {
      for (const cap of repoCapabilities()) {
        const sidebar = SidebarConfigSchema.parse(
          readJson(
            "public",
            "content",
            locale,
            "sidebars",
            `capabilities-${cap.key}.json`,
          ),
        );
        expect(sidebar.slug).toBe(`capabilities/${cap.key}`);
        expect(sidebar.items).toHaveLength(cap.chapters.length);
        const docs = sidebar.items.flatMap((g: SidebarItem) => {
          expect(g.type).toBe("group");
          // A chapter title that reads as a platform would become a platform switch.
          expect(detectPlatform(g.label), g.label).toBeUndefined();
          return g.children ?? [];
        });
        // The sidebar and the manifest give the same reading order.
        const slugs = manifests[locale].pages
          .filter((p) => p.collection === `capabilities/${cap.key}`)
          .map((p) => p.slug);
        expect(docs.map((d) => d.slug)).toEqual(slugs);
      }
    }
  });

  it("give a job that is drawn throughout its diagrams as its pictures", () => {
    const drawnJobs = jobs.filter((j) =>
      stories[j.id].every((s) => s.drawn !== undefined && !shots[s.id]?.file),
    );
    expect(drawnJobs.map((j) => j.id)).toEqual(
      expect.arrayContaining(["c2.picture.know", "c2.manage.next"]),
    );
    for (const locale of LOCALES) {
      for (const job of drawnJobs) {
        const { id } = pageKey(
          job.cap.key,
          job.chapter.key,
          job.point.key,
          locale,
        );
        const page = pages.find((p) => p.doc.id === id);
        const slideset = page?.doc.blocks[0];
        expect(slideset?.type, id).toBe("slideset");
        if (slideset?.type !== "slideset") continue;
        const keys = stories[job.id].map((s) => s.diagram?.key ?? s.id);
        expect(
          slideset.slides.map((s) => s.images.map((i) => i.src)),
          id,
        ).toEqual(keys.map((key) => [diagramSrc(key, locale)]));
        // The files are what the diagram module draws.
        for (const key of keys) {
          expect(
            readFileSync(
              at("public", ...diagramSrc(key, locale).split("/")),
              "utf8",
            ),
          ).toBe(diagram(key, locale));
        }
      }
    }
  });

  it("write no text slide and no slide without a picture, in any page of any locale", () => {
    let slides = 0;
    for (const { doc } of pages) {
      for (const block of doc.blocks) {
        if (block.type !== "slideset") continue;
        for (const slide of block.slides) {
          slides++;
          expect(slide.layout, doc.slug).not.toBe("text");
          expect(slide.images, doc.slug).toHaveLength(1);
        }
      }
    }
    expect(slides).toBeGreaterThan(LOCALES.length * jobs.length);
  });

  it("hold one slideset and nothing else with content: no diagram, and no text but the map credit", () => {
    for (const { doc } of pages) {
      const kinds = doc.blocks.map((b) => b.type);
      expect(kinds[0], doc.slug).toBe("slideset");
      expect(
        kinds.filter((k) => k === "slideset"),
        doc.slug,
      ).toHaveLength(1);
      // After the slides: at most the credit line.
      expect(kinds.length, doc.slug).toBeLessThanOrEqual(2);
      for (const block of doc.blocks.slice(1)) {
        expect(block.type, doc.slug).toBe("html");
        expect(block.type === "html" && block.html, doc.slug).toMatch(
          /^(<p class="map-credit">[^<]+<\/p>)+$/,
        );
      }
      expect(JSON.stringify(doc.blocks), doc.slug).not.toContain("mermaid");
    }
  });

  it("end a page that shows a map with the credit line of its locale, and no other", () => {
    const byId = new Map(
      LOCALES.flatMap((l) =>
        jobs.map((j) => [
          pageKey(j.cap.key, j.chapter.key, j.point.key, l).id,
          j,
        ]),
      ),
    );
    let credited = 0;
    for (const { doc, locale } of pages) {
      const job = byId.get(doc.id)!;
      // A job the shoot has answered for shows the maps its story says; another none.
      const story = stories[job.id];
      const flags = storyReady(story, shots)
        ? {
            map: story.some((s) => s.map && shots[s.id]?.file),
            mml: story.some((s) => s.mml && shots[s.id]?.file),
          }
        : { map: false, mml: false };
      const last = doc.blocks[doc.blocks.length - 1];
      const credit = [
        ...(flags.map
          ? [
              `<p class="map-credit">${locales[locale].home.capabilities.credit}</p>`,
            ]
          : []),
        ...(flags.mml
          ? [
              `<p class="map-credit">${locales[locale].home.capabilities.creditMml}</p>`,
            ]
          : []),
      ].join("");
      if (credit) {
        credited++;
        expect(last, doc.slug).toEqual({ type: "html", html: credit });
      } else {
        expect(JSON.stringify(doc.blocks), doc.slug).not.toContain(
          "map-credit",
        );
      }
    }
    expect(credited).toBeGreaterThan(LOCALES.length * 10);
  });
});

describe("slides", () => {
  const bundle = readJson<Record<string, unknown>>("src", "locales", "en.json");
  /** A job with no shoot, and a fresh diagram sink. */
  const base = () => ({
    root: ROOT,
    locale: "en" as Locale,
    jobId: "c2.map.mark",
    words: { title: "Title", text: "Text & more" },
    bundle,
    shots: {} as Shots,
    diagrams: new Map<string, string>(),
  });

  it("make one slide of the job's diagram when there is no shoot", () => {
    const opts = base();
    const drawn = slidesOf(opts);
    expect(drawn.slides).toEqual([
      {
        title: "Title",
        layout: "image-bottom",
        html: "<p>Text &amp; more</p>",
        images: [
          {
            src: "/images/capabilities/diagrams/c2-map-mark.en.svg",
            alt: "Title. Text & more",
            width: 1080,
            height: 1440,
          },
        ],
      },
    ]);
    expect([...opts.diagrams.keys()]).toEqual([
      "public/images/capabilities/diagrams/c2-map-mark.en.svg",
    ]);
    expect(
      opts.diagrams.get(
        "public/images/capabilities/diagrams/c2-map-mark.en.svg",
      ),
    ).toBe(diagram("c2-map-mark", "en"));
  });

  it("give the last slide the link to the job's full guide, as a button and not as text", () => {
    const guide = {
      href: "/en/guides/tak-guide/markers-Aa11111111",
      title: "Markers & more",
    };
    const [slide] = slidesOf({ ...base(), guide }).slides;
    expect(slide.link).toEqual({
      label: "Full guide: Markers & more",
      href: "/en/guides/tak-guide/markers-Aa11111111",
    });
    // The words carry no link.
    expect(slide.html).toBe("<p>Text &amp; more</p>");
    // Nothing to link to: no button.
    expect(slidesOf(base()).slides[0].link).toBeUndefined();
  });
});

describe("a job told as its story", () => {
  const bundle = readJson<Record<string, unknown>>("src", "locales", "en.json");
  const words = { title: "Title", text: "Text" };
  const still = "/images/capabilities/story/c2-map-team-1.webp";
  const { width, height } = webpSize(at("public", ...still.split("/")));
  const slide = (n: number, extra: Partial<StorySlide> = {}): StorySlide => ({
    id: `c2-map-mark-${n}`,
    title: `Title ${n}`,
    text: `Text ${n}.`,
    phone: "ALPHA1",
    ...extra,
  });
  const shot = (over: Record<string, unknown> = {}) => ({
    file: still,
    width,
    height,
    tap: null,
    clip: null,
    ...over,
  });
  const notShot = {
    file: null,
    width: null,
    height: null,
    tap: null,
    clip: null,
  };
  const build = (
    en: StorySlide[],
    has: Shots,
    local: StorySlide[] = en,
    locale: Locale = "en",
  ) => {
    const diagrams = new Map<string, string>();
    const built = slidesOf({
      root: ROOT,
      locale,
      jobId: "c2.map.mark",
      words,
      bundle,
      story: { en, local },
      shots: has,
      diagrams,
    });
    return { ...built, diagrams };
  };

  it("is used when every slide has a picture, is drawn, or could not be shot, and not before", () => {
    const story = [slide(1), slide(2, { drawn: "A drawing" }), slide(3)];
    expect(storyReady(undefined, {})).toBe(false);
    expect(storyReady([], {})).toBe(false);
    // The shoot has not reached the job.
    expect(storyReady(story, {})).toBe(false);
    // It has, and has not answered for slide 3.
    expect(storyReady(story, { "c2-map-mark-1": shot() })).toBe(false);
    // A drawn slide needs no entry; "could not be shot" is an answer.
    expect(
      storyReady(story, { "c2-map-mark-1": shot(), "c2-map-mark-3": shot() }),
    ).toBe(true);
    expect(
      storyReady(story, { "c2-map-mark-1": shot(), "c2-map-mark-3": notShot }),
    ).toBe(true);
    // A job of drawn slides only has no shot to start it.
    expect(storyReady([slide(1, { drawn: "x" })], {})).toBe(false);
  });

  it("makes one slide of each slide of the story: picture, tap and clip", () => {
    const en = [slide(1), slide(2), slide(3)];
    const clip = "/videos/capabilities/c2.mp4";
    const { slides, credit } = build(en, {
      "c2-map-mark-1": shot({ tap: { x: 0.25, y: 0.75 } }),
      "c2-map-mark-2": shot({ clip }),
      "c2-map-mark-3": shot(),
    });
    expect(slides.map((s) => s.title)).toEqual([
      "Title 1",
      "Title 2",
      "Title 3",
    ]);
    expect(slides[0]).toEqual({
      title: "Title 1",
      layout: "image-bottom",
      html: "<p>Text 1.</p>",
      images: [{ src: still, alt: "Title 1. Text 1.", width, height }],
      tap: { x: 0.25, y: 0.75 },
    });
    expect(slides[1].clip).toBe(clip);
    expect(slides[1].tap).toBeUndefined();
    expect(slides[2].clip).toBeUndefined();
    expect(credit).toEqual({ map: false, mml: false });
  });

  it("takes the words of the locale and the slides, flags and drawings of English", () => {
    const en = [slide(1, { map: true }), slide(2, { mml: true })];
    const fi = [
      { ...slide(1), title: "Otsikko 1", text: "Teksti 1." },
      { ...slide(2), title: "Otsikko 2", text: "Teksti 2." },
    ];
    const { slides, credit } = build(
      en,
      { "c2-map-mark-1": shot(), "c2-map-mark-2": shot() },
      fi,
      "fi",
    );
    expect(slides.map((s) => s.title)).toEqual(["Otsikko 1", "Otsikko 2"]);
    expect(credit).toEqual({ map: true, mml: true });
    // A locale's story that differs from English is refused.
    expect(() =>
      build(
        en,
        { "c2-map-mark-1": shot(), "c2-map-mark-2": shot() },
        [fi[0]],
        "fi",
      ),
    ).toThrow(/has 1 slides, English has 2/);
    expect(() =>
      build(
        en,
        { "c2-map-mark-1": shot(), "c2-map-mark-2": shot() },
        [fi[0], { ...fi[1], id: "c2-map-mark-3" }],
        "fi",
      ),
    ).toThrow(/c2-map-mark-3 where English has c2-map-mark-2/);
  });

  it("draws a slide that is `drawn` with its diagram", () => {
    const en = [
      slide(1),
      slide(2, {
        drawn: "Two servers",
        diagram: { key: "two-servers", labels: {} },
      }),
      slide(3, { drawn: "No key of its own" }),
    ];
    const { slides, diagrams } = build(en, { "c2-map-mark-1": shot() });
    expect(slides.map((s) => s.images[0].src)).toEqual([
      still,
      "/images/capabilities/diagrams/two-servers.en.svg",
      "/images/capabilities/diagrams/c2-map-mark-3.en.svg",
    ]);
    expect(slides[1].images[0]).toMatchObject({ width: 1080, height: 1440 });
    expect([...diagrams.keys()]).toEqual([
      "public/images/capabilities/diagrams/two-servers.en.svg",
      "public/images/capabilities/diagrams/c2-map-mark-3.en.svg",
    ]);
    // Its tap and clip are never a shot's.
    expect(slides[1].tap).toBeUndefined();
  });

  it("drops a slide that could not be shot and puts its text in the slide before", () => {
    const en = [slide(1), slide(2), slide(3)];
    const { slides } = build(en, {
      "c2-map-mark-1": shot(),
      "c2-map-mark-2": notShot,
      "c2-map-mark-3": shot(),
    });
    expect(slides.map((s) => s.title)).toEqual(["Title 1", "Title 3"]);
    expect(slides[0].html).toBe("<p>Text 1. Text 2.</p>");
    expect(slides[0].images[0].alt).toBe("Title 1. Text 1. Text 2.");
    // The first slide has none before it: its text goes to the next.
    const first = build(en, {
      "c2-map-mark-1": notShot,
      "c2-map-mark-2": shot(),
      "c2-map-mark-3": shot(),
    }).slides;
    expect(first.map((s) => s.title)).toEqual(["Title 2", "Title 3"]);
    expect(first[0].html).toBe("<p>Text 1. Text 2.</p>");
    // Two in a row.
    const two = build(en, {
      "c2-map-mark-1": shot(),
      "c2-map-mark-2": notShot,
      "c2-map-mark-3": notShot,
    }).slides;
    expect(two).toHaveLength(1);
    expect(two[0].html).toBe("<p>Text 1. Text 2. Text 3.</p>");
  });

  it("goes back to the job's diagram when nothing of the story has a picture", () => {
    const en = [slide(1), slide(2)];
    const { slides } = build(en, {
      "c2-map-mark-1": notShot,
      "c2-map-mark-2": notShot,
    });
    expect(slides.map((s) => s.title)).toEqual(["Title"]);
    expect(slides[0].images[0].src).toBe(
      "/images/capabilities/diagrams/c2-map-mark.en.svg",
    );
  });

  it("asks for the credit of the pictures that are shown, not of dropped slides or drawings", () => {
    const en = [
      slide(1),
      slide(2, { map: true }),
      slide(3, { mml: true, drawn: "x" }),
    ];
    expect(
      build(en, { "c2-map-mark-1": shot(), "c2-map-mark-2": notShot }).credit,
    ).toEqual({ map: false, mml: false });
    expect(
      build(en, { "c2-map-mark-1": shot(), "c2-map-mark-2": shot() }).credit,
    ).toEqual({ map: true, mml: false });
  });

  it("refuses a picture whose size is not the one the shots file says, and a clip that is not on disk", () => {
    expect(() =>
      build([slide(1)], { "c2-map-mark-1": shot({ width: width + 1 }) }),
    ).toThrow(/shots file says/);
    expect(() =>
      build([slide(1)], {
        "c2-map-mark-1": shot({ clip: "/videos/capabilities/story/nope.mp4" }),
      }),
    ).toThrow(/not on disk/);
    expect(() =>
      build([slide(1)], {
        "c2-map-mark-1": shot({ file: "/images/capabilities/story/nope.webp" }),
      }),
    ).toThrow(/missing on disk/);
  });

  it("gives the last slide the guide's link, a dropped last slide included", () => {
    const en = [slide(1), slide(2)];
    const guide = { href: "/en/guides/tak-guide/x-Aa11111111", title: "X" };
    const { slides } = slidesOf({
      root: ROOT,
      locale: "en",
      jobId: "c2.map.mark",
      words,
      bundle,
      guide,
      story: { en, local: en },
      shots: { "c2-map-mark-1": shot(), "c2-map-mark-2": notShot },
      diagrams: new Map(),
    });
    expect(slides).toHaveLength(1);
    expect(slides[0].link).toEqual({
      label: "Full guide: X",
      href: guide.href,
    });
  });
});

describe("credit", () => {
  const bundle = readJson<Record<string, unknown>>("src", "locales", "en.json");
  it("shows the map credit for map tiles, and the land survey's for mml", () => {
    expect(creditBlock({ map: true, mml: false }, bundle)).toEqual({
      type: "html",
      html: `<p class="map-credit">${locales.en.home.capabilities.credit}</p>`,
    });
    expect(creditBlock({ map: false, mml: true }, bundle)).toEqual({
      type: "html",
      html: `<p class="map-credit">${locales.en.home.capabilities.creditMml}</p>`,
    });
    const both = creditBlock({ map: true, mml: true }, bundle);
    expect(both?.type === "html" && both.html.match(/<p /g)).toHaveLength(2);
    expect(creditBlock({ map: false, mml: false }, bundle)).toBeUndefined();
  });
});

describe("helpers", () => {
  it("slug a title: ASCII, no apostrophes, at most 60 characters", () => {
    expect(titleSlug("Set a unit's daily quota")).toBe(
      "set-a-units-daily-quota",
    );
    expect(titleSlug("Läheta valokuva, ÅÄÖ!")).toBe("laheta-valokuva-aao");
    expect(titleSlug("x".repeat(80))).toHaveLength(60);
  });

  it("derive a stable id and a urlId with a digit and a capital", () => {
    const a = pageKey("c2", "map", "team", "en");
    expect(pageKey("c2", "map", "team", "en")).toEqual(a);
    expect(pageKey("c2", "map", "team", "fi")).not.toEqual(a);
    expect(a.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(a.urlId).toMatch(/^[0-9a-zA-Z]{10}$/);
  });

  it("fill the slots of a locale string, and refuse a missing value", () => {
    expect(interpolate("Tap {{control}}", { control: "Chat" })).toBe(
      "Tap Chat",
    );
    expect(() => interpolate("Tap {{control}}", {})).toThrow(/control/);
  });

  describe("resolveGuide", () => {
    const manifest = (locale: Locale, slugs: string[]): LocaleManifest => ({
      schemaVersion: 1,
      locale,
      generatedAt: "",
      collections: [],
      pages: slugs.map((slug, order) => ({
        id: slug,
        slug,
        collection: "guides/tak-guide",
        title: `${locale} ${slug}`,
        breadcrumb: [],
        path: "",
        updatedAt: "",
        order,
      })),
    });
    const data = {
      en: {
        manifest: manifest("en", ["a-Aa11111111", "b-Bb22222222"]),
        translations: {
          "a-Aa11111111": { fi: "/fi/guides/tak-guide/a-fi-Cc33333333" },
          "b-Bb22222222": { fi: "/fi/guides/tak-guide/b-fi-Dd44444444" },
        },
      },
      fi: { manifest: manifest("fi", ["a-fi-Cc33333333"]), translations: {} },
      sv: { manifest: manifest("sv", []), translations: {} },
    };

    it("takes the first splat that is a page of the locale's manifest", () => {
      const list = [
        "wikis/opendefence-plugins/gone-Xx00000000",
        "guides/tak-guide",
        "guides/tak-guide/b-Bb22222222",
        "guides/tak-guide/a-Aa11111111",
      ];
      expect(resolveGuide(list, "en", data)).toEqual({
        href: "/en/guides/tak-guide/b-Bb22222222",
        title: "en b-Bb22222222",
      });
      // b has no fi page: the next one that has.
      expect(resolveGuide(list, "fi", data)).toEqual({
        href: "/fi/guides/tak-guide/a-fi-Cc33333333",
        title: "fi a-fi-Cc33333333",
      });
      expect(resolveGuide(list, "sv", data)).toBeUndefined();
      expect(resolveGuide([], "en", data)).toBeUndefined();
    });
  });
});
