/**
 * Search and link-preview metadata: one description of a page's <head>
 * (title, description, canonical, hreflang, Open Graph, X, JSON-LD) used in
 * two places — the app updates it on every navigation (src/lib/seo), and the
 * build writes it into each route's static HTML (scripts/seo/prerender.ts),
 * for crawlers and link-preview bots that do not run JavaScript.
 *
 * Pure: no DOM, no Node APIs, relative imports only (vite.config loads it).
 */
import {
  DEFAULT_LOCALE,
  LOCALES,
  type Block,
  type Locale,
} from "./content-schema";

/** The production origin; canonical URLs always point here (also from PR previews). */
export const SITE_URL = "https://docs.opendefence.fi";
export const SITE_NAME = "OpenDefence Docs";
const ORG_NAME = "OpenDefence";
const ORG_GITHUB = "https://github.com/pvarki";

const OG_LOCALE: Record<Locale, string> = {
  en: "en_US",
  fi: "fi_FI",
  sv: "sv_SE",
};

/** Cover image for link previews, one per locale (scripts/og/render-og.mts). */
export const OG_IMAGE = { width: 1200, height: 630 } as const;
export const ogImagePath = (locale: Locale) => `/og/cover-${locale}.png`;

export type Alternates = Partial<Record<Locale, string>>;

export interface HeadSpec {
  locale: Locale;
  /** The full document title. */
  title: string;
  description: string;
  /** Route path without the deploy base, e.g. "/en/guides/tak-guide". */
  path: string;
  /** This page in each language, as route paths (its own locale included). */
  alternates?: Alternates;
  type?: "website" | "article";
  imageAlt: string;
  /** ISO times, for articles. */
  published?: string;
  modified?: string;
  /** schema.org nodes, emitted as one JSON-LD @graph. */
  jsonLd?: Record<string, unknown>[];
  noindex?: boolean;
}

/** One element for <head>, as plain data: the DOM and the build render it. */
export interface HeadElement {
  tag: "title" | "meta" | "link" | "script";
  attrs: Record<string, string>;
  text?: string;
}

