/**
 * Puts a shoot's pictures into the capability books' data.
 *
 *   pnpm import:capability-shots <shoot folder> [--dry-run] [--root <dir>]
 *   pnpm build:capability-books
 *
 * The folder is what the shoot hands over: `shots.json` (one entry per slide:
 * `{ id, file, width, height, tap, clip, title?, text?, note?, phone? }`),
 * the pictures it names (`file`, relative to the folder, PNG or WebP) and the
 * clips (`clip`, MP4). For every entry the import:
 *
 *   - refuses a picture that is not 1080x2340 (a phone) or 1440x900 (a desk),
 *     whatever `shots.json` says of its size, and a tap outside the picture;
 *   - converts the picture to WebP at its own size, quality 82, into
 *     `public/images/capabilities/story/<slide id>.webp`;
 *   - refuses a clip over 600 KiB, that is not an MP4 with a video track, or
 *     that has a sound track, and copies the rest as it is to
 *     `public/videos/capabilities/story/<slide id>.mp4`;
 *   - writes `src/lib/capabilityShots.json`: the picture's site path and size,
 *     the tap as fractions of the picture, the clip's site path. An entry with
 *     `file: null` (the slide could not be shot) is written as such;
 *   - applies the entry to the English stories: `title` and `text` (or a
 *     "Corrected title: ... Corrected text: ..." in `note`) replace the
 *     slide's; an entry for a slide the stories lack adds it after the slides
 *     with a lower number.
 *
 * It does all of it or none: when any entry is refused, nothing is written and
 * the refusals are printed. `--dry-run` writes nothing either way. `--root`
 * names another tree with the same layout as this repository (a temporary copy
 * of the data files, to see the diff first). A later shoot folder brings the
 * slides it has; the slides it lacks keep what they had. Every change is
 * printed. Run `pnpm build:capability-books` after it.
 *
 * The fi and sv stories are the words part's: a corrected or added slide needs
 * its translation there, and the books refuse a job whose slide ids differ.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { z } from "zod";
import {
  PICTURE_SIZES,
  SHOTS_FILE,
  STORIES_DIR,
  STORY_IMAGES,
  STORY_VIDEOS,
  jobOfSlide,
  jsonText,
  readShots,
  readStories,
  slideNumber,
  writeIfChanged,
  type Shot,
  type Shots,
  type Stories,
  type StorySlide,
} from "./lib/capability-stories";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

/** WebP quality of the pictures. */
export const WEBP_QUALITY = 82;
/** The most a clip may weigh: 600 KiB. */
export const MAX_CLIP_BYTES = 600 * 1024;
/** A title is 2 to 5 words and a text 150 characters at most: a longer one is a warning. */
const TITLE_WORDS = { min: 2, max: 5 };
const TEXT_CHARS = 150;

// ---------------------------------------------------------------------------
// The manifest
// ---------------------------------------------------------------------------

const EntrySchema = z
  .object({
    id: z.string(),
    file: z.string().min(1).nullable(),
    width: z.number().nullable().optional(),
    height: z.number().nullable().optional(),
    tap: z
      .object({ x: z.number().finite(), y: z.number().finite() })
      .nullable()
      .optional(),
    clip: z.string().min(1).nullable().optional(),
    title: z.string().nullish(),
    text: z.string().nullish(),
    note: z.string().nullish(),
    phone: z.string().nullish(),
  })
  .passthrough();
type Entry = z.infer<typeof EntrySchema>;

/**
 * The corrected title and text of an entry: its own `title` and `text`, else
 * the ones the note names ("Corrected title: X. Corrected text: Y.").
 */
export function correctionOf(entry: {
  title?: string | null;
  text?: string | null;
  note?: string | null;
}): { title?: string; text?: string } {
  if (entry.title != null || entry.text != null) {
    return {
      ...(entry.title != null ? { title: entry.title.trim() } : {}),
      ...(entry.text != null ? { text: entry.text.trim() } : {}),
    };
  }
  const m = /Corrected title:\s*(.+?)\.\s+Corrected text:\s*(.+)$/s.exec(
    entry.note ?? "",
  );
  return m ? { title: m[1].trim(), text: m[2].trim() } : {};
}

