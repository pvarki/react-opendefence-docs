#!/usr/bin/env tsx

/**
 * Documentation validation over the emitted content JSON.
 *
 * Operates purely on public/content/ (page JSON + manifests + sidebars) and
 * public/content/images — no network. Checks:
 *
 *   error    invalid-page             page JSON fails PageDocSchema
 *   error    broken-internal-link     /{locale}/... href that no manifest resolves
 *   error    missing-image            referenced /content/... asset or slide clip missing on disk
 *   error    missing-page-file        manifest entry whose page JSON is missing
 *   error    orphaned-page            page file on disk but not in the manifest
 *   warning  duplicate-base-slug      same slug minus shortid, same collection+locale
 *   info     missing-locale-root      collection lacking one of en/fi/sv
 *   warning  legacy-slideset-format   slideset emitted from a legacy authoring format
 *   warning  slideset-step-missing-image  non-text slide without any image
 *   warning  mistyped-marker          META: line left in a slide's text
 *   warning  empty-doc                page with no blocks
 *   warning  unresolved-outline-link  /doc/... href the sync could not rewrite
 *   warning  cross-locale-link        link to a page in another locale
 *   warning  outline-artifact         Outline export markup shown as text
 *   warning  marker-variant           look-alike of an authoring marker
 *   warning  missing-translation      no translation link to a locale that has the book
 *
 * Usage:
 *   pnpm validate:docs                       # exit 1 only on errors
 *   pnpm validate:docs --report report.md    # also write a markdown report
 */

import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  readSyncWarnings,
  renderSyncWarnings,
  type SyncWarnings,
} from "./lib/sync-warnings";

import {
  DEFAULT_LOCALE,
  LOCALES,
  PageDocSchema,
  type Locale,
  type LocaleManifest,
  type PageDoc,
} from "../shared/content-schema";
import { ALL_COLLECTIONS } from "../config/collections";
import { findMarkerVariants } from "./lib/authoring-markers";
import { SIZE_TITLE_RE } from "./lib/block-emitter";
import { readJsonIfExists } from "./lib/sync-helpers";

export const OUTLINE_DOC_BASE = "https://pvarki.getoutline.com/doc/";

export type IssueLevel = "error" | "warning" | "info";

export interface ValidationIssue {
  level: IssueLevel;
  code: string;
  message: string;
  locale: Locale;
  collection: string;
  slug: string;
  /** Deep link for fixing the source document in Outline. */
  outlineUrl: string;
}

/**
 * Slug minus the Outline shortid suffix. Outline shortids are 8+ base62
 * chars containing at least one digit or uppercase letter — the constraint
 * avoids chopping ordinary long English words off slugs.
 */
export function baseSlug(slug: string): string {
  return slug.replace(/-(?=[a-zA-Z]*[A-Z0-9])[a-zA-Z0-9]{8,}$/, "");
}

function issue(
  level: IssueLevel,
  code: string,
  message: string,
  locale: Locale,
  collection: string,
  slug: string,
): ValidationIssue {
  return {
    level,
    code,
    message,
    locale,
    collection,
    slug,
    outlineUrl: `${OUTLINE_DOC_BASE}${slug}`,
  };
}

// ---------------------------------------------------------------------------
// Content extraction helpers
// ---------------------------------------------------------------------------

const HREF_PATTERN = /href="([^"]*)"/g;
const IMG_SRC_PATTERN = /<img\b[^>]*?\bsrc="([^"]*)"/g;

const DEV_REF_VIEWS = new Set(["api", "releases", "notes", "changelog"]);

// Pre-per-book reference pages, kept as redirect routes; links to them resolve.
const LEGACY_DEV_ROUTES = new Set(["dev/api", "dev/releases"]);

/** The dev reference route /{locale}/dev/{book}/{view}, if the key is one. */
export function parseDevRefRoute(
  routeKey: string,
): { book: string; view: string } | undefined {
  const match = routeKey.match(/^dev\/([^/]+)\/([^/]+)$/);
  return match ? { book: match[1], view: match[2] } : undefined;
}

