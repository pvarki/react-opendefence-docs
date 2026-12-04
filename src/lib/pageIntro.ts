import type { Block } from "@shared/content-schema";

/** Longest lone opening paragraph still read as the page's description. */
const MAX_DESCRIPTION = 320;

/**
 * Splits a page's opening into header material: a lone `<hr>` (an Outline
 * divider under the title) is dropped, and a short single-paragraph opening
 * becomes the description shown under the title. The remaining blocks
 * render as the body.
 */
export function splitIntro(blocks: Block[]): {
  description?: string;
  body: Block[];
} {
  let start = 0;
  if (isRule(blocks[start])) start++;
  const first = blocks[start];
  const text = first?.type === "html" ? loneParagraph(first.html) : undefined;
  if (text && text.length <= MAX_DESCRIPTION) {
    return { description: text, body: blocks.slice(start + 1) };
  }
  return { body: blocks.slice(start) };
}

function isRule(block: Block | undefined): boolean {
  return block?.type === "html" && /^\s*<hr\s*\/?>\s*$/i.test(block.html);
}

/** The text of HTML that is exactly one plain `<p>`, else undefined. */
function loneParagraph(html: string): string | undefined {
  const match = /^\s*<p>([^<]*)<\/p>\s*$/i.exec(html);
  if (!match) return undefined;
  const text = new DOMParser()
    .parseFromString(match[1], "text/html")
    .body.textContent?.trim();
  return text || undefined;
}
