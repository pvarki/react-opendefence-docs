import type { Block, PageDoc } from "@shared/content-schema";

/**
 * A page as Markdown, for "Copy page": what a reader pastes into an LLM or a
 * message. Steps of a guide become numbered sections with their screenshot.
 * Relative links and images are made absolute against the page's `url`
 * (an "#anchor" stays on the page), or `origin` where there is none.
 */
export function pageMarkdown(
  doc: Pick<PageDoc, "title" | "blocks">,
  { origin, url }: { origin: string; url?: string },
): string {
  const parts = [`# ${doc.title}`];
  if (url) parts.push(`Source: ${url}`);
  for (const block of doc.blocks) {
    const md = blockMarkdown(block, url ?? origin).trim();
    if (md) parts.push(md);
  }
  return `${parts.join("\n\n")}\n`;
}

function blockMarkdown(block: Block, origin: string): string {
  switch (block.type) {
    case "html":
      return htmlToMarkdown(block.html, origin);
    case "slideset":
      return block.slides
        .map((slide, i) => {
          const heading = `## ${i + 1}. ${slide.title ?? `Step ${i + 1}`}`;
          const images = slide.images.map(
            (img) =>
              `![${img.alt ?? slide.title ?? ""}](${abs(img.src, origin)})`,
          );
          return [heading, htmlToMarkdown(slide.html, origin), ...images]
            .filter(Boolean)
            .join("\n\n");
        })
        .join("\n\n");
    case "image":
      return `![${block.alt}](${abs(block.src, origin)})${
        block.caption ? `\n\n*${block.caption}*` : ""
      }`;
    case "code": {
      const code = new DOMParser()
        .parseFromString(block.html, "text/html")
        .body.textContent?.replace(/\n+$/, "");
      return fence(code ?? "", block.lang);
    }
    case "mermaid":
      return fence(block.code, "mermaid");
    case "youtube":
      return `[${block.title ?? "Video"}](https://www.youtube.com/watch?v=${block.videoId})`;
    case "pdf":
      return `[${block.title ?? "PDF"}](${abs(block.src, origin)})`;
  }
}

function fence(code: string, lang: string): string {
  const ticks = code.includes("```") ? "````" : "```";
  return `${ticks}${lang}\n${code}\n${ticks}`;
}

function abs(href: string, origin: string): string {
  try {
    return new URL(href, origin).href;
  } catch {
    return href;
  }
}

/** Build-time-sanitized HTML (headings, lists, inline marks, links) → Markdown. */
export function htmlToMarkdown(html: string, origin: string): string {
  const body = new DOMParser().parseFromString(html, "text/html").body;
  return blocks(body, origin)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function blocks(parent: Node, origin: string, depth = 0): string {
  let out = "";
  for (const node of Array.from(parent.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = squash(node.textContent ?? "");
      if (text.trim()) out += text;
      continue;
    }
    if (!(node instanceof Element)) continue;
    const tag = node.tagName.toLowerCase();
    const heading = /^h([1-6])$/.exec(tag);
    if (heading) {
      out += `\n\n${"#".repeat(Number(heading[1]))} ${inline(node, origin).trim()}\n\n`;
    } else if (tag === "p") {
      out += `\n\n${inline(node, origin).trim()}\n\n`;
    } else if (tag === "ul" || tag === "ol") {
      out += `\n\n${list(node, origin, depth)}\n\n`;
    } else if (tag === "pre") {
      out += `\n\n${fence(node.textContent?.replace(/\n+$/, "") ?? "", "")}\n\n`;
    } else if (tag === "blockquote") {
      const quoted = blocks(node, origin, depth)
        .trim()
        .split("\n")
        .map((line) => (line ? `> ${line}` : ">"))
        .join("\n");
      out += `\n\n${quoted}\n\n`;
    } else if (tag === "hr") {
      out += "\n\n---\n\n";
    } else if (tag === "table") {
      const rows = Array.from(node.querySelectorAll("tr")).map(
        (tr) =>
          `| ${Array.from(tr.children)
            .map((cell) => inline(cell, origin).trim())
            .join(" | ")} |`,
      );
      if (rows.length > 1) {
        const cols = node.querySelector("tr")?.children.length ?? 1;
        rows.splice(1, 0, `|${" --- |".repeat(cols)}`);
      }
      out += `\n\n${rows.join("\n")}\n\n`;
    } else if (["div", "section", "figure", "details"].includes(tag)) {
      out += `\n\n${blocks(node, origin, depth)}\n\n`;
    } else {
      out += inline(node, origin);
    }
  }
  return out;
}

function list(el: Element, origin: string, depth: number): string {
  const ordered = el.tagName.toLowerCase() === "ol";
  const pad = "  ".repeat(depth);
  return Array.from(el.children)
    .filter((li) => li.tagName.toLowerCase() === "li")
    .map((li, i) => {
      const marker = ordered ? `${i + 1}.` : "-";
      let text = "";
      let nested = "";
      for (const child of Array.from(li.childNodes)) {
        const tag = child instanceof Element ? child.tagName.toLowerCase() : "";
        if (tag === "ul" || tag === "ol") {
          nested += `\n${list(child as Element, origin, depth + 1)}`;
        } else if (tag === "p") {
          text += `${inline(child as Element, origin).trim()} `;
        } else {
          text += inlineNode(child, origin);
        }
      }
      return `${pad}${marker} ${text.trim()}${nested}`;
    })
    .join("\n");
}

function inline(el: Element, origin: string): string {
  return Array.from(el.childNodes)
    .map((n) => inlineNode(n, origin))
    .join("");
}

function inlineNode(node: Node, origin: string): string {
  if (node.nodeType === Node.TEXT_NODE) return squash(node.textContent ?? "");
  if (!(node instanceof Element)) return "";
  const tag = node.tagName.toLowerCase();
  const inner = () => inline(node, origin);
  switch (tag) {
    case "strong":
    case "b":
      return wrap(inner(), "**");
    case "em":
    case "i":
      return wrap(inner(), "*");
    case "code":
      return `\`${node.textContent ?? ""}\``;
    case "br":
      return "\n";
    case "a": {
      const href = node.getAttribute("href");
      const text = inner().trim();
      return href ? `[${text || href}](${abs(href, origin)})` : text;
    }
    case "img": {
      const src = node.getAttribute("src");
      return src
        ? `![${node.getAttribute("alt") ?? ""}](${abs(src, origin)})`
        : "";
    }
    default:
      return inner();
  }
}

function wrap(text: string, mark: string): string {
  const trimmed = text.trim();
  if (!trimmed) return text;
  const lead = text.match(/^\s*/)?.[0] ?? "";
  const tail = text.match(/\s*$/)?.[0] ?? "";
  return `${lead}${mark}${trimmed}${mark}${tail}`;
}

function squash(text: string): string {
  return text.replace(/\s+/g, " ");
}
