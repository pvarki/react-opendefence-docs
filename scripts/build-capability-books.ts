/**
 * Builds the two capability guide books (`capabilities/c2`, `capabilities/uav`)
 * from data that is already in the repository, in en, fi and sv:
 *
 *   - src/lib/capabilities.ts             chapters, jobs, status, guide links
 *   - src/lib/capabilityStories/<l>.json  the story of each job, slide by slide
 *   - src/lib/capabilityShots.json        the pictures the shoot delivered
 *   - src/locales/<locale>.json           every word (`home.capabilities.*`)
 *   - public/content/<locale>/manifest.json and translations.json, to find the
 *     guide pages a job links to
 *
 * Per locale it writes one page per job, one sidebar per book, and the books'
 * entries in manifest.json and translations.json. Nothing else in those two
 * files is touched. A page holds one slideset and nothing else with content.
 * The one thing after it is the map credit line, when a picture shows a map.
 * A rerun with the same inputs changes no file.
 *
 * A job's slides are:
 *   1. its story, one slide to one, when the shoot has answered for every slide
 *      of it: a picture (with its tap and its clip), a diagram for a slide that
 *      is `drawn`, or "could not be shot" (that slide is dropped and its text
 *      joins the slide before it);
 *   2. until then, one diagram (scripts/lib/capability-diagrams.ts).
 * No slide has the text layout, and none is without a picture. The job's full
 * guide is the `link` of the last slide.
 *
 *   pnpm build:capability-books
 *   pnpm import:capability-shots <shoot folder>    (puts a shoot in the data)
 *
 * The books are `source: "repo"` in config/collections.ts, so the Outline sync
 * leaves them alone. Never edit their files by hand: change the data or the
 * locale strings, and run this again.
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  CAPABILITY_COLLECTIONS,
  type CollectionConfig,
} from "../config/collections";
import {
  LOCALES,
  LocaleManifestSchema,
  PageDocSchema,
  SCHEMA_VERSION,
  SidebarConfigSchema,
  type Locale,
  type LocaleManifest,
  type ManifestCollection,
  type ManifestPage,
  type PageDoc,
  type SidebarConfig,
  type SidebarItem,
  type Slide,
  type SlideImage,
  type TranslationsFile,
} from "../shared/content-schema";
import {
  CAPABILITIES,
  type Capability,
  type Chapter,
  type Point,
} from "../src/lib/capabilities";
import { diagram } from "./lib/capability-diagrams";
import {
  hasStories,
  jobSlug,
  readShots,
  readStories,
  type Shot,
  type Shots,
  type Stories,
  type StorySlide,
} from "./lib/capability-stories";

/** Every date in the books. One constant, so a rerun changes nothing. */
const STAMP = "2026-12-31T00:00:00.000Z";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

type Bundle = Record<string, unknown>;

/** The string at a dotted path of a locale file. A missing one stops the run. */
function word(bundle: Bundle, dotted: string): string {
  let node: unknown = bundle;
  for (const key of dotted.split(".")) {
    node = (node as Record<string, unknown> | undefined)?.[key];
  }
  if (typeof node !== "string") {
    throw new Error(`The locale file has no string at "${dotted}".`);
  }
  return node;
}

/** `{{name}}` slots of a locale string, filled. */
export function interpolate(
  template: string,
  values: Record<string, string>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => {
    const value = values[name];
    if (value === undefined) {
      throw new Error(`No value for {{${name}}} in "${template}".`);
    }
    return value;
  });
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A paragraph of plain text. */
const paragraph = (s: string) => `<p>${escapeHtml(s)}</p>`;

// ---------------------------------------------------------------------------
// Ids and slugs
// ---------------------------------------------------------------------------

const DIGITS = "0123456789";
const CAPITALS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ALPHABET = `${DIGITS}${CAPITALS}abcdefghijklmnopqrstuvwxyz`;

/** The title as a slug: ASCII, lower case, hyphens (ä to a, å to a), apostrophes dropped. */
export function titleSlug(title: string): string {
  const slug = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= 60) return slug;
  return slug.slice(0, 60).replace(/-[^-]*$/, "") || slug.slice(0, 60);
}

/**
 * The id and the 10 characters of the slug of one job in one locale, both
 * from the sha256 of `capabilities/<cap>/<chapter>.<point>/<locale>`. The
 * characters hold a digit and a capital, as the site's urlId rules want.
 */
