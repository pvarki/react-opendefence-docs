import { expect as baseExpect, test, type Page } from "@playwright/test";

// Slides load and move in real time, on a machine that may be busy.
const expect = baseExpect.configure({ timeout: 90_000 });

// The step slides of the capability books are the product guides' slide decks
// with a story laid over them. The reader moves them: a tap or a click on the
// sides of the picture, a swipe, the buttons, the arrow keys, a dot. Nothing
// else does. Inside the slide on show the picture comes on, a ring shows where
// to tap and a clip plays once. Played on the real page "Mark what you see",
// cut by `fixture` to two short slides with their pictures and no `tap`, `link`
// or `clip`: each test adds what it is about, so the tests do not follow the
// page's words. One test reads the page as it is.
/** The job these tests play on, found by this title in the book's sidebar. */
const JOB_TITLE = "Mark what you see";
/** Its page address and its content file, set before each test. */
let JOB = "";
let JOB_JSON = "";
const OLD_DECK = "/en/guides/tak-guide/chat-with-your-team-y6xwtxc8G9";

const TAP = { x: 0.325, y: 0.94 };
const LINK = {
  label: "Full guide: Point Dropper - Markers",
  href: "/en/guides/tak-guide/point-dropper-markers-lsYmFrTvqH",
};
const TWO_SENTENCES =
  "<p>Tap the map, pick what you see and send it to the whole unit. Everyone gets it on their map at once and can answer with marks of their own.</p>";
/** A desk screenshot, drawn: 1440x900 under a picture's name. */
const DESK = {
  src: "/images/fixture-desk.webp",
  alt: "A computer",
  width: 1440,
  height: 900,
};
const DESK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="900"><rect width="1440" height="900" fill="#456"/><rect x="40" y="40" width="300" height="120" fill="#fff"/></svg>';
/** A silent 7 s clip (VP8, 32x56), so no test needs a video file. */
const CLIP_WEBM = Buffer.from(
  // pragma: allowlist nextline secret
  "GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAUnEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEyTbuMU6uEHFO7a1OsggUR7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjMuMS4xMDFXQYxMYXZmNjMuMS4xMDFEiYhAu1gAAAAAABZUrmvXrgEAAAAAAABO14EBc8WI+BK0MonGEH2cgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QL68IA4JCwgSC6gTiagQJVsIRVuYEBVe6BAOwBAAAAAAAAAgAAElTDZ/pzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYzLjEuMTAxc3PVY8CLY8WI+BK0MonGEH1nyKBFo4dFTkNPREVSRIeTTGF2YzYzLjEuMTAxIGxpYnZweGfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MDcuMDAwMDAwMDAwAB9DtnVCgeeBAKO9gQAAgFADAJ0BKiAAOAAARwiFhYiFhIgCAgJ1qgP4A/gCB4SHfNrlAP79bvP/3ZO2VyP9+3/7WgODVf6NwKOVgQDIALEBAAcQ7AAYABhYL/QACJQAo5WBAZAAsQEABxDsABgAGFgv9AAIlACjlYECWACxAQAHEOwAGAAYWC/0AAiUAKOVgQMgALEBAAcQ7AAYABhYL/QACJQAo5WBA+gAsQEABxDsABgAGFgv9AAIlACjlYEEsACxAQAHEOwAGAAYWC/0AAiUAKOVgQV4ALEBAAcQEBRgAGFgv9AAIlAAo5WBBkAAsQEABxDsABgAGFgv9AAIlACjlYEHCACxAQAHEOwAGAAYWC/0AAiUAKOVgQfQALEBAAcQ7AAYABhYL/QACJQAo5WBCJgAsQEABxDsABgAGFgv9AAIlACjlYEJYACxAQAHEOwAGAAYWC/0AAiUAKOVgQooALEBAAcQ7AAYABhYL/QACJQAo5WBCvAAsQEABxDsABgAGFgv9AAIlACjlYELuACxAQAHEOwAGAAYWC/0AAiUAKOVgQyAALEBAAcQ7AAYABhYL/QACJQAo5WBDUgAsQEABxDsABgAGFgv9AAIlACjlYEOEACxAQAHEBAUYABhYL/QACJQAKOVgQ7YALEBAAcQ7AAYABhYL/QACJQAo5WBD6AAsQEABxDsABgAGFgv9AAIlACjlYEQaACxAQAHEOwAGAAYWC/0AAiUAKOVgREwALEBAAcQ7AAYABhYL/QACJQAo5WBEfgAsQEABxDsABgAGFgv9AAIlACjlYESwACxAQAHEOwAGAAYWC/0AAiUAKOVgROIALEBAAcQ7AAYABhYL/QACJQAH0O2dUDT54IUUKOVgQAAALEBAAcQ7AAYABhYL/QACJQAo5WBAMgAsQEABxDsABgAGFgv9AAIlACjlYEBkACxAQAHEOwAGAAYWC/0AAiUAKOVgQJYALEBAAcQEBRgAGFgv9AAIlAAo5WBAyAAsQEABxDsABgAGFgv9AAIlACjlYED6ACxAQAHEOwAGAAYWC/0AAiUAKOVgQSwALEBAAcQ7AAYABhYL/QACJQAo5WBBXgAsQEABxDsABgAGFgv9AAIlACjlYEGQACxAQAHEOwAGAAYWC/0AAiUABxTu2uRu4+zgQC3iveBAfGCAbHwgQM=",
  "base64",
);

