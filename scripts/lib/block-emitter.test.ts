import { describe, expect, it } from "vitest";
import {
  emitBlocks,
  renderInlineMarkdown,
  type EmitContext,
} from "./block-emitter";
import {
  BlockSchema,
  HeadingSchema,
  type Block,
} from "../../shared/content-schema";

const ctx = (
  imageDims: Record<string, { width?: number; height?: number }> = {},
): EmitContext => ({
  locale: "en",
  collectionSlug: "deploy-app",
  imageDims: new Map(Object.entries(imageDims)),
});

const blockTypes = (blocks: Block[]): string[] => blocks.map((b) => b.type);

describe("emitBlocks end-to-end", () => {
  const FIXTURE = [
    "# Page Title",
    "",
    "(This tab is under development)",
    "",
    "---",
    "",
    "* Translations:",
    "  * en: [X](/doc/foo-Ab12Cd34)",
    "  * fi: [X](/doc/bar-Ef56Gh78)",
    "",
    "---",
    "",
    "Intro with an [external](https://example.com) link and <script>alert(1)</script> tag.",
    "",
    "## Section One",
    "",
    "Some prose.",
    "",
    "```bash",
    'echo "hello"',
    "```",
    "",
    '![A screenshot](/content/images/en/attachments/abc.webp " =100x200")',
    "",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "",
    "[Manual 123](/content/images/en/attachments/file.pdf)",
    "",
    "### Sub Section",
    "",
    "```markdown",
    "# Slide 1",
    "- step one",
    "[pic1]",
    "---",
    "# Slide 2",
    "[layout: split]",
    "- step two",
    "[pic2]",
    "```",
    "",
    "After-slides prose.",
    "",
    "---",
    "",
    "---",
    "",
    "---",
    "",
    "## Pictures:",
    "",
    '* pic1![](/content/images/en/attachments/p1.webp " =10x20")',
    "* pic2![](/content/images/en/attachments/p2.webp)",
    "",
    "Dropped tail prose.",
    "",
  ].join("\n");

  it("emits blocks and headings that validate against the shared schemas", async () => {
    const { blocks, headings } = await emitBlocks(FIXTURE, ctx());
    for (const block of blocks) BlockSchema.parse(block);
    for (const heading of headings) HeadingSchema.parse(heading);
  });

  it("emits the exact block sequence", async () => {
    const { blocks } = await emitBlocks(FIXTURE, ctx());
    expect(blockTypes(blocks)).toEqual([
      "html", // intro + Section One heading + prose
      "code",
      "image",
      "youtube",
      "pdf",
      "html", // Sub Section heading
      "slideset",
      "html", // after-slides prose
    ]);
  });

  it("detects and removes the under-development marker", async () => {
    const { blocks, underDevelopment } = await emitBlocks(FIXTURE, ctx());
    expect(underDevelopment).toBe(true);
    const allHtml = blocks
      .filter((b) => b.type === "html")
      .map((b) => b.html)
      .join("");
    expect(allHtml.toLowerCase()).not.toContain("under development");
  });

  it("does not treat other wordings as the under-development marker", async () => {
    const { blocks, underDevelopment } = await emitBlocks(
      "Body\n\n(this page is under development)\n",
      ctx(),
    );
    expect(underDevelopment).toBe(false);
    expect(JSON.stringify(blocks)).toContain(
      "(this page is under development)",
    );
  });

  it("strips the marker in any letter case, also mid-sentence", async () => {
    const { blocks, underDevelopment } = await emitBlocks(
      "Body (THIS TAB IS UNDER DEVELOPMENT) text\n",
      ctx(),
    );
    expect(underDevelopment).toBe(true);
    expect(JSON.stringify(blocks).toLowerCase()).not.toContain(
      "under development",
    );
  });

  it("strips the first H1, the Translations block and the post-triple-HR tail", async () => {
    const { blocks } = await emitBlocks(FIXTURE, ctx());
    const allHtml = JSON.stringify(blocks);
    expect(allHtml).not.toContain("Page Title");
    expect(allHtml).not.toContain("Translations");
    expect(allHtml).not.toContain("Dropped tail prose");
    expect(allHtml).not.toContain("Pictures");
  });

  it("sanitizes HTML (script stripped) and marks external links", async () => {
    const { blocks } = await emitBlocks(FIXTURE, ctx());
    const intro = blocks[0];
    if (intro.type !== "html") throw new Error("expected html block");
    expect(intro.html).not.toContain("<script>");
    expect(intro.html).toContain('href="https://example.com"');
    expect(intro.html).toContain('target="_blank"');
    expect(intro.html).toContain('rel="noopener noreferrer"');
  });

  it("collects depth 2-3 headings with rehype-slug-matching ids", async () => {
    const { blocks, headings } = await emitBlocks(FIXTURE, ctx());
    expect(headings).toEqual([
      { depth: 2, text: "Section One", id: "section-one" },
      { depth: 3, text: "Sub Section", id: "sub-section" },
    ]);
    const intro = blocks[0];
    if (intro.type !== "html") throw new Error("expected html block");
    expect(intro.html).toContain('id="section-one"');
  });

  it("keeps same-named heading ids unique across an image", async () => {
    const input = [
      "## Android version",
      "",
      "### Settings",
      "",
      "![](/content/images/en/attachments/abc.webp)",
      "",
      "## iOS version",
      "",
      "### Settings",
      "",
      "## Settings",
      "",
    ].join("\n");
    const { blocks, headings } = await emitBlocks(input, ctx());
    expect(blockTypes(blocks)).toEqual(["html", "image", "html"]);
    expect(headings.map((h) => h.id)).toEqual([
      "android-version",
      "settings",
      "ios-version",
      "settings-1",
      "settings-2",
    ]);
    const second = blocks[2];
    if (second.type !== "html") throw new Error("expected html block");
    expect(second.html).toContain('<h3 id="settings-1"><a href="#settings-1">');
  });

  it("keeps slide body heading ids apart from the page's headings", async () => {
    const input = [
      "META: slides",
      "",
      "### Note",
      "",
      "## Step one",
      "",
      "### Note",
      "",
      "Body.",
      "",
    ].join("\n");
    const { blocks } = await emitBlocks(input, ctx());
    const slideset = blocks[1];
    if (slideset.type !== "slideset") throw new Error("expected slideset");
    expect(blocks[0]).toMatchObject({
      html: expect.stringContaining('id="note"'),
    });
    expect(slideset.slides[0].html).toContain('id="note-1"');
  });

  it("starts each page with fresh heading ids", async () => {
    const page = "## Settings\n\n![](/a.webp)\n\n## Settings\n";
    await emitBlocks(page, ctx());
    const { headings } = await emitBlocks(page, ctx());
    expect(headings.map((h) => h.id)).toEqual(["settings", "settings-1"]);
  });

  it("renders code fences with shiki (one-dark-pro)", async () => {
    const { blocks } = await emitBlocks(FIXTURE, ctx());
    const code = blocks[1];
    if (code.type !== "code") throw new Error("expected code block");
    expect(code.lang).toBe("bash");
    expect(code.html).toContain("shiki");
    expect(code.html).toContain("one-dark-pro");
    expect(code.html).toContain("<pre");
  });

  it("emits image blocks with dims parsed from Outline size titles", async () => {
    const { blocks } = await emitBlocks(FIXTURE, ctx());
    expect(blocks[2]).toEqual({
      type: "image",
      src: "/content/images/en/attachments/abc.webp",
      alt: "A screenshot",
      width: 100,
      height: 200,
    });
  });

  it("prefers measured dims from ctx.imageDims over size titles", async () => {
    const { blocks } = await emitBlocks(
      FIXTURE,
      ctx({
        "/content/images/en/attachments/abc.webp": { width: 640, height: 480 },
      }),
    );
    expect(blocks[2]).toMatchObject({ width: 640, height: 480 });
  });

  it("treats width-only Outline size titles as size, not caption", async () => {
    const { blocks } = await emitBlocks(
      '![](/content/images/en/attachments/abc.webp " =218x")\n',
      ctx(),
    );
    expect(blocks[0]).toEqual({
      type: "image",
      src: "/content/images/en/attachments/abc.webp",
      alt: "",
      width: 218,
    });
  });

  it("moves inline image size titles to width/height", async () => {
    const html = await renderInlineMarkdown(
      'Text ![](/a.webp " =469x366") and ![](/b.webp " =218x")',
    );
    expect(html).not.toContain("title=");
    expect(html).toContain('width="469" height="366"');
    expect(html).toContain('<img src="/b.webp" alt="" width="218">');
  });

  it("emits youtube and pdf blocks", async () => {
    const { blocks } = await emitBlocks(FIXTURE, ctx());
    expect(blocks[3]).toEqual({ type: "youtube", videoId: "dQw4w9WgXcQ" });
    expect(blocks[4]).toEqual({
      type: "pdf",
      src: "/content/images/en/attachments/file.pdf",
      title: "Manual", // trailing file-size digits stripped (old behavior)
    });
  });

  it("resolves the legacy slideset with rendered slide html and image dims", async () => {
    const { blocks } = await emitBlocks(
      FIXTURE,
      ctx({
        "/content/images/en/attachments/p1.webp": { width: 10, height: 20 },
      }),
    );
    const slideset = blocks[6];
    if (slideset.type !== "slideset") throw new Error("expected slideset");
    expect(slideset.source).toBe("legacy");
    expect(slideset.slides).toHaveLength(2);
    expect(slideset.slides[0].title).toBe("Slide 1");
    expect(slideset.slides[0].layout).toBe("image-bottom");
    expect(slideset.slides[0].html).toContain("step one");
    expect(slideset.slides[0].images).toEqual([
      { src: "/content/images/en/attachments/p1.webp", width: 10, height: 20 },
    ]);
    expect(slideset.slides[1].layout).toBe("image-right"); // split normalized
    expect(slideset.slides[1].images).toEqual([
      { src: "/content/images/en/attachments/p2.webp" },
    ]);
  });
});

