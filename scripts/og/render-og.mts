#!/usr/bin/env tsx

/**
 * Renders the link-preview cover (Open Graph / X card) in the landing page's
 * design, one per locale, into public/og/cover-<locale>.png (1200×630):
 *
 *   pnpm og:render
 *
 * The hero's ingredients: its topographic artwork and glow, Inter, the
 * products in the eyebrow, the
 * "Modern <first rotating item> to your unit." headline and the subtitle's
 * first sentence in the locale's words, the product logos, and a shot of the
 * reader (public/images/onboarding/docs.webp). Re-run after changing any of
 * them; the PNGs are committed (the build does not need a browser).
 * Needs Playwright's Chromium (`pnpm exec playwright install chromium`).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { LOCALES } from "../../shared/content-schema";
import { OG_IMAGE } from "../../shared/seo";
import {
  TOPO_MAJOR,
  TOPO_MINOR,
  TOPO_VIEWBOX,
} from "../../src/components/home/topoPaths";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const outDir = path.join(root, "public", "og");

const dataUrl = (file: string, type: string) =>
  `data:${type};base64,${fs.readFileSync(path.join(root, file)).toString("base64")}`;

const FONT = dataUrl(
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  "font/woff2",
);
const FONT_EXT = dataUrl(
  "node_modules/@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2",
  "font/woff2",
);
const MONO = dataUrl(
  "node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2",
  "font/woff2",
);
const LOGO = dataUrl("public/icons/pvatk.png", "image/png");
const SHOT = dataUrl("public/images/onboarding/docs.webp", "image/webp");
const PRODUCTS = [
  dataUrl("public/images/taklogo.webp", "image/webp"),
  dataUrl("public/images/mtxlogo.svg", "image/svg+xml"),
  dataUrl("public/images/matrixlogo.svg", "image/svg+xml"),
  dataUrl("public/images/cryptpadlogo.svg", "image/svg+xml"),
];

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function html(home: {
  titlePrefix: string;
  titleItems: string[];
  titleSuffix: string;
  subtitle: string;
}) {
  const lead = home.subtitle.split(/(?<=\.)\s/)[0];
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Inter; src: url(${FONT}) format("woff2"); font-weight: 100 900; unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }
@font-face { font-family: Inter; src: url(${FONT_EXT}) format("woff2"); font-weight: 100 900; unicode-range: U+0100-024F, U+1E00-1EFF; }
@font-face { font-family: Mono; src: url(${MONO}) format("woff2"); font-weight: 100 800; }
* { box-sizing: border-box; margin: 0; }
html, body { width: ${OG_IMAGE.width}px; height: ${OG_IMAGE.height}px; }
body { position: relative; overflow: hidden; background: #161416; color: #f3eff2;
  font-family: Inter, sans-serif; -webkit-font-smoothing: antialiased; }
.glow { position: absolute; inset: 0; background:
  radial-gradient(ellipse 70% 95% at 100% 0%, #3a1229, transparent 70%),
  radial-gradient(closest-side, rgb(222 108 166 / .16), transparent) 840px 160px / 560px 560px no-repeat; }
.topo { position: absolute; inset: 0; width: 100%; height: 100%;
  -webkit-mask-image: linear-gradient(to left, black 30%, transparent 85%); }
.shot { position: absolute; left: 676px; top: 120px; width: 760px; border-radius: 14px;
  border: 1px solid #3d383c; box-shadow: 0 40px 80px rgb(0 0 0 / .55), 0 0 0 6px rgb(255 255 255 / .02);
  -webkit-mask-image: linear-gradient(to bottom, black 62%, transparent 98%); }
.left { position: absolute; left: 72px; top: 64px; bottom: 60px; width: 560px;
  display: flex; flex-direction: column; }
.brand { display: flex; align-items: center; gap: 14px; font-size: 24px; font-weight: 650;
  letter-spacing: -0.01em; }
.brand img { width: 44px; height: 44px; border-radius: 10px; }
.eyebrow { margin-top: 64px; font-family: Mono, monospace; font-size: 15px; letter-spacing: .14em;
  text-transform: uppercase; color: #de6ca6; }
h1 { margin-top: 16px; font-size: 64px; line-height: 1.02; font-weight: 680; letter-spacing: -0.035em; }
h1 span { display: block; width: max-content; white-space: nowrap; }
h1 .hl { color: #de6ca6; }
p { margin-top: 22px; font-size: 23px; line-height: 1.4; color: #a49ca2; max-width: 540px; }
.products { margin-top: auto; display: flex; gap: 12px; align-items: center; }
.products span { display: flex; width: 52px; height: 52px; align-items: center; justify-content: center;
  border-radius: 12px; border: 1px solid #353135; background: rgb(31 29 31 / .85); }
.products img { width: 32px; height: 32px; object-fit: contain; }
.url { position: absolute; right: 56px; top: 74px; font-family: Mono, monospace; font-size: 15px;
  letter-spacing: .08em; color: #938b91; }
</style></head><body>
<div class="glow"></div>
<svg class="topo" viewBox="${TOPO_VIEWBOX}" preserveAspectRatio="xMaxYMid slice">
  <defs><pattern id="g" width="80" height="80" patternUnits="userSpaceOnUse">
    <path d="M80 0H0V80" fill="none" stroke="rgb(255 255 255 / .04)" /></pattern></defs>
  <rect width="100%" height="100%" fill="url(#g)" />
  <path d="${TOPO_MINOR}" fill="none" stroke="rgb(118 48 82 / .6)" stroke-width="1" />
  <path d="${TOPO_MAJOR}" fill="none" stroke="#b04876" stroke-width="1.5" />
</svg>
<img class="shot" src="${SHOT}" alt="">
<div class="url">docs.opendefence.fi</div>
<div class="left">
  <div class="brand"><img src="${LOGO}" alt="">OpenDefence Docs</div>
  <div class="eyebrow">Deploy App · TAK · MediaMTX · Matrix · CryptPad</div>
  <h1 id="h"><span>${esc(home.titlePrefix)}</span><span class="hl">${esc(home.titleItems[0])}</span><span>${esc(home.titleSuffix)}</span></h1>
  <p>${esc(lead)}</p>
  <div class="products">
    <span><img src="${LOGO}" alt=""></span>
    ${PRODUCTS.map((src) => `<span><img src="${src}" alt=""></span>`).join("")}
  </div>
</div>
<script>
  // Like the hero's headline: scale down (never up) so the longest line fits.
  document.fonts.ready.then(() => {
    const h = document.getElementById("h");
    const widest = Math.max(...[...h.children].map((s) => s.getBoundingClientRect().width));
    const size = Math.min(64, Math.floor((64 * 540) / widest));
    h.style.fontSize = size + "px";
    document.body.dataset.ready = "1";
  });
</script>
</body></html>`;
}

fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: OG_IMAGE.width, height: OG_IMAGE.height },
});
for (const locale of LOCALES) {
  const strings = JSON.parse(
    fs.readFileSync(
      path.join(root, "src", "locales", `${locale}.json`),
      "utf8",
    ),
  );
  await page.setContent(html(strings.home));
  await page.waitForSelector("body[data-ready]");
  const file = path.join(outDir, `cover-${locale}.png`);
  await page.screenshot({ path: file, type: "png" });
  console.log(path.relative(root, file));
}
await browser.close();