export const absoluteUrl = (path: string) =>
  `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

/** Google shows about this many characters of a title. */
const TITLE_MAX = 60;

/**
 * "Page · Book | OpenDefence Docs". Parts that repeat the one before drop
 * out; past ~60 characters the book goes, then the site name, so the page's
 * own words are what a result shows.
 */
export function docTitle(...parts: (string | undefined)[]): string {
  const kept = parts.filter(
    (p, i): p is string => !!p && p !== parts[i - 1] && p !== SITE_NAME,
  );
  if (!kept.length) return SITE_NAME;
  const full = `${kept.join(" · ")} | ${SITE_NAME}`;
  if (full.length <= TITLE_MAX || kept.length === 1) {
    return full.length <= TITLE_MAX ? full : kept[0];
  }
  const short = `${kept[0]} | ${SITE_NAME}`;
  return short.length <= TITLE_MAX ? short : kept[0];
}

const OS_LABELS: Record<string, string> = {
  android: "Android",
  ios: "iOS",
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
};

/**
 * Which edition of a page this is, when a book has one per client or
 * platform ("First Login" for Android, iOS, …): the client's label, else the
 * OS. Undefined when the title already says it, or for shared pages.
 */
export function pageVariant(
  page: {
    title: string;
    clientId?: string;
    platform?: string;
    platforms?: string[];
  },
  book: { clients?: { id: string; label: string }[] },
): string | undefined {
  const label = page.clientId
    ? book.clients?.find((c) => c.id === page.clientId)?.label
    : (page.platforms?.length ?? 0) > 1
      ? undefined
      : page.platform && OS_LABELS[page.platform];
  if (!label) return undefined;
  const core = label.replace(/\s*[-–—]\s*\w+$/, "");
  return page.title.toLowerCase().includes(core.toLowerCase())
    ? label.slice(core.length).replace(/^\s*[-–—]\s*/, "") || undefined
    : label;
}

/**
 * `assetUrl` places the cover image. Link-preview bots need the production
 * URL (the default); the app passes the origin it is served from, so the
 * cover also shows locally and on PR previews before it is deployed.
 */
export function headElements(
  spec: HeadSpec,
  assetUrl: (path: string) => string = absoluteUrl,
): HeadElement[] {
  const url = absoluteUrl(spec.path);
  const image = assetUrl(ogImagePath(spec.locale));
  const meta = (key: "name" | "property", id: string, content: string) => ({
    tag: "meta" as const,
    attrs: { [key]: id, content },
  });

  const out: HeadElement[] = [
    { tag: "title", attrs: {}, text: spec.title },
    meta("name", "description", spec.description),
  ];
  if (spec.noindex) out.push(meta("name", "robots", "noindex, follow"));
  out.push({ tag: "link", attrs: { rel: "canonical", href: url } });

  const alternates = spec.alternates ?? {};
  for (const locale of LOCALES) {
    const path = alternates[locale];
    if (path)
      out.push({
        tag: "link",
        attrs: { rel: "alternate", hreflang: locale, href: absoluteUrl(path) },
      });
  }
  const fallback = alternates[DEFAULT_LOCALE];
  if (fallback)
    out.push({
      tag: "link",
      attrs: {
        rel: "alternate",
        hreflang: "x-default",
        href: absoluteUrl(fallback),
      },
    });

  out.push(
    meta("property", "og:type", spec.type ?? "website"),
    meta("property", "og:site_name", SITE_NAME),
    meta("property", "og:title", spec.title),
    meta("property", "og:description", spec.description),
    meta("property", "og:url", url),
    meta("property", "og:locale", OG_LOCALE[spec.locale]),
    ...LOCALES.filter((l) => l !== spec.locale && alternates[l]).map((l) =>
      meta("property", "og:locale:alternate", OG_LOCALE[l]),
    ),
    meta("property", "og:image", image),
    meta("property", "og:image:type", "image/png"),
    meta("property", "og:image:width", String(OG_IMAGE.width)),
    meta("property", "og:image:height", String(OG_IMAGE.height)),
    meta("property", "og:image:alt", spec.imageAlt),
  );
  if (spec.type === "article") {
    if (spec.published)
      out.push(meta("property", "article:published_time", spec.published));
    if (spec.modified)
      out.push(meta("property", "article:modified_time", spec.modified));
  }
  out.push(
    meta("name", "twitter:card", "summary_large_image"),
    meta("name", "twitter:title", spec.title),
    meta("name", "twitter:description", spec.description),
    meta("name", "twitter:image", image),
    meta("name", "twitter:image:alt", spec.imageAlt),
  );

  if (spec.jsonLd?.length) {
    out.push({
      tag: "script",
      attrs: { type: "application/ld+json" },
      // "<" escaped: the JSON sits inside a <script> element.
      text: JSON.stringify({
        "@context": "https://schema.org",
        "@graph": spec.jsonLd,
      }).replace(/</g, "\\u003c"),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Descriptions
// ---------------------------------------------------------------------------

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** Visible text of an HTML fragment, whitespace collapsed. */
export function plainText(html: string): string {
  return (
    html
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
      // A list item without its own full stop still ends a sentence.
      .replace(/([^.!?:;,\s])\s*<\/li>/gi, "$1. ")
      .replace(/<\/(p|li|h\d|div|tr|blockquote)>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
        if (e[0] === "#") {
          const code =
            e[1] === "x" || e[1] === "X"
              ? parseInt(e.slice(2), 16)
              : parseInt(e.slice(1), 10);
          return Number.isFinite(code) ? String.fromCodePoint(code) : m;
        }
        return ENTITIES[e.toLowerCase()] ?? m;
      })
      .replace(/\s+/g, " ")
      .trim()
  );
}

/** At most `max` characters, cut at a word, with an ellipsis when cut. */
export function clip(text: string, max = 158): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.–—-]+$/, "")}…`;
}

const sentence = (text: string) => (/[.!?…:]$/.test(text) ? text : `${text}.`);