describe("emitBlocks canonical slidesets", () => {
  it("emits intro html followed by the canonical slideset", async () => {
    const input = [
      "# Title",
      "",
      "META: slides",
      "",
      "Intro prose.",
      "",
      "## Step one",
      "",
      "![s](/img/1.webp)",
      "",
      "Body one.",
      "",
      "## Step two",
      "",
      "Body two.",
      "",
    ].join("\n");
    const { blocks } = await emitBlocks(input, ctx());
    expect(blockTypes(blocks)).toEqual(["html", "slideset"]);
    const slideset = blocks[1];
    if (slideset.type !== "slideset") throw new Error("expected slideset");
    expect(slideset.source).toBe("canonical");
    expect(slideset.slides.map((s) => s.title)).toEqual([
      "Step one",
      "Step two",
    ]);
    expect(slideset.slides[0].layout).toBe("image-bottom");
    expect(slideset.slides[1].layout).toBe("text");
  });

  it("renders trailing-space hard breaks, not before a slide caption", async () => {
    const input = [
      "META: slides",
      "",
      "Types:  ",
      "• Map Items",
      "",
      "## Step one",
      "",
      "![s](/img/1.webp)  ",
      "Caption line  ",
      "second line",
      "",
    ].join("\n");
    const { blocks } = await emitBlocks(input, ctx());
    const intro = blocks[0];
    if (intro.type !== "html") throw new Error("expected html block");
    expect(intro.html).toBe("<p>Types:<br>\n• Map Items</p>");
    const slideset = blocks[1];
    if (slideset.type !== "slideset") throw new Error("expected slideset");
    expect(slideset.slides[0].html).toBe(
      "<p>Caption line<br>\nsecond line</p>",
    );
  });

  it("does not collect consumed step headings into the TOC", async () => {
    const input = ["META: slides", "## Hidden step", "Body."].join("\n");
    const { headings } = await emitBlocks(input, ctx());
    expect(headings).toEqual([]);
  });
});

