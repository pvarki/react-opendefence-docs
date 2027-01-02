import { describe, expect, it } from "vitest";
import { extractCanonicalSlideset } from "./canonical";

describe("extractCanonicalSlideset", () => {
  it("returns the doc unchanged when no META marker is present", () => {
    const input = "# Title\n\n## A heading\n\nProse.\n";
    const result = extractCanonicalSlideset(input);
    expect(result.slideset).toBeUndefined();
    expect(result.markdown).toBe(input);
  });

  it("consumes H2 steps and returns the intro without the META line", () => {
    const input = [
      "# Page Title",
      "",
      "META: slides",
      "",
      "Intro prose stays.",
      "",
      "## Step one",
      "",
      '![first](/img/1.webp " =100x200")',
      "",
      "Do the first thing.",
      "",
      "## Step two",
      "",
      "No image here.",
      "",
    ].join("\n");

    const { markdown, slideset } = extractCanonicalSlideset(input);

    expect(markdown).toContain("# Page Title");
    expect(markdown).toContain("Intro prose stays.");
    expect(markdown).not.toContain("META: slides");
    expect(markdown).not.toContain("## Step one");

    expect(slideset?.source).toBe("canonical");
    expect(slideset?.slides).toHaveLength(2);
    expect(slideset?.slides[0]).toEqual({
      title: "Step one",
      layout: "image-bottom",
      bodyMarkdown: "Do the first thing.",
      imageRefs: ["/img/1.webp"],
    });
    expect(slideset?.slides[1]).toEqual({
      title: "Step two",
      layout: "text",
      bodyMarkdown: "No image here.",
      imageRefs: [],
    });
  });

  it("works without any intro before the first H2", () => {
    const input = ["META: slides", "## Only step", "Body."].join("\n");
    const { markdown, slideset } = extractCanonicalSlideset(input);
    expect(markdown.trim()).toBe("");
    expect(slideset?.slides).toHaveLength(1);
    expect(slideset?.slides[0].title).toBe("Only step");
  });

  it("accepts 'META: slideset' and is case-insensitive", () => {
    for (const marker of ["META: slideset", "meta: Slides", "META:slides"]) {
      const input = [marker, "## S", "x"].join("\n");
      expect(extractCanonicalSlideset(input).slideset).toBeDefined();
    }
  });

  it("only treats the marker as canonical before the first H2", () => {
    const input = ["# T", "", "## H2", "", "META: slides", ""].join("\n");
    const result = extractCanonicalSlideset(input);
    expect(result.slideset).toBeUndefined();
    expect(result.markdown).toBe(input);
  });

  it("drops only the marker when there are no H2 steps", () => {
    const input = ["# T", "", "META: slides", "", "Just prose."].join("\n");
    const { markdown, slideset } = extractCanonicalSlideset(input);
    expect(slideset).toBeUndefined();
    expect(markdown).not.toContain("META: slides");
    expect(markdown).toContain("Just prose.");
  });

  it("uses only the FIRST image of a step as the slide image", () => {
    const input = [
      "META: slides",
      "## Step",
      "![a](/img/a.webp)",
      "Text between.",
      "![b](/img/b.webp)",
    ].join("\n");
    const { slideset } = extractCanonicalSlideset(input);
    expect(slideset?.slides[0].imageRefs).toEqual(["/img/a.webp"]);
    expect(slideset?.slides[0].bodyMarkdown).toContain("![b](/img/b.webp)");
  });
});