export function pageKey(
  cap: string,
  chapter: string,
  point: string,
  locale: Locale,
): { id: string; urlId: string } {
  const hash = createHash("sha256")
    .update(`capabilities/${cap}/${chapter}.${point}/${locale}`)
    .digest();
  const uuid = Buffer.from(hash.subarray(0, 16));
  uuid[6] = (uuid[6] & 0x0f) | 0x50;
  uuid[8] = (uuid[8] & 0x3f) | 0x80;
  const hex = uuid.toString("hex");
  const id = [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
  const chars = Array.from(
    hash.subarray(16, 24),
    (b) => ALPHABET[b % ALPHABET.length],
  );
  chars.push(DIGITS[hash[24] % DIGITS.length], CAPITALS[hash[25] % 26]);
  return { id, urlId: chars.join("") };
}

// ---------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------

/** The size in pixels a WebP file declares (lossy, lossless or extended). */
export function webpSize(file: string): { width: number; height: number } {
  const b = readFileSync(file);
  if (
    b.toString("ascii", 0, 4) !== "RIFF" ||
    b.toString("ascii", 8, 12) !== "WEBP"
  ) {
    throw new Error(`${file} is not a WebP file.`);
  }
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
  if (kind !== "VP8L") throw new Error(`${file}: unknown WebP kind "${kind}".`);
  return {
    width: 1 + (b[21] | ((b[22] & 0x3f) << 8)),
    height: 1 + ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)),
  };
}

function pictureOf(root: string, src: string, alt: string): SlideImage {
  const file = path.join(root, "public", ...src.split("/"));
  if (!existsSync(file)) throw new Error(`Picture missing on disk: ${src}`);
  return { src, alt, ...webpSize(file) };
}

// ---------------------------------------------------------------------------
// Slides
// ---------------------------------------------------------------------------

interface JobWords {
  title: string;
  text: string;
}

/**
 * The credit lines a page ends with, the one thing outside the slides: one for
 * each kind of map its pictures show. None for a page with no picture of a map.
 */
export function creditBlock(
  flags: CreditFlags,
  bundle: Bundle,
): PageDoc["blocks"][number] | undefined {
  const lines = [
    ...(flags.map ? [word(bundle, "home.capabilities.credit")] : []),
    ...(flags.mml ? [word(bundle, "home.capabilities.creditMml")] : []),
  ];
  if (lines.length === 0) return undefined;
  return {
    type: "html",
    html: lines
      .map((line) => `<p class="map-credit">${escapeHtml(line)}</p>`)
      .join(""),
  };
}

/**
 * Which credit lines a page ends with: `map` for map tiles, `mml` for the
 * National Land Survey's map.
 */
export interface CreditFlags {
  map: boolean;
  mml: boolean;
}

/** What a job's slides are, and which credit lines its pictures need. */
export interface Built {
  slides: Slide[];
  credit: CreditFlags;
}

/** The site path of a diagram's file. */
export const diagramSrc = (key: string, locale: Locale): string =>
  `/images/capabilities/diagrams/${key}.${locale}.svg`;

/** The folder of the diagram files, under the repository root. */
const DIAGRAMS_DIR = "public/images/capabilities/diagrams";

/**
 * A diagram as a slide picture. The SVG goes to `diagrams` (by repo path), so
 * that the run writes it; the size is the SVG's `viewBox`.
 */
function drawnImage(opts: {
  key: string;
  locale: Locale;
  alt: string;
  diagrams: Map<string, string>;
}): SlideImage {
  const { key, locale, alt, diagrams } = opts;
  if (!/^[A-Za-z0-9-]+$/.test(key)) {
    throw new Error(
      `"${key}" is not a diagram key (letters, digits, hyphens).`,
    );
  }
  const svg = diagram(key, locale);
  const box = /viewBox="\s*0\s+0\s+(\d+)\s+(\d+)\s*"/.exec(svg);
  if (!box) {
    throw new Error(`The diagram ${key} (${locale}) has no viewBox "0 0 w h".`);
  }
  const src = diagramSrc(key, locale);
  diagrams.set(`public${src}`, svg);
  return { src, alt, width: Number(box[1]), height: Number(box[2]) };
}

