import { expect, test, type Locator, type Page } from "@playwright/test";

// The intro and the orientation tour hide the page behind them. Reduced motion
// keeps the go-through from starting by itself, so nothing here waits for time
// to pass: the video only has to have a file and a poster.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("od-intro-seen-v1", "1");
    localStorage.setItem("od-orient-seen-v1", "1");
  });
});

const C2 = { key: "c2", title: "Unit command and control" };
const UAV = { key: "uav", title: "UAV operations" };

/** The step the go-through shows now: the key of its point, from the step's text block. */
const step = (scope: Page | Locator) => scope.locator("[data-cap-scene]");

/** The page the reader has in front of it: its neighbours are mounted too, but inert. */
const currentPane = (page: Page) => page.locator("[data-current]");

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 640;

/**
 * A small credit line: 13 px at the smallest text size, and it grows with the
 * reader's text size, so the default size shows more. Never under 13, always small.
 */
async function expectSmallLine(line: Locator) {
  // Polled: the reader can swap a pane's DOM once as it settles.
  const size = () =>
    line.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  await expect.poll(size).toBeGreaterThanOrEqual(13);
  await expect.poll(size).toBeLessThanOrEqual(16);
}

/** The map credit under a go-through: very small, 9 px. */
async function expectCreditLine(line: Locator) {
  await expect(line).toHaveCSS("font-size", "9px");
}

/** The part of the screen a page shows in: below the header, above the phone's tab bar. */
function visibleArea(page: Page): Promise<{ top: number; bottom: number }> {
  return page.evaluate(() => {
    const shown = (el: Element | null) =>
      !!el &&
      getComputedStyle(el).display !== "none" &&
      el.getClientRects().length > 0;
    const header = [...document.querySelectorAll("header")].find((h) =>
      ["sticky", "fixed"].includes(getComputedStyle(h).position),
    );
    const bar = document.querySelector("nav.fixed.bottom-0");
    return {
      top: header ? header.getBoundingClientRect().bottom : 0,
      bottom: shown(bar) ? bar!.getBoundingClientRect().top : innerHeight,
    };
  });
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("no box");
  return box;
}

/** The go-through's file and poster, and its segment row: as many segments as scenes. */
async function expectGoThrough(scope: Locator, key: string) {
  const video = scope.locator(`[data-demo-video="${key}"] video`);
  await expect(video).toBeVisible();
  await expect(video).toHaveAttribute("src", new RegExp(`/${key}\\.mp4$`));
  await expect(video).toHaveAttribute("poster", new RegExp(`/${key}\\.webp$`));

  const row = scope.locator("[data-demo-progress]");
  await expect(row).toBeVisible();
  const segments = row.locator("[data-seg]");
  // The name says "<scene>, n of N": N is how many scenes there are.
  const name =
    (await row.getAttribute("aria-label")) ??
    (await segments.last().getAttribute("aria-label")) ??
    "";
  const total = Number(/(\d+)$/.exec(name)?.[1]);
  expect(total, name).toBeGreaterThan(1);
  await expect(segments).toHaveCount(total);
  return { row, segments, total };
}

interface Job {
  collection: string;
  slug: string;
  title: string;
  breadcrumb: string[];
  path: string;
  underDevelopment?: boolean;
}

interface JobSlide {
  title: string;
  html: string;
  images: { alt: string }[];
  link?: { label: string; href: string };
}

// The wiki owns the books' wording, so the tests read it from the synced
// content instead of repeating it.

/** The pages of one book, in reading order, from that language's manifest. */
async function jobsOf(
  page: Page,
  locale: string,
  book: string,
): Promise<Job[]> {
  const response = await page.request.get(`/content/${locale}/manifest.json`);
  const manifest = (await response.json()) as { pages: Job[] };
  const jobs = manifest.pages.filter(
    (p) => p.collection === `capabilities/${book}`,
  );
  expect(jobs.length, book).toBeGreaterThan(0);
  return jobs;
}