type FixtureSlide = Record<string, unknown> & { html: string };

/** The two slides' texts: short. */
const SHORT = [
  "<p>It is on the bar at the bottom of the map.</p>",
  "<p>Pick what you see and tap the map.</p>",
];

/** The page's first two slides, with nothing on them but picture and words. */
const twoPlainSlides = (slides: FixtureSlide[]) =>
  slides.slice(0, 2).map((slide, i) => {
    const plain: FixtureSlide = { ...slide, html: SHORT[i] };
    delete plain.tap;
    delete plain.clip;
    delete plain.link;
    return plain;
  });

type SidebarItem = { label: string; slug?: string; children?: SidebarItem[] };

/** Look the job up by its title: its address ending is not written here. */
async function findJob(page: Page) {
  const response = await page.request.get(
    "/content/en/sidebars/capabilities-c2.json",
  );
  const { items } = (await response.json()) as { items: SidebarItem[] };
  const slug = items
    .flatMap((item) => item.children ?? [item])
    .find((item) => item.label === JOB_TITLE)?.slug;
  if (!slug) throw new Error(`c2 has no job called "${JOB_TITLE}"`);
  JOB = `/en/capabilities/c2/${slug}`;
  JOB_JSON = `**/content/en/pages/capabilities/c2/${slug}.json`;
}

/** Hand the page's two plain slides to `edit` before the app reads them. */
async function fixture(
  page: Page,
  edit?: (slides: FixtureSlide[]) => FixtureSlide[] | void,
) {
  await page.route(JOB_JSON, async (route) => {
    const res = await route.fetch();
    const json = await res.json();
    for (const b of json.blocks) {
      if (b.type !== "slideset") continue;
      const two = twoPlainSlides(b.slides);
      b.slides = edit?.(two) ?? two;
    }
    await route.fulfill({ response: res, json });
  });
}

/** A third slide after the page's two, a copy of the second. */
const threeSlides = (slides: FixtureSlide[]) => [
  ...slides,
  { ...slides[1], title: "Send it" },
];

// Onboarding modals aria-hide the page behind them and swallow gestures.
test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(420_000);
  await page.addInitScript(() => {
    localStorage.setItem("od-intro-seen-v1", "1");
    localStorage.setItem("od-orient-seen-v1", "1");
  });
  await findJob(page);
  await fixture(page);
});

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;

/** The story of the page in front of the reader (neighbours are mounted, inert). */
const story = (page: Page) => page.locator("[data-current] [data-story]");
/** The slide on show: the deck keeps the others inert. */
const slideOn = (page: Page) =>
  story(page).locator('[aria-roledescription="slide"]:not([inert])');
const dot = (page: Page, i: number) => story(page).locator(`[data-seg="${i}"]`);
const dots = (page: Page) => story(page).locator("[data-seg]");
/** The picture's frame: what a tap lands on. */
const frame = (page: Page) => slideOn(page).locator("[data-story-hit]");

async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(story(page)).toHaveCount(1);
  await expect(slideOn(page).locator("img").first()).toBeVisible();
}

/** The slide on show is `i`: its dot is the current step. */
const expectOn = (page: Page, i: number) =>
  expect(dot(page, i)).toHaveAttribute("aria-current", "step");

/** The picture's frame once it has stopped moving: a slide is still sliding in. */
async function settledFrame(page: Page) {
  let box = await frame(page).boundingBox();
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(150);
    const next = await frame(page).boundingBox();
    const still =
      !!box &&
      !!next &&
      Math.abs(next.x - box.x) < 1 &&
      Math.abs(next.y - box.y) < 1;
    box = next;
    if (still) break;
  }
  return box;
}