// ---------------------------------------------------------------------------
// MP4
// ---------------------------------------------------------------------------

/**
 * The handler types of the tracks of an MP4 (`vide`, `soun`, ...), read from
 * its boxes: `moov`, `trak`, `mdia`, `hdlr`. Nothing is executed and nothing
 * is decoded. A file that is not made of well-sized boxes, with a `ftyp`
 * first, is refused.
 */
export function mp4Tracks(bytes: Buffer): string[] {
  const tracks: string[] = [];
  let sawFtyp = false;
  const walk = (start: number, end: number, depth: number): void => {
    let at = start;
    while (at < end) {
      if (end - at < 8) throw new Error("A box is cut short.");
      let size = bytes.readUInt32BE(at);
      const type = bytes.toString("latin1", at + 4, at + 8);
      let head = 8;
      if (size === 1) {
        if (end - at < 16) throw new Error("A box is cut short.");
        const big = bytes.readBigUInt64BE(at + 8);
        if (big > BigInt(end - at)) throw new Error(`Box ${type} is too big.`);
        size = Number(big);
        head = 16;
      } else if (size === 0) {
        size = end - at;
      }
      if (size < head || at + size > end) {
        throw new Error(`Box ${type} has a wrong size.`);
      }
      if (depth === 0 && at === 0) {
        if (type !== "ftyp")
          throw new Error("The file does not start with ftyp.");
        sawFtyp = true;
      }
      const body = at + head;
      if (type === "moov" || type === "trak" || type === "mdia") {
        if (depth >= 4) throw new Error("Boxes nest too deep.");
        walk(body, at + size, depth + 1);
      } else if (type === "hdlr") {
        if (at + size - body < 12) throw new Error("A hdlr box is cut short.");
        tracks.push(bytes.toString("latin1", body + 8, body + 12));
      }
      at += size;
    }
  };
  walk(0, bytes.length, 0);
  if (!sawFtyp) throw new Error("The file is not an MP4.");
  return tracks;
}

/** Why a clip is refused, or undefined when it may go in. */
export function clipProblem(bytes: Buffer): string | undefined {
  if (bytes.length > MAX_CLIP_BYTES) {
    return `the clip is ${bytes.length} bytes, over ${MAX_CLIP_BYTES} (600 KiB)`;
  }
  let tracks: string[];
  try {
    tracks = mp4Tracks(bytes);
  } catch (error) {
    return `the clip is not a readable MP4: ${(error as Error).message}`;
  }
  if (tracks.includes("soun")) return "the clip has a sound track";
  if (!tracks.includes("vide")) return "the clip has no video track";
  return undefined;
}

// ---------------------------------------------------------------------------
// The import
// ---------------------------------------------------------------------------

export interface ImportOptions {
  /** The shoot folder: `shots.json`, the pictures and the clips. */
  folder: string;
  /** The tree to write to; this repository by default. */
  root?: string;
  /** Work out everything, write nothing. */
  dryRun?: boolean;
}

export interface ImportReport {
  /** Entries in the manifest. */
  entries: number;
  /** Entries that import cleanly. */
  clean: number;
  /** Entries refused, with why. */
  failures: { id: string; reason: string }[];
  /** Every change made (or, in a dry run, that would be). */
  changes: string[];
  /** Things worth a look that did not stop the import. */
  warnings: string[];
  /** Repository files the import wrote or would write, removed ones with `-`. */
  files: string[];
  /** Whether anything was written. */
  wrote: boolean;
}

/** A path inside `folder`, whatever the manifest wrote. */
function inside(folder: string, rel: string): string {
  if (path.isAbsolute(rel)) throw new Error(`${rel} is an absolute path`);
  const full = path.resolve(folder, rel);
  const base = realpathSync(folder);
  if (!existsSync(full)) throw new Error(`${rel} is not in the folder`);
  const real = realpathSync(full);
  if (real !== base && !real.startsWith(base + path.sep)) {
    throw new Error(`${rel} leaves the folder`);
  }
  return real;
}