/**
 * A page's search snippet, from its own words: the intro paragraph, or the
 * first steps of its guide ("Open TAK Tracker. Find the icon and start…").
 */
export function describeBlocks(blocks: Block[]): string | undefined {
  const parts: string[] = [];
  for (const block of blocks) {
    if (block.type === "html") {
      const text = plainText(block.html);
      if (text) parts.push(sentence(text));
    } else if (block.type === "slideset") {
      for (const slide of block.slides) {
        const title = plainText(slide.title ?? "");
        const text = plainText(slide.html);
        if (title) parts.push(sentence(title));
        if (text) parts.push(sentence(text));
        if (parts.join(" ").length > 160) break;
      }
    }
    if (parts.join(" ").length > 160) break;
  }
  const text = parts.join(" ").trim();
  return text.length >= 40 ? clip(text) : undefined;
}

// ---------------------------------------------------------------------------
// schema.org nodes
// ---------------------------------------------------------------------------

const ORG_ID = `${SITE_URL}/#organization`;
const SITE_ID = `${SITE_URL}/#website`;

export function organizationLd(): Record<string, unknown> {
  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: ORG_NAME,
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl("/icons/icon-512.png"),
      width: 512,
      height: 512,
    },
    sameAs: [ORG_GITHUB],
  };
}

export function websiteLd(
  locale: Locale,
  description: string,
): Record<string, unknown> {
  return {
    "@type": "WebSite",
    "@id": SITE_ID,
    url: absoluteUrl(`/${locale}`),
    name: SITE_NAME,
    description,
    inLanguage: LOCALES,
    publisher: { "@id": ORG_ID },
  };
}

/** Home › … › this page. The last crumb is the page itself. */
export function breadcrumbLd(
  crumbs: { name: string; path: string }[],
): Record<string, unknown> {
  return {
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: absoluteUrl(c.path),
    })),
  };
}

export function collectionPageLd(spec: {
  locale: Locale;
  name: string;
  description: string;
  path: string;
}): Record<string, unknown> {
  return {
    "@type": "CollectionPage",
    "@id": `${absoluteUrl(spec.path)}#page`,
    url: absoluteUrl(spec.path),
    name: spec.name,
    description: spec.description,
    inLanguage: spec.locale,
    isPartOf: { "@id": SITE_ID },
  };
}

export function articleLd(spec: {
  locale: Locale;
  title: string;
  description: string;
  path: string;
  published?: string;
  modified?: string;
  book: { name: string; path: string };
}): Record<string, unknown> {
  const url = absoluteUrl(spec.path);
  return {
    "@type": "TechArticle",
    "@id": `${url}#article`,
    headline: spec.title,
    description: spec.description,
    url,
    mainEntityOfPage: url,
    inLanguage: spec.locale,
    image: absoluteUrl(ogImagePath(spec.locale)),
    ...(spec.published && { datePublished: spec.published }),
    ...(spec.modified && { dateModified: spec.modified }),
    author: { "@id": ORG_ID },
    publisher: { "@id": ORG_ID },
    isPartOf: {
      "@type": "CreativeWorkSeries",
      name: spec.book.name,
      url: absoluteUrl(spec.book.path),
    },
  };
}

// ---------------------------------------------------------------------------
// Specs per kind of route — the app and the build call the same functions.
// ---------------------------------------------------------------------------

/** A book's page titles in reading order, for its cover's description. */
export function bookPageTitles(
  pages: { collection: string; title: string; order: number }[],
  slug: string,
): string[] {
  return pages
    .filter((p) => p.collection === slug)
    .sort((a, b) => a.order - b.order)
    .map((p) => p.title);
}

/** Every locale's copy of a route that exists in all of them. */
export function everyLocale(path: (locale: Locale) => string): Alternates {
  return Object.fromEntries(LOCALES.map((l) => [l, path(l)]));
}

export interface SeoStrings {
  /** Home <title> (without the site name), e.g. "Guides for Deploy App, TAK and Matrix". */
  homeTitle: string;
  homeDescription: string;
  imageAlt: string;
  home: string;
}