describe("emitBlocks edge cases", () => {
  it("merges contiguous prose into a single html block", async () => {
    const input = "Para one.\n\nPara two.\n\n> Quote.\n\n- list item\n";
    const { blocks } = await emitBlocks(input, ctx());
    expect(blockTypes(blocks)).toEqual(["html"]);
    const html = (blocks[0] as { html: string }).html;
    expect(html).toContain("Para one.");
    expect(html).toContain("<blockquote>");
    expect(html).toContain("<li>");
  });

  it("renders unknown code languages as plaintext", async () => {
    const input = "```nosuchlang\nfoo bar\n```\n";
    const { blocks } = await emitBlocks(input, ctx());
    const code = blocks[0];
    if (code.type !== "code") throw new Error("expected code block");
    expect(code.lang).toBe("plaintext");
    expect(code.html).toContain("foo bar");
  });

  it("treats youtu.be short links as youtube blocks", async () => {
    const input = "https://youtu.be/dQw4w9WgXcQ\n";
    const { blocks } = await emitBlocks(input, ctx());
    expect(blocks[0]).toEqual({ type: "youtube", videoId: "dQw4w9WgXcQ" });
  });

  it("leaves labeled links to non-pdf targets as prose", async () => {
    const input = "[Watch this](https://www.youtube.com/watch?v=dQw4w9WgXcQ)\n";
    const { blocks } = await emitBlocks(input, ctx());
    expect(blockTypes(blocks)).toEqual(["html"]);
  });

  it("reports underDevelopment=false for normal docs", async () => {
    const { underDevelopment } = await emitBlocks("# T\n\nHello.\n", ctx());
    expect(underDevelopment).toBe(false);
  });
});

describe("renderInlineMarkdown", () => {
  it("renders sanitized html with internal links untouched", async () => {
    const html = await renderInlineMarkdown(
      "See [internal](/en/docs/deploy-app/foo) and **bold**.",
    );
    expect(html).toContain('<a href="/en/docs/deploy-app/foo">');
    expect(html).not.toContain("target=");
    expect(html).toContain("<strong>bold</strong>");
  });
});