function extractAll(pattern: RegExp, html: string): string[] {
  const out: string[] = [];
  for (const match of html.matchAll(pattern)) out.push(match[1]);
  return out;
}

/** All hrefs found in a page's html blocks, slide bodies and slide buttons. */
export function collectHrefs(page: PageDoc): string[] {
  const hrefs: string[] = [];
  for (const block of page.blocks) {
    if (block.type === "html" || block.type === "code") {
      hrefs.push(...extractAll(HREF_PATTERN, block.html));
    } else if (block.type === "slideset") {
      for (const slide of block.slides) {
        hrefs.push(...extractAll(HREF_PATTERN, slide.html));
        if (slide.link) hrefs.push(slide.link.href);
      }
    }
  }
  return hrefs;
}

const CODE_HTML_PATTERN = /<(pre|code)\b[\s\S]*?<\/\1>/g;
const TAG_PATTERN = /<[^>]*>/g;

/**
 * Outline export markup that leaked into rendered text: image size markers
 * as captions, literal \n soft breaks and ==highlight== markers.
 */
export function findOutlineArtifacts(page: PageDoc): string[] {
  const found = new Set<string>();
  const htmls: string[] = [];
  for (const block of page.blocks) {
    if (block.type === "image" && block.caption) {
      if (SIZE_TITLE_RE.test(block.caption)) {
        found.add("image size marker shown as caption");
      }
    } else if (block.type === "html") {
      htmls.push(block.html);
    } else if (block.type === "slideset") {
      htmls.push(...block.slides.map((s) => s.html));
    }
  }
  for (const html of htmls) {
    // Visible text only: code keeps its \n, attributes may hold "==".
    const text = html.replace(CODE_HTML_PATTERN, "").replace(TAG_PATTERN, "");
    if (text.includes("\\n")) found.add("literal \\n shown as text");
    if (/==[^=\s][^=]*==/.test(text)) found.add("==highlight== marker shown");
  }
  return [...found];
}

/** Visible text of a page's html, code and slide blocks, tags stripped. */
function collectText(page: PageDoc): string {
  const parts: string[] = [];
  for (const block of page.blocks) {
    if (block.type === "html" || block.type === "code") {
      parts.push(block.html);
    } else if (block.type === "slideset") {
      for (const slide of block.slides) {
        parts.push(slide.title ?? "", slide.html);
      }
    }
  }
  return parts.join("\n").replace(TAG_PATTERN, "");
}

/** All local asset srcs (images, pdfs, clips) referenced by a page. */
export function collectAssetSrcs(page: PageDoc): string[] {
  const srcs: string[] = [];
  for (const block of page.blocks) {
    if (block.type === "image" || block.type === "pdf") {
      srcs.push(block.src);
    } else if (block.type === "slideset") {
      for (const slide of block.slides) {
        srcs.push(...slide.images.map((i) => i.src));
        srcs.push(...extractAll(IMG_SRC_PATTERN, slide.html));
        if (slide.clip) srcs.push(slide.clip);
      }
    } else if (block.type === "html" || block.type === "code") {
      srcs.push(...extractAll(IMG_SRC_PATTERN, block.html));
    }
  }
  return srcs;
}

/**
 * Parse an internal route href "/{locale}/{collection...}/{slug}[#anchor]"
 * into locale + "collection/slug" key, or undefined for non-route hrefs
 * (external, anchors, /content/ asset paths, ...).
 */
export function parseRouteHref(
  href: string,
): { locale: Locale; routeKey: string } | undefined {
  const clean = href.split("#")[0].split("?")[0];
  const match = clean.match(/^\/([a-z]{2})\/(.+)$/);
  if (!match) return undefined;
  const locale = LOCALES.find((l) => l === match[1]);
  if (!locale) return undefined;
  return { locale, routeKey: match[2].replace(/\/+$/, "") };
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

async function walkJsonFiles(dir: string): Promise<string[]> {
  const files: string[] = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walkJsonFiles(fullPath)));
    else if (entry.name.endsWith(".json")) files.push(fullPath);
  }
  return files;
}