/** A tap on the picture, at a share of its width. */
async function tapFrame(page: Page, share: number) {
  const box = await settledFrame(page);
  if (!box) throw new Error("no frame");
  const at = { x: box.x + box.width * share, y: box.y + box.height * 0.5 };
  if (isPhone(page)) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
}

/** The scale of the screen inside the frame, and of the frame itself. */
const scales = (page: Page) =>
  slideOn(page).evaluate((slide) => {
    const of = (el: Element | null) =>
      el ? new DOMMatrix(getComputedStyle(el).transform).a : NaN;
    return {
      pic: of(slide.querySelector(".story-pic")),
      frame: of(slide.querySelector(".story-frame")),
    };
  });

/** How far the entrance and the ring of the slide on show have run, in ms. */
const oldestAnimation = (page: Page) =>
  slideOn(page).evaluate((slide) =>
    Math.max(
      0,
      ...slide
        .getAnimations({ subtree: true })
        // The story's own: a picture still loading turns a spinner.
        .filter(
          (a) =>
            a instanceof CSSAnimation && a.animationName.startsWith("story-"),
        )
        .map((a) => Number(a.currentTime ?? 0)),
    ),
  );

/** A real finger through CDP touch events: the browser may claim it for a pan. */
async function fingerDrag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  { fling = true }: { fling?: boolean } = {},
) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 1,
  });
  const steps = 8;
  let timestamp = Date.now() / 1000;
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [from],
    timestamp,
  });
  for (let i = 1; i <= steps; i++) {
    timestamp += fling ? 0.015 : 0.08;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        {
          x: from.x + ((to.x - from.x) * i) / steps,
          y: from.y + ((to.y - from.y) * i) / steps,
        },
      ],
      timestamp,
    });
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
    timestamp: timestamp + (fling ? 0.005 : 0.4),
  });
}

/** Where the page shows: below the header, above the phone's tab bar. */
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

/** Two slides with a desk screenshot each and the full guide button. */
async function deskDeck(page: Page) {
  await page.route("**/images/fixture-desk.webp", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: DESK_SVG }),
  );
  await fixture(page, (slides) =>
    slides.map((slide) => ({
      ...slide,
      images: [DESK],
      html: TWO_SENTENCES,
      link: LINK,
    })),
  );
}

