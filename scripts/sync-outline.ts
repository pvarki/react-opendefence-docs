#!/usr/bin/env tsx

// Outline Wiki Sync
//
// Downloads documents from Outline, processes them through the
// normalizer/block-emitter pipeline and writes the app-facing content JSON
// (pages, sidebars, manifests, translations) under public/content/.
//
// Usage:
//   pnpm sync:outline                         # Sync changed documents only
//   pnpm sync:outline --force                 # Re-download all documents
//   pnpm sync:outline --collection guides     # Sync collections starting with "guides/"
//   pnpm sync:outline --collection=deploy-app # Sync specific collection
//   pnpm sync:outline --collection tak        # Sync collections containing "tak"

import "dotenv/config";
import path from "node:path";
import { pathToFileURL } from "node:url";
import fs from "node:fs/promises";
import ora from "ora";
import cliProgress from "cli-progress";
import chalk from "chalk";

import {
  createOutlineClient,
  isAccessError,
  isAuthError,
  isPermanentError,
} from "./lib/outline-api";
import { clearSyncWarnings, writeSyncWarnings } from "./lib/sync-warnings";
import { localizeBookPages } from "./lib/cross-locale-links";
import type { CollectionSyncStats } from "./lib/script-types";
import {
  processDocumentImages,
  updateImageReferences,
} from "./lib/image-processor";
import {
  MAX_FILE_BYTES,
  processDocumentFiles,
  updateFileReferences,
} from "./lib/file-attachments";
import {
  normalizeOutlineMarkdown,
  extractTranslationLinks,
  linkedDocKeys,
} from "./lib/outline-normalizer";
import {
  findMarkerVariants,
  hasContentBesidesHideMarker,
  hasHideMarker,
} from "./lib/authoring-markers";
import { emitBlocks } from "./lib/block-emitter";
import {
  parseOrganizerMarkers,
  type OrganizerMarkers,
} from "./lib/organizer-markers";
import { createTimer, formatDuration } from "./lib/utils";
import {
  buildBook,
  docLinkKeys,
  indexDocRoutes,
  indexOrganizerRoutes,
  organizersWithPagesIn,
  pruneHiddenPages,
  slugFromUrl,
  type BookPageRef,
  type OutlineNavNode,
} from "./lib/sidebar-generator";
import {
  runWithConcurrency,
  parseSyncArgs,
  splitCollectionsByFilter,
  repoBooksLine,
  shouldSyncDoc,
  buildBookManifestPages,
  buildLocaleManifest,
  buildTranslationsFile,
  buildSlugRouteMap,
  addCarriedOverRoutes,
  staleSlugs,
  writeJson,
  writeJsonKeepingTimestamp,
  readJsonIfExists,
  listJsonSlugs,
  groupErrorMessages,
  syncShouldFail,
  type SyncArgs,
  type BookEntryInput,
  type DocSyncStatus,
} from "./lib/sync-helpers";
import {
  ALL_COLLECTIONS,
  validateCollectionConfig,
  type CollectionConfig,
} from "../config/collections";
import {
  LOCALES,
  DEFAULT_LOCALE,
  SCHEMA_VERSION,
  PageDocSchema,
  LocaleManifestSchema,
  SidebarConfigSchema,
  type Locale,
  type LocaleManifest,
  type ManifestPage,
  type PageDoc,
  type ClientInfo,
  type Platform,
  type TranslationsFile,
} from "../shared/content-schema";
import { docKeys, outlineUrlId } from "../shared/outline-url-id";

type OutlineClient = ReturnType<typeof createOutlineClient>;
type DocumentInfo = Awaited<ReturnType<OutlineClient["getDocumentInfo"]>>;
type LocaleStructure = Awaited<
  ReturnType<OutlineClient["getCollectionStructure"]>
>;

/** Concurrency for lightweight API calls (document info) */
const INFO_CONCURRENCY = 8;

/** Concurrency for heavy API calls (document export/download) */
const DOWNLOAD_CONCURRENCY = 4;

/**
 * Maximum number of full retry passes for documents that failed with a
 * transient error (network, 5xx). Each pass attempts them again. The
 * fetcher already retries 429 and 5xx per request, and permanent 4xx
 * errors are not retried at all, so two passes are enough.
 */
const MAX_DOC_RETRY_PASSES = 2;

/** Breather between retry passes to let Outline rate limits reset. */
const RETRY_BREATHER_MS = 5_000;

const CONTENT_ROOT = path.join(process.cwd(), "public", "content");

// Output paths

function pageFilePath(locale: Locale, collectionSlug: string, slug: string) {
  return path.join(
    CONTENT_ROOT,
    locale,
    "pages",
    ...collectionSlug.split("/"),
    `${slug}.json`,
  );
}

function sidebarFilePath(locale: Locale, collectionSlug: string) {
  return path.join(
    CONTENT_ROOT,
    locale,
    "sidebars",
    `${collectionSlug.replace(/\//g, "-")}.json`,
  );
}

function manifestFilePath(locale: Locale) {
  return path.join(CONTENT_ROOT, locale, "manifest.json");
}

function translationsFilePath(locale: Locale) {
  return path.join(CONTENT_ROOT, locale, "translations.json");
}

// Document info cache

const documentInfoCache = new Map<string, DocumentInfo>();

/** Why documents.info failed, by doc id (to tell key errors from others). */
const documentInfoErrors = new Map<string, unknown>();

/** Organizer body markers, fetched once per doc per run. */
const organizerMarkersCache = new Map<string, OrganizerMarkers>();

// Get document info with caching to avoid duplicate API calls.
export async function getCachedDocumentInfo(
  client: OutlineClient,
  docId: string,
): Promise<DocumentInfo> {
  const cached = documentInfoCache.get(docId);
  if (cached) return cached;
  try {
    const info = await client.getDocumentInfo(docId);
    documentInfoCache.set(docId, info);
    return info;
  } catch (error) {
    documentInfoErrors.set(docId, error);
    throw error;
  }
}

