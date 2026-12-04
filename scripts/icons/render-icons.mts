#!/usr/bin/env tsx

/**
 * Renders the app icons from the brand mark (public/icons/mark.svg: the gold
 * crossed swords of public/icons/pvatk.png, traced to a vector):
 *
 *   pnpm icons:render
 *
 * - favicon.svg, favicon-32.png: the tab icon, a wine tile with the mark;
 * - icon-192.png, icon-512.png: the PWA's install and launcher icon;
 * - icon-512-maskable.png: full-bleed, the mark inside the maskable safe zone
 *   (a centred circle 80% wide), for Android's shaped icons;
 * - apple-touch-icon.png: full-bleed 180px; iOS rounds the corners itself.
 *
 * Re-run after changing the mark; the files are committed (the build does
 * not need a browser). Needs Playwright's Chromium.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const dir = path.join(root, "public", "icons");

const WINE = "#4b1d3a";
const mark = fs.readFileSync(path.join(dir, "mark.svg"), "utf8");
const [, mw, mh] = /viewBox="0 0 (\d+) (\d+)"/.exec(mark)!.map(Number);
const markPath = /<path[^>]*\/>/.exec(mark)![0];

/** A square icon, 100 units wide: the mark `scale` of its height, centred. */
function icon({ scale, radius }: { scale: number; radius: number }): string {
  const h = 100 * scale;
  const w = (h * mw) / mh;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="${radius}" fill="${WINE}"/>
  <svg x="${((100 - w) / 2).toFixed(2)}" y="${((100 - h) / 2).toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" viewBox="0 0 ${mw} ${mh}">${markPath}</svg>
</svg>
`;
}

const TILE = icon({ scale: 0.68, radius: 22 });
// Tab-sized: as much mark as the tile takes.
const FAVICON = icon({ scale: 0.8, radius: 18 });
const FULL = icon({ scale: 0.66, radius: 0 });
// Half-diagonal of the mark's box at 54%: ~0.37 of the width, inside the
// safe circle's 0.4.
const MASKABLE = icon({ scale: 0.54, radius: 0 });

const outputs: [file: string, svg: string, size: number][] = [
  ["favicon-32.png", FAVICON, 32],
  ["icon-192.png", TILE, 192],
  ["icon-512.png", TILE, 512],
  ["icon-512-maskable.png", MASKABLE, 512],
  ["apple-touch-icon.png", FULL, 180],
];

fs.writeFileSync(path.join(dir, "favicon.svg"), FAVICON);
console.log("public/icons/favicon.svg");

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, svg, size] of outputs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  );
  await page.screenshot({
    path: path.join(dir, file),
    type: "png",
    omitBackground: true,
  });
  console.log(`public/icons/${file}`);
}
await browser.close();
