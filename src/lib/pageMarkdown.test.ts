import { describe, expect, it } from "vitest";
import type { Block } from "@shared/content-schema";
import { htmlToMarkdown, pageMarkdown } from "@/lib/pageMarkdown";
import { splitIntro } from "@/lib/pageIntro";

const ORIGIN = "https://docs.example.org";

describe("htmlToMarkdown", () => {
  it("keeps headings, paragraphs and inline marks", () => {
    expect(
      htmlToMarkdown(
        '<h2>Setup</h2><p>Press <strong>Login</strong> and see <a href="/en/x">this</a>.</p>',
        ORIGIN,
      ),
    ).toBe(
      "## Setup\n\nPress **Login** and see [this](https://docs.example.org/en/x).",
    );
  });

  it("writes nested lists with markers", () => {
    expect(
      htmlToMarkdown(
        "<ul><li>One<ul><li>Inner</li></ul></li><li><p>Two</p></li></ul><ol><li>First</li></ol>",
        ORIGIN,
      ),
    ).toBe("- One\n  - Inner\n- Two\n\n1. First");
  });
});

describe("pageMarkdown", () => {
  it("numbers a guide's steps and makes images absolute", () => {
    const blocks: Block[] = [
      { type: "html", html: '<p>Intro: <a href="#ios">iOS</a>.</p>' },
      {
        type: "slideset",
        source: "canonical",
        slides: [
          {
            title: "Open your invite",
            layout: "image-left",
            html: "<p>Scan the code.</p>",
            images: [{ src: "/images/a.png", alt: "Invite" }],
          },
          { layout: "text", html: "<p>Done.</p>", images: [] },
        ],
      },
    ];
    expect(
      pageMarkdown(
        { title: "Joining", blocks },
        { origin: ORIGIN, url: `${ORIGIN}/en/joining` },
      ),
    ).toBe(
      [
        "# Joining",
        `Source: ${ORIGIN}/en/joining`,
        `Intro: [iOS](${ORIGIN}/en/joining#ios).`,
        "## 1. Open your invite\n\nScan the code.\n\n![Invite](https://docs.example.org/images/a.png)",
        "## 2. Step 2\n\nDone.",
      ].join("\n\n") + "\n",
    );
  });
});

describe("splitIntro", () => {
  const deck: Block = {
    type: "slideset",
    source: "canonical",
    slides: [{ layout: "text", html: "<p>x</p>", images: [] }],
  };

  it("drops a lone divider under the title", () => {
    expect(splitIntro([{ type: "html", html: "<hr>" }, deck])).toEqual({
      body: [deck],
    });
  });

  it("lifts a short lone paragraph into the description", () => {
    expect(
      splitIntro([
        { type: "html", html: "<p>Back up your &amp; data.</p>" },
        deck,
      ]),
    ).toEqual({ description: "Back up your & data.", body: [deck] });
  });

  it("leaves a paragraph with markup or more content in the body", () => {
    const rich: Block = { type: "html", html: "<p>See <a href='/x'>x</a></p>" };
    const long: Block = { type: "html", html: "<p>a</p><p>b</p>" };
    expect(splitIntro([rich, deck]).body).toEqual([rich, deck]);
    expect(splitIntro([long]).description).toBeUndefined();
  });
});
