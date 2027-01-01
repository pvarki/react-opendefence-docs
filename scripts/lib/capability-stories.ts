/**
 * The two data files behind the capability books' slides, and how to read and
 * write them. The generator (`scripts/build-capability-books.ts`) reads them and
 * the shoot import (`scripts/import-capability-shots.ts`) writes them.
 *
 *   src/lib/capabilityStories/<locale>.json
 *     `{ "<job id>": [ { id, title, text, phone, drawn?, map?, mml?, diagram? } ] }`
 *     The story of each job, slide by slide. English is the source: fi and sv
 *     hold the same jobs, slide ids and order, with their own words.
 *       - `drawn`: the storyboard's sentence on what a diagram must show; the
 *         slide has no screenshot.
 *       - `diagram`: `{ key, labels }` of that drawing (scripts/lib/capability-diagrams.ts).
 *       - `map` / `mml`: the picture shows map tiles / the National Land Survey's
 *         map, so the page ends with that credit line. Read from the English file.
 *
 *   src/lib/capabilityShots.json
 *     `{ "<slide id>": { file, width, height, tap, clip } }`
 *     What the shoot delivered, by slide id. `file` is the picture's site path
 *     (null: the slide could not be shot), `tap` the point the finger touches
 *     as fractions of the picture, `clip` the site path of a short silent video.
 *
 * A job id is `<capability>.<chapter>.<point>` (`c2.map.mark`), a slide id the
 * job id with hyphens and a number (`c2-map-mark-3`).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { Locale } from "../../shared/content-schema";

export const STORIES_DIR = "src/lib/capabilityStories";
export const SHOTS_FILE = "src/lib/capabilityShots.json";
/** Where the import writes the shoot's pictures and clips, under `public/`. */
export const STORY_IMAGES = "/images/capabilities/story";
export const STORY_VIDEOS = "/videos/capabilities/story";

/** The two picture sizes a shoot may deliver: a phone screen and a desk screen. */
export const PICTURE_SIZES = [
  { width: 1080, height: 2340 },
  { width: 1440, height: 900 },
] as const;

/** `c2.map.mark` to `c2-map-mark`. */
export const jobSlug = (jobId: string): string => jobId.replace(/\./g, "-");

/** The job a slide id belongs to, from the ids of `jobIds`: the longest prefix. */
export function jobOfSlide(
  slideId: string,
  jobIds: Iterable<string>,
): string | undefined {
  let best: string | undefined;
  for (const jobId of jobIds) {
    const re = new RegExp(`^${jobSlug(jobId)}-\\d+$`);
    if (re.test(slideId) && (!best || jobId.length > best.length)) {
      best = jobId;
    }
  }
  return best;
}

/** The number a slide has in its job: `c2-map-mark-3` is 3. */
export const slideNumber = (slideId: string): number =>
  Number(slideId.slice(slideId.lastIndexOf("-") + 1));

// ---------------------------------------------------------------------------
// Stories
// ---------------------------------------------------------------------------

export const SlideIdSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*-\d+$/);

export const StorySlideSchema = z
  .object({
    id: SlideIdSchema,
    title: z.string().min(1),
    text: z.string().min(1),
    /** Whose phone the shot is on, or `drawn`. Read by people, not by the books. */
    phone: z.string(),
    drawn: z.string().min(1).optional(),
    map: z.literal(true).optional(),
    mml: z.literal(true).optional(),
    diagram: z
      .object({
        key: z.string().regex(/^[A-Za-z0-9-]+$/),
        labels: z.record(z.string(), z.unknown()),
      })
      .optional(),
  })
  // Keys a later round adds stay when the import rewrites the file.
  .passthrough();
export type StorySlide = z.infer<typeof StorySlideSchema>;

export type Stories = Record<string, StorySlide[]>;

/**
 * The stories as data: every slide id belongs to its job, once, in rising
 * order. What comes back is `raw` itself, its keys in the file's own order, so
 * that a rewrite changes only what it meant to.
 */
export function parseStories(raw: unknown, what = "stories"): Stories {
  const stories = z
    .record(
      z.string().regex(/^[a-z0-9]+(\.[a-z0-9]+){2}$/),
      z.array(StorySlideSchema),
    )
    .parse(raw);
  for (const [jobId, slides] of Object.entries(stories)) {
    let last = 0;
    for (const slide of slides) {
      const n = slideNumber(slide.id);
      if (!slide.id.startsWith(`${jobSlug(jobId)}-`) || !Number.isInteger(n)) {
        throw new Error(
          `${what}: slide ${slide.id} is not a slide of ${jobId}.`,
        );
      }
      if (n <= last) {
        throw new Error(
          `${what}: slide ${slide.id} of ${jobId} is out of order or twice.`,
        );
      }
      last = n;
    }
  }
  return raw as Stories;
}

export const storiesPath = (root: string, locale: Locale): string =>
  path.join(root, STORIES_DIR, `${locale}.json`);

export const hasStories = (root: string, locale: Locale): boolean =>
  existsSync(storiesPath(root, locale));

export function readStories(root: string, locale: Locale): Stories {
  const file = storiesPath(root, locale);
  if (!existsSync(file)) {
    throw new Error(`${path.relative(root, file)} is missing.`);
  }
  return parseStories(
    JSON.parse(readFileSync(file, "utf8")),
    path.relative(root, file),
  );
}

// ---------------------------------------------------------------------------
// Shots
// ---------------------------------------------------------------------------

const TapSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

export const ShotSchema = z
  .object({
    file: z
      .string()
      .regex(new RegExp(`^${STORY_IMAGES}/[a-z0-9-]+\\.webp$`))
      .nullable(),
    width: z.number().int().positive().nullable(),
    height: z.number().int().positive().nullable(),
    tap: TapSchema.nullable(),
    clip: z
      .string()
      .regex(new RegExp(`^${STORY_VIDEOS}/[a-z0-9-]+\\.mp4$`))
      .nullable(),
  })
  .strict()
  .superRefine((shot, ctx) => {
    const picture = shot.file !== null;
    const whole =
      (shot.width !== null) === picture && (shot.height !== null) === picture;
    if (!whole) {
      ctx.addIssue({
        code: "custom",
        message: "A shot with a file has a size, and one without has none.",
      });
    }
    if (!picture && (shot.tap !== null || shot.clip !== null)) {
      ctx.addIssue({
        code: "custom",
        message: "A slide that could not be shot has no tap and no clip.",
      });
    }
  });
export type Shot = z.infer<typeof ShotSchema>;

export type Shots = Record<string, Shot>;

export const parseShots = (raw: unknown): Shots =>
  z.record(SlideIdSchema, ShotSchema).parse(raw);

export const shotsPath = (root: string): string => path.join(root, SHOTS_FILE);

/** The shots file; a missing file is an empty shoot. */
export function readShots(root: string): Shots {
  const file = shotsPath(root);
  if (!existsSync(file)) return {};
  return parseShots(JSON.parse(readFileSync(file, "utf8")));
}

/** A data file as the repository keeps it: two spaces, a closing newline. */
export const jsonText = (value: unknown): string =>
  JSON.stringify(value, null, 2) + "\n";

/** Writes `text` unless the file already holds it. Returns whether it wrote. */
export function writeIfChanged(file: string, text: string | Buffer): boolean {
  if (existsSync(file)) {
    const old = readFileSync(file);
    if (Buffer.compare(old, Buffer.from(text)) === 0) return false;
  }
  writeFileSync(file, text);
  return true;
}