/** The slides of a job's page. */
async function slidesOf(page: Page, job: Job): Promise<JobSlide[]> {
  const response = await page.request.get(job.path);
  const doc = (await response.json()) as {
    blocks: { type: string; slides?: JobSlide[] }[];
  };
  const slides = doc.blocks.flatMap((b) => b.slides ?? []);
  expect(slides.length, job.title).toBeGreaterThan(0);
  return slides;
}

/** A slide's caption as the reader sees it. */
function captionOf(page: Page, slide: JobSlide): Promise<string> {
  return page.evaluate(
    (html) =>
      new DOMParser()
        .parseFromString(html, "text/html")
        .body.textContent!.trim(),
    slide.html,
  );
}

const urlOf = (locale: string, job: Job) =>
  `/${locale}/${job.collection}/${job.slug}`;

test.describe("the home block", () => {
  test("a card chooses a capability and the go-through follows", async ({
    page,
  }) => {
    await page.goto("/en");
    const home = page.locator("[data-cap-home]");
    await home.scrollIntoViewIfNeeded();
    const c2 = page.locator(`[data-cap-card="${C2.key}"]`);
    const uav = page.locator(`[data-cap-card="${UAV.key}"]`);

    await expect(c2).toHaveAttribute("aria-pressed", "true");
    await expect(uav).toHaveAttribute("aria-pressed", "false");
    await expect(home.locator("[data-cap-stage]")).toHaveAttribute(
      "data-cap-stage",
      "c2",
    );
    await expect(step(home)).toContainText("Your team on one map");
    await expectGoThrough(home, C2.key);

    await uav.click();
    await expect(uav).toHaveAttribute("aria-pressed", "true");
    await expect(c2).toHaveAttribute("aria-pressed", "false");
    await expect(home.locator("[data-cap-stage]")).toHaveAttribute(
      "data-cap-stage",
      "uav",
    );
    await expect(step(home)).toContainText("Ask for a drone");
    await expectGoThrough(home, UAV.key);
  });

  test("the segments are buttons from 640 px and a readout under it", async ({
    page,
  }) => {
    await page.goto("/en");
    const home = page.locator("[data-cap-home]");
    await home.scrollIntoViewIfNeeded();
    const { row, segments, total } = await expectGoThrough(home, C2.key);

    if (isPhone(page)) {
      // Too narrow to tap: nothing to focus or press, one name for the row.
      await expect(row).toHaveAttribute("role", "img");
      await expect(row).toHaveAttribute(
        "aria-label",
        new RegExp(`, 1 of ${total}$`),
      );
      await expect(row.locator("button, a, [tabindex]")).toHaveCount(0);
    } else {
      await expect(row.getByRole("button")).toHaveCount(total);
      await expect(segments.first()).toHaveAttribute("aria-current", "step");
      await expect(segments.first()).toHaveAttribute(
        "aria-label",
        new RegExp(`, 1 of ${total}$`),
      );
    }
  });

  test("See guide to the capabilities opens the cover of the chosen capability's book", async ({
    page,
  }) => {
    await page.goto("/en");
    const home = page.locator("[data-cap-home]");
    await home.scrollIntoViewIfNeeded();
    await page.locator(`[data-cap-card="${UAV.key}"]`).click();
    await home
      .getByRole("link", { name: "See guide to the capabilities" })
      .click();

    await expect(page).toHaveURL(/\/en\/capabilities\/uav\/?$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(UAV.title);
    await expect(
      page.getByRole("link", { name: "Start reading" }),
    ).toBeVisible();
  });

  test("the map credit is the last line of the band", async ({ page }) => {
    await page.goto("/en");
    const band = page.locator("[data-showcase-band]");
    const credit = band.locator("[data-cap-credit]");
    await credit.scrollIntoViewIfNeeded();
    await expect(credit).toContainText("OpenStreetMap");
    await expectCreditLine(credit);
    await expect(band.locator("[data-cap-home] > :last-child")).toHaveAttribute(
      "data-cap-credit",
    );
    const [progress, line] = await Promise.all([
      boxOf(band.locator("[data-demo-progress]")),
      boxOf(credit),
    ]);
    expect(line.y).toBeGreaterThanOrEqual(progress.y + progress.height - 1);
  });
});

test.describe("the shelf", () => {
  test("the text is left of the frame, one button is pressed and the other swaps the video", async ({
    page,
  }) => {
    await page.goto("/en/capabilities");
    const view = page.locator("[data-cap-view]");
    await expect(
      page.getByRole("heading", { level: 1, name: "What your unit can do" }),
    ).toBeVisible();

    const pressed = view.locator('[data-cap-card][aria-pressed="true"]');
    await expect(pressed).toHaveCount(1);
    await expect(pressed).toHaveAttribute("data-cap-card", C2.key);

    // Text on the left, go-through on the right, at every width.
    const [text, frame] = await Promise.all([
      boxOf(page.locator("#cap-shelf-title")),
      boxOf(view.locator('[data-cap-frame="device"]')),
    ]);
    expect(text.x + text.width).toBeLessThanOrEqual(frame.x);
    await expectGoThrough(view, C2.key);

    await view.locator(`[data-cap-card="${UAV.key}"]`).click();
    await expect(pressed).toHaveCount(1);
    await expect(pressed).toHaveAttribute("data-cap-card", UAV.key);
    await expectGoThrough(view, UAV.key);
    await expect(step(view)).toContainText("Ask for a drone");
  });

  test("Open the guide opens the cover of the chosen capability's book", async ({
    page,
  }) => {
    await page.goto("/en/capabilities");
    await page.locator(`[data-cap-card="${UAV.key}"]`).click();
    await page.getByRole("link", { name: "Open the guide" }).click();
    await expect(page).toHaveURL(/\/en\/capabilities\/uav\/?$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(UAV.title);
  });

  test("the page is the overview, one small credit line under it, then the footer", async ({
    page,
  }) => {
    await page.goto("/en/capabilities");
    // No book cards and no label for them: the guides open from "Open the guide".
    await expect(page.locator("[data-cap-books]")).toHaveCount(0);
    await expect(page.getByText("Capability guides")).toHaveCount(0);
    await expect(
      page.locator('a[href^="/en/capabilities/"]:not([data-cap-guide-link])'),
    ).toHaveCount(0);

    const credit = page.locator("[data-cap-credit]");
    await credit.scrollIntoViewIfNeeded();
    await expect(credit).toHaveCount(1);
    await expect(credit).toContainText("OpenStreetMap");
    await expectCreditLine(credit);
    const [view, line, footer] = await Promise.all([
      boxOf(page.locator("[data-cap-view]")),
      boxOf(credit),
      boxOf(page.locator("footer")),
    ]);
    expect(line.y).toBeGreaterThanOrEqual(view.y + view.height - 1);
    expect(footer.y).toBeGreaterThanOrEqual(line.y + line.height - 1);
  });

  for (const cap of [C2, UAV]) {
    test(`the page has no sideways scroll and the ${cap.key} overview fits the view`, async ({
      page,
    }) => {
      await page.goto("/en/capabilities");
      await page.locator(`[data-cap-card="${cap.key}"]`).click();
      await expectGoThrough(page.locator("[data-cap-view]"), cap.key);

      const fits = await page.evaluate(() => innerWidth - scrollX);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(fits);

      const area = await visibleArea(page);
      for (const selector of [
        "[data-cap-view]",
        '[data-cap-frame="device"]',
        "[data-demo-progress]",
        "[data-cap-text]",
        "[data-cap-guide-link]",
      ]) {
        const box = await boxOf(page.locator(selector).first());
        expect(box.y, selector).toBeGreaterThanOrEqual(area.top - 1);
        expect(box.y + box.height, selector).toBeLessThanOrEqual(
          area.bottom + 1,
        );
        expect(box.x + box.width, selector).toBeLessThanOrEqual(
          (page.viewportSize()?.width ?? 0) + 1,
        );
      }
    });
  }
});

test.describe("a capability book", () => {
  test("the cover leads with Start reading to the first job", async ({
    page,
  }) => {
    await page.goto("/en/capabilities/c2");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(C2.title);
    const [first] = await jobsOf(page, "en", "c2");
    await page.getByRole("link", { name: "Start reading" }).click();
    await expect(page).toHaveURL(urlOf("en", first));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      first.title,
    );
  });

  test("the chapter list shows the chapters", async ({ page }) => {
    await page.goto("/en/capabilities/c2");
    const jobs = await jobsOf(page, "en", "c2");
    // A phone keeps the chapters in the Contents drawer.
    let scope: Page | Locator = page;
    if (isPhone(page)) {
      await page.getByRole("button", { name: "Contents" }).click();
      scope = page.getByRole("dialog");
    }
    for (const chapter of new Set(jobs.map((job) => job.breadcrumb[0]))) {
      await expect(
        scope.getByRole("button", { name: chapter, exact: true }),
      ).toBeVisible();
    }
  });

  test("a job with tap slides shows Tap, then the job, and its page ends with the map credit", async ({
    page,
  }) => {
    await page.goto("/en/capabilities/uav");
    const [first] = await jobsOf(page, "en", "uav");
    const [one, two] = await slidesOf(page, first);
    await page.getByRole("link", { name: "Start reading" }).click();
    const pane = currentPane(page);
    await expect(pane).toHaveCount(1);
    const next = pane.getByRole("button", { name: "Next step" });

    // The picture of a tap slide says what the slide says.
    await expect(
      pane.getByRole("heading", { level: 4, name: one.title }),
    ).toBeVisible();
    await expect(
      pane.getByRole("img", { name: one.images[0].alt }),
    ).toBeVisible();
    await next.click();
    await expect(
      pane.getByRole("heading", { level: 4, name: two.title }),
    ).toBeVisible();
    await expect(
      pane.getByText(await captionOf(page, two), { exact: true }),
    ).toBeVisible();

    const credit = pane.locator(".map-credit");
    await expect(credit).toContainText("OpenStreetMap");
    await expectSmallLine(credit);
  });

  test("a job page is slides only: one picture a slide, and the guide button on the last", async ({
    page,
  }) => {
    await page.goto("/en/capabilities/c2");
    const job = (await jobsOf(page, "en", "c2")).find(
      (p) => p.title === "Link with other units",
    );
    if (!job) throw new Error('c2 has no job called "Link with other units"');
    const content = await slidesOf(page, job);
    const { link: guide } = content[content.length - 1];
    if (!guide) throw new Error(`${job.title} has no guide button`);

    await page.goto(urlOf("en", job));
    const pane = currentPane(page);
    await expect(pane).toHaveCount(1);
    const slides = pane.locator('[aria-roledescription="slide"]');
    await expect(slides).toHaveCount(content.length);
    // Each slide has its picture, and no text block or figure sits beside the
    // slides.
    for (const i of content.keys()) {
      await expect(
        slides.nth(i).locator('img[src^="/content/images/en/"]'),
      ).toHaveCount(1);
    }
    await expect(pane.locator("figure")).toHaveCount(0);
    for (const [i, slide] of content.entries()) {
      if (i > 0) {
        await pane.getByRole("button", { name: "Next step" }).click();
      }
      await expect(
        pane.getByRole("heading", { level: 4, name: slide.title }),
      ).toBeVisible();
    }
    const link = pane.getByRole("link", { name: guide.label });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", guide.href);
    // The first click on the link lands: the story's text is not replaced
    // between the press and the release.
    await link.click();
    await expect(page).toHaveURL(guide.href);
  });

  test("a job still being built shows the Under construction banner", async ({
    page,
  }) => {
    await page.goto("/en/capabilities/c2");
    const job = (await jobsOf(page, "en", "c2")).find(
      (p) => p.underDevelopment,
    );
    // With every job released there is no banner to look for.
    test.skip(!job, "no job is under construction");
    await page.goto(urlOf("en", job!));
    await expect(
      currentPane(page)
        .getByRole("note")
        .filter({ hasText: "Under construction" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      job!.title,
    );
  });

  test("the Finnish book is in Finnish", async ({ page }) => {
    await page.goto("/fi/capabilities/c2");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Yksikön johtaminen",
    );
    const [first] = await jobsOf(page, "fi", "c2");
    const [english] = await jobsOf(page, "en", "c2");
    expect(first.title).not.toBe(english.title);
    await page.getByRole("link", { name: "Aloita lukeminen" }).click();
    await expect(page).toHaveURL(urlOf("fi", first));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      first.title,
    );
  });
});
