import { describe, expect, it } from "vitest";
import {
  clip,
  describeBlocks,
  docTitle,
  headElements,
  homeHead,
  pageHead,
  pageVariant,
  plainText,
  type SeoStrings,
} from "./seo";

const S: SeoStrings = {
  homeTitle: "Guides for Deploy App, TAK and Matrix",
  homeDescription: "Step-by-step guides for OpenDefence Deploy App.",
  imageAlt: "OpenDefence Docs",
  home: "Home",
};

const attr = (spec: Parameters<typeof headElements>[0], selector: string) =>
  headElements(spec)
    .filter((e) =>
      Object.entries(e.attrs).some(([k, v]) => `${k}=${v}` === selector),
    )
    .map((e) => e.attrs.content ?? e.attrs.href);

describe("text helpers", () => {
  it("reads the visible text of HTML", () => {
    expect(
      plainText(
        "<p>Press <b>Allow</b> &amp; go</p><ul><li>Data Sync</li><li>Reports</li></ul>",
      ),
    ).toBe("Press Allow & go Data Sync. Reports.");
  });

  it("clips at a word, with an ellipsis", () => {
    expect(clip("one two three four five six", 20)).toBe("one two three four…");
    expect(clip("short", 12)).toBe("short");
  });

  it("titles a page with its book, never twice", () => {
    expect(docTitle("First login", "Deploy App")).toBe(
      "First login · Deploy App | OpenDefence Docs",
    );
    expect(docTitle("Deploy App", "Deploy App")).toBe(
      "Deploy App | OpenDefence Docs",
    );
  });
});

describe("titles that fit", () => {
  it("drops the book, then the site name, past 60 characters", () => {
    expect(
      docTitle("Karttanäkymän ulkopuolisten merkkien ilmaisimet", "TAK Guide"),
    ).toBe("Karttanäkymän ulkopuolisten merkkien ilmaisimet");
    expect(docTitle("Importing Server Connection", "TAK Guide")).toBe(
      "Importing Server Connection · TAK Guide | OpenDefence Docs",
    );
    expect(
      docTitle("Set language and localization for WinTAK", "TAK Guide"),
    ).toBe("Set language and localization for WinTAK | OpenDefence Docs");
  });

  it("names a page's edition unless its title already does", () => {
    const book = {
      clients: [
        { id: "a", label: "Android" },
        { id: "t", label: "TAK Tracker - Android" },
        { id: "k", label: "ATAK" },
      ],
    };
    expect(pageVariant({ title: "First Login", clientId: "a" }, book)).toBe(
      "Android",
    );
    expect(
      pageVariant({ title: "Open TAK Tracker", clientId: "t" }, book),
    ).toBe("Android");
    expect(
      pageVariant({ title: "Load ATAK Plugins", clientId: "k" }, book),
    ).toBeUndefined();
    expect(pageVariant({ title: "Install", platform: "macos" }, {})).toBe(
      "macOS",
    );
    expect(
      pageVariant(
        { title: "Install", platform: "macos", platforms: ["macos", "linux"] },
        {},
      ),
    ).toBeUndefined();
  });
});

describe("describeBlocks", () => {
  it("strings the first steps of a guide together", () => {
    const text = describeBlocks([
      {
        type: "slideset",
        source: "canonical",
        slides: [
          {
            title: "Open TAK Tracker",
            layout: "image-left",
            html: "<ul><li>Find the TAK Tracker icon and start the App.</li></ul>",
            images: [],
          },
        ],
      },
    ]);
    expect(text).toBe(
      "Open TAK Tracker. Find the TAK Tracker icon and start the App.",
    );
  });

  it("gives up on pages with almost no text", () => {
    expect(describeBlocks([{ type: "html", html: "<hr>" }])).toBeUndefined();
  });
});

describe("heads", () => {
  it("home: canonical, hreflang for every locale and x-default", () => {
    const spec = homeHead("fi", S);
    expect(attr(spec, "rel=canonical")).toEqual([
      "https://docs.opendefence.fi/fi",
    ]);
    expect(attr(spec, "hreflang=x-default")).toEqual([
      "https://docs.opendefence.fi/en",
    ]);
    expect(attr(spec, "hreflang=sv")).toEqual([
      "https://docs.opendefence.fi/sv",
    ]);
    expect(attr(spec, "property=og:image")).toEqual([
      "https://docs.opendefence.fi/og/cover-fi.png",
    ]);
    expect(attr(spec, "property=og:locale")).toEqual(["fi_FI"]);
  });

  it("page: its own translations only, an article with breadcrumbs", () => {
    const spec = pageHead(
      S,
      {
        locale: "en",
        slug: "first-login-abc",
        collection: "deploy-app",
        title: "First login",
        updatedAt: "2026-11-04T23:20:23.210Z",
        translations: {
          en: "/en/deploy-app/first-login-abc",
          fi: "/fi/deploy-app/ensimmainen-kirjautuminen-def",
        },
        blocks: [
          {
            type: "html",
            html: "<p>Log in to Deploy App for the first time with your invite.</p>",
          },
        ],
      },
      { label: "Deploy App" },
    );
    expect(spec.title).toBe("First login · Deploy App | OpenDefence Docs");
    expect(spec.alternates).toEqual({
      en: "/en/deploy-app/first-login-abc",
      fi: "/fi/deploy-app/ensimmainen-kirjautuminen-def",
    });
    const ld = headElements(spec).find((e) => e.tag === "script")!;
    const graph = JSON.parse(ld.text!)["@graph"] as { "@type": string }[];
    expect(graph.map((n) => n["@type"])).toEqual([
      "TechArticle",
      "BreadcrumbList",
    ]);
  });

  it("escapes markup inside JSON-LD", () => {
    const spec = { ...homeHead("en", S), jsonLd: [{ name: "</script><b>" }] };
    const ld = headElements(spec).find((e) => e.tag === "script")!;
    expect(ld.text).not.toContain("</script>");
  });
});