test.describe("the story over the guides' deck", () => {
  test("is the deck of a product guide: its bar, its dots, one dot for every slide", async ({
    page,
  }) => {
    await open(page, JOB);
    await expect(slideOn(page)).toHaveCount(1);
    await expect(
      story(page).locator('[aria-roledescription="slide"]'),
    ).toHaveCount(2);
    await expect(dots(page)).toHaveCount(2);
    await expect(dot(page, 0)).toHaveAttribute("data-state", "now");
    await expect(dot(page, 1)).toHaveAttribute("data-state", "todo");
    // The bar is the guides' bar: the step buttons, the count and the dots,
    // and nothing that plays or pauses.
    await expect(story(page).locator('[data-step="-1"]')).toHaveCount(1);
    await expect(story(page).locator('[data-step="1"]')).toHaveCount(1);
    await expect(story(page)).toContainText(
      isPhone(page) ? "1/2" : "Step 1 of 2",
    );
    await expect(
      story(page).getByRole("button", { name: /play|pause/i }),
    ).toHaveCount(0);
    await dot(page, 1).click();
    await expect(dot(page, 0)).toHaveAttribute("data-state", "done");
    await expect(dot(page, 1)).toHaveAttribute("data-state", "now");
  });

  test("left alone for 20 s it is still on its first slide", async ({
    page,
  }) => {
    await page.clock.install();
    await open(page, JOB);
    await page.clock.fastForward(20_000);
    await page.waitForTimeout(500);
    await expectOn(page, 0);
    expect(new URL(page.url()).pathname).toBe(JOB);
    expect(new URL(page.url()).search).toBe("");
  });

  test("a tap on the right goes on, a tap on the left goes back", async ({
    page,
  }) => {
    await fixture(page, threeSlides);
    await open(page, JOB);

    await tapFrame(page, 0.85);
    await expectOn(page, 1);
    // The middle goes on too, where the picture has nothing of its own to do.
    await tapFrame(page, 0.5);
    await expectOn(page, 2);
    // On the last slide a tap has nowhere to go, and never turns the page.
    await tapFrame(page, 0.85);
    await page.waitForTimeout(500);
    await expectOn(page, 2);

    await tapFrame(page, 0.1);
    await expectOn(page, 1);
    await tapFrame(page, 0.1);
    await expectOn(page, 0);
    await tapFrame(page, 0.1);
    await page.waitForTimeout(500);
    await expectOn(page, 0);
    expect(new URL(page.url()).pathname).toBe(JOB);
  });

  test("the buttons and the dots move it", async ({ page }) => {
    await fixture(page, threeSlides);
    await open(page, JOB);
    await story(page).locator('[data-step="1"]').click();
    await expectOn(page, 1);
    await story(page).locator('[data-step="-1"]').click();
    await expectOn(page, 0);
    await dot(page, 2).click();
    await expectOn(page, 2);
    await expect(story(page)).toContainText(
      isPhone(page) ? "3/3" : "Step 3 of 3",
    );
  });

  test("the arrow keys and the space bar step, as in a guide", async ({
    page,
  }) => {
    test.skip(isPhone(page), "the keys are the desktop deck's");
    await fixture(page, threeSlides);
    await open(page, JOB);
    await story(page).focus();
    await page.keyboard.press("ArrowRight");
    await expectOn(page, 1);
    await page.keyboard.press("Space");
    await expectOn(page, 2);
    await page.keyboard.press("ArrowLeft");
    await expectOn(page, 1);
  });

  test("a swipe over the picture steps the slide, as in a guide", async ({
    page,
  }) => {
    test.skip(!isPhone(page), "a finger swipe needs the phone project");
    await fixture(page, threeSlides);
    await open(page, JOB);
    const box = await settledFrame(page);
    if (!box) throw new Error("no frame");
    const y = box.y + box.height / 2;
    await fingerDrag(page, { x: box.x + box.width * 0.9, y }, { x: 20, y });
    await expectOn(page, 1);
    // The swipe was no tap: one step, not two.
    await page.waitForTimeout(800);
    await expectOn(page, 1);
    expect(new URL(page.url()).pathname).toBe(JOB);
  });

  test("a link to a slide opens on it, and stepping writes the address", async ({
    page,
  }) => {
    await open(page, `${JOB}?slide=2`);
    await expectOn(page, 1);
    await tapFrame(page, 0.1);
    await expect(page).toHaveURL(/slide=1/);
  });

  // Next page pressed before the last slide change has reached the address:
  // the next page must open on its first slide all the same.
  test("a page turn straight after a step opens the next page on its first slide", async ({
    page,
  }) => {
    await open(page, JOB);
    // Let the neighbours stand mounted first.
    await page.waitForTimeout(2500);
    await dot(page, 1).click();
    await expectOn(page, 1);
    await story(page).locator('[data-step="1"]').click();
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(
      "Mark what you see",
    );
    await expect(story(page)).toHaveCount(1);
    // Past the address's quiet time.
    await page.waitForTimeout(1500);
    await expectOn(page, 0);
    expect(new URL(page.url()).search).not.toMatch(/slide=(?!1\b)/);
  });
});

test.describe("the page as it is synced", () => {
  test("has a dot for each of its seven slides, and on the last a clip and the full guide", async ({
    page,
  }) => {
    await page.unroute(JOB_JSON);
    await open(page, `${JOB}?slide=7`);
    await expect(dots(page)).toHaveCount(7);
    await expect(story(page)).toContainText(
      isPhone(page) ? "7/7" : "Step 7 of 7",
    );
    await expect(slideOn(page).locator("video")).toHaveCount(1);
    await expect(
      slideOn(page).getByRole("link", { name: /^Full guide:/ }),
    ).toBeVisible();
  });
});

