/**
 * Build step: a static HTML file per route with that route's <head> —
 * title, description, canonical, hreflang, Open Graph/X tags and JSON-LD —
 * plus sitemap.xml. The app is a SPA on GitHub Pages: without this every
 * deep link is served by 404.html (status 404, the home page's tags), and
 * link-preview bots, which do not run JavaScript, see none of a page's tags.
 *
 * Each file is the app shell (dist/index.html) with its head filled in, so the
 * app boots as before and then keeps the head in step itself (src/lib/seo.ts).
 * A page is written as `<path>.html`, which Pages serves for `<path>` without a
 * redirect; a route with pages below it also as `<path>/index.html`.
 */
import fs from "node:fs";
import path from "node:path";
import { HIDDEN_SECTIONS } from "../../config/collections";
import {
  LOCALES,
  type Locale,
  type LocaleManifest,
  type PageDoc,
} from "../../shared/content-schema";
import {
  SITE_NAME,
  absoluteUrl,
  bookHead,
  bookPageTitles,
  headElements,
  homeHead,
  pageHead,
  pageVariant,
  sectionHead,
  type HeadElement,
  type HeadSpec,
  type SeoStrings,
} from "../../shared/seo";

type Strings = Record<string, unknown>;

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function renderElement({ tag, attrs, text }: HeadElement): string {
  if (tag === "title") return `<title>${escapeHtml(text ?? "")}</title>`;
  const list = Object.entries(attrs)
    .map(([k, v]) => ` ${k}="${escapeHtml(v)}"`)
    .join("");
  // JSON-LD is already safe inside <script> (headElements escapes "<").
  return tag === "script"
    ? `<script${list} data-seo>${text ?? ""}</script>`
    : `<${tag}${list} data-seo />`;
}