async function fileExists(filePath: string): Promise<boolean> {
  return fs.access(filePath).then(
    () => true,
    () => false,
  );
}

/** Validate everything under {publicDir}/content. */
export async function validateDocs(
  publicDir: string,
): Promise<ValidationIssue[]> {
  const issues: ValidationIssue[] = [];
  const contentDir = path.join(publicDir, "content");

  // Load manifests and build per-locale route sets ("collection/slug").
  const manifests = new Map<Locale, LocaleManifest>();
  const routeSets = new Map<Locale, Set<string>>();
  for (const locale of LOCALES) {
    const manifest = await readJsonIfExists<LocaleManifest>(
      path.join(contentDir, locale, "manifest.json"),
    );
    if (!manifest || !Array.isArray(manifest.pages)) continue;
    manifests.set(locale, manifest);
    routeSets.set(
      locale,
      new Set(manifest.pages.map((p) => `${p.collection}/${p.slug}`)),
    );
  }

  // Locales each book has pages in: a page should link its translation there.
  const bookLocales = new Map<string, Set<Locale>>();
  for (const [locale, manifest] of manifests) {
    for (const { collection } of manifest.pages) {
      const locales = bookLocales.get(collection) ?? new Set<Locale>();
      bookLocales.set(collection, locales.add(locale));
    }
  }

  for (const locale of LOCALES) {
    const manifest = manifests.get(locale);
    const pagesDir = path.join(contentDir, locale, "pages");
    const pageFiles = await walkJsonFiles(pagesDir);
    const manifestKeys = routeSets.get(locale) ?? new Set<string>();

    // --- manifest-side checks -------------------------------------------
    if (manifest) {
      // missing-page-file
      for (const entry of manifest.pages) {
        const filePath = path.join(publicDir, ...entry.path.split("/"));
        if (!(await fileExists(filePath))) {
          issues.push(
            issue(
              "error",
              "missing-page-file",
              `Manifest references ${entry.path} but the file is missing`,
              locale,
              entry.collection,
              entry.slug,
            ),
          );
        }
      }

      // duplicate-base-slug (same collection + locale)
      const byBase = new Map<string, string[]>();
      for (const entry of manifest.pages) {
        const key = `${entry.collection}::${baseSlug(entry.slug)}`;
        byBase.set(key, [...(byBase.get(key) ?? []), entry.slug]);
      }
      for (const [key, slugs] of byBase) {
        if (slugs.length > 1) {
          const [collection, base] = key.split("::");
          issues.push(
            issue(
              // Warning, not error: full slugs stay unique (shortid suffix),
              // so nothing breaks — this is an editorial-cleanup signal that
              // must not block deploys until the wiki itself is tidied.
              "warning",
              "duplicate-base-slug",
              `Base slug "${base}" maps to ${slugs.length} documents: ${slugs.join(", ")}`,
              locale,
              collection,
              slugs[0],
            ),
          );
        }
      }
    }

    // --- page-file checks -------------------------------------------------
    for (const file of pageFiles) {
      // locale/collection/slug derived from the file location.
      const rel = path.relative(pagesDir, file).split(path.sep);
      const fileSlug = rel[rel.length - 1].replace(/\.json$/, "");
      const fileCollection = rel.slice(0, -1).join("/");
      const routeKey = `${fileCollection}/${fileSlug}`;

      const raw = await readJsonIfExists<unknown>(file);
      const parsed = PageDocSchema.safeParse(raw);

      if (!parsed.success) {
        issues.push(
          issue(
            "error",
            "invalid-page",
            `Page JSON fails schema validation: ${parsed.error.issues
              .slice(0, 3)
              .map((i) => `${i.path.join(".")}: ${i.message}`)
              .join("; ")}`,
            locale,
            fileCollection,
            fileSlug,
          ),
        );
        continue;
      }
      const page = parsed.data;

      // orphaned-page
      if (!manifestKeys.has(routeKey)) {
        issues.push(
          issue(
            "error",
            "orphaned-page",
            `Page file exists but is not in the ${locale} manifest`,
            locale,
            fileCollection,
            fileSlug,
          ),
        );
      }

      // broken-internal-link
      for (const href of collectHrefs(page)) {
        if (href.startsWith("/doc/") || href.startsWith(OUTLINE_DOC_BASE)) {
          issues.push(
            issue(
              "warning",
              "unresolved-outline-link",
              `Link "${href}" points to an Outline document with no page here (not synced, or a section organizer)`,
              locale,
              page.collection,
              page.slug,
            ),
          );
          continue;
        }
        const route = parseRouteHref(href);
        if (!route) continue;
        if (LEGACY_DEV_ROUTES.has(route.routeKey)) continue;
        const devRef = parseDevRefRoute(route.routeKey);
        if (devRef) {
          // Dev books are en-only, and the route falls back to en like the reader.
          const hasBook = [route.locale, DEFAULT_LOCALE].some((l) =>
            manifests.get(l)?.collections?.some((c) => c.slug === devRef.book),
          );
          if (!DEV_REF_VIEWS.has(devRef.view) || !hasBook) {
            issues.push(
              issue(
                "error",
                "broken-internal-link",
                `Link "${href}" is not a dev reference route`,
                locale,
                page.collection,
                page.slug,
              ),
            );
          }
          continue;
        }
        if (route.locale !== locale) {
          issues.push(
            issue(
              "warning",
              "cross-locale-link",
              `Link "${href}" leads to the ${route.locale} version; link the ${locale} page instead`,
              locale,
              page.collection,
              page.slug,
            ),
          );
        }
        if (!routeSets.get(route.locale)?.has(route.routeKey)) {
          issues.push(
            issue(
              "error",
              "broken-internal-link",
              `Link "${href}" does not resolve in the ${route.locale} manifest`,
              locale,
              page.collection,
              page.slug,
            ),
          );
        }
      }

      // missing-image (covers image blocks, slideset images, inline <img>, pdfs, clips)
      for (const src of collectAssetSrcs(page)) {
        if (!/^\/(content|videos)\//.test(src)) continue; // external / data URIs
        if (!(await fileExists(path.join(publicDir, ...src.split("/"))))) {
          issues.push(
            issue(
              "error",
              "missing-image",
              `Referenced asset ${src} is missing on disk`,
              locale,
              page.collection,
              page.slug,
            ),
          );
        }
      }

      // slideset warnings
      for (const block of page.blocks) {
        if (block.type !== "slideset") continue;
        if (block.source === "legacy") {
          issues.push(
            issue(
              "warning",
              "legacy-slideset-format",
              `Slideset${block.title ? ` "${block.title}"` : ""} still uses a legacy authoring format — convert to META: slides`,
              locale,
              page.collection,
              page.slug,
            ),
          );
        }
        const missing = block.slides.filter(
          (s) => s.layout !== "text" && s.images.length === 0,
        ).length;
        if (missing > 0) {
          issues.push(
            issue(
              "warning",
              "slideset-step-missing-image",
              `${missing} slide(s) have an image layout but no image`,
              locale,
              page.collection,
              page.slug,
            ),
          );
        }
      }

      // mistyped-marker: the parser removes every META: line it understands.
      const mistyped = page.blocks
        .flatMap((b) => (b.type === "slideset" ? b.slides : []))
        .filter((s) =>
          /\bmeta\s*:/i.test(s.html.replace(TAG_PATTERN, "")),
        ).length;
      if (mistyped > 0) {
        issues.push(
          issue(
            "warning",
            "mistyped-marker",
            `${mistyped} slide(s) show a META: line as text; check how it is written`,
            locale,
            page.collection,
            page.slug,
          ),
        );
      }

      for (const artifact of findOutlineArtifacts(page)) {
        issues.push(
          issue(
            "warning",
            "outline-artifact",
            `Outline export leftover: ${artifact}`,
            locale,
            page.collection,
            page.slug,
          ),
        );
      }

      // empty-doc
      if (page.blocks.length === 0) {
        issues.push(
          issue(
            "warning",
            "empty-doc",
            "Page has no content blocks",
            locale,
            page.collection,
            page.slug,
          ),
        );
      }

      // missing-translation: the link must reach a page in that locale.
      // The sync drops links to hidden or unsynced docs, so those count too.
      const untranslated = [...(bookLocales.get(page.collection) ?? [])].filter(
        (other) => {
          if (other === locale) return false;
          const target = parseRouteHref(page.translations?.[other] ?? "");
          return !(
            target?.locale === other &&
            routeSets.get(other)?.has(target.routeKey)
          );
        },
      );
      if (untranslated.length > 0) {
        const pages = untranslated.length > 1 ? "pages" : "page";
        issues.push(
          issue(
            "warning",
            "missing-translation",
            `No working translation link to the ${untranslated.join(" and ")} ${pages} — add the link to the Translations list, and check that the target is published and not hidden`,
            locale,
            page.collection,
            page.slug,
          ),
        );
      }

      // marker-variant
      for (const { found, official } of findMarkerVariants(collectText(page))) {
        issues.push(
          issue(
            "warning",
            "marker-variant",
            `"${found}" looks like the marker "${official}" — if it is meant as one, write it exactly like that (English in every locale)`,
            locale,
            page.collection,
            page.slug,
          ),
        );
      }
    }
  }

  // --- cross-locale: missing-locale-root ---------------------------------
  for (const collection of ALL_COLLECTIONS) {
    if (collection.noLocale) continue; // en-only by design
    const present = bookLocales.get(collection.slug);
    if (!present) continue; // not synced at all — nothing to report
    for (const locale of LOCALES) {
      if (!present.has(locale)) {
        issues.push(
          issue(
            "info",
            "missing-locale-root",
            `Collection "${collection.label}" has no ${locale} locale root document`,
            locale,
            collection.slug,
            "",
          ),
        );
      }
    }
  }

  return issues;
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

/**
 * Longest report written for the sync PR body. GitHub caps a PR body at
 * 65,536 characters, and the workflow passes the body to the PR action as
 * an environment variable, which Linux caps at 128 KiB.
 */
export const REPORT_MAX_CHARS = 60_000;

const LEVEL_RANK: Record<IssueLevel, number> = {
  error: 0,
  warning: 1,
  info: 2,
};

function issueLine(i: ValidationIssue, withCollection = false): string {
  const link = i.slug ? ` ([open in Outline](${i.outlineUrl}))` : "";
  const where = `${withCollection ? `${i.collection || "(no collection)"} ` : ""}${i.locale}${i.slug ? `/${i.slug}` : ""}`;
  return `- **${i.level}** \`${i.code}\` [${where}] — ${i.message}${link}`;
}

/**
 * Markdown report for the sync PR body. Skipped collections from the last
 * sync come right after the summary. When the full report is longer than
 * `maxChars`, it is cut: the summary and skipped collections stay whole,
 * all errors come next, then the other issues per collection until the
 * budget runs out. The run log still lists every issue.
 */
export function renderReport(
  issues: ValidationIssue[],
  syncWarnings?: SyncWarnings,
  maxChars = REPORT_MAX_CHARS,
): string {
  const lines: string[] = ["# Docs validation report", ""];
  lines.push(`Generated: ${new Date().toISOString()}`, "");

  if (issues.length === 0) {
    lines.push("No issues found.", "", ...renderSyncWarnings(syncWarnings));
    return lines.join("\n");
  }

  // Summary table by level/code
  const counts = new Map<
    string,
    { level: IssueLevel; code: string; count: number }
  >();
  for (const i of issues) {
    const key = `${i.level}:${i.code}`;
    const entry = counts.get(key) ?? { level: i.level, code: i.code, count: 0 };
    entry.count++;
    counts.set(key, entry);
  }
  const summary = [...counts.values()].sort(
    (a, b) =>
      LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || a.code.localeCompare(b.code),
  );

  lines.push(
    "## Summary",
    "",
    "| Level | Code | Count |",
    "| --- | --- | --- |",
  );
  for (const row of summary) {
    lines.push(`| ${row.level} | \`${row.code}\` | ${row.count} |`);
  }
  lines.push("", ...renderSyncWarnings(syncWarnings));

  // Per-collection sections with Outline deep links
  const byLevel = (a: ValidationIssue, b: ValidationIssue) =>
    LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || a.code.localeCompare(b.code);
  const byCollection = (only: (i: ValidationIssue) => boolean) => {
    const groups = new Map<string, ValidationIssue[]>();
    for (const i of issues.filter(only)) {
      const key = i.collection || "(no collection)";
      groups.set(key, [...(groups.get(key) ?? []), i]);
    }
    return [...groups.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([collection, group]) => ({
        title: `## ${collection}`,
        items: [...group].sort(byLevel),
      }));
  };

  const full = [...lines];
  for (const section of byCollection(() => true)) {
    full.push(section.title, "", ...section.items.map((i) => issueLine(i)), "");
  }
  const fullReport = full.join("\n");
  if (fullReport.length <= maxChars) return fullReport;

  // Too long: errors first, then the rest per collection, while they fit.
  const errors = issues.filter((i) => i.level === "error");
  const sections = [
    ...(errors.length > 0
      ? [
          {
            title: "## Errors",
            items: [...errors].sort(byLevel),
            withCollection: true,
          },
        ]
      : []),
    ...byCollection((i) => i.level !== "error").map((s) => ({
      ...s,
      withCollection: false,
    })),
  ];
  const noteFor = (listed: number) =>
    `_Report cut to fit the PR body: ${listed} of ${issues.length} issues listed. The run log (Actions → Scheduled Outline Sync → "Sync content from Outline") lists all of them._`;
  // Room for the note, whatever the counts turn out to be.
  const budget = maxChars - noteFor(issues.length).length - 2;
  let length = lines.join("\n").length;
  const fits = (text: string) => length + 1 + text.length <= budget;
  const add = (text: string) => {
    lines.push(text);
    length += 1 + text.length;
  };

  let listed = 0;
  outer: for (const section of sections) {
    const first = section.items[0];
    const heading = [
      section.title,
      "",
      issueLine(first, section.withCollection),
    ];
    if (!fits(heading.join("\n"))) break;
    for (const text of heading.slice(0, 2)) add(text);
    for (const issue of section.items) {
      const text = issueLine(issue, section.withCollection);
      if (!fits(text)) break outer;
      add(text);
      listed++;
    }
    add("");
  }
  if (lines[lines.length - 1] !== "") add("");
  lines.push(noteFor(listed), "");
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function parseReportFlag(argv: string[]): string | undefined {
  const eq = argv.find((a) => a.startsWith("--report="));
  if (eq) return eq.split("=")[1];
  const idx = argv.indexOf("--report");
  if (idx !== -1 && argv[idx + 1]) return argv[idx + 1];
  return undefined;
}

async function main() {
  const reportFile = parseReportFlag(process.argv.slice(2));
  const publicDir = path.join(process.cwd(), "public");

  console.log("🔍 Validating documentation...\n");
  const issues = await validateDocs(publicDir);

  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");
  const infos = issues.filter((i) => i.level === "info");

  for (const i of issues) {
    const tag = i.level === "error" ? "✖" : i.level === "warning" ? "⚠" : "ℹ";
    console.log(
      `  ${tag} [${i.level}] ${i.code} ${i.locale}/${i.collection}${i.slug ? `/${i.slug}` : ""}: ${i.message}`,
    );
  }

  console.log(
    `\n${errors.length} errors, ${warnings.length} warnings, ${infos.length} info`,
  );

  if (reportFile) {
    await fs.mkdir(path.dirname(path.resolve(reportFile)), { recursive: true });
    const syncWarnings = await readSyncWarnings();
    await fs.writeFile(
      path.resolve(reportFile),
      renderReport(issues, syncWarnings),
      "utf-8",
    );
    console.log(`Report written to ${reportFile}`);
  }

  if (errors.length > 0) {
    console.log("\nValidation failed with errors\n");
    process.exit(1);
  }
  console.log(
    warnings.length > 0
      ? "\nValidation passed with warnings\n"
      : "\nAll validations passed!\n",
  );
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  main().catch((err) => {
    console.error("\nValidation failed:", err.message || err);
    process.exit(1);
  });
}