test.describe("the picture", () => {
  test("the ring is drawn where a slide's tap is", async ({ page }) => {
    await fixture(page, (slides) => {
      slides[0].tap = { x: 0.32, y: 0.94 };
    });
    await open(page, JOB);
    const tap = slideOn(page).locator(".story-tap");
    await expect(tap).toHaveCount(1);
    await expect(tap).toHaveAttribute("aria-hidden", "true");
    const [t, p] = await Promise.all([
      tap.boundingBox(),
      slideOn(page).locator(".story-pic").boundingBox(),
    ]);
    if (!t || !p) throw new Error("no ring");
    // Centred on the point, as shares of the picture.
    expect((t.x + t.width / 2 - p.x) / p.width).toBeCloseTo(0.32, 1);
    expect((t.y + t.height / 2 - p.y) / p.height).toBeCloseTo(0.94, 1);
  });

  test("with a tap the picture comes on close to it and ends whole", async ({
    page,
  }) => {
    await fixture(page, (slides) => {
      slides[0].tap = TAP;
    });
    await open(page, JOB);
    // The entrance, read at its start and then run to its end: pushed in
    // towards the tap, and the whole picture at rest.
    const ends = await slideOn(page)
      .locator(".story-pic")
      .evaluate(async (pic) => {
        const [entrance] = pic.getAnimations();
        const scale = () => new DOMMatrix(getComputedStyle(pic).transform).a;
        entrance.currentTime = 0;
        const start = scale();
        entrance.play();
        await entrance.finished;
        return { start, end: scale() };
      });
    expect(ends.start).toBeCloseTo(1.1, 3);
    expect(ends.end).toBe(1);
    // Only the screen inside the frame moves.
    expect((await scales(page)).frame).toBe(1);
    // A picture's own menu (open, save) opens on a right click or long press.
    const menu = await slideOn(page)
      .locator(".story-pic > img")
      .evaluate((img) => {
        const box = img.getBoundingClientRect();
        const hit = document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2,
        );
        const event = new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
        });
        return { onImage: hit === img, allowed: img.dispatchEvent(event) };
      });
    expect(menu).toEqual({ onImage: true, allowed: true });
  });

  test("without a tap the whole frame breathes and the screen inside stays whole", async ({
    page,
  }) => {
    await open(page, JOB);
    await expect
      .poll(async () => (await scales(page)).frame)
      .toBeCloseTo(1.035, 3);
    expect((await scales(page)).pic).toBe(1);
  });

  test("a slide that comes on show again starts its motion over", async ({
    page,
  }) => {
    await fixture(page, (slides) => {
      slides[0].tap = TAP;
    });
    await open(page, JOB);
    await expect.poll(() => oldestAnimation(page)).toBeGreaterThan(2500);
    await dot(page, 1).click();
    await expectOn(page, 1);
    const back = Date.now();
    await dot(page, 0).click();
    await expectOn(page, 0);
    const age = await oldestAnimation(page);
    expect(age).toBeLessThanOrEqual(Date.now() - back + 50);
  });

  test("a phone screenshot has a phone around it, a desk screenshot a browser window, a diagram nothing", async ({
    page,
  }) => {
    await fixture(page, (slides) => {
      const [first, second] = slides;
      return [
        first,
        { ...second, images: [DESK] },
        {
          ...second,
          images: [
            {
              src: "/images/x.en.svg",
              alt: "x",
              width: 1080,
              height: 1440,
            },
          ],
        },
      ];
    });
    await open(page, JOB);
    const shape = () =>
      slideOn(page).locator(".story-frame").getAttribute("data-shape");
    expect(await shape()).toBe("phone");
    await dot(page, 1).click();
    await expectOn(page, 1);
    expect(await shape()).toBe("desk");
    await dot(page, 2).click();
    await expectOn(page, 2);
    expect(await shape()).toBe("plain");
  });

  test("a desk picture is enlarged from its middle and its button, and reads on a phone", async ({
    page,
  }) => {
    await deskDeck(page);
    await open(page, JOB);
    const dialog = page.getByRole("dialog");
    await tapFrame(page, 0.5);
    await expect(dialog).toBeVisible();
    const img = await dialog.locator("img").boundingBox();
    const width = page.viewportSize()!.width;
    // On a phone it is wider than the screen and scrolls sideways.
    if (isPhone(page)) expect(img?.width).toBeGreaterThan(width * 2);
    else expect(img?.width).toBeLessThanOrEqual(width);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expectOn(page, 0);
    await slideOn(page)
      .getByRole("button", { name: "Enlarge the image" })
      .click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    // Its sides move the deck, as every picture's do.
    await expect(dialog).toHaveCount(0);
    await tapFrame(page, 0.85);
    await expectOn(page, 1);
  });
});