// CI-aware logging helpers

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Returns a [HH:MM:SS] timestamp prefix for CI log lines.
function ciTimestamp(): string {
  return new Date().toISOString().slice(11, 19);
}

// Thin wrapper around `ora` that degrades to plain console.log in CI mode.
// Exposes the same succeed/fail surface so call-sites need no changes.
function createSpinner(
  text: string,
  ci: boolean,
): {
  succeed: (msg: string) => void;
  fail: (msg: string) => void;
  set text(v: string);
} {
  if (ci) {
    console.log(`[${ciTimestamp()}] … ${text}`);
    return {
      succeed(msg: string) {
        console.log(`[${ciTimestamp()}] ✔ ${msg}`);
      },
      fail(msg: string) {
        console.log(`[${ciTimestamp()}] ✖ ${msg}`);
      },
      set text(v: string) {
        console.log(`[${ciTimestamp()}] … ${v}`);
      },
    };
  }
  // Interactive mode – delegate to real ora
  const spinner = ora({ text, color: "blue" }).start();
  return {
    succeed(msg: string) {
      spinner.succeed(msg);
    },
    fail(msg: string) {
      spinner.fail(msg);
    },
    set text(v: string) {
      spinner.text = v;
    },
  };
}

// Stats

interface SyncStats {
  startTime: number;
  endTime?: number;
  successfulSyncs: number;
  failedSyncs: number;
  /** How many of `failedSyncs` were key or rights errors (401/403). */
  authFailedSyncs: number;
  skippedSyncs: number;
  totalImages: number;
  deletedPages: number;
  collections: CollectionSyncStats[];
  /** "Label (slug): error" of collections skipped as unreadable. */
  unreachableCollections: string[];
}

// Document processing

interface ProcessResult {
  images: number;
  /** Text of each link that pointed to a hidden page (now plain text). */
  hiddenLinks: string[];
  /** File attachments over the size limit, left out. */
  tooLargeFiles: { entryName: string; bytes: number }[];
  translationLinks: Partial<Record<Locale, string>>;
  title: string;
  /** The page's own under-development marker. */
  underDevelopment: boolean;
}

// Download, normalize, emit blocks and write one page JSON.
export async function processDocument(
  client: OutlineClient,
  ref: BookPageRef,
  collection: CollectionConfig,
  locale: Locale,
  slugRouteIndex: Map<string, string>,
  hiddenDocKeys: ReadonlySet<string>,
): Promise<ProcessResult> {
  const info = await getCachedDocumentInfo(client, ref.docId);

  const { markdown: rawMarkdown, images } =
    await client.downloadDocumentWithImages(ref.docId);

  // Convert + store attachments, then rewrite refs to /content/images/... paths.
  const processedImages = await processDocumentImages(images, locale);
  let markdown = rawMarkdown;
  if (processedImages.size > 0) {
    markdown = updateImageReferences(markdown, processedImages, locale);
  }
  // PDFs are stored under /content/files/, clips under /content/clips/.
  const files = await processDocumentFiles(images, markdown);
  if (files.files.size > 0) {
    markdown = updateFileReferences(markdown, files.files);
  }

  // Text-level Outline fixups; cross-doc links resolve via the structure index.
  const hiddenLinks: string[] = [];
  markdown = normalizeOutlineMarkdown(markdown, {
    locale,
    collectionSlug: collection.slug,
    slugToRoute: (outlineSlug) => slugRouteIndex.get(outlineSlug),
    hiddenDocKeys,
    onHiddenLink: (linkText) => hiddenLinks.push(linkText),
  });

  // Bare outline slugs from the "* Translations:" block.
  const translationLinks = extractTranslationLinks(markdown);

  const imageDims = new Map<string, { width?: number; height?: number }>();
  for (const img of processedImages.values()) {
    imageDims.set(img.src, { width: img.width, height: img.height });
  }

  const emitted = await emitBlocks(markdown, {
    locale,
    collectionSlug: collection.slug,
    imageDims,
    storyAlt: collection.section === "capabilities",
  });

  // PageDoc.translations carries resolved route paths in other locales.
  const translations: Record<string, string> = {};
  for (const [targetLocale, bareSlug] of Object.entries(translationLinks)) {
    if (!bareSlug) continue;
    const route = docKeys(bareSlug)
      .map((key) => slugRouteIndex.get(key))
      .find((r) => r !== undefined);
    if (route) translations[targetLocale] = route;
  }

  const page = PageDocSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    id: ref.docId,
    slug: ref.slug,
    collection: collection.slug,
    locale,
    title: ref.title,
    breadcrumb: ref.breadcrumb,
    createdAt: info.createdAt,
    updatedAt: info.updatedAt,
    headings: emitted.headings,
    ...(Object.keys(translations).length > 0 ? { translations } : {}),
    ...(emitted.underDevelopment ? { underDevelopment: true } : {}),
    blocks: emitted.blocks,
  });

  await writeJson(pageFilePath(locale, collection.slug, ref.slug), page);

  return {
    images: processedImages.size,
    hiddenLinks,
    tooLargeFiles: files.tooLarge,
    translationLinks,
    title: ref.title,
    underDevelopment: emitted.underDevelopment,
  };
}

// Collection sync

interface BookSyncResult {
  entries: ManifestPage[];
  processedSlugs: Set<string>;
  /** page slug -> declared locale -> bare target slug. */
  translationLinks: Map<string, Partial<Record<Locale, string>>>;
  /** Clients this book is authored for (under-dev flag from organizer body). */
  clients: ClientInfo[];
  /** The locale root doc carries the under-development marker. */
  underDevelopment: boolean;
}

/** Pages carrying the hide marker, found before any collection syncs. */
interface HiddenPages {
  /** Outline slugs, ids and urlIds of every hidden page. */
  keys: Set<string>;
  /**
   * Slugs, ids and urlIds of pages hidden since the previous sync, or shown that
   * were not on the site before: pages linking to them are re-rendered.
   */
  relinkKeys: Set<string>;
}