const round4 = (n: number): number => Math.round(n * 10_000) / 10_000;

interface Prepared {
  id: string;
  jobId: string;
  shot: Shot;
  /** WebP bytes, at the repository path of the picture. */
  image?: Buffer;
  clipBytes?: Buffer;
  correction: { title?: string; text?: string };
  phone?: string;
  /** How this entry is said in the report. */
  line: string;
}

async function prepare(
  entry: Entry,
  folder: string,
  stories: Stories,
): Promise<Prepared> {
  const jobId = jobOfSlide(entry.id, Object.keys(stories));
  if (!jobId) throw new Error("no job of the stories has a slide with this id");
  const correction = correctionOf(entry);
  const known = stories[jobId].some((s) => s.id === entry.id);
  if (!known && (!correction.title || !correction.text)) {
    throw new Error(
      "the stories have no such slide, and the entry brings no title and text for it",
    );
  }
  for (const [name, value] of Object.entries(correction)) {
    if (value === "") throw new Error(`the ${name} is empty`);
  }

  if (entry.file === null) {
    if (entry.clip) throw new Error("no file, and a clip");
    if (entry.tap) throw new Error("no file, and a tap");
    return {
      id: entry.id,
      jobId,
      shot: { file: null, width: null, height: null, tap: null, clip: null },
      correction,
      phone: entry.phone ?? undefined,
      line: `${entry.id}: could not be shot`,
    };
  }

  const source = inside(folder, entry.file);
  const meta = await sharp(source).metadata();
  if (!meta.format || !["png", "jpeg", "webp"].includes(meta.format)) {
    throw new Error(`${entry.file} is ${meta.format ?? "not a picture"}`);
  }
  const { width, height } = meta;
  if (!width || !height) throw new Error(`${entry.file} has no size`);
  const allowed = PICTURE_SIZES.some(
    (s) => s.width === width && s.height === height,
  );
  if (!allowed) {
    throw new Error(
      `${entry.file} is ${width}x${height}: a phone picture is 1080x2340 and a desk picture 1440x900`,
    );
  }
  if (
    (entry.width != null && entry.width !== width) ||
    (entry.height != null && entry.height !== height)
  ) {
    throw new Error(
      `shots.json says ${entry.width}x${entry.height}, ${entry.file} is ${width}x${height}`,
    );
  }

  let tap: Shot["tap"] = null;
  if (entry.tap) {
    const { x, y } = entry.tap;
    if (x < 0 || y < 0 || x > width || y > height) {
      throw new Error(
        `the tap (${x}, ${y}) is outside the ${width}x${height} picture`,
      );
    }
    tap = { x: round4(x / width), y: round4(y / height) };
  }

  let clipBytes: Buffer | undefined;
  if (entry.clip) {
    const clipFile = inside(folder, entry.clip);
    // Too big: refused before it is read into memory.
    const size = statSync(clipFile).size;
    if (size > MAX_CLIP_BYTES) {
      throw new Error(
        `the clip is ${size} bytes, over ${MAX_CLIP_BYTES} (600 KiB)`,
      );
    }
    clipBytes = readFileSync(clipFile);
    const problem = clipProblem(clipBytes);
    if (problem) throw new Error(problem);
  }

  const image = await sharp(source).webp({ quality: WEBP_QUALITY }).toBuffer();
  const shot: Shot = {
    file: `${STORY_IMAGES}/${entry.id}.webp`,
    width,
    height,
    tap,
    clip: clipBytes ? `${STORY_VIDEOS}/${entry.id}.mp4` : null,
  };
  return {
    id: entry.id,
    jobId,
    shot,
    image,
    clipBytes,
    correction,
    phone: entry.phone ?? undefined,
    line:
      `${entry.id}: ${width}x${height}` +
      (tap ? `, tap ${tap.x},${tap.y}` : "") +
      (clipBytes ? `, clip ${clipBytes.length} bytes` : ""),
  };
}

const repoFile = (root: string, rel: string) => path.join(root, rel);

/** The site path of an image or a clip, under `public/`, as a repository path. */
const publicPath = (sitePath: string) => `public${sitePath}`;