/**
 * Has the shoot answered for every slide of the story? It has reached the job
 * when at least one slide has an entry in the shots file, and it has answered
 * when each slide has an entry (a picture, or "could not be shot") or is
 * `drawn`. Until then the job keeps its diagram.
 */
export function storyReady(
  story: readonly StorySlide[] | undefined,
  shots: Shots,
): boolean {
  if (!story || story.length === 0) return false;
  if (!story.some((slide) => shots[slide.id] !== undefined)) return false;
  return story.every(
    (slide) => shots[slide.id] !== undefined || slide.drawn !== undefined,
  );
}

interface Part {
  title: string;
  text: string;
  image: { src: string; width: number; height: number };
  tap?: Shot["tap"];
  clip?: string;
}

/**
 * The slides of a job from its story and the shots: one slide to one, a
 * picture with its tap and clip, a diagram for a `drawn` slide. A slide that
 * could not be shot is dropped and its text joins the slide before it (the
 * next one, for a first slide). Nothing comes of it when every slide is
 * dropped: the job keeps its diagram.
 */
function storySlides(opts: {
  root: string;
  locale: Locale;
  jobId: string;
  story: { en: readonly StorySlide[]; local: readonly StorySlide[] };
  shots: Shots;
  diagrams: Map<string, string>;
}): Built | undefined {
  const { root, locale, jobId, story, shots, diagrams } = opts;
  if (story.local.length !== story.en.length) {
    throw new Error(
      `The ${locale} story of ${jobId} has ${story.local.length} slides, English has ${story.en.length}.`,
    );
  }
  const parts: Part[] = [];
  const credit: CreditFlags = { map: false, mml: false };
  let carry = "";
  story.en.forEach((en, i) => {
    const local = story.local[i];
    if (local.id !== en.id) {
      throw new Error(
        `The ${locale} story of ${jobId} has slide ${local.id} where English has ${en.id}.`,
      );
    }
    const shot = shots[en.id];
    const text = carry ? `${carry} ${local.text}` : local.text;
    if (shot?.file) {
      const file = pictureOf(root, shot.file, "");
      if (file.width !== shot.width || file.height !== shot.height) {
        throw new Error(
          `${en.id}: the shots file says ${shot.width}x${shot.height}, ${shot.file} is ${file.width}x${file.height}.`,
        );
      }
      if (
        shot.clip &&
        !existsSync(path.join(root, "public", ...shot.clip.split("/")))
      ) {
        throw new Error(`${en.id}: the clip ${shot.clip} is not on disk.`);
      }
      carry = "";
      if (en.map) credit.map = true;
      if (en.mml) credit.mml = true;
      parts.push({
        title: local.title,
        text,
        image: { src: shot.file, width: file.width!, height: file.height! },
        ...(shot.tap ? { tap: shot.tap } : {}),
        ...(shot.clip ? { clip: shot.clip } : {}),
      });
    } else if (en.drawn !== undefined) {
      carry = "";
      const key = en.diagram?.key ?? en.id;
      const image = drawnImage({ key, locale, alt: "", diagrams });
      parts.push({
        title: local.title,
        text,
        image: { src: image.src, width: image.width!, height: image.height! },
      });
    } else {
      const before = parts[parts.length - 1];
      if (before) before.text = `${before.text} ${local.text}`;
      else carry = text;
    }
  });
  if (parts.length === 0) return undefined;
  return {
    slides: parts.map(
      ({ title, text, image, tap, clip }): Slide => ({
        title,
        layout: "image-bottom",
        html: paragraph(text),
        images: [{ ...image, alt: `${title}. ${text}` }],
        ...(tap ? { tap } : {}),
        ...(clip ? { clip } : {}),
      }),
    ),
    credit,
  };
}

/**
 * The one slide of a job the shoot has not answered for: its words on its
 * diagram. A diagram shows no map, so it needs no credit.
 */
function diagramSlide(opts: {
  locale: Locale;
  jobId: string;
  words: JobWords;
  diagrams: Map<string, string>;
}): Built {
  const { locale, jobId, words, diagrams } = opts;
  const image = drawnImage({
    key: jobSlug(jobId),
    locale,
    alt: `${words.title}. ${words.text}`,
    diagrams,
  });
  return {
    slides: [
      {
        title: words.title,
        layout: "image-bottom",
        html: paragraph(words.text),
        images: [image],
      },
    ],
    credit: { map: false, mml: false },
  };
}