test.describe("the full guide button", () => {
  const withLink = (slides: FixtureSlide[]) => {
    const last = slides[slides.length - 1];
    last.html = TWO_SENTENCES;
    last.link = LINK;
  };

  test("is a button under the text, with an arrow, inside the text column", async ({
    page,
  }) => {
    await fixture(page, withLink);
    await open(page, `${JOB}?slide=2`);
    const link = slideOn(page).getByRole("link", { name: LINK.label });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", LINK.href);
    await expect(link).toHaveAttribute("data-slot", "button");
    await expect(link).toHaveAttribute("data-variant", "secondary");
    await expect(link.locator("svg")).toHaveCount(1);
    const geometry = await link.evaluate((el) => {
      const own = el.getBoundingClientRect();
      const text = el.parentElement!.getBoundingClientRect();
      const prose = el
        .parentElement!.querySelector(".slide-prose")!
        .getBoundingClientRect();
      return {
        height: own.height,
        width: own.width,
        column: text.width,
        right: own.right,
        columnRight: text.right,
        below: own.top >= prose.bottom - 1,
      };
    });
    expect(geometry.below).toBe(true);
    expect(geometry.right).toBeLessThanOrEqual(geometry.columnRight + 0.5);
    // One line where the label fits; it wraps only by using the column's width.
    expect(geometry.height < 44 || geometry.width >= geometry.column - 1).toBe(
      true,
    );
  });

  test("works on the first click and goes to its page", async ({ page }) => {
    await fixture(page, withLink);
    await open(page, `${JOB}?slide=2`);
    await slideOn(page).getByRole("link", { name: LINK.label }).click();
    await expect(page).toHaveURL(
      /\/en\/guides\/tak-guide\/point-dropper-markers-/,
    );
  });

  test("a tap on it does not go to the next slide", async ({ page }) => {
    await fixture(page, (slides) => {
      // A deck of three, the link on the first slide: a step would show.
      const three = threeSlides(slides);
      three[0].link = LINK;
      return three;
    });
    // Stop the navigation itself: only what the click did to the story is left.
    await page.addInitScript(() => {
      document.addEventListener(
        "click",
        (e) => {
          if ((e.target as Element).closest?.("a[data-slot='button']")) {
            e.preventDefault();
          }
        },
        true,
      );
    });
    await open(page, JOB);
    await slideOn(page).getByRole("link", { name: LINK.label }).click();
    await page.waitForTimeout(400);
    await expectOn(page, 0);
    expect(new URL(page.url()).pathname).toBe(JOB);
  });
});

test.describe("a page of one slide", () => {
  test("has one dot and Next page is the way on", async ({ page }) => {
    await fixture(page, (slides) => [slides[0]]);
    await open(page, JOB);
    await expect(dots(page)).toHaveCount(1);
    await expect(story(page).locator('[data-step="1"]')).toHaveAccessibleName(
      "Next page",
    );
  });
});