// Sync a single collection across all locales using a pre-fetched structure
// (hidden pages already pruned).
export async function syncCollection(
  client: OutlineClient,
  collection: CollectionConfig,
  structure: LocaleStructure,
  args: SyncArgs,
  previousManifests: Map<Locale, LocaleManifest | undefined>,
  slugRouteIndex: Map<string, string>,
  hidden: HiddenPages,
): Promise<{ stats: CollectionSyncStats; books: Map<Locale, BookSyncResult> }> {
  const timer = createTimer();
  const stats: CollectionSyncStats = {
    label: collection.label,
    slug: collection.slug,
    duration: 0,
    documentsProcessed: 0,
    documentsSkipped: 0,
    imagesSaved: 0,
    errors: [],
    authErrors: 0,
    warnings: [],
  };
  const books = new Map<Locale, BookSyncResult>();

  console.log(
    `\n${chalk.bold.cyan(collection.label)} ${chalk.gray(`(${collection.slug})`)}`,
  );

  for (const locale of LOCALES) {
    const localeRoot = structure[locale];
    if (!localeRoot) {
      console.log(
        `  ${chalk.yellow("⚠")} ${chalk.gray(`No documents for locale: ${locale}`)}`,
      );
      // Registering an empty book makes the manifest builder drop any
      // previously synced pages for this collection x locale (the docs
      // vanished remotely) and triggers stale-file cleanup.
      books.set(locale, {
        entries: [],
        processedSlugs: new Set(),
        translationLinks: new Map(),
        clients: [],
        underDevelopment: false,
      });
      continue;
    }

    // Organizer doc bodies carry editor markers (META: toporg,
    // META: platform: <key>, under-development) that shape the book — fetch
    // them BEFORE building so structure decisions can use them. Candidates:
    // organizers in the top three levels (root / wrapper / client children).
    const navChildren = (localeRoot.children ?? []) as OutlineNavNode[];
    const organizerIds: string[] = [];
    // Titles of real organizers (with children), for marker warnings; leaves
    // are covered by validate-docs.
    const organizerTitles = new Map<string, string>();
    // Collect up to 4 levels deep: locale root / platforms-container /
    // platform organizer / chapter organizer.
    // Depth-1 leaf nodes (direct children of locale root) are always included
    // so we can detect empty platforms-container organizers (they have no
    // children in untranslated locales but still carry META: platforms-container).
    const collectOrganizers = (nodes: OutlineNavNode[], depth: number) => {
      for (const node of nodes) {
        if (node.children.length === 0 && depth > 1) continue;
        organizerIds.push(node.id);
        if (node.children.length > 0) organizerTitles.set(node.id, node.title);
        if (node.children.length > 0 && depth < 4)
          collectOrganizers(node.children, depth + 1);
      }
    };
    collectOrganizers(navChildren, 1);
    // The locale root doc's own body can mark the whole book (a noLocale
    // collection's root is synthetic, there is no doc to read).
    if (!collection.noLocale) {
      organizerIds.push(localeRoot.id);
      organizerTitles.set(localeRoot.id, localeRoot.title);
    }

    const markerSpinner = createSpinner(
      `Reading organizer markers for ${locale} (${organizerIds.length} organizers)`,
      args.ci,
    );
    const markerWarnings: string[] = [];
    await runWithConcurrency(
      organizerIds.map((docId) => async () => {
        if (organizerMarkersCache.has(docId)) return;
        try {
          const body = await client.getDocumentAsMarkdown(docId);
          organizerMarkersCache.set(docId, parseOrganizerMarkers(body));
          const title = organizerTitles.get(docId);
          if (title === undefined) return;
          for (const { found, official } of findMarkerVariants(body)) {
            markerWarnings.push(
              `"${title}": "${found}" looks like the marker "${official}", if it is meant as one write it exactly like that`,
            );
          }
          if (hasHideMarker(body)) {
            markerWarnings.push(
              `"${title}": the hide marker does nothing on an organizer, its pages stay visible`,
            );
          }
        } catch (error) {
          // Best-effort: an unreadable organizer just has no markers, but
          // say so: its markers (hide, under development) are lost too.
          // Depth-1 leaves are candidates only; their failure shows when
          // the page itself is downloaded.
          const title = organizerTitles.get(docId);
          if (title !== undefined) {
            markerWarnings.push(
              `"${title}": could not read the organizer, its markers are ignored: ${errorMessage(error)}`,
            );
          }
          organizerMarkersCache.set(docId, {
            toporg: false,
            platformsContainer: false,
            isProduct: false,
            underDevelopment: false,
          });
        }
      }),
      INFO_CONCURRENCY,
    );
    markerSpinner.succeed(`Organizer markers read for ${locale}`);
    for (const warning of markerWarnings) {
      console.log(`  ${chalk.yellow("⚠")} ${chalk.gray(warning)}`);
    }

    const toporgIds = new Set<string>();
    const platformByDocId = new Map<string, Platform>();
    const platformsContainerIds = new Set<string>();
    const osByDocId = new Map<string, Platform>();
    const isProductDocIds = new Set<string>();
    const underDevelopmentIds = new Set<string>();
    for (const docId of organizerIds) {
      const markers = organizerMarkersCache.get(docId);
      if (markers?.underDevelopment) underDevelopmentIds.add(docId);
      if (markers?.toporg) toporgIds.add(docId);
      if (markers?.platform) platformByDocId.set(docId, markers.platform);
      if (markers?.platformsContainer) platformsContainerIds.add(docId);
      if (markers?.os) osByDocId.set(docId, markers.os);
      if (markers?.isProduct) isProductDocIds.add(docId);
    }

    // Build the book (sidebar + flattened reading order). The locale root
    // itself is a wrapper folder, not a page.
    const sidebarSpinner = createSpinner(
      `Generating sidebar for ${locale}`,
      args.ci,
    );
    const book = buildBook(navChildren, collection, locale, {
      toporgIds,
      platformByDocId,
      platformsContainerIds,
      osByDocId,
      isProductDocIds,
      underDevelopmentIds,
      bookUnderDevelopment: underDevelopmentIds.has(localeRoot.id),
    });
    await writeJson(
      sidebarFilePath(locale, collection.slug),
      SidebarConfigSchema.parse(book.sidebar),
    );
    sidebarSpinner.succeed(`Sidebar generated for ${locale}`);

    // Selector entries: one per client organizer; body markers add optional fields.
    const clients: ClientInfo[] = book.clients.map((c) => ({
      id: c.id,
      label: c.label,
      platform: c.platform,
      ...(c.os ? { os: c.os } : {}),
      ...(c.isProduct ? { isProduct: true } : {}),
      ...(organizerMarkersCache.get(c.docId)?.underDevelopment
        ? { underDevelopment: true }
        : {}),
    }));

    // Previous manifest entries by document id (slug renames still match).
    const prevById = new Map<string, ManifestPage>();
    for (const page of previousManifests.get(locale)?.pages ?? []) {
      prevById.set(page.id, page);
    }

    // Incremental check: remote updatedAt vs the committed manifest entry.
    const docStatus = new Map<string, DocSyncStatus>();
    const docsToProcess: BookPageRef[] = [];
    // Skipped pages keep the marker their page JSON already carries.
    const ownDrafts = new Set<string>();
    for (const ref of book.readingOrder) {
      const info = documentInfoCache.get(ref.docId);
      if (!info) {
        // documents.info failed for this doc — count it as failed so the
        // previous manifest entry (if any) is preserved and retried next run.
        docStatus.set(ref.docId, "failed");
        stats.errors.push(`${ref.title}: documents.info failed`);
        if (isAuthError(documentInfoErrors.get(ref.docId))) stats.authErrors++;
        continue;
      }
      const previous = prevById.get(ref.docId);
      const pageJson = await readJsonIfExists<PageDoc>(
        pageFilePath(locale, collection.slug, ref.slug),
      );
      if (pageJson?.underDevelopment) ownDrafts.add(ref.docId);
      const localUpdatedAt =
        previous && pageJson ? previous.updatedAt : undefined;
      // A link to a page that was hidden or shown since the previous sync
      // must be rewritten, so the page holding it is re-rendered.
      if (
        shouldSyncDoc(info.updatedAt, localUpdatedAt, args.force) ||
        [...linkedDocKeys(info.text)]
          .flatMap(docKeys)
          .some((key) => hidden.relinkKeys.has(key))
      ) {
        docsToProcess.push(ref);
      } else {
        docStatus.set(ref.docId, "skipped");
        stats.documentsSkipped++;
      }
    }

    const processResults = new Map<string, ProcessResult>();

    if (docsToProcess.length === 0) {
      console.log(
        `  ${chalk.blue("ℹ")} ${chalk.gray(`All ${book.readingOrder.length} documents up-to-date for ${locale}`)}`,
      );
    } else {
      // Process documents with progress bar (interactive) or per-doc log lines (CI)
      console.log(
        `  ${chalk.blue("▸")} Processing ${chalk.bold(locale.toUpperCase())} ${chalk.gray(`(${docsToProcess.length}/${book.readingOrder.length} need update)`)}`,
      );

      // Interactive progress bar (suppressed in CI – TTY animations don't render)
      const progressBar = args.ci
        ? null
        : new cliProgress.SingleBar(
            {
              format: `    ${chalk.cyan("{bar}")} ${chalk.gray("|")} {percentage}% ${chalk.gray("|")} {value}/{total} ${chalk.gray("|")} ETA: {eta_formatted} ${chalk.gray("|")} {doc}`,
              barCompleteChar: "█",
              barIncompleteChar: "░",
              hideCursor: true,
              clearOnComplete: false,
              stopOnComplete: true,
              etaBuffer: 5,
            },
            cliProgress.Presets.shades_classic,
          );

      if (progressBar) {
        progressBar.start(docsToProcess.length, 0, {
          doc: "Starting...",
          eta_formatted: "calculating...",
        });
      }

      let processed = 0;
      const startMs = Date.now();

      // Track documents still needing processing; retry failed ones
      let pendingDocs = [...docsToProcess];
      let passFailedDocs: BookPageRef[] = [];

      for (let pass = 0; pass <= MAX_DOC_RETRY_PASSES; pass++) {
        if (pendingDocs.length === 0) break;

        if (pass > 0) {
          console.log(
            `\n  ${chalk.yellow("↻")} Retrying ${chalk.bold(String(pendingDocs.length))} failed documents (pass ${pass}/${MAX_DOC_RETRY_PASSES})...`,
          );
          // Small breather before retry pass to let rate limits reset
          await new Promise((r) => setTimeout(r, RETRY_BREATHER_MS));
        }

        passFailedDocs = [];

        // Process documents with concurrency pool
        const processTasks = pendingDocs.map((ref) => async () => {
          let result: ProcessResult;
          try {
            result = await processDocument(
              client,
              ref,
              collection,
              locale,
              slugRouteIndex,
              hidden.keys,
            );
          } catch (error) {
            // Say why at once (CI log); retry passes only print a summary.
            if (pass === 0 && !progressBar) {
              console.log(
                `[${ciTimestamp()}] ${chalk.red("✗")} ${ref.title}: ${errorMessage(error)}`,
              );
            }
            throw error;
          }

          processed++;
          const elapsed = (Date.now() - startMs) / 1000;
          const rate = processed / elapsed;
          const remaining = docsToProcess.length - processed;
          const etaSec = rate > 0 ? remaining / rate : 0;
          const etaStr =
            etaSec < 60
              ? `${Math.ceil(etaSec)}s`
              : `${Math.floor(etaSec / 60)}m ${Math.ceil(etaSec % 60)}s`;

          stats.documentsProcessed++;
          stats.imagesSaved += result.images;
          if (progressBar) {
            progressBar.update(processed, {
              doc:
                result.title.substring(0, 40) +
                (result.title.length > 40 ? "..." : ""),
              eta_formatted: etaStr,
            });
          } else {
            const imgMark = result.images > 0 ? ` +${result.images} img` : "";
            console.log(
              `[${ciTimestamp()}] [${processed}/${docsToProcess.length}] ${result.title}${imgMark} (ETA: ${etaStr})`,
            );
          }

          return { result, ref };
        });

        const results = await runWithConcurrency(
          processTasks,
          DOWNLOAD_CONCURRENCY,
        );

        // Collect failed docs. A permanent error (4xx) fails the doc now;
        // only transient ones (network, 5xx) go to the next retry pass.
        const passMessages: string[] = [];
        for (let i = 0; i < results.length; i++) {
          const settled = results[i];
          if (settled.status === "fulfilled") {
            const { result, ref } = settled.value;
            processResults.set(ref.docId, result);
            docStatus.set(ref.docId, "processed");
          } else {
            const message = errorMessage(settled.reason);
            passMessages.push(message);
            if (isPermanentError(settled.reason)) {
              docStatus.set(pendingDocs[i].docId, "failed");
              stats.errors.push(`${pendingDocs[i].title}: ${message}`);
              if (isAuthError(settled.reason)) stats.authErrors++;
              continue;
            }
            passFailedDocs.push(pendingDocs[i]);
            // Only add to stats.errors on the final pass
            if (pass === MAX_DOC_RETRY_PASSES) {
              stats.errors.push(`${pendingDocs[i].title}: ${message}`);
            }
          }
        }
        if (passMessages.length > 0) {
          progressBar?.stop();
          console.log(
            `  ${chalk.red("✗")} ${passMessages.length} ${passMessages.length === 1 ? "document" : "documents"} failed in ${locale.toUpperCase()}${pass > 0 ? ` (retry pass ${pass})` : ""}:`,
          );
          for (const line of groupErrorMessages(passMessages)) {
            console.log(`    ${chalk.gray(line)}`);
          }
        }

        pendingDocs = passFailedDocs;
      }

      // Any docs still failing after all passes → record in errors
      for (const ref of passFailedDocs) {
        docStatus.set(ref.docId, "failed");
        if (!stats.errors.some((e) => e.startsWith(ref.title))) {
          stats.errors.push(
            `${ref.title}: Failed after ${MAX_DOC_RETRY_PASSES} retry passes`,
          );
        }
      }

      progressBar?.stop();
    }

    // Assemble this book's manifest entries in reading order.
    const entryInputs: BookEntryInput[] = book.readingOrder.map((ref) => ({
      ref,
      updatedAt: documentInfoCache.get(ref.docId)?.updatedAt,
      status: docStatus.get(ref.docId) ?? "failed",
      previous: prevById.get(ref.docId),
      ownUnderDevelopment:
        processResults.get(ref.docId)?.underDevelopment ??
        ownDrafts.has(ref.docId),
    }));
    const entries = buildBookManifestPages(
      locale,
      collection.slug,
      entryInputs,
    );

    const processedSlugs = new Set<string>();
    const translationLinks = new Map<string, Partial<Record<Locale, string>>>();
    for (const ref of book.readingOrder) {
      const result = processResults.get(ref.docId);
      if (!result) continue;
      processedSlugs.add(ref.slug);
      for (const linkText of result.hiddenLinks) {
        stats.warnings.push(
          `${locale} "${ref.title}": link "${linkText}" points to a hidden page, shown as plain text`,
        );
      }
      for (const { entryName, bytes } of result.tooLargeFiles) {
        stats.warnings.push(
          `${locale} "${ref.title}": attachment "${entryName}" is ${(bytes / 1024 / 1024).toFixed(1)} MB, over the ${MAX_FILE_BYTES / 1024 / 1024} MB limit, not published`,
        );
      }
      if (Object.keys(result.translationLinks).length > 0) {
        translationLinks.set(ref.slug, result.translationLinks);
      }
    }

    books.set(locale, {
      entries,
      processedSlugs,
      translationLinks,
      clients,
      underDevelopment: underDevelopmentIds.has(localeRoot.id),
    });
  }

  stats.duration = timer.elapsed();
  console.log(
    `  ${chalk.green("✓")} Completed in ${chalk.bold(timer.format())}`,
  );

  return { stats, books };
}

