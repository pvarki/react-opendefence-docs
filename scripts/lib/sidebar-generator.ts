/**
 * Sidebar / book builder.
 *
 * Turns an Outline collection's nav tree (one locale root's children) into
 * the app-facing SidebarConfig plus a flattened reading order that drives
 * swipe navigation and manifest `order`.
 *
 * Structure model (mirrors how authors organize guides in Outline):
 *
 *   locale root
 *   ├── Platforms  (META: platforms-container — explicit wrapper, or auto-detected)
 *   │   ├── Platform organizer (Android / iOS / ... or ATAK/iTAK/WinTAK products)
 *   │   │   │   Body: META: platform: <id>  (optional, overrides title detection)
 *   │   │   │         META: os: <os-key>    (explicit OS for icon; required for products)
 *   │   │   │         META: product: yes    (named product, not a generic OS)
 *   │   │   ├── Chapter organizer (User Guide, Admin Guide, Troubleshooting, …)
 *   │   │   │   ├── content page
 *   │   │   │   └── content page (deeper nesting flattens into the chapter)
 *   │   │   └── content page          (chapterless: grouped under the platform label)
 *   │   └── …
 *   ├── Chapter organizer          (platform-agnostic chapter, shown everywhere)
 *   │   └── content page
 *   └── content page               (top-level platform-agnostic page)
 *
 * THE RULE: organizer docs (docs WITH children) are navigation, never pages.
 * Only leaf docs enter the reading order. Platform organizer bodies are still
 * fetched by sync to detect the under-development marker for the selector tag.
 */
import {
  SCHEMA_VERSION,
  type Locale,
  type Platform,
  type SidebarConfig,
  type SidebarItem,
} from "../../shared/content-schema";
import { outlineUrlId } from "../../shared/outline-url-id";
import { bookLabel, type CollectionConfig } from "../../config/collections";
import { stripEmojis } from "./outline-normalizer";
import type { OutlineNavNode } from "./script-types";

// Re-exported so buildBook callers don't need a second import site.
export type { OutlineNavNode } from "./script-types";

export type PagePlatform = Platform;

export interface BookPageRef {
  docId: string;
  /** Outline url slug incl. shortid suffix (last URL segment). */
  slug: string;
  title: string;
  breadcrumb: string[];
  /** From the enclosing client organizer or a single "#tag:..." title marker. */
  platform?: Platform;
  /** Set when the title carries several "#tag:..." markers (multi-platform page). */
  platforms?: Platform[];
  /** Slug of the enclosing client organizer (selector entry). */
  clientId?: string;
  chapterId?: string;
  chapterLabel?: string;
  /** The book, or an organizer above the page, carries the under-development marker. */
  underDevelopment?: boolean;
}

export interface BookClientRef {
  /** Organizer doc slug — the stable client id. */
  id: string;
  /** Underlying OS platform key (android / ios / windows / linux / macos). */
  platform: Platform;
  /** Display label from the organizer title (e.g. "ATAK", "TAK Tracker - Android"). */
  label: string;
  docId: string;
  /** True when this is a named product (ATAK, WinTAK) not a generic OS. */
  isProduct?: boolean;
  /** Explicitly declared OS from META: os (same value as platform when set). */
  os?: Platform;
}

/** Body-derived organizer markers, prefetched by sync (organizer-markers.ts). */
export interface BookMarkers {
  /** Organizer docIds whose body says "META: toporg". */
  toporgIds: ReadonlySet<string>;
  /** Organizer docIds whose body says "META: platform: <os-key>". */
  platformByDocId: ReadonlyMap<string, Platform>;
  /** Organizer docIds whose body says "META: platforms-container". */
  platformsContainerIds: ReadonlySet<string>;
  /** Organizer docIds → explicit OS from "META: os: <key>". */
  osByDocId: ReadonlyMap<string, Platform>;
  /** Organizer docIds whose body says "META: product: yes". */
  isProductDocIds: ReadonlySet<string>;
  /** Organizer docIds whose body carries the under-development marker. */
  underDevelopmentIds?: ReadonlySet<string>;
  /** The locale root doc carries the under-development marker: the whole book. */
  bookUnderDevelopment?: boolean;
}

const NO_MARKERS: BookMarkers = {
  toporgIds: new Set(),
  platformByDocId: new Map(),
  platformsContainerIds: new Set(),
  osByDocId: new Map(),
  isProductDocIds: new Set(),
};