test.describe("a slide with a clip", () => {
  async function clipDeck(page: Page) {
    const requests: string[] = [];
    await page.route("**/videos/fixture-clip.webm", async (route) => {
      requests.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: "video/webm",
        body: CLIP_WEBM,
      });
    });
    await fixture(page, (slides) => {
      const three = threeSlides(slides);
      three[2].clip = "/videos/fixture-clip.webm";
      return three;
    });
    // Count every time a video starts to play.
    await page.addInitScript(() => {
      const w = window as unknown as { plays: number };
      w.plays = 0;
      document.addEventListener("playing", () => w.plays++, true);
    });
    return requests;
  }
  const video = (page: Page) => story(page).locator("video");
  const plays = (page: Page) =>
    page.evaluate(() => (window as unknown as { plays: number }).plays);
  const state = (v: HTMLVideoElement) => ({
    paused: v.paused,
    ended: v.ended,
    live: "live" in v.dataset,
    loop: v.loop,
  });

  test("is loaded when its slide is next, plays once and rests, and plays again on a tap or a return", async ({
    page,
  }) => {
    const requests = await clipDeck(page);
    await open(page, JOB);
    await expect(video(page)).toHaveAttribute("preload", "none");
    expect(requests).toHaveLength(0);
    expect(
      await video(page).evaluate((v: HTMLVideoElement) => [
        v.muted,
        v.playsInline,
      ]),
    ).toEqual([true, true]);

    // One step before it: now it is next, and it loads.
    await dot(page, 1).click();
    await expect.poll(() => requests.length).toBeGreaterThan(0);
    await expect(video(page)).toHaveAttribute("preload", "auto");
    expect(await plays(page)).toBe(0);

    // Its slide: it plays over the picture, once, and rests on its last frame.
    await dot(page, 2).click();
    await expectOn(page, 2);
    await expect
      .poll(() => video(page).evaluate(state))
      .toEqual({ paused: true, ended: true, live: true, loop: false });
    await page.waitForTimeout(1500);
    expect(await plays(page)).toBe(1);

    // A tap on the picture plays it again.
    await tapFrame(page, 0.5);
    await expect.poll(() => plays(page)).toBe(2);
    await expectOn(page, 2);

    // Away and back: it starts over.
    await dot(page, 0).click();
    await expect
      .poll(() => video(page).evaluate((v: HTMLVideoElement) => v.paused))
      .toBe(true);
    await dot(page, 2).click();
    await expect.poll(() => plays(page)).toBe(3);
  });

  test("is only the picture under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await clipDeck(page);
    await open(page, JOB);
    await expect(video(page)).toHaveCount(0);
  });
});
test.describe("the deck fits the view", () => {
  test("the deck is whole in the first view", async ({ page }) => {
    await open(page, JOB);
    const area = await visibleArea(page);
    const deck = await story(page).boundingBox();
    const picture = await frame(page).boundingBox();
    if (!deck || !picture) throw new Error("no deck");
    expect(deck.y).toBeGreaterThanOrEqual(area.top - 1);
    expect(deck.y + deck.height).toBeLessThanOrEqual(area.bottom + 1);
    expect(picture.y).toBeGreaterThanOrEqual(deck.y);
    expect(picture.y + picture.height).toBeLessThanOrEqual(
      deck.y + deck.height,
    );
    // No sideways scroll, and the picture is not cropped by its screen.
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const img = await slideOn(page).locator("img").first().boundingBox();
    const screen = await slideOn(page).locator(".story-screen").boundingBox();
    expect(Math.abs((img?.width ?? 0) - (screen?.width ?? 1))).toBeLessThan(2);
    expect(Math.abs((img?.height ?? 0) - (screen?.height ?? 1))).toBeLessThan(
      2,
    );
  });

  // At these sizes and text sizes the picture, title, text, button
  // and bar in one view, nothing scrolling.
  const SIZES: Array<[number, number]> = [
    [360, 780],
    [384, 832],
    [390, 844],
    [1280, 720],
    [1440, 900],
  ];
  for (const [w, h] of SIZES) {
    for (const scale of [2, 3]) {
      test(`a two-sentence slide with a button fits at ${w}x${h}, text size ${scale === 2 ? "default" : "largest"}`, async ({
        page,
      }, testInfo) => {
        test.skip(testInfo.project.name !== "desktop", "sizes are set here");
        await page.setViewportSize({ width: w, height: h });
        await page.addInitScript(
          (step) => localStorage.setItem("textScale", String(step)),
          scale,
        );
        await fixture(page, (slides) => {
          slides[slides.length - 1].html = TWO_SENTENCES;
          slides[slides.length - 1].link = LINK;
        });
        await open(page, `${JOB}?slide=2`);
        await expect(dot(page, 1)).toHaveAttribute("aria-current", "step");
        const area = await visibleArea(page);
        const deck = await story(page).boundingBox();
        const picture = await frame(page).boundingBox();
        const link = await slideOn(page)
          .getByRole("link", { name: LINK.label })
          .boundingBox();
        const bar = await story(page).locator('[data-step="1"]').boundingBox();
        if (!deck || !picture || !link || !bar)
          throw new Error("something is missing");
        expect(deck.y).toBeGreaterThanOrEqual(area.top - 1);
        expect(deck.y + deck.height).toBeLessThanOrEqual(area.bottom + 1);
        // The button is in the deck above the bar; the picture is above the
        // text on a phone and beside it on a desk.
        expect(link.y + link.height).toBeLessThanOrEqual(bar.y + 1);
        // Stacked where the deck is narrow (a phone, or a large text size),
        // side by side where it is wide.
        const stacked = picture.y + picture.height <= link.y + 1;
        const beside = picture.x + picture.width <= link.x + 1;
        expect(w < 768 ? stacked : stacked || beside).toBe(true);
        expect(link.x + link.width).toBeLessThanOrEqual(deck.x + deck.width);
        // The text scrolls nowhere.
        const clipped = await slideOn(page).evaluate((slide) => {
          const prose = slide.querySelector(".slide-prose")!;
          let box: Element | null = prose;
          while (
            box &&
            box !== slide &&
            getComputedStyle(box).overflowY !== "auto"
          ) {
            box = box.parentElement;
          }
          return box && box !== slide ? box.scrollHeight - box.clientHeight : 0;
        });
        expect(clipped).toBeLessThanOrEqual(1);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        // S1: on a phone the picture stays large, not a thumbnail: most of a
        // third of the deck at the largest text, which the text shares.
        if (w < 768) {
          expect(picture.height).toBeGreaterThan(
            deck.height * (scale === 2 ? 0.3 : 0.2),
          );
        }
      });
    }
  }

  for (const [w, h] of SIZES) {
    for (const scale of [2, 3]) {
      test(`a desk picture is whole at ${w}x${h}, text size ${scale === 2 ? "default" : "largest"}`, async ({
        page,
      }, testInfo) => {
        test.skip(testInfo.project.name !== "desktop", "sizes are set here");
        await page.setViewportSize({ width: w, height: h });
        await page.addInitScript(
          (step) => localStorage.setItem("textScale", String(step)),
          scale,
        );
        await deskDeck(page);
        await open(page, JOB);
        await settledFrame(page);
        const area = await visibleArea(page);
        const deck = await story(page).boundingBox();
        const window_ = await frame(page).boundingBox();
        const screen = await slideOn(page)
          .locator(".story-screen")
          .boundingBox();
        const link = await slideOn(page)
          .getByRole("link", { name: LINK.label })
          .boundingBox();
        const bar = await story(page).locator('[data-step="1"]').boundingBox();
        if (!deck || !window_ || !screen || !link || !bar)
          throw new Error("something is missing");
        expect(deck.y).toBeGreaterThanOrEqual(area.top - 1);
        expect(deck.y + deck.height).toBeLessThanOrEqual(area.bottom + 1);
        // The whole picture: its own shape, inside the deck, above the bar.
        expect(screen.width / screen.height).toBeCloseTo(1.6, 1);
        expect(window_.x).toBeGreaterThanOrEqual(deck.x);
        expect(window_.x + window_.width).toBeLessThanOrEqual(
          deck.x + deck.width,
        );
        expect(window_.y).toBeGreaterThanOrEqual(deck.y);
        expect(window_.y + window_.height).toBeLessThanOrEqual(bar.y);
        expect(link.y + link.height).toBeLessThanOrEqual(bar.y + 1);
        // On a phone it takes the slide's width, the text under it.
        if (w < 768) {
          expect(window_.width).toBeGreaterThan(deck.width * 0.75);
          expect(window_.y + window_.height).toBeLessThanOrEqual(link.y);
        }
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      });
    }
  }
});