// Reporting

// Print sync completion report.
function printCompletionReport(stats: SyncStats): void {
  console.log("\n" + chalk.bold.cyan("═".repeat(60)));
  console.log(chalk.bold.cyan("  SYNC COMPLETION REPORT"));
  console.log(chalk.bold.cyan("═".repeat(60)));

  console.log(`\n${chalk.bold("Collection Results:")}`);
  console.log(chalk.gray("─".repeat(60)));

  for (const collection of stats.collections) {
    const docsPerSec =
      collection.duration > 0
        ? (
            (collection.documentsProcessed / collection.duration) *
            1000
          ).toFixed(2)
        : "N/A";

    console.log(
      `\n  ${chalk.cyan("●")} ${chalk.bold(collection.label)} ${chalk.gray(`(${collection.slug})`)}`,
    );
    console.log(
      `    ${chalk.gray("Duration:")}     ${formatDuration(collection.duration)}`,
    );
    console.log(
      `    ${chalk.gray("Processed:")}    ${chalk.green(collection.documentsProcessed)} documents`,
    );
    console.log(
      `    ${chalk.gray("Skipped:")}      ${chalk.yellow(collection.documentsSkipped)} documents`,
    );
    console.log(
      `    ${chalk.gray("Images:")}       ${chalk.blue(collection.imagesSaved)} files`,
    );
    console.log(`    ${chalk.gray("Speed:")}        ${docsPerSec} docs/sec`);

    if (collection.errors.length > 0) {
      console.log(`    ${chalk.red("Errors:")}`);
      for (const err of collection.errors) {
        console.log(`      ${chalk.red("✖")} ${err}`);
      }
    }

    if (collection.warnings.length > 0) {
      console.log(`    ${chalk.yellow("Warnings:")}`);
      for (const warning of collection.warnings) {
        console.log(`      ${chalk.yellow("⚠")} ${warning}`);
      }
    }
  }

  if (stats.unreachableCollections.length > 0) {
    console.log(
      `\n${chalk.yellow("Skipped collections")} ${chalk.gray("(previous content kept):")}`,
    );
    for (const line of stats.unreachableCollections) {
      console.log(`  ${chalk.yellow("⚠")} ${line}`);
    }
  }

  console.log(`\n${chalk.bold("Summary:")}`);
  console.log(chalk.gray("─".repeat(60)));
  console.log(
    `  ${chalk.gray("Total Collections:")} ${stats.collections.length}`,
  );
  console.log(
    `  ${chalk.gray("Total Processed:")}   ${chalk.green(stats.successfulSyncs)}`,
  );
  console.log(
    `  ${chalk.gray("Total Skipped:")}     ${chalk.yellow(stats.skippedSyncs)}`,
  );
  console.log(
    `  ${chalk.gray("Total Failed:")}      ${stats.failedSyncs > 0 ? chalk.red(stats.failedSyncs) : "0"}`,
  );
  console.log(
    `  ${chalk.gray("Total Images:")}      ${chalk.blue(stats.totalImages)}`,
  );
  console.log(`  ${chalk.gray("Stale Deleted:")}     ${stats.deletedPages}`);
  console.log(
    `  ${chalk.gray("Total Duration:")}    ${chalk.bold(formatDuration(stats.endTime! - stats.startTime))}`,
  );

  console.log(`\n${chalk.green("✓")} ${chalk.bold("Sync complete!")}\n`);
}