export interface BookBuild {
  sidebar: SidebarConfig;
  readingOrder: BookPageRef[];
  clients: BookClientRef[];
}

/** Last URL segment = full Outline slug (shortid suffix kept). */
export function slugFromUrl(url: string): string {
  return url.slice(url.lastIndexOf("/") + 1);
}

/**
 * Drop hidden pages from a nav tree, and the organizers left without
 * children by that. A marker on an organizer hides nothing: organizers are
 * not pages, so only leaf ids in `hiddenIds` count.
 */
export function pruneHiddenPages(
  nodes: OutlineNavNode[],
  hiddenIds: ReadonlySet<string>,
): OutlineNavNode[] {
  const kept: OutlineNavNode[] = [];
  for (const node of nodes) {
    if (node.children.length === 0) {
      if (!hiddenIds.has(node.id)) kept.push(node);
      continue;
    }
    const children = pruneHiddenPages(node.children, hiddenIds);
    if (children.length > 0) kept.push({ ...node, children });
  }
  return kept;
}

/**
 * Index every page under a locale root by Outline slug, document id and
 * urlId: authors' internal links use either `/doc/<slug>` or `/doc/<uuid>`,
 * and a slug written before a rename still ends in the same urlId. Only
 * leaves become pages (buildBook); an organizer has no route, so a link to
 * it stays unresolved for validation to report instead of becoming a 404.
 * Returns the number of docs walked.
 */
export function indexDocRoutes(
  root: OutlineNavNode,
  route: (slug: string) => string,
  index: Map<string, string>,
): number {
  let count = 0;
  const walk = (node: OutlineNavNode) => {
    count++;
    if ((node.children ?? []).length === 0) {
      const slug = slugFromUrl(node.url);
      index.set(slug, route(slug));
      index.set(node.id, route(slug));
      const urlId = outlineUrlId(slug);
      if (urlId) index.set(urlId, route(slug));
    }
    for (const child of node.children ?? []) walk(child);
  };
  // The locale root (or synthetic noLocale root) is a wrapper, not a page.
  for (const child of root.children ?? []) walk(child);
  return count;
}

/**
 * Sidebar label cleanup, ported from the old wiki's cleanLabel (regexes kept
 * byte-identical — they encode years of Outline title quirks): surrounding
 * brackets, "#tag:..." markers and trailing parentheticals are authoring
 * metadata, not part of the visible label.
 */
export function cleanLabel(label: string): string {
  return stripEmojis(
    label
      .replace(/^\[/, "") // Remove leading bracket
      .replace(/\]$/, "") // Remove trailing bracket
      .replace(/\s*#tag:\S+/g, "") // Remove #tag:... markers
      .replace(/\s*\([^)]*\)\s*$/, ""), // Remove trailing parenthetical
  );
}

/** Organizer nodes (docs with children) under a root, children first. */
function organizersOf(root: OutlineNavNode): OutlineNavNode[] {
  const out: OutlineNavNode[] = [];
  const walk = (node: OutlineNavNode) => {
    const children = node.children ?? [];
    if (children.length === 0) return;
    for (const child of children) walk(child);
    out.push(node);
  };
  for (const child of root.children ?? []) walk(child);
  return out;
}

/** Leaf descendants of a node, in tree (reading) order. */
function leavesOf(node: OutlineNavNode): OutlineNavNode[] {
  const children = node.children ?? [];
  return children.length === 0 ? [node] : children.flatMap(leavesOf);
}

/** The keys an internal link can use for a doc: its slug and its id. */
export function docLinkKeys(node: OutlineNavNode): string[] {
  return [slugFromUrl(node.url), node.id];
}

/**
 * Point links to an organizer (a section such as "Publish Stream") at its
 * first page, so they don't stay unresolved. Run on the pruned tree after
 * indexDocRoutes: the first page is then the first visible one. Keys that
 * already have a route are left alone.
 */
export function indexOrganizerRoutes(
  root: OutlineNavNode,
  index: Map<string, string>,
): void {
  for (const organizer of organizersOf(root)) {
    const first = leavesOf(organizer)
      .map((leaf) => index.get(leaf.id))
      .find((route) => route !== undefined);
    if (first === undefined) continue;
    for (const key of docLinkKeys(organizer)) {
      if (!index.has(key)) index.set(key, first);
    }
  }
}