/**
 * The slides of a job, and with them the credit its pictures need. The story
 * when the shoot has answered for all of it (`storyReady`), else its diagram.
 * The job's full guide, when it has one in this locale, is the `link` of the
 * last slide.
 */
export function slidesOf(opts: {
  root: string;
  locale: Locale;
  /** `<capability>.<chapter>.<point>`. */
  jobId: string;
  words: JobWords;
  bundle: Bundle;
  /** The job's full guide in this locale, when it has one. */
  guide?: { href: string; title: string };
  /** The job's story in English (ids and flags) and in this locale (words). */
  story?: { en: readonly StorySlide[]; local: readonly StorySlide[] };
  shots: Shots;
  /** Receives the SVG file of each diagram the slides use, by repo path. */
  diagrams: Map<string, string>;
}): Built {
  const { story, shots, guide, bundle } = opts;
  const built =
    (story && storyReady(story.en, shots)
      ? storySlides({ ...opts, story })
      : undefined) ?? diagramSlide(opts);
  if (guide) {
    const label = interpolate(
      word(bundle, "home.capabilities.book.fullGuide"),
      {
        title: guide.title,
      },
    );
    built.slides[built.slides.length - 1].link = { label, href: guide.href };
  }
  return built;
}

// ---------------------------------------------------------------------------
// Guide links
// ---------------------------------------------------------------------------

interface LocaleData {
  manifest: LocaleManifest;
  translations: TranslationsFile;
}

/**
 * The first guide of a job that is a page of THIS locale's manifest: an
 * English splat (`guides/tak-guide/<page>`) is the page itself in English, and
 * for fi and sv its counterpart in translations.json. A book is not a link:
 * validate-docs resolves page routes only.
 */