/** Site paths ("/og/cover-en.png") as URLs under a deployment's base URL. */
export const assetUrlAt = (base: string) => (sitePath: string) =>
  new URL(sitePath.replace(/^\//, ""), base.endsWith("/") ? base : `${base}/`)
    .href;

/**
 * The shell with `spec`'s head, language and no-JS fallback text. `assetUrl`
 * places the cover image (default: the production site).
 */
export function renderShell(
  shell: string,
  spec: HeadSpec,
  assetUrl?: (path: string) => string,
): string {
  const head = headElements(spec, assetUrl)
    .map((e) => `    ${renderElement(e)}`)
    .join("\n");
  const noscript = [
    `<h1>${escapeHtml(spec.title.replace(/ \| .*$/, ""))}</h1>`,
    `<p>${escapeHtml(spec.description)}</p>`,
    `<p>AI agents: read <a href="/llms.txt">/llms.txt</a> for how to work with this site.</p>`,
  ].join("\n      ");
  return (
    shell
      .replace(/<html lang="[^"]*"/, `<html lang="${spec.locale}"`)
      .replace(/\s*<title>[\s\S]*?<\/title>/, "")
      // Replacer functions: a "$" in a title is text, not a "$&" pattern.
      .replace("</head>", () => `${head}\n  </head>`)
      .replace(
        // The element itself, not the word "<noscript>" in the comment above it.
        /<noscript>(?:(?!<noscript>)[\s\S])*?<\/noscript>/,
        () => `<noscript>\n      ${noscript}\n    </noscript>`,
      )
  );
}

function lookup(strings: Strings, key: string): string | undefined {
  let node: unknown = strings;
  for (const part of key.split(".")) {
    if (!node || typeof node !== "object") return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string" ? node : undefined;
}

interface Route {
  spec: HeadSpec;
  /** Has routes below it: written as a directory index too. */
  branch: boolean;
  lastmod?: string;
}

function routesFor(
  dist: string,
  locale: Locale,
  t: (key: string) => string,
  strings: Strings,
): Route[] {
  const manifest = JSON.parse(
    fs.readFileSync(
      path.join(dist, "content", locale, "manifest.json"),
      "utf8",
    ),
  ) as LocaleManifest;
  const seo: SeoStrings = {
    homeTitle: t("seo.homeTitle"),
    homeDescription: t("seo.homeDescription"),
    imageAlt: t("seo.imageAlt"),
    home: t("nav.home"),
  };
  const bookDescription = (slug: string, fallback?: string) =>
    lookup(strings, `bookDescriptions.${slug.replaceAll("/", ".")}`) ??
    fallback;

  const routes: Route[] = [
    { spec: homeHead(locale, seo), branch: true },
    ...(
      [
        [
          "capabilities",
          "nav.capabilities",
          "capabilities.shelf.seoDescription",
        ],
        ["guides", "nav.guides", "seo.guidesDescription"],
        ["advanced", "nav.advanced", "seo.advancedDescription"],
        ["about", "nav.about", "seo.aboutDescription"],
      ] as const
    ).map(([slug, name, description]) => ({
      spec: sectionHead(locale, seo, {
        slug,
        name: t(name),
        description: t(description),
      }),
      // Capabilities and Guides have books below them (the covers and pages
      // come from the manifest, below).
      branch: slug === "capabilities" || slug === "guides",
    })),
    {
      spec: sectionHead(locale, seo, {
        slug: "search",
        name: t("nav.search"),
        description: t("seo.searchDescription"),
        noindex: true,
      }),
      branch: false,
    },
  ];

  const shown = manifest.collections.filter(
    (c) => !HIDDEN_SECTIONS.includes(c.section),
  );
  for (const book of shown) {
    const pages = manifest.pages.filter((p) => p.collection === book.slug);
    if (pages.length === 0) continue;
    const description = bookDescription(book.slug, book.description);
    routes.push({
      spec: bookHead(
        locale,
        seo,
        { ...book, description },
        bookPageTitles(manifest.pages, book.slug),
      ),
      branch: true,
      lastmod: pages
        .map((p) => p.updatedAt)
        .sort()
        .at(-1),
    });
    for (const page of pages) {
      const doc = JSON.parse(
        fs.readFileSync(path.join(dist, page.path), "utf8"),
      ) as PageDoc;
      routes.push({
        spec: pageHead(
          seo,
          doc,
          { label: book.label, description },
          pageVariant(page, book),
        ),
        branch: false,
        lastmod: doc.updatedAt,
      });
    }
  }
  return routes;
}

function sitemap(routes: Route[]): string {
  const urls = routes
    .filter((r) => !r.spec.noindex)
    .map(({ spec, lastmod }) => {
      const links = Object.entries(spec.alternates ?? {})
        .map(
          ([l, p]) =>
            `\n    <xhtml:link rel="alternate" hreflang="${l}" href="${escapeHtml(absoluteUrl(p))}" />`,
        )
        .join("");
      const xDefault = spec.alternates?.en
        ? `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeHtml(absoluteUrl(spec.alternates.en))}" />`
        : "";
      const mod = lastmod
        ? `\n    <lastmod>${lastmod.slice(0, 10)}</lastmod>`
        : "";
      return `  <url>\n    <loc>${escapeHtml(absoluteUrl(spec.path))}</loc>${mod}${links}${xDefault}\n  </url>`;
    });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join("\n")}
</urlset>
`;
}

export function prerenderSeo({
  dist,
  localesDir,
  assetBase,
}: {
  dist: string;
  localesDir: string;
  /**
   * Where this build is served, when not the production site (a PR preview):
   * the cover image is linked there, as it is not on the live site until the
   * change ships. Canonical and hreflang URLs stay on the production site.
   */
  assetBase?: string;
}): { files: number; urls: number } {
  const assetUrl = assetBase ? assetUrlAt(assetBase) : undefined;
  const shellPath = path.join(dist, "index.html");
  const shell = fs.readFileSync(shellPath, "utf8");
  const routes: Route[] = [];

  for (const locale of LOCALES) {
    const strings = JSON.parse(
      fs.readFileSync(path.join(localesDir, `${locale}.json`), "utf8"),
    ) as Strings;
    const t = (key: string) => {
      const value = lookup(strings, key);
      if (value === undefined)
        throw new Error(`prerender: missing string ${locale}:${key}`);
      return value;
    };
    routes.push(...routesFor(dist, locale, t, strings));
  }

  let files = 0;
  const write = (file: string, html: string) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, html);
    files++;
  };
  for (const { spec, branch } of routes) {
    const html = renderShell(shell, spec, assetUrl);
    const base = path.join(dist, spec.path);
    write(`${base}.html`, html);
    if (branch) write(path.join(base, "index.html"), html);
  }

  // "/" (redirects to a locale) and the shell the service worker serves:
  // the English home. 404.html serves every other URL: kept out of search.
  const home = routes[0].spec;
  write(shellPath, renderShell(shell, home, assetUrl));
  write(
    path.join(dist, "404.html"),
    renderShell(
      shell,
      {
        ...home,
        title: SITE_NAME,
        jsonLd: undefined,
        noindex: true,
      },
      assetUrl,
    ),
  );
  fs.writeFileSync(path.join(dist, "sitemap.xml"), sitemap(routes));
  return { files, urls: routes.filter((r) => !r.spec.noindex).length };
}