describe("emitBlocks story pages", () => {
  const page = (...lines: string[]) =>
    ["META: slides", "", ...lines].join("\n");
  const slidesOf = (blocks: Block[]) =>
    blocks.flatMap((b) => (b.type === "slideset" ? b.slides : []));

  it("writes tap, link and clip into the slide", async () => {
    const { blocks } = await emitBlocks(
      page(
        "## Step",
        "![id](/img/p.webp)",
        "[c.mp4](/content/clips/0123456789abcdef.mp4)",
        "META: tap: 27.92% 36.22%",
        "Text.",
        "META: guide: [Full guide](/en/deploy-app/users)",
      ),
      ctx(),
    );
    expect(slidesOf(blocks)[0]).toMatchObject({
      html: "<p>Text.</p>",
      images: [{ src: "/img/p.webp" }],
      tap: { x: 0.2792, y: 0.3622 },
      link: { label: "Full guide", href: "/en/deploy-app/users" },
      clip: "/content/clips/0123456789abcdef.mp4",
    });
    blocks.forEach((b) => BlockSchema.parse(b));
  });

  it("gives the first picture the slide's words as alt text", async () => {
    const markdown = page(
      "## Draw a corridor",
      "![id](/img/a.webp)",
      "![kept](/img/b.webp)",
      "",
      "HQ decides where the team's drones **may** fly, < 120 m",
      "& [more](/en/a/b).",
      "",
      "Tap New corridor.",
      "## No words",
      "![id](/img/c.webp)",
    );
    const { blocks } = await emitBlocks(markdown, {
      ...ctx(),
      storyAlt: true,
    });
    expect(slidesOf(blocks).map((s) => s.images[0].alt)).toEqual([
      "Draw a corridor. HQ decides where the team's drones may fly, < 120 m & more. Tap New corridor.",
      "No words",
    ]);
    const plain = await emitBlocks(markdown, ctx());
    expect(slidesOf(plain.blocks)[0].images[0]).toEqual({ src: "/img/a.webp" });
  });

  it("uses the text alone when the slide has no title", async () => {
    const { blocks } = await emitBlocks(
      [
        "```markdown",
        "Only text.",
        "[pic1]",
        "---",
        "More.",
        "```",
        "",
        "---",
        "",
        "---",
        "",
        "---",
        "",
        "* pic1![](/img/p.webp)",
      ].join("\n"),
      { ...ctx(), storyAlt: true },
    );
    expect(slidesOf(blocks)[0].images[0].alt).toBe("Only text.");
  });

  it("leaves the marker lines of a legacy slideset alone", async () => {
    const { blocks } = await emitBlocks(
      [
        "```markdown",
        "META: tap: 10% 20%",
        "META: guide: [Full guide](/en/deploy-app/users)",
        "[c.mp4](/content/clips/0123456789abcdef.mp4)",
        "---",
        "More.",
        "```",
      ].join("\n"),
      ctx(),
    );
    expect(blocks[0]).toMatchObject({ type: "slideset", source: "legacy" });
    const slide = slidesOf(blocks)[0];
    expect(slide).not.toHaveProperty("tap");
    expect(slide).not.toHaveProperty("link");
    expect(slide).not.toHaveProperty("clip");
    expect(slide.html).toContain("META: tap: 10% 20%");
    expect(slide.html).toContain("META: guide:");
    expect(slide.html).toContain('href="/content/clips/0123456789abcdef.mp4"');
  });

  it("ends the page with the credit lines above the first H2", async () => {
    const { blocks } = await emitBlocks(
      page(
        "META: credit: Map data © A & B <C>",
        "meta: Credit:   Second  ",
        "META: credit:",
        "## Step",
        "Text.",
        "META: credit: Not a credit",
      ),
      ctx(),
    );
    expect(blockTypes(blocks)).toEqual(["slideset", "html"]);
    expect(blocks[1]).toEqual({
      type: "html",
      html: '<p class="map-credit">Map data © A &amp; B &lt;C&gt;</p><p class="map-credit">Second</p>',
    });
    expect(slidesOf(blocks)[0].html).toContain("META: credit: Not a credit");
  });

  it("adds nothing to a page without the new lines", async () => {
    const { blocks } = await emitBlocks(
      page("Intro.", "## Step", "![a](/img/a.webp)", "Text."),
      ctx(),
    );
    expect(blocks).toEqual([
      { type: "html", html: "<p>Intro.</p>" },
      {
        type: "slideset",
        source: "canonical",
        slides: [
          {
            title: "Step",
            layout: "image-bottom",
            html: "<p>Text.</p>",
            images: [{ src: "/img/a.webp" }],
          },
        ],
      },
    ]);
  });
});