export function resolveGuide(
  guides: readonly string[],
  locale: Locale,
  data: Record<Locale, LocaleData>,
): { href: string; title: string } | undefined {
  for (const splat of guides) {
    const cut = splat.lastIndexOf("/");
    if (cut < 0) continue;
    const collection = splat.slice(0, cut);
    const slug = splat.slice(cut + 1);
    const english = data.en.manifest.pages.some(
      (p) => p.collection === collection && p.slug === slug,
    );
    if (!english) continue;
    const route =
      locale === "en" ? `/en/${splat}` : data.en.translations[slug]?.[locale];
    if (!route) continue;
    const key = route.slice(`/${locale}/`.length);
    const page = data[locale].manifest.pages.find(
      (p) => `${p.collection}/${p.slug}` === key,
    );
    if (page) return { href: route, title: page.title };
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Pages, sidebars, manifest
// ---------------------------------------------------------------------------

interface Job {
  cap: Capability;
  chapter: Chapter;
  point: Point;
  /** Index of the job in the book's reading order. */
  order: number;
}

const jobsOf = (cap: Capability): Job[] =>
  cap.chapters
    .flatMap((chapter) => chapter.points.map((point) => ({ chapter, point })))
    .map((job, order) => ({ ...job, cap, order }));

const bookOf = (cap: Capability): CollectionConfig => {
  const book = CAPABILITY_COLLECTIONS.find(
    (c) => c.slug === `capabilities/${cap.key}`,
  );
  if (!book) {
    throw new Error(`config/collections.ts has no book for "${cap.key}".`);
  }
  return book;
};

/**
 * The capabilities whose book is built here. A book that moved to Outline
 * (its entry in config/collections.ts lost `source: "repo"`) is not built any
 * more and none of its files is touched.
 */
export const repoCapabilities = (): Capability[] =>
  CAPABILITIES.filter((cap) => bookOf(cap).source === "repo");

/** `<slug of the localized title>-<10 characters>`, and the id, of every job in every locale. */
function refsOf(
  bundles: Record<Locale, Bundle>,
): Map<string, { id: string; slug: string }> {
  const refs = new Map<string, { id: string; slug: string }>();
  const seen = new Set<string>();
  for (const cap of repoCapabilities()) {
    for (const { chapter, point } of jobsOf(cap)) {
      for (const locale of LOCALES) {
        const title = word(
          bundles[locale],
          `home.capabilities.${cap.key}.points.${point.key}.title`,
        );
        const { id, urlId } = pageKey(cap.key, chapter.key, point.key, locale);
        const slug = `${titleSlug(title)}-${urlId}`;
        if (seen.has(slug) || seen.has(id)) {
          throw new Error(`Slug or id taken twice: ${slug}`);
        }
        seen.add(slug).add(id);
        refs.set(`${cap.key}/${chapter.key}.${point.key}/${locale}`, {
          id,
          slug,
        });
      }
    }
  }
  return refs;
}

const refKey = (cap: string, chapter: string, point: string, l: Locale) =>
  `${cap}/${chapter}.${point}/${l}`;

const pagesDir = (locale: Locale, cap: string) =>
  `public/content/${locale}/pages/capabilities/${cap}`;

const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";

export interface BuiltBooks {
  /** Repo-relative path (posix) to the file's text. */
  files: Map<string, string>;
  /** Files of the books that are not generated any more. */
  stale: string[];
}

/** What the generator writes, without writing it. */
export function buildCapabilityBooks(root: string = REPO_ROOT): BuiltBooks {
  const read = <T>(rel: string): T =>
    JSON.parse(readFileSync(path.join(root, rel), "utf8")) as T;

  const bundles = Object.fromEntries(
    LOCALES.map((l) => [l, read<Bundle>(`src/locales/${l}.json`)]),
  ) as Record<Locale, Bundle>;
  const bookSlugs = new Set(repoCapabilities().map((cap) => bookOf(cap).slug));

  // The site as it is, without these two books.
  const data = Object.fromEntries(
    LOCALES.map((l) => {
      const manifest = read<LocaleManifest>(
        `public/content/${l}/manifest.json`,
      );
      const translations = read<TranslationsFile>(
        `public/content/${l}/translations.json`,
      );
      return [
        l,
        {
          manifest: {
            ...manifest,
            collections: manifest.collections.filter(
              (c) => !bookSlugs.has(c.slug),
            ),
            pages: manifest.pages.filter((p) => !bookSlugs.has(p.collection)),
          },
          translations: Object.fromEntries(
            Object.entries(translations).filter(
              ([, routes]) => !routes[l]?.startsWith(`/${l}/capabilities/`),
            ),
          ),
        },
      ];
    }),
  ) as Record<Locale, LocaleData>;

  const refs = refsOf(bundles);
  const files = new Map<string, string>();
  const stale: string[] = [];

  // The shoot's answers and the stories. English is the source of which slides
  // a job has; a locale's own file is read only when a job of it is a story.
  const shots = readShots(root);
  const english = readStories(root, "en");
  const ownStories = new Map<Locale, Stories>([["en", english]]);
  const storiesOf = (locale: Locale): Stories => {
    let own = ownStories.get(locale);
    if (!own) {
      if (!hasStories(root, locale)) {
        throw new Error(
          `src/lib/capabilityStories/${locale}.json is missing, and the shoot has reached a job: the ${locale} words are needed.`,
        );
      }
      own = readStories(root, locale);
      ownStories.set(locale, own);
    }
    return own;
  };
  const diagrams = new Map<string, string>();

  for (const locale of LOCALES) {
    const bundle = bundles[locale];
    const manifest = data[locale].manifest;
    const translations = data[locale].translations;
    const newPages: ManifestPage[] = [];
    const newCollections: ManifestCollection[] = [];

    for (const cap of repoCapabilities()) {
      const book = bookOf(cap);
      const at = (sub: string) =>
        word(bundle, `home.capabilities.${cap.key}.${sub}`);
      const bookTitle = at("title");
      const sidebar: SidebarItem[] = cap.chapters.map((chapter) => ({
        type: "group",
        id: `${cap.key}-${chapter.key}`,
        label: at(`chapters.${chapter.key}.label`),
        children: chapter.points.map((point) => {
          const { slug } = refs.get(
            refKey(cap.key, chapter.key, point.key, locale),
          )!;
          return {
            type: "doc",
            id: slug,
            label: at(`points.${point.key}.title`),
            slug,
          };
        }),
      }));
      const sidebarFile: SidebarConfig = SidebarConfigSchema.parse({
        schemaVersion: SCHEMA_VERSION,
        label: bookTitle,
        slug: book.slug,
        items: sidebar,
      });
      files.set(
        `public/content/${locale}/sidebars/capabilities-${cap.key}.json`,
        json(sidebarFile),
      );

      const generated = new Set<string>();
      for (const { chapter, point, order } of jobsOf(cap)) {
        const { id, slug } = refs.get(
          refKey(cap.key, chapter.key, point.key, locale),
        )!;
        const words: JobWords = {
          title: at(`points.${point.key}.title`),
          text: at(`points.${point.key}.text`),
        };
        const route = (l: Locale) =>
          `/${l}/${book.slug}/${refs.get(refKey(cap.key, chapter.key, point.key, l))!.slug}`;
        // Chapter and job: the reader puts the book's own title in front.
        const breadcrumb = [at(`chapters.${chapter.key}.label`), words.title];

        const jobId = `${cap.key}.${chapter.key}.${point.key}`;
        const enStory = english[jobId];
        const story =
          enStory && storyReady(enStory, shots)
            ? { en: enStory, local: storiesOf(locale)[jobId] ?? [] }
            : undefined;
        const built = slidesOf({
          root,
          locale,
          jobId,
          words,
          bundle,
          guide: resolveGuide(point.guides, locale, data),
          story,
          shots,
          diagrams,
        });

        // One slideset, and the map credit after it when a picture shows a map.
        const blocks: PageDoc["blocks"] = [
          { type: "slideset", source: "canonical", slides: built.slides },
        ];
        const credit = creditBlock(built.credit, bundle);
        if (credit) blocks.push(credit);

        const page: PageDoc = PageDocSchema.parse({
          schemaVersion: SCHEMA_VERSION,
          id,
          slug,
          collection: book.slug,
          locale,
          title: words.title,
          breadcrumb,
          createdAt: STAMP,
          updatedAt: STAMP,
          headings: [],
          translations: {
            en: route("en"),
            fi: route("fi"),
            sv: route("sv"),
          },
          ...(point.status === "building" ? { underDevelopment: true } : {}),
          blocks,
        });
        const rel = `${pagesDir(locale, cap.key)}/${slug}.json`;
        files.set(rel, json(page));
        generated.add(`${slug}.json`);
        translations[slug] = page.translations!;
        newPages.push({
          id,
          slug,
          collection: book.slug,
          title: words.title,
          breadcrumb,
          path: `/content/${locale}/pages/capabilities/${cap.key}/${slug}.json`,
          updatedAt: STAMP,
          order,
          ...(page.underDevelopment ? { underDevelopment: true } : {}),
        });
      }

      const dir = path.join(root, pagesDir(locale, cap.key));
      if (existsSync(dir)) {
        for (const name of readdirSync(dir)) {
          if (!generated.has(name)) {
            stale.push(`${pagesDir(locale, cap.key)}/${name}`);
          }
        }
      }

      // After every other book: no other book's `order` changes.
      newCollections.push({
        slug: book.slug,
        label: bookTitle,
        description: at("desc"),
        section: "capabilities",
        order: manifest.collections.length + newCollections.length,
      });
    }

    const merged = LocaleManifestSchema.parse({
      ...manifest,
      collections: [...manifest.collections, ...newCollections],
      pages: [...manifest.pages, ...newPages],
    });
    files.set(`public/content/${locale}/manifest.json`, json(merged));
    files.set(`public/content/${locale}/translations.json`, json(translations));
  }

  for (const [rel, svg] of diagrams) files.set(rel, svg);
  const drawings = path.join(root, DIAGRAMS_DIR);
  if (existsSync(drawings)) {
    for (const name of readdirSync(drawings)) {
      if (name.endsWith(".svg") && !diagrams.has(`${DIAGRAMS_DIR}/${name}`)) {
        stale.push(`${DIAGRAMS_DIR}/${name}`);
      }
    }
  }
  return { files, stale };
}

/** Writes what `buildCapabilityBooks` made. Returns the files it changed or removed. */
export function writeCapabilityBooks(root: string = REPO_ROOT): string[] {
  const { files, stale } = buildCapabilityBooks(root);
  const changed: string[] = [];
  for (const [rel, text] of files) {
    const file = path.join(root, rel);
    if (existsSync(file) && readFileSync(file, "utf8") === text) continue;
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
    changed.push(rel);
  }
  for (const rel of stale) {
    rmSync(path.join(root, rel));
    changed.push(rel);
  }
  return changed;
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const changed = writeCapabilityBooks();
  console.log(
    changed.length === 0
      ? "The capability books are up to date."
      : `Capability books: ${changed.length} file(s) written or removed.`,
  );
}