/**
 * Organizers whose pages all match `ids` (e.g. all hidden). Run on the
 * unpruned tree. With `any`, organizers with at least one matching page.
 */
export function organizersWithPagesIn(
  root: OutlineNavNode,
  ids: ReadonlySet<string>,
  { any = false }: { any?: boolean } = {},
): OutlineNavNode[] {
  return organizersOf(root).filter((organizer) => {
    const leaves = leavesOf(organizer);
    return any
      ? leaves.some((leaf) => ids.has(leaf.id))
      : leaves.every((leaf) => ids.has(leaf.id));
  });
}

/**
 * Platform detection for organizer titles. Exact client names map onto their
 * platform (ported concept from the old wiki's platform-filter label map:
 * "atak" -> android etc.); otherwise any platform word in the title decides
 * ("TAK Tracker - Android" -> android, "TAK Tracker - Apple" -> ios).
 */
const PLATFORM_NAMES: Record<string, Platform> = {
  android: "android",
  atak: "android",
  ios: "ios",
  iphone: "ios",
  ipados: "ios",
  itak: "ios",
  windows: "windows",
  wintak: "windows",
  linux: "linux",
  macos: "macos",
  mac: "macos",
  "mac os": "macos",
  // Developer Guide deployment targets (fallback to the explicit
  // `META: platform:` organizer marker, which is the primary binding).
  kubernetes: "opendefence-k8s",
  k8s: "opendefence-k8s",
  docker: "docker-rasenmaeher-integration",
  "docker compose": "docker-rasenmaeher-integration",
  rasenmaeher: "docker-rasenmaeher-integration",
};

const PLATFORM_TOKENS: Record<string, Platform> = {
  android: "android",
  ios: "ios",
  iphone: "ios",
  ipad: "ios",
  apple: "ios",
  windows: "windows",
  linux: "linux",
  macos: "macos",
  kubernetes: "opendefence-k8s",
  docker: "docker-rasenmaeher-integration",
  compose: "docker-rasenmaeher-integration",
  rasenmaeher: "docker-rasenmaeher-integration",
};

export function detectPlatform(title: string): Platform | undefined {
  const cleaned = cleanLabel(title).trim().toLowerCase();
  const exact = PLATFORM_NAMES[cleaned];
  if (exact) return exact;
  for (const token of cleaned.split(/[^a-z]+/)) {
    const byToken = PLATFORM_TOKENS[token];
    if (byToken) return byToken;
  }
  return platformFromTitle(title);
}

const TAG_RE =
  /#tag:(android|ios|windows|linux|macos|docker-rasenmaeher-integration|opendefence-k8s)\b/gi;

/**
 * All platform chip tags on a raw Outline title, de-duped, in order. A page
 * can carry several (e.g. "Set up Element (desktop) #tag:windows #tag:macos
 * #tag:linux") to target a group of platforms at once.
 */