export async function importShoot(opts: ImportOptions): Promise<ImportReport> {
  const root = opts.root ?? REPO_ROOT;
  const folder = opts.folder;
  const manifestFile = path.join(folder, "shots.json");
  if (!existsSync(manifestFile)) {
    throw new Error(`${manifestFile} does not exist.`);
  }
  const manifest = z
    .array(z.unknown())
    .parse(JSON.parse(readFileSync(manifestFile, "utf8")));

  const stories = readStories(root, "en");
  const shots: Shots = { ...readShots(root) };
  const before = readShots(root);
  const report: ImportReport = {
    entries: manifest.length,
    clean: 0,
    failures: [],
    changes: [],
    warnings: [],
    files: [],
    wrote: false,
  };

  // 1. Check and convert every entry. Nothing is written yet.
  const prepared: Prepared[] = [];
  const seen = new Set<string>();
  for (const raw of manifest) {
    const parsed = EntrySchema.safeParse(raw);
    const id = parsed.success
      ? parsed.data.id
      : typeof (raw as { id?: unknown } | null)?.id === "string"
        ? (raw as { id: string }).id
        : "(no id)";
    try {
      if (!parsed.success) {
        throw new Error(
          `not a manifest entry: ${parsed.error.issues[0]?.message ?? "bad shape"}`,
        );
      }
      if (seen.has(id)) throw new Error("the id is in the manifest twice");
      seen.add(id);
      prepared.push(await prepare(parsed.data, folder, stories));
      report.clean++;
    } catch (error) {
      report.failures.push({ id, reason: (error as Error).message });
    }
  }
  if (report.failures.length > 0) return report;

  // 2. The stories and the shots file.
  const next: Stories = structuredClone(stories);
  const retired: string[] = [];
  /** Slides whose English words changed or are new: fi and sv need theirs. */
  const reworded: string[] = [];
  for (const p of prepared) {
    const slides = next[p.jobId];
    let slide: StorySlide | undefined = slides.find((s) => s.id === p.id);
    const { title, text } = p.correction;
    if (!slide) {
      slide = {
        id: p.id,
        title: title!,
        text: text!,
        phone: p.phone ?? "",
      } as StorySlide;
      slides.push(slide);
      slides.sort((a, b) => slideNumber(a.id) - slideNumber(b.id));
      report.changes.push(`story ${p.id}: added "${title}"`);
      reworded.push(p.id);
    } else {
      if (title !== undefined && title !== slide.title) {
        report.changes.push(
          `story ${p.id}: title "${slide.title}" -> "${title}"`,
        );
        slide.title = title;
        reworded.push(p.id);
      }
      if (text !== undefined && text !== slide.text) {
        report.changes.push(`story ${p.id}: text "${slide.text}" -> "${text}"`);
        slide.text = text;
        if (!reworded.includes(p.id)) reworded.push(p.id);
      }
    }
    const words = slide.title.split(/\s+/).length;
    if (words < TITLE_WORDS.min || words > TITLE_WORDS.max) {
      report.warnings.push(
        `${p.id}: the title "${slide.title}" is ${words} words`,
      );
    }
    if (slide.text.length > TEXT_CHARS) {
      report.warnings.push(
        `${p.id}: the text is ${slide.text.length} characters`,
      );
    }
    if (p.shot.file && slide.drawn !== undefined) {
      report.warnings.push(
        `${p.id}: a drawn slide has a picture, and the picture is used`,
      );
    }
    const old = before[p.id];
    if (old?.file && !p.shot.file) retired.push(publicPath(old.file));
    if (old?.clip && !p.shot.clip) retired.push(publicPath(old.clip));
    shots[p.id] = p.shot;
    const fate = p.shot.file
      ? ""
      : slide.drawn !== undefined
        ? " (a drawn slide: its diagram shows)"
        : " (the books drop the slide and its text joins the slide before)";
    const same = JSON.stringify(before[p.id]) === JSON.stringify(p.shot);
    report.changes.push(`shot ${p.line}${fate}${same ? " (as before)" : ""}`);
  }

  // The shots file in the stories' order: one stable diff.
  const ordered: Shots = {};
  for (const slides of Object.values(next)) {
    for (const slide of slides) {
      if (shots[slide.id]) ordered[slide.id] = shots[slide.id];
    }
  }
  for (const id of Object.keys(shots)) {
    if (!ordered[id]) {
      report.warnings.push(`${id} is in the shots file and in no story: kept`);
      ordered[id] = shots[id];
    }
  }

  // 3. Write, or say what would be written.
  const outputs = new Map<string, string | Buffer>();
  for (const p of prepared) {
    if (p.image) outputs.set(publicPath(p.shot.file!), p.image);
    if (p.clipBytes) outputs.set(publicPath(p.shot.clip!), p.clipBytes);
  }
  outputs.set(SHOTS_FILE, jsonText(ordered));
  outputs.set(`${STORIES_DIR}/en.json`, jsonText(next));

  for (const [rel, data] of outputs) {
    const file = repoFile(root, rel);
    const same =
      existsSync(file) &&
      Buffer.compare(readFileSync(file), Buffer.from(data)) === 0;
    if (same) continue;
    report.files.push(rel);
    if (opts.dryRun) continue;
    mkdirSync(path.dirname(file), { recursive: true });
    writeIfChanged(file, data);
    report.wrote = true;
  }
  for (const rel of retired) {
    const file = repoFile(root, rel);
    if (!existsSync(file)) continue;
    report.files.push(`-${rel}`);
    if (opts.dryRun) continue;
    rmSync(file);
    report.wrote = true;
  }

  // Where the shoot stands, job by job.
  const state = { answered: 0, partly: 0, none: 0 };
  for (const [jobId, slides] of Object.entries(next)) {
    const has = slides.filter((s) => ordered[s.id] !== undefined).length;
    const done = slides.every(
      (s) => ordered[s.id] !== undefined || s.drawn !== undefined,
    );
    if (has === 0) state.none++;
    else if (done) state.answered++;
    else {
      state.partly++;
      const waiting = slides
        .filter((s) => ordered[s.id] === undefined && s.drawn === undefined)
        .map((s) => s.id);
      report.warnings.push(
        `${jobId} waits for ${waiting.join(", ")}: its page keeps the older stills`,
      );
    }
  }
  if (reworded.length > 0) {
    report.warnings.push(
      `fi and sv need new words for ${reworded.length} slide(s): ${reworded.join(", ")}`,
    );
  }
  report.changes.push(
    `jobs: ${state.answered} answered (the books tell their story), ${state.partly} partly, ${state.none} not reached`,
  );
  return report;
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

export function printReport(report: ImportReport, dryRun: boolean): void {
  for (const line of report.changes) console.log(line);
  for (const line of report.warnings) console.log(`warning: ${line}`);
  for (const f of report.failures) console.log(`refused ${f.id}: ${f.reason}`);
  console.log(
    `${report.entries} entries, ${report.clean} import cleanly, ${report.failures.length} refused.`,
  );
  if (report.failures.length > 0) {
    console.log("Nothing was written.");
  } else {
    console.log(
      `${dryRun ? "Would write" : "Wrote"} ${report.files.length} file(s).` +
        (dryRun ? " Dry run: nothing was written." : ""),
    );
  }
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const rootAt = args.indexOf("--root");
  const root = rootAt >= 0 ? path.resolve(args[rootAt + 1] ?? "") : undefined;
  const folders = args.filter(
    (a, i) => !a.startsWith("--") && !(rootAt >= 0 && i === rootAt + 1),
  );
  if (folders.length !== 1 || (rootAt >= 0 && !args[rootAt + 1])) {
    console.error(
      "Usage: pnpm import:capability-shots <shoot folder> [--dry-run] [--root <dir>]",
    );
    process.exit(2);
  }
  importShoot({ folder: path.resolve(folders[0]), root, dryRun })
    .then((report) => {
      printReport(report, dryRun);
      process.exit(report.failures.length > 0 ? 1 : 0);
    })
    .catch((error: unknown) => {
      console.error((error as Error).message);
      process.exit(1);
    });
}
