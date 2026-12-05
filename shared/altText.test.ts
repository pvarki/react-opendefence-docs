import { describe, expect, it } from "vitest";
import { demoteH1, fillImgAlts, withAltText } from "./altText";
import type { PageDoc } from "./content-schema";

describe("fillImgAlts", () => {
  it("adds alt to images without one, and fills empty ones", () => {
    expect(fillImgAlts('<p><img src="a.webp"></p>', "Map")).toBe(
      '<p><img alt="Map" src="a.webp"></p>',
    );
    expect(fillImgAlts('<img alt="" src="a.webp">', "Map")).toBe(
      '<img alt="Map" src="a.webp">',
    );
  });

  it("keeps authored alt text and escapes the new one", () => {
    const authored = '<img src="a.webp" alt="The map view">';
    expect(fillImgAlts(authored, "Map")).toBe(authored);
    expect(fillImgAlts('<img src="a.webp">', 'Say "Yes" & go')).toBe(
      '<img alt="Say &quot;Yes&quot; &amp; go" src="a.webp">',
    );
    expect(fillImgAlts('<img src="a.webp">', "Price in $& and $$")).toBe(
      '<img alt="Price in $&amp; and $$" src="a.webp">',
    );
  });
});

describe("withAltText", () => {
  it("names slide images after their step, others after the page", () => {
    const doc = withAltText<Pick<PageDoc, "title" | "blocks">>({
      title: "Importing Server Connection",
      blocks: [
        { type: "html", html: '<img src="x.webp">' },
        { type: "image", src: "y.webp", alt: "" },
        {
          type: "slideset",
          source: "canonical",
          slides: [
            {
              title: "Open TAK Tracker",
              layout: "image-left",
              html: "",
              images: [{ src: "1.webp" }],
            },
            {
              layout: "image-left",
              html: "",
              images: [{ src: "2.webp" }, { src: "3.webp", alt: "Allow" }],
            },
          ],
        },
      ],
    });
    const [html, image, deck] = doc.blocks;
    expect(html).toMatchObject({
      html: expect.stringContaining('alt="Importing'),
    });
    expect(image).toMatchObject({ alt: "Importing Server Connection" });
    if (deck.type !== "slideset") throw new Error("not a slideset");
    expect(deck.slides[0].images[0].alt).toBe("Open TAK Tracker");
    expect(deck.slides[1].images.map((i) => i.alt)).toEqual([
      "Importing Server Connection (2) (1)",
      "Allow",
    ]);
  });
});

describe("demoteH1", () => {
  it("turns content h1s into h2s and leaves the rest", () => {
    expect(demoteH1('<h1 id="v">Guide Videos</h1><h2>x</h2>')).toBe(
      '<h2 id="v">Guide Videos</h2><h2>x</h2>',
    );
  });
});