// Main

async function main() {
  const args = parseSyncArgs(process.argv.slice(2));

  // Filter collections if specified. Books built from files in this repository
  // (`source: "repo"`) are never synced: they keep their files and manifest
  // entries (see buildLocaleManifest), and say nothing unless a filter names one.
  const { outline: collectionsToSync, repo: repoBooks } =
    splitCollectionsByFilter(ALL_COLLECTIONS, args.collection);

  if (collectionsToSync.length === 0) {
    if (repoBooks.length > 0) {
      console.log(repoBooksLine(repoBooks));
      return;
    }
    console.error(
      chalk.red(`✖ No collections found matching: ${args.collection}`),
    );
    process.exit(1);
  }

  console.log(chalk.bold.cyan("\n▸ Outline Wiki Sync\n"));

  if (args.force) {
    console.log(
      chalk.yellow("⚠ Force mode enabled - re-downloading all documents\n"),
    );
  }

  if (args.ci) {
    console.log(
      `[${ciTimestamp()}] CI mode enabled – animations suppressed, per-document logging active`,
    );
  }

  // Validate configuration
  const configSpinner = createSpinner("Validating configuration", args.ci);
  try {
    validateCollectionConfig();
    configSpinner.succeed("Configuration validated");
  } catch (error) {
    configSpinner.fail("Configuration error");
    console.error(chalk.red("Error:"), error);
    process.exit(1);
  }

  if (repoBooks.length > 0) console.log(chalk.gray(repoBooksLine(repoBooks)));

  // Rewritten below; cleared first so a failed run leaves no stale warnings.
  await clearSyncWarnings();
  const client = createOutlineClient();

  // Show which collections will be synced
  if (args.collection) {
    console.log(
      chalk.cyan(`📁 Syncing collections matching "${args.collection}":`),
    );
    for (const c of collectionsToSync) {
      console.log(chalk.gray(`   • ${c.label} (${c.slug})`));
    }
    console.log();
  }

  // Initialize stats
  const stats: SyncStats = {
    startTime: Date.now(),
    successfulSyncs: 0,
    failedSyncs: 0,
    authFailedSyncs: 0,
    skippedSyncs: 0,
    totalImages: 0,
    deletedPages: 0,
    collections: [],
    unreachableCollections: [],
  };

  // Load the previously committed manifests; they drive the incremental
  // check and carry over pages of collections not synced this run.
  const previousManifests = new Map<Locale, LocaleManifest | undefined>();
  for (const locale of LOCALES) {
    const manifest = await readJsonIfExists<LocaleManifest>(
      manifestFilePath(locale),
    );
    previousManifests.set(
      locale,
      manifest && Array.isArray(manifest.pages) ? manifest : undefined,
    );
  }

  // First pass: fetch each collection structure once and build the global
  // outline-slug -> route index used for cross-doc link resolution.
  const structureSpinner = createSpinner(
    "Collecting document structures",
    args.ci,
  );

  const structureCache = new Map<string, LocaleStructure>();
  const slugRouteIndex = new Map<string, string>();
  let totalDocs = 0;

  // A collection Outline refuses or no longer has (403/404: deleted, or the
  // API key has no access) is skipped and keeps its previous content, so one
  // collection cannot stop the whole sync. Other errors still fail the run.
  const reachable: CollectionConfig[] = [];
  const unreachable: string[] = [];
  for (const collection of collectionsToSync) {
    try {
      const structure = collection.noLocale
        ? await client.getCollectionStructureFlat(
            collection.collectionId,
            collection.slug,
            collection.label,
          )
        : await client.getCollectionStructure(
            collection.collectionId,
            collection.slug,
          );
      structureCache.set(collection.collectionId, structure);
      reachable.push(collection);
    } catch (error) {
      if (!isAccessError(error)) throw error;
      unreachable.push(
        `${collection.label} (${collection.slug}): ${(error as Error).message}`,
      );
    }
  }

  if (reachable.length === 0) {
    structureSpinner.fail("No collection could be read from Outline");
    for (const line of unreachable) {
      console.error(`  ${chalk.red("✖")} ${line}`);
    }
    process.exit(1);
  }
  structureSpinner.succeed("Document structures collected");
  for (const line of unreachable) {
    const warning = `Skipped, previous content kept: ${line}`;
    console.log(`  ${chalk.yellow("⚠")} ${chalk.gray(warning)}`);
    // Shown on the run's summary page in GitHub Actions.
    if (process.env.GITHUB_ACTIONS === "true") {
      console.log(`::warning title=Outline sync::${warning}`);
    }
  }
  stats.unreachableCollections = unreachable;
  await writeSyncWarnings({
    generatedAt: new Date().toISOString(),
    skippedCollections: unreachable,
  });

  // Hidden pages: leaves whose body carries the hide marker. documents.info
  // returns the body, so one info call per page (cached for the incremental
  // check) finds them before any sidebar, page or link is built.
  const leaves: {
    node: OutlineNavNode;
    locale: Locale;
    collection: CollectionConfig;
  }[] = [];
  const collectLeaves = (
    node: OutlineNavNode,
    locale: Locale,
    collection: CollectionConfig,
  ) => {
    if (node.children.length === 0) leaves.push({ node, locale, collection });
    for (const child of node.children) collectLeaves(child, locale, collection);
  };
  for (const collection of reachable) {
    const structure = structureCache.get(collection.collectionId)!;
    for (const locale of LOCALES) {
      for (const child of structure[locale]?.children ?? []) {
        collectLeaves(child as OutlineNavNode, locale, collection);
      }
    }
  }

  const infoSpinner = createSpinner(
    `Fetching document info (${leaves.length} pages)`,
    args.ci,
  );
  await runWithConcurrency(
    leaves.map(
      ({ node }) =>
        () =>
          getCachedDocumentInfo(client, node.id),
    ),
    INFO_CONCURRENCY,
  );
  infoSpinner.succeed(`Document info fetched (${leaves.length} pages)`);

  const previousIds = new Set(
    [...previousManifests.values()].flatMap(
      (manifest) => manifest?.pages.map((p) => p.id) ?? [],
    ),
  );
  const hiddenIds = new Set<string>();
  const hidden: HiddenPages = { keys: new Set(), relinkKeys: new Set() };
  const hiddenWithContent: string[] = [];
  // Kept hidden only for lack of info (shown ones are reported as errors).
  const keptHidden: string[] = [];
  for (const { node, locale, collection } of leaves) {
    const info = documentInfoCache.get(node.id);
    // Without the body, a page keeps its previous state: shown if it was on
    // the site, else hidden (a new page cannot sync without it anyway).
    const isHidden = info
      ? hasHideMarker(info.text)
      : !previousIds.has(node.id);
    const slug = slugFromUrl(node.url);
    const urlId = outlineUrlId(slug);
    const keys = [slug, node.id, ...(urlId ? [urlId] : [])];
    if (isHidden === previousIds.has(node.id)) {
      for (const key of keys) hidden.relinkKeys.add(key);
    }
    if (!isHidden) continue;
    hiddenIds.add(node.id);
    for (const key of keys) hidden.keys.add(key);
    if (!info) keptHidden.push(`${locale}/${collection.slug} "${node.title}"`);
    if (info && hasContentBesidesHideMarker(info.text)) {
      hiddenWithContent.push(`${locale}/${collection.slug} "${node.title}"`);
    }
  }
  console.log(
    `  ${chalk.blue("ℹ")} ${chalk.gray(`${hiddenIds.size} pages hidden by the hide marker`)}`,
  );
  for (const page of keptHidden) {
    console.log(
      `  ${chalk.yellow("⚠")} ${chalk.gray(`documents.info failed, kept hidden: ${page}`)}`,
    );
  }
  for (const page of hiddenWithContent) {
    console.log(
      `  ${chalk.yellow("⚠")} ${chalk.gray(`Hidden page has content: ${page}`)}`,
    );
  }

  // Prune hidden pages (and organizers left empty), then index the routes
  // that remain: a link to a hidden page then has nowhere to go.
  for (const collection of reachable) {
    const structure = structureCache.get(collection.collectionId)!;
    for (const locale of LOCALES) {
      const root = structure[locale];
      if (!root) continue;
      // A section whose pages are all hidden is hidden too: links to it
      // become plain text, like links to a hidden page. When one of its
      // pages changes state, pages linking to the section are relinked.
      for (const organizer of organizersWithPagesIn(root, hiddenIds)) {
        for (const key of docLinkKeys(organizer)) hidden.keys.add(key);
      }
      for (const organizer of organizersWithPagesIn(root, hidden.relinkKeys, {
        any: true,
      })) {
        for (const key of docLinkKeys(organizer)) hidden.relinkKeys.add(key);
      }
      const pruned: OutlineNavNode = {
        ...root,
        children: pruneHiddenPages(root.children, hiddenIds),
      };
      structure[locale] = pruned;
      totalDocs += indexDocRoutes(
        pruned,
        (slug) => `/${locale}/${collection.slug}/${slug}`,
        slugRouteIndex,
      );
      indexOrganizerRoutes(pruned, slugRouteIndex);
    }
  }
  // Pages carried over from collections not synced this run stay link targets.
  addCarriedOverRoutes(
    slugRouteIndex,
    previousManifests.values(),
    new Set(reachable.map((c) => c.slug)),
  );
  console.log(
    `  ${chalk.blue("ℹ")} ${chalk.gray(`${totalDocs} documents to sync`)}`,
  );

  // Second pass: sync each collection (using cached structures)
  const syncedBooks = new Map<Locale, Map<string, ManifestPage[]>>();
  const syncedClients = new Map<Locale, Map<string, ClientInfo[]>>();
  const syncedBookDrafts = new Map<Locale, Set<string>>();
  const processedSlugsByLocale = new Map<Locale, Set<string>>();
  const translationLinksByLocale = new Map<
    Locale,
    Map<string, Partial<Record<Locale, string>>>
  >();
  for (const locale of LOCALES) {
    syncedBooks.set(locale, new Map());
    syncedClients.set(locale, new Map());
    syncedBookDrafts.set(locale, new Set());
    processedSlugsByLocale.set(locale, new Set());
    translationLinksByLocale.set(locale, new Map());
  }

  for (const collection of reachable) {
    try {
      const { stats: collectionStats, books } = await syncCollection(
        client,
        collection,
        structureCache.get(collection.collectionId)!,
        args,
        previousManifests,
        slugRouteIndex,
        hidden,
      );

      stats.collections.push(collectionStats);
      stats.successfulSyncs += collectionStats.documentsProcessed;
      stats.skippedSyncs += collectionStats.documentsSkipped;
      stats.failedSyncs += collectionStats.errors.length;
      stats.authFailedSyncs += collectionStats.authErrors;
      stats.totalImages += collectionStats.imagesSaved;

      for (const [locale, book] of books) {
        syncedBooks.get(locale)!.set(collection.slug, book.entries);
        syncedClients.get(locale)!.set(collection.slug, book.clients);
        if (book.underDevelopment)
          syncedBookDrafts.get(locale)!.add(collection.slug);
        const processedSlugs = processedSlugsByLocale.get(locale)!;
        for (const slug of book.processedSlugs) processedSlugs.add(slug);
        const links = translationLinksByLocale.get(locale)!;
        for (const [slug, targets] of book.translationLinks) {
          links.set(slug, targets);
        }
      }
    } catch (error) {
      // A collection that failed wholesale stays untouched: its previous
      // manifest entries are carried over and no files are cleaned up.
      const message = error instanceof Error ? error.message : String(error);
      console.error(
        `\n${chalk.red("✖")} Failed to sync ${collection.label}: ${message}`,
      );
      stats.failedSyncs++;
      if (isAuthError(error)) stats.authFailedSyncs++;
    }
  }

  const failedPages = stats.collections.flatMap((c) =>
    c.errors.map((e) => `${c.label}: ${e}`),
  );
  if (failedPages.length > 0) {
    await writeSyncWarnings({
      generatedAt: new Date().toISOString(),
      skippedCollections: unreachable,
      failedPages,
    });
  }

  if (
    syncShouldFail({
      processed: stats.successfulSyncs,
      failed: stats.failedSyncs,
      authFailed: stats.authFailedSyncs,
    })
  ) {
    // The key or the bot's rights are broken, or every one of several
    // downloads failed: fail before writing anything, so no sync PR opens
    // and the run's log shows the reason.
    const errors = stats.collections.flatMap((c) =>
      c.errors.map((e) => e.slice(e.indexOf(": ") + 2)),
    );
    console.error(
      `\n${chalk.red("✖")} No document could be downloaded (${stats.failedSyncs} failed):`,
    );
    for (const line of groupErrorMessages(errors)) {
      console.error(`  ${line}`);
    }
    process.exit(1);
  }

  // Write manifests (all locales; non-synced collections carried over).
  console.log(`\n${chalk.bold("Generating manifests...")}`);
  const manifestSpinner = createSpinner("Writing locale manifests", args.ci);

  const generatedAt = new Date().toISOString();
  const enClientsMap = syncedClients.get(DEFAULT_LOCALE as Locale);
  const newManifests = new Map<Locale, LocaleManifest>();
  for (const locale of LOCALES) {
    const manifest = LocaleManifestSchema.parse(
      buildLocaleManifest({
        locale,
        collections: ALL_COLLECTIONS,
        syncedPages: syncedBooks.get(locale)!,
        syncedClients: syncedClients.get(locale)!,
        syncedBookDrafts: syncedBookDrafts.get(locale)!,
        enClients: locale !== DEFAULT_LOCALE ? enClientsMap : undefined,
        previous: previousManifests.get(locale),
        generatedAt,
      }),
    );
    newManifests.set(
      locale,
      await writeJsonKeepingTimestamp(manifestFilePath(locale), manifest),
    );
    manifestSpinner.text = `Manifest written for ${locale} (${manifest.pages.length} pages)`;
  }
  manifestSpinner.succeed("Locale manifests written");

  // Translations: bare slug -> locale -> route path, enriched across all
  // locales' fresh manifests (collection prefixes included).
  const slugRoutes = buildSlugRouteMap(newManifests.values());
  const translationsByLocale = new Map<Locale, TranslationsFile>();
  for (const locale of LOCALES) {
    const manifest = newManifests.get(locale)!;
    const translations = buildTranslationsFile({
      newLinks: translationLinksByLocale.get(locale)!,
      slugRoutes,
      validSlugs: new Set(manifest.pages.map((p) => p.slug)),
      processedSlugs: processedSlugsByLocale.get(locale)!,
      previous: await readJsonIfExists<TranslationsFile>(
        translationsFilePath(locale),
      ),
    });
    await writeJson(translationsFilePath(locale), translations);
    translationsByLocale.set(locale, translations);
  }

  // Stale cleanup: within collections synced this run, delete page files
  // whose slug is no longer in the new manifest (docs vanished remotely or
  // were renamed). Repo books are never synced, so their files stay.
  for (const locale of LOCALES) {
    const manifest = newManifests.get(locale)!;
    for (const collectionSlug of syncedBooks.get(locale)!.keys()) {
      const dir = path.join(
        CONTENT_ROOT,
        locale,
        "pages",
        ...collectionSlug.split("/"),
      );
      const valid = new Set(
        manifest.pages
          .filter((p) => p.collection === collectionSlug)
          .map((p) => p.slug),
      );
      for (const slug of staleSlugs(await listJsonSlugs(dir), valid)) {
        await fs.unlink(path.join(dir, `${slug}.json`));
        stats.deletedPages++;
        if (args.verbose) {
          console.log(
            `  ${chalk.red("✖")} Deleted stale page ${locale}/${collectionSlug}/${slug}.json`,
          );
        }
      }
    }
  }

  // Cross-locale links: a link to another locale's page becomes a link to
  // its counterpart in the page's own locale, when one is known.
  let localizedLinks = 0;
  for (const locale of LOCALES) {
    for (const collectionSlug of syncedBooks.get(locale)!.keys()) {
      localizedLinks += await localizeBookPages(
        path.join(CONTENT_ROOT, locale, "pages", ...collectionSlug.split("/")),
        locale,
        translationsByLocale,
        slugRoutes,
      );
    }
  }
  if (localizedLinks > 0) {
    console.log(
      `  Pointed ${localizedLinks} cross-locale ${localizedLinks === 1 ? "link" : "links"} to the page's own locale`,
    );
  }

  stats.endTime = Date.now();
  printCompletionReport(stats);
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  main().catch((err) => {
    console.error(`\n${chalk.red("✖")} Sync failed:`, err.message || err);
    process.exit(1);
  });
}