test.describe("reduced motion", () => {
  test("nothing moves, the ring stands still and every step is reached by hand", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await fixture(page, (slides) => {
      slides[0].tap = TAP;
    });
    await open(page, JOB);
    await expect(story(page)).toHaveAttribute("data-motion", "off");
    await expect(slideOn(page).locator(".story-ring")).toBeVisible();
    expect(await oldestAnimation(page)).toBe(0);
    expect(await scales(page)).toEqual({ pic: 1, frame: 1 });
    await tapFrame(page, 0.85);
    await expectOn(page, 1);
    await dot(page, 0).click();
    await expectOn(page, 0);
  });
});

test.describe("other books", () => {
  test("a TAK Guide page keeps the slide deck it had", async ({ page }) => {
    await page.goto(OLD_DECK);
    await expect(
      page.locator("[data-current] [data-swipe-scope='slides']"),
    ).toHaveCount(1);
    await expect(page.locator("[data-story]")).toHaveCount(0);
    await expect(page.locator("[data-seg]")).toHaveCount(0);
    await expect(page.locator(".story-frame")).toHaveCount(0);
  });

  test("a TAK Guide page turn straight after a step opens on the first slide", async ({
    page,
  }) => {
    await page.goto(OLD_DECK);
    const deck = page.locator("[data-current] [data-swipe-scope='slides']");
    await expect(deck.locator("img").first()).toBeVisible();
    await page.waitForTimeout(2500);
    const slides = deck.locator('[aria-roledescription="slide"]');
    const count = await slides.count();
    await deck
      .getByRole(isPhone(page) ? "button" : "tab", {
        name: String(count),
        exact: true,
      })
      .click();
    await expect(slides.nth(count - 1)).not.toHaveAttribute("inert");
    await deck.locator('[data-step="1"]').click();
    await expect(page).not.toHaveURL(/chat-with-your-team/);
    await page.waitForTimeout(1500);
    expect(new URL(page.url()).search).not.toMatch(/slide=(?!1\b)/);
  });
});