describe("extractCanonicalSlideset step markers", () => {
  const step = (...lines: string[]) =>
    extractCanonicalSlideset(["META: slides", "## Step", ...lines].join("\n"))
      .slideset!.slides[0];

  it("reads a tap line as fractions and removes it", () => {
    const slide = step("meta : TAP : 27.9% 36.225%", "", "Tap it.");
    expect(slide.tap).toEqual({ x: 0.279, y: 0.3623 });
    expect(slide.bodyMarkdown).toBe("Tap it.");
    expect(step("META:tap:0%100%").tap).toEqual({ x: 0, y: 1 });
  });

  it("keeps a malformed or out-of-range tap line in the text", () => {
    for (const line of [
      "META: tap: 27.9 36.2",
      "META: tap: -1% 5%",
      "META: tap: 100.01% 5%",
      "META: tap: 5% 101%",
    ]) {
      const slide = step(line);
      expect(slide.tap).toBeUndefined();
      expect(slide.bodyMarkdown).toBe(line);
    }
  });

  it("takes the first of two tap lines and removes both", () => {
    const slide = step("META: tap: 10% 20%", "META: tap: 30% 40%", "Text.");
    expect(slide.tap).toEqual({ x: 0.1, y: 0.2 });
    expect(slide.bodyMarkdown).toBe("Text.");
  });

  it("takes the first guide line that links to a site page", () => {
    const slide = step(
      "Text.",
      "META: guide: [Unsynced](/doc/unsynced-Ab12Cd34)",
      "META: guide: [Elsewhere](https://x.getoutline.com/doc/a-Ab12Cd34)",
      "Meta: Guide: [Second choice](/en/guides/tak-guide/users-V110s1QF2l#add)",
      "META: guide: [Third](/en/deploy-app/other)",
    );
    expect(slide.link).toEqual({
      label: "Second choice",
      href: "/en/guides/tak-guide/users-V110s1QF2l#add",
    });
    expect(slide.bodyMarkdown).toBe("Text.");
  });

  it("removes a guide line that is not one link, without a button", () => {
    for (const rest of [
      "Full guide: Managing Users",
      "See [Users](/en/a/b)",
      "[ ](/en/a/b)",
      "[x](javascript:alert(1))",
      "[x](data:text/html,1)",
      "[x](//evil.com/a)",
      "",
    ]) {
      const slide = step("Text.", `META: guide: ${rest}`);
      expect(slide.link).toBeUndefined();
      expect(slide.bodyMarkdown).toBe("Text.");
    }
  });

  it("reads clip links and removes every one of them", () => {
    const slide = step(
      "![p](/img/p.webp)",
      "",
      '[a.mp4 123](/content/clips/0123456789abcdef.MP4 "a title")',
      "",
      "[b](/content/clips/fedcba9876543210.mp4)",
      "",
      "Text with a [link](/en/a/b).",
    );
    expect(slide.clip).toBe("/content/clips/0123456789abcdef.MP4");
    expect(slide.imageRefs).toEqual(["/img/p.webp"]);
    expect(slide.bodyMarkdown).toBe("Text with a [link](/en/a/b).");
  });

  it("reads a clip link whose label holds brackets", () => {
    const slide = step("[clip[1].mp4](/content/clips/abc.mp4)", "T");
    expect(slide.clip).toBe("/content/clips/abc.mp4");
    expect(slide.bodyMarkdown).toBe("T");
  });

  it("leaves other mp4 links and pictures alone", () => {
    const body = [
      "[video](/content/files/abc.mp4)",
      "[video](https://example.com/content/clips/abc.mp4)",
    ];
    const slide = step(...body);
    expect(slide.clip).toBeUndefined();
    expect(slide.bodyMarkdown).toBe(body.join("\n"));
    expect(step("![p](/content/clips/abc.mp4)").clip).toBeUndefined();
    expect(step("![p[1]](/content/clips/abc.mp4)").clip).toBeUndefined();
    const linked = step("[![p](/img/p.webp)](/content/clips/abc.mp4)");
    expect(linked.clip).toBeUndefined();
    expect(linked.imageRefs).toEqual(["/img/p.webp"]);
  });

  it("adds no fields to a step without markers", () => {
    expect(Object.keys(step("Body."))).toEqual([
      "title",
      "layout",
      "bodyMarkdown",
      "imageRefs",
    ]);
  });
});
