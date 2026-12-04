/**
 * Build step: the offline manifest of each locale (see shared/offline.ts).
 * Lists the images and files its shown books' pages use, plus the site's own
 * images and the developer docs, each with its size, so the app can tell
 * what is missing on a device and show real progress while it downloads.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { HIDDEN_SECTIONS } from "../../config/collections";
import type { LocaleManifest } from "../../shared/content-schema";
import {
  offlineCacheName,
  type OfflineAsset,
  type OfflineManifest,
} from "../../shared/offline";

/** Asset URLs in page JSON: image and PDF sources, and <img>/<a> in HTML. */
const ASSET_RE = /\/content\/(?:images|files)\/[^"'\\\s?#)]+/g;

/** Every file below `dir`, as site URLs ("/images/…"). */
function filesBelow(publicDir: string, dir: string): string[] {
  const root = path.join(publicDir, dir);
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) =>
      `/${path.relative(publicDir, path.join(e.parentPath, e.name))}`
        .split(path.sep)
        .join("/"),
    )
    .sort();
}

export function buildOfflineManifest(
  /** Where the content and site files are: public/ (or dist/). */
  publicDir: string,
  locale: string,
): OfflineManifest {
  const manifest = JSON.parse(
    fs.readFileSync(
      path.join(publicDir, "content", locale, "manifest.json"),
      "utf8",
    ),
  ) as LocaleManifest;
  const shown = new Set(
    manifest.collections
      .filter((c) => !HIDDEN_SECTIONS.includes(c.section))
      .map((c) => c.slug),
  );

  const urls = new Set<string>();
  for (const page of manifest.pages) {
    if (!shown.has(page.collection)) continue;
    const file = path.join(publicDir, page.path);
    if (!fs.existsSync(file)) continue;
    for (const match of fs.readFileSync(file, "utf8").matchAll(ASSET_RE)) {
      urls.add(match[0]);
    }
  }
  const pageAssets = [...urls].sort();
  const siteAssets = [
    ...filesBelow(publicDir, "images"),
    // Their manifests are precached already.
    ...filesBelow(publicDir, "api-specs"),
    ...filesBelow(publicDir, "release-docs"),
  ].filter((url) => !url.endsWith("/manifest.json"));

  const assets: OfflineAsset[] = [];
  for (const url of [...pageAssets, ...siteAssets]) {
    if (!offlineCacheName(url)) continue;
    const file = path.join(publicDir, decodeURI(url));
    if (!fs.existsSync(file)) continue;
    assets.push({ url, bytes: fs.statSync(file).size });
  }

  const version = createHash("sha256")
    .update(assets.map((a) => `${a.url} ${a.bytes}`).join("\n"))
    .digest("hex")
    .slice(0, 12);
  return {
    version,
    bytes: assets.reduce((sum, a) => sum + a.bytes, 0),
    assets,
  };
}
