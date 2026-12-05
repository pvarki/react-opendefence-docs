import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { homeHead } from "../../shared/seo";
import { assetUrlAt, renderShell } from "./prerender";

const SHELL = `<!doctype html>
<html lang="en" class="dark">
  <head>
    <meta charset="UTF-8" />
    <title>OpenDefence Docs</title>
  </head>
  <body>
    <div id="root"></div>
    <noscript><h1>OpenDefence Docs</h1></noscript>
  </body>
</html>`;

describe("renderShell", () => {
  const html = renderShell(
    SHELL,
    homeHead("fi", {
      homeTitle: "Ohjeet & oppaat",
      homeDescription: 'Kuvaus "lainausmerkein"',
      imageAlt: "Kansikuva",
      home: "Etusivu",
    }),
  );

  it("swaps the title, language and fallback text for the route's", () => {
    expect(html).toContain('<html lang="fi"');
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html).toContain(
      "<title>OpenDefence Docs – Ohjeet &amp; oppaat</title>",
    );
    expect(html).toMatch(/<noscript>[\s\S]*Kuvaus &quot;lainausmerkein&quot;/);
  });

  it("leaves the real shell's comments closed", () => {
    const shell = fs.readFileSync(
      path.resolve(__dirname, "../../index.html"),
      "utf8",
    );
    const out = renderShell(
      shell,
      homeHead("en", {
        homeTitle: "Guides",
        homeDescription: "Guides.",
        imageAlt: "Cover",
        home: "Home",
      }),
    );
    expect(out.match(/<!--/g)).toHaveLength(out.match(/-->/g)!.length);
    expect(out.replace(/<!--[\s\S]*?-->/g, "")).toMatch(
      /<noscript>\s*<h1>OpenDefence Docs – Guides<\/h1>/,
    );
  });

  it("takes a dollar sign in a title or description literally", () => {
    const out = renderShell(
      SHELL,
      homeHead("en", {
        homeTitle: "Costs $& more",
        homeDescription: "Type the '$' sign, then $`.",
        imageAlt: "Cover",
        home: "Home",
      }),
    );
    expect(out.match(/<div id="root">/g)).toHaveLength(1);
    expect(out).toContain("<h1>OpenDefence Docs – Costs $&amp; more</h1>");
    expect(out).toContain("<p>Type the '$' sign, then $`.</p>");
  });

  it("marks every tag it adds, so the app can replace them", () => {
    const head = html.slice(html.indexOf("<head>"), html.indexOf("</head>"));
    const added = head.match(/<(meta|link|script)[^>]*data-seo/g) ?? [];
    expect(added.length).toBeGreaterThan(20);
    expect(head).toContain(
      '<link rel="canonical" href="https://docs.opendefence.fi/fi" data-seo />',
    );
    expect(head).toContain('content="Kuvaus &quot;lainausmerkein&quot;"');
  });

  it("links the cover on the production site, or where a preview is served", () => {
    expect(html).toContain(
      'content="https://docs.opendefence.fi/og/cover-fi.png"',
    );
    const preview = renderShell(
      SHELL,
      homeHead("en", {
        homeTitle: "Guides",
        homeDescription: "Guides.",
        imageAlt: "Cover",
        home: "Home",
      }),
      assetUrlAt(
        "https://pvarki.github.io/react-opendefence-docs-preview/pr-75",
      ),
    );
    expect(preview).toContain(
      'content="https://pvarki.github.io/react-opendefence-docs-preview/pr-75/og/cover-en.png"',
    );
    expect(preview).toContain(
      '<link rel="canonical" href="https://docs.opendefence.fi/en" data-seo />',
    );
  });
});