export function platformsFromTitle(title: string): Platform[] {
  const out: Platform[] = [];
  for (const m of title.matchAll(TAG_RE)) {
    const p = m[1].toLowerCase() as Platform;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

/** The first platform chip tag on a raw Outline title, if present. */
export function platformFromTitle(title: string): Platform | undefined {
  return platformsFromTitle(title)[0];
}

/**
 * Page title / breadcrumb cleanup: emojis and "#tag:..." markers go (the tag
 * becomes the structured `platform` field instead); unlike sidebar labels,
 * trailing parentheticals are kept — they are part of the page title.
 */
export function cleanTitle(title: string): string {
  return stripEmojis(title.replace(/\s*#tag:\S+/g, ""));
}

function makeDocItem(node: OutlineNavNode): SidebarItem {
  const slug = slugFromUrl(node.url);
  const tags = platformsFromTitle(node.title);
  return {
    type: "doc",
    id: slug,
    label: cleanLabel(node.title),
    slug,
    ...(tags.length > 1 ? { platforms: tags } : {}),
  };
}

interface ChapterContext {
  platform?: Platform;
  clientId?: string;
  chapterId?: string;
  chapterLabel?: string;
  underDevelopment?: boolean;
}

function makePageRef(
  node: OutlineNavNode,
  trailTitles: string[],
  ctx: ChapterContext,
): BookPageRef {
  // A single tag (or the inherited client platform) sets `platform`; several
  // tags set `platforms` and target each listed OS — `platform` stays unset so
  // multi-platform pages aren't pinned to one.
  const tags = platformsFromTitle(node.title);
  const platform = tags.length <= 1 ? (tags[0] ?? ctx.platform) : undefined;
  const platforms = tags.length > 1 ? tags : undefined;
  return {
    docId: node.id,
    slug: slugFromUrl(node.url),
    title: cleanTitle(node.title),
    breadcrumb: trailTitles.map((t) => cleanTitle(t)),
    ...(platform ? { platform } : {}),
    ...(platforms ? { platforms } : {}),
    ...(ctx.clientId ? { clientId: ctx.clientId } : {}),
    ...(ctx.chapterId
      ? { chapterId: ctx.chapterId, chapterLabel: ctx.chapterLabel }
      : {}),
    ...(ctx.underDevelopment ? { underDevelopment: true } : {}),
  };
}

/**
 * Build the sidebar and flattened reading order for one collection x locale.
 *
 * `localeRootChildren` are the children of the locale root doc (or of the
 * synthetic root for noLocale collections) — the locale wrapper itself is
 * not a page.
 */
export function buildBook(
  localeRootChildren: OutlineNavNode[],
  collection: CollectionConfig,
  locale: Locale,
  markers: BookMarkers = NO_MARKERS,
): BookBuild {
  const items: SidebarItem[] = [];
  const readingOrder: BookPageRef[] = [];
  const clients: BookClientRef[] = [];

  // Resolve the underlying OS for a potential client organizer.
  // Priority: explicit META: os > META: platform (must be an OS key) > title heuristic.
  const clientPlatform = (node: OutlineNavNode): Platform | undefined =>
    markers.osByDocId.get(node.id) ??
    markers.platformByDocId.get(node.id) ??
    detectPlatform(node.title);

  // The marker on an organizer covers every page under it.
  const draftBelow = (node: OutlineNavNode, inherited?: boolean): boolean =>
    !!inherited || !!markers.underDevelopmentIds?.has(node.id);

  // All leaf descendants of `node`, depth-first, flattened into one chapter.
  const collectLeaves = (
    node: OutlineNavNode,
    trailTitles: string[],
    ctx: ChapterContext,
    groupChildren: SidebarItem[],
  ): void => {
    for (const child of node.children) {
      const trail = [...trailTitles, child.title];
      if (child.children.length === 0) {
        readingOrder.push(makePageRef(child, trail, ctx));
        groupChildren.push(makeDocItem(child));
      } else {
        // Sub-organizers below chapter level flatten into the chapter.
        collectLeaves(
          child,
          trail,
          { ...ctx, underDevelopment: draftBelow(child, ctx.underDevelopment) },
          groupChildren,
        );
      }
    }
  };

  // One chapter organizer -> one sidebar group + its pages in reading order.
  // `into` lets a toporg collect its chapters as children.
  const addChapter = (
    node: OutlineNavNode,
    trailTitles: string[],
    client: BookClientRef | undefined,
    draftAbove: boolean | undefined,
    into: SidebarItem[] = items,
  ): void => {
    const ctx: ChapterContext = {
      platform: client?.platform,
      clientId: client?.id,
      chapterId: slugFromUrl(node.url),
      chapterLabel: cleanLabel(node.title),
      underDevelopment: draftBelow(node, draftAbove),
    };
    const groupChildren: SidebarItem[] = [];
    collectLeaves(node, trailTitles, ctx, groupChildren);
    if (groupChildren.length === 0) return; // empty organizer: nothing to show
    into.push({
      type: "group",
      id: ctx.chapterId!,
      label: ctx.chapterLabel!,
      ...(client ? { clientId: client.id } : {}),
      children: groupChildren,
    });
  };

  // A toporg (META: toporg): a section heading grouping chapters and loose
  // pages — structure, never content.
  const addToporg = (
    node: OutlineNavNode,
    trailTitles: string[],
    client: BookClientRef | undefined,
    draftAbove: boolean | undefined,
    into: SidebarItem[] = items,
  ): void => {
    const toporgLabel = cleanLabel(node.title);
    const toporgChildren: SidebarItem[] = [];
    const looseCtx: ChapterContext = {
      platform: client?.platform,
      clientId: client?.id,
      chapterId: slugFromUrl(node.url),
      chapterLabel: toporgLabel,
      underDevelopment: draftBelow(node, draftAbove),
    };
    for (const sub of node.children) {
      const trail = [...trailTitles, sub.title];
      if (sub.children.length === 0) {
        readingOrder.push(makePageRef(sub, trail, looseCtx));
        toporgChildren.push(makeDocItem(sub));
      } else {
        addChapter(
          sub,
          trail,
          client,
          looseCtx.underDevelopment,
          toporgChildren,
        );
      }
    }
    if (toporgChildren.length === 0) return;
    into.push({
      type: "toporg",
      id: slugFromUrl(node.url),
      label: toporgLabel,
      ...(client ? { clientId: client.id } : {}),
      children: toporgChildren,
    });
  };

  // A client organizer (selector entry): its sub-organizers are toporgs or
  // chapters, its direct leaves group under the client's own label.
  const addClient = (
    node: OutlineNavNode,
    trailTitles: string[],
    platform: Platform,
    draftAbove: boolean | undefined,
  ) => {
    const explicitOs = markers.osByDocId.get(node.id);
    const client: BookClientRef = {
      id: slugFromUrl(node.url),
      platform,
      label: cleanLabel(node.title),
      docId: node.id,
      ...(markers.isProductDocIds.has(node.id) ? { isProduct: true } : {}),
      ...(explicitOs ? { os: explicitOs } : {}),
    };
    clients.push(client);

    const looseCtx: ChapterContext = {
      platform,
      clientId: client.id,
      chapterId: client.id,
      chapterLabel: client.label,
      underDevelopment: draftBelow(node, draftAbove),
    };
    const looseChildren: SidebarItem[] = [];
    for (const sub of node.children) {
      const trail = [...trailTitles, sub.title];
      if (sub.children.length === 0) {
        readingOrder.push(makePageRef(sub, trail, looseCtx));
        looseChildren.push(makeDocItem(sub));
      } else if (markers.toporgIds.has(sub.id)) {
        addToporg(sub, trail, client, looseCtx.underDevelopment);
      } else {
        addChapter(sub, trail, client, looseCtx.underDevelopment);
      }
    }
    if (looseChildren.length > 0) {
      items.push({
        type: "group",
        id: looseCtx.chapterId!,
        label: looseCtx.chapterLabel!,
        clientId: client.id,
        children: looseChildren,
      });
    }
  };

  // A "root-like" level: locale root children, or the children of a wrapper
  // organizer that exists only to hold clients (e.g. "Platforms").
  const walkRootLevel = (
    nodes: OutlineNavNode[],
    trailTitles: string[],
    draftAbove: boolean | undefined,
  ) => {
    for (const child of nodes) {
      const trail = [...trailTitles, child.title];

      // Explicit platforms container (META: platforms-container in body).
      // Checked before the leaf guard so an empty Platforms organiser
      // (no children in an untranslated locale) is silently skipped rather
      // than being treated as a content page.
      if (markers.platformsContainerIds.has(child.id)) {
        walkRootLevel(child.children, trail, draftBelow(child, draftAbove));
        continue;
      }

      // Top-level leaf: a content page shown on every client.
      if (child.children.length === 0) {
        readingOrder.push(
          makePageRef(child, trail, { underDevelopment: draftAbove }),
        );
        items.push(makeDocItem(child));
        continue;
      }

      const platform = clientPlatform(child);
      if (platform) {
        addClient(child, trail, platform, draftAbove);
        continue;
      }

      if (markers.toporgIds.has(child.id)) {
        addToporg(child, trail, undefined, draftAbove);
        continue;
      }

      // Legacy auto-detect: a wrapper whose children look like client organizers.
      const wrapsClients = child.children.some(
        (c) => c.children.length > 0 && clientPlatform(c),
      );
      if (wrapsClients) {
        walkRootLevel(child.children, trail, draftBelow(child, draftAbove));
      } else {
        // Client-agnostic chapter (e.g. Troubleshooting, wiki sections).
        addChapter(child, trail, undefined, draftAbove);
      }
    }
  };

  walkRootLevel(localeRootChildren, [], markers.bookUnderDevelopment);

  return {
    sidebar: {
      schemaVersion: SCHEMA_VERSION,
      label: bookLabel(collection, locale),
      slug: collection.slug,
      items,
    },
    readingOrder,
    clients,
  };
}
