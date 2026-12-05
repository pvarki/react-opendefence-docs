/**
 * Alt text for every image of a page. Outline exports screenshots without
 * any, so each one gets the nearest words that say what it shows: a slide's
 * image its step title, any other image the page title. Authored alt text
 * is kept. (Also demotes content <h1>s: see demoteH1.)
 */
import type { Block, PageDoc } from "./content-schema";

const escapeAttr = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const IMG = /<img\b[^>]*>/gi;
const ALT = /\salt\s*=\s*("([^"]*)"|'([^']*)'|[^\s>]+)/i;

/** Gives each <img> in an HTML fragment that has no (or an empty) alt one. */
export function fillImgAlts(html: string, alt: string): string {
  if (!html.includes("<img")) return html;
  return html.replace(IMG, (tag) => {
    const found = ALT.exec(tag);
    if (found && (found[2] ?? found[3] ?? found[1]).trim()) return tag;
    const bare = found ? tag.replace(ALT, "") : tag;
    // A replacer function: a "$" in the alt text is text, not a pattern.
    return bare.replace(/^<img\b/i, () => `<img alt="${escapeAttr(alt)}"`);
  });
}

function blockWithAlts(block: Block, pageTitle: string): Block {
  switch (block.type) {
    case "html":
      return { ...block, html: demoteH1(fillImgAlts(block.html, pageTitle)) };
    case "image":
      return block.alt.trim()
        ? block
        : { ...block, alt: block.caption?.trim() || pageTitle };
    case "slideset":
      return {
        ...block,
        slides: block.slides.map((slide, i) => {
          const name = slide.title?.trim() || `${pageTitle} (${i + 1})`;
          const many = slide.images.length > 1;
          return {
            ...slide,
            html: fillImgAlts(slide.html, name),
            images: slide.images.map((image, j) =>
              image.alt?.trim()
                ? image
                : { ...image, alt: many ? `${name} (${j + 1})` : name },
            ),
          };
        }),
      };
    default:
      return block;
  }
}

export function withAltText<T extends Pick<PageDoc, "title" | "blocks">>(
  doc: T,
): T {
  return {
    ...doc,
    blocks: doc.blocks.map((b) => blockWithAlts(b, doc.title)),
  };
}

/**
 * Content <h1>s become <h2>s: the page title is the page's one <h1>, and
 * Outline lets authors start a section with a top-level heading.
 */
export function demoteH1(html: string): string {
  return html.includes("<h1")
    ? html.replace(/<(\/?)h1(?=[\s>])/gi, "<$1h2")
    : html;
}