export function homeHead(locale: Locale, s: SeoStrings): HeadSpec {
  return {
    locale,
    title: `${SITE_NAME} – ${s.homeTitle}`,
    description: s.homeDescription,
    path: `/${locale}`,
    alternates: everyLocale((l) => `/${l}`),
    imageAlt: s.imageAlt,
    jsonLd: [websiteLd(locale, s.homeDescription), organizationLd()],
  };
}

/** A landing page of books (Guides, Advanced) or another site page (About). */
export function sectionHead(
  locale: Locale,
  s: SeoStrings,
  page: { slug: string; name: string; description: string; noindex?: boolean },
): HeadSpec {
  const path = `/${locale}/${page.slug}`;
  return {
    locale,
    title: docTitle(page.name),
    description: page.description,
    path,
    alternates: everyLocale((l) => `/${l}/${page.slug}`),
    imageAlt: s.imageAlt,
    noindex: page.noindex,
    jsonLd: page.noindex
      ? undefined
      : [
          collectionPageLd({
            locale,
            name: page.name,
            description: page.description,
            path,
          }),
          breadcrumbLd([
            { name: s.home, path: `/${locale}` },
            { name: page.name, path },
          ]),
        ],
  };
}

/** A book's cover: its label, description and table of contents. */
export function bookHead(
  locale: Locale,
  s: SeoStrings,
  book: { slug: string; label: string; description?: string },
  /** Page titles in reading order: they fill out a short description. */
  pageTitles: string[] = [],
): HeadSpec {
  const path = `/${locale}/${book.slug}`;
  const lead = book.description?.replace(/[.\s]+$/, "");
  const titles = [...new Set(pageTitles)];
  const description = !lead
    ? s.homeDescription
    : lead.length < 110 && titles.length
      ? clip(`${lead}: ${titles.join(", ")}`)
      : sentence(lead);
  return {
    locale,
    title: docTitle(book.label),
    description,
    path,
    alternates: everyLocale((l) => `/${l}/${book.slug}`),
    imageAlt: s.imageAlt,
    jsonLd: [
      collectionPageLd({ locale, name: book.label, description, path }),
      breadcrumbLd([
        { name: s.home, path: `/${locale}` },
        { name: book.label, path },
      ]),
    ],
  };
}

export interface PageForHead {
  locale: Locale;
  slug: string;
  collection: string;
  title: string;
  createdAt?: string;
  updatedAt?: string;
  translations?: Record<string, string>;
  blocks: Block[];
}

/** One page of a book: a step guide or an article. */
export function pageHead(
  s: SeoStrings,
  page: PageForHead,
  book: { label: string; description?: string },
  /** The page's client or platform, from pageVariant. */
  variant?: string,
): HeadSpec {
  const { locale } = page;
  const path =
    page.translations?.[locale] ?? `/${locale}/${page.collection}/${page.slug}`;
  const bookPath = `/${locale}/${page.collection}`;
  const text =
    describeBlocks(page.blocks) ??
    clip(
      [page.title, book.description]
        .filter(Boolean)
        .map((t) => sentence(t!))
        .join(" "),
    );
  // Editions of one guide share their words: the edition tells them apart.
  const description = variant ? clip(`${variant}: ${text}`) : text;
  const alternates: Alternates = { [locale]: path };
  for (const l of LOCALES) {
    const other = page.translations?.[l];
    if (other) alternates[l] = other;
  }
  return {
    locale,
    title: docTitle(
      variant ? `${page.title} (${variant})` : page.title,
      book.label,
    ),
    description,
    path,
    alternates,
    type: "article",
    imageAlt: s.imageAlt,
    published: page.createdAt,
    modified: page.updatedAt,
    jsonLd: [
      articleLd({
        locale,
        title: page.title,
        description,
        path,
        published: page.createdAt,
        modified: page.updatedAt,
        book: { name: book.label, path: bookPath },
      }),
      breadcrumbLd([
        { name: s.home, path: `/${locale}` },
        { name: book.label, path: bookPath },
        { name: page.title, path },
      ]),
    ],
  };
}
