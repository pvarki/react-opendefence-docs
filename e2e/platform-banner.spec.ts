import { expect, test, type Page } from "@playwright/test";

// "What is OpenDefence? It's a platform.": four scenes of one stage in a
// loop, two of slowed footage with pointers and two drawn. The intro and the
// orientation tour hide the page behind them.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("od-intro-seen-v1", "1");
    localStorage.setItem("od-orient-seen-v1", "1");
  });
});

const banner = (page: Page) => page.locator("[data-platform-banner]");
const scene = (page: Page) => banner(page).getAttribute("data-pb-scene");
const shot = (page: Page) => banner(page).getAttribute("data-pb-shot");
const stage = (page: Page) => banner(page).locator("[data-pb-stage]");
/** The stage is the whole view with the full (9:16) crop under 1024 px, 16:9 with the wide one from it. */
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 1024;

/** The statement shown now. */
const caption = (page: Page) =>
  banner(page).locator('[data-pb-caption][aria-hidden="false"]');

async function open(page: Page) {
  await page.goto("/en");
  await banner(page).scrollIntoViewIfNeeded();
  await expect(banner(page)).toBeVisible();
}

/** How many animations and transitions the banner has right now. */
const animations = (page: Page) =>
  banner(page).evaluate((el) => el.getAnimations({ subtree: true }).length);

/** Plays the CSS clock `rate` times faster (Chromium), so that the whole loop passes in a moment. */
async function speedUp(page: Page, rate: number) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: rate });
}

const bar = (page: Page) => banner(page).getByRole("slider");
const segment = (page: Page, i: number) =>
  banner(page).locator(`[data-pb-seg="${i}"]`);
/** The sizes the banner is checked at, on the project's kind of screen. */
const sizesOf = (page: Page) =>
  isPhone(page)
    ? [
        [390, 844],
        [384, 832],
        [360, 780],
      ]
    : [
        [1440, 900],
        [1280, 720],
      ];

/** Presses the start of a segment of the story bar. */
async function press(page: Page, i: number) {
  await segment(page, i).click({ position: { x: 1, y: 1 } });
}

/** Picks a scene by its first segment. */
async function pick(page: Page, i: number) {
  await banner(page)
    .locator(`[data-pb-group="${i}"]`)
    .first()
    .click({ position: { x: 1, y: 1 } });
  await expect.poll(() => scene(page)).toBe(String(i));
}

/** Takes hold of the bar `part` of the way into segment `i`, with the mouse. */
async function hold(page: Page, i: number, part: number) {
  const box = (await segment(page, i).boundingBox())!;
  await page.mouse.move(box.x + box.width * part, box.y + box.height / 2);
  await page.mouse.down();
}

/** Moves the held mouse `part` of the way into segment `i`. */
async function slide(page: Page, i: number, part: number) {
  const box = (await segment(page, i).boundingBox())!;
  await page.mouse.move(box.x + box.width * part, box.y + box.height / 2, {
    steps: 4,
  });
}

/**
 * The tags of the shot on show against its clock: how far it is, which tags are
 * there in full or not at all, and which ought to be by their own delays.
 */
const tagsAt = (page: Page) =>
  banner(page).evaluate((el) => {
    const clock = el.querySelector(".pb-fillbar")!;
    const at = Number(clock.getAnimations()[0].currentTime) / 1000;
    const length = parseFloat(getComputedStyle(clock).animationDuration);
    const tags = [...el.querySelectorAll("[data-pb-stage] li > span")].map(
      (tag) => {
        const c = getComputedStyle(tag);
        return {
          text: tag.textContent,
          from: parseFloat(c.animationDelay),
          full: parseFloat(c.animationDelay) + parseFloat(c.animationDuration),
          opacity: Number(c.opacity),
        };
      },
    );
    return { at, length, tags };
  });

/** Every tag that is due is there in full, and none of the later ones. */
async function expectTagsOfTheMoment(page: Page) {
  const { at, tags } = await tagsAt(page);
  for (const tag of tags) {
    if (tag.full <= at) expect(tag.opacity, `${tag.text} at ${at}`).toBe(1);
    if (tag.from >= at) expect(tag.opacity, `${tag.text} at ${at}`).toBe(0);
  }
}

/** The boxes of the stage's texts: every one is inside the stage. */
async function expectTextsInside(page: Page) {
  const out = await stage(page).evaluate((el) => {
    const s = el.getBoundingClientRect();
    return [...el.querySelectorAll("li")]
      .map((li) => ({ text: li.textContent, r: li.getBoundingClientRect() }))
      .filter(
        ({ r }) =>
          r.left < s.left - 0.5 ||
          r.right > s.right + 0.5 ||
          r.top < s.top - 0.5 ||
          r.bottom > s.bottom + 0.5,
      )
      .map(({ text }) => text);
  });
  expect(out).toEqual([]);
}

const TITLES: [string, string, string][] = [
  ["home-title-what", "What is OpenDefence?", "home-platform"],
  ["home-title-can", "What can you do with OpenDefence?", "home-capabilities"],
  ["home-title-videos", "See how it works", "home-videos"],
  ["home-title-guides", "See step by step guides", "home-start"],
  ["home-title-involve", "Contribute or customize, it's open!", "home-involve"],
];

const ORDER = [
  "home-title-what",
  "home-platform",
  "home-title-can",
  "home-capabilities",
  "home-title-videos",
  "home-videos",
  "home-title-guides",
  "home-start",
  "home-apps",
  "home-roles",
  "home-title-involve",
  "home-involve",
];

test.describe("the page", () => {
  test("tells it in order: what it is, what it gives, how to start", async ({
    page,
  }) => {
    await open(page);
    // The headings that are on this build, top to bottom.
    const found = await page.evaluate(
      (ids) =>
        ids
          .map((id) => {
            const heading = document.getElementById(id);
            return heading
              ? { id, top: heading.getBoundingClientRect().top + scrollY }
              : null;
          })
          .filter((s): s is { id: string; top: number } => s !== null),
      ORDER,
    );
    const ids = found.map((s) => s.id);
    // Everything but the videos and their title (some languages hide them) is there, in order.
    expect(ids).toEqual(ORDER.filter((id) => ids.includes(id)));
    const optional = ["home-title-videos", "home-videos"];
    for (const id of ORDER.filter((id) => !optional.includes(id))) {
      expect(ids).toContain(id);
    }
    const tops = found.map((s) => s.top);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
  });

  test("has five title banners that look the same, larger than any section title", async ({
    page,
  }) => {
    await open(page);
    const styles: string[][] = [];
    for (const [id, name] of TITLES) {
      if ((await page.locator(`#${id}`).count()) === 0) {
        expect(id).toBe("home-title-videos");
        continue;
      }
      const heading = page.getByRole("heading", { level: 2, name });
      await expect(heading).toHaveAttribute("id", id);
      const banner = page
        .locator("[data-title-banner]")
        .filter({ has: heading });
      // One heading with the title and no other words, whatever is drawn round it.
      await expect(banner.getByRole("heading")).toHaveCount(1);
      await expect(banner).toHaveText(name);
      styles.push(
        await heading.evaluate((el) => {
          const s = getComputedStyle(el);
          return [s.fontSize, s.fontWeight, s.fontFamily, s.color, s.textAlign];
        }),
      );
    }
    for (const style of styles) expect(style).toEqual(styles[0]);
    const size = parseFloat(styles[0][0]);
    const platform = await page
      .getByRole("heading", { name: "It's an open platform." })
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size).toBeGreaterThan(platform);
  });

  test("the hero ends on the OpenDefence Platform", async ({ page }) => {
    await open(page);
    await expect(
      page.getByText(
        "Guides for using, administering and building on the OpenDefence Platform.",
      ),
    ).toBeVisible();
    await expect(
      banner(page).getByText("Use official capabilities or build your own"),
    ).toHaveCount(0);
    await expect(banner(page)).toHaveAttribute(
      "aria-labelledby",
      "home-platform",
    );
  });

  test("the capabilities band has its title, its button and a very small map credit", async ({
    page,
  }) => {
    await open(page);
    await expect(
      page.getByRole("heading", { level: 2, name: "Official capabilities" }),
    ).toBeVisible();
    await expect(page.getByText("What your unit can do")).toHaveCount(0);
    const band = page.locator("[data-showcase-band]");
    await expect(
      band.getByRole("link", { name: "See guide to the capabilities" }),
    ).toBeVisible();
    await expect(band.getByText("Capabilities", { exact: true })).toHaveCount(
      0,
    );
    const credit = band.locator("[data-cap-credit]");
    await expect(credit).toBeVisible();
    await expect(credit).toHaveCSS("font-size", "9px");
    await expect(credit).toHaveCSS("text-align", "right");
  });

  test("the services have their line under the title", async ({ page }) => {
    await open(page);
    const apps = page.locator('section[aria-labelledby="home-apps"]');
    await expect(
      apps.getByRole("heading", { name: "Services in Deploy App" }),
    ).toBeVisible();
    await expect(
      apps.getByText("The official product integrations"),
    ).toBeVisible();
  });

  test("all the text is on the picture at every size, and the tags are mono", async ({
    page,
  }) => {
    await open(page);
    const s = (await stage(page).boundingBox())!;
    const panel = (await banner(page)
      .locator("[data-pb-panel]")
      .boundingBox())!;
    const view = page.viewportSize()!;
    // The text lies on the frame's lower edge, and nothing is beside or under it.
    expect(panel.x).toBeGreaterThanOrEqual(s.x - 0.5);
    expect(panel.x + panel.width).toBeLessThanOrEqual(s.x + s.width + 0.5);
    expect(panel.y).toBeGreaterThan(s.y);
    expect(panel.y + panel.height).toBeCloseTo(s.y + s.height, 0);
    if (isPhone(page)) {
      expect(s.width).toBeCloseTo(view.width, 0);
    } else {
      expect(s.width / s.height).toBeCloseTo(16 / 9, 1);
      expect(s.x + s.width / 2).toBeCloseTo(view.width / 2, -1);
      expect((await banner(page).boundingBox())!.height).toBeLessThan(
        view.height,
      );
    }
    const tag = stage(page).locator("li > span").first();
    const [family, size] = await tag.evaluate((el) => {
      const c = getComputedStyle(el);
      return [c.fontFamily, parseFloat(c.fontSize)];
    });
    expect(family).toContain("JetBrains Mono");
    expect(size).toBeGreaterThanOrEqual(13);
  });
});

test.describe("with motion", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
  });

  test("says something in every scene, and the segments follow", async ({
    page,
  }) => {
    await open(page);
    await expect(banner(page).locator("[data-pb-caption]")).toHaveCount(4);
    await expect(banner(page).locator("[aria-live]")).toHaveAttribute(
      "aria-live",
      "off",
    );
    await expect(caption(page)).toContainText(
      "Operations need tools that show you the situation and let you command and control the mission.",
    );
    await expect(caption(page).locator("[data-pb-answer]")).toHaveText(
      "OpenDefence is a modular platform to make that happen.",
    );
    const lines: [number, string[]][] = [
      [
        1,
        [
          "OpenDefence lets you deploy the tools your troops need. One login for all tools, one server for a unit. Federation between units is under construction.",
        ],
      ],
      [
        2,
        [
          "Use products you need.",
          "The platform's core, Deploy App, has a number of official product integrations made by us. You can develop your own for your need.",
        ],
      ],
      [
        3,
        [
          "Deploy your sovereign servers.",
          "Each unit can manage their users using Deploy App.",
          "No single point of failure. Decentralized, as a military service should be.",
          "Links between the servers are under construction.",
        ],
      ],
    ];
    for (const [i, texts] of lines) {
      await pick(page, i);
      for (const text of texts) {
        await expect(caption(page).getByText(text)).toBeVisible();
      }
    }
    // Only the scene on show is read out.
    await expect(
      banner(page).locator('[data-pb-caption][aria-hidden="true"]'),
    ).toHaveCount(3);
  });

  test("the stage has a name that follows the scene, a group for footage and a picture for a drawing", async ({
    page,
  }) => {
    await open(page);
    await expect(
      page.getByRole("group", { name: /^Scene 1 of 4: slowed footage/ }),
    ).toBeVisible();
    await pick(page, 1);
    await expect(
      page.getByRole("group", { name: /^Scene 2 of 4: slowed footage/ }),
    ).toBeVisible();
    await pick(page, 2);
    await expect(
      page.getByRole("img", { name: /^Scene 3 of 4: toy bricks/ }),
    ).toBeVisible();
    await pick(page, 3);
    await expect(
      page.getByRole("img", { name: /^Scene 4 of 4: the box shrinks/ }),
    ).toBeVisible();
  });

  test("the story bar has a segment an animation, parted by scene, inside the frame", async ({
    page,
  }) => {
    await open(page);
    for (const [width, height] of sizesOf(page)) {
      await page.setViewportSize({ width, height });
      await banner(page).scrollIntoViewIfNeeded();
      await press(page, 0);
      const { frame, slider, segments, groups, covered } = await banner(
        page,
      ).evaluate((el) => {
        const rect = (n: Element) => n.getBoundingClientRect().toJSON();
        const all = [...el.querySelectorAll("[data-pb-seg]")];
        const slider = el.querySelector("[data-pb-bar]")!;
        const below = slider.getBoundingClientRect().bottom;
        return {
          frame: rect(el.querySelector("[data-pb-stage]")!),
          slider: rect(slider),
          segments: all.map(rect),
          groups: all.map((n) => n.getAttribute("data-pb-group")),
          // The shot's label and the footage credit.
          covered: [
            ...el.querySelectorAll(
              "[data-pb-stage] li[data-pb-label] > span, [data-pb-stage] .leading-none",
            ),
          ]
            .filter(
              (n) =>
                n.getBoundingClientRect().top < below - 0.5 &&
                n.getBoundingClientRect().bottom > 0,
            )
            .map((n) => n.textContent),
        };
      });
      const at = `${width}x${height}`;
      expect(groups, at).toEqual(["0", "0", "0", "1", "1", "2", "3"]);
      expect(slider.left, at).toBeGreaterThanOrEqual(frame.left - 0.5);
      expect(slider.right, at).toBeLessThanOrEqual(frame.right + 0.5);
      expect(slider.top, at).toBeGreaterThanOrEqual(frame.top - 0.5);
      expect(slider.height, at).toBeGreaterThanOrEqual(44);
      for (const s of segments) {
        expect(s.height, at).toBeGreaterThanOrEqual(6);
        expect(s.height, at).toBeLessThanOrEqual(13);
      }
      for (const s of segments)
        expect(s.width, at).toBeCloseTo(segments[0].width, 0);
      const gaps = segments.slice(1).map((s, i) => s.left - segments[i].right);
      for (const i of [2, 4, 5]) expect(gaps[i], at).toBeGreaterThan(gaps[0]);
      expect(covered, at).toEqual([]);
    }
    const pause = await banner(page).locator("[data-pb-pause]").boundingBox();
    expect(pause!.width).toBeGreaterThanOrEqual(44);
    expect(pause!.height).toBeGreaterThanOrEqual(44);
  });

  test("a press in the middle of a segment shows that animation half way", async ({
    page,
  }) => {
    await open(page);
    for (let i = 0; i < 7; i++) {
      await hold(page, i, 0.5);
      await expect(bar(page)).toHaveAttribute("aria-valuenow", String(i + 1));
      await expect(banner(page)).toHaveAttribute("data-pb-motion", "paused");
      await expect
        .poll(async () => {
          const { at, length } = await tagsAt(page);
          return Math.abs(at / length - 0.5);
        })
        .toBeLessThan(0.03);
      await expectTagsOfTheMoment(page);
      // The footage stands at the same moment, at the clip's own rate.
      const off = await banner(page).evaluate((el) => {
        const v = el.querySelector<HTMLVideoElement>("video[data-on]");
        if (!v) return 0;
        const clock = el.querySelector(".pb-fillbar")!;
        const at = Number(clock.getAnimations()[0].currentTime) / 1000;
        return Math.abs(
          v.currentTime - Math.min(at * v.playbackRate, v.duration || Infinity),
        );
      });
      expect(off).toBeLessThan(0.1);
      await page.mouse.up();
    }
  });

  test("the soldier and the front page are one animation: early the soldier, later the screen", async ({
    page,
  }) => {
    await open(page);
    const soldier = stage(page).locator("li", { hasText: "Access to tools" });
    const front = stage(page).locator("li", {
      hasText: "Deploy App, your unit's front page",
    });
    const screen = stage(page).locator("[data-pb-screen]");
    await hold(page, 3, 0.15);
    await expect(soldier).toHaveCSS("opacity", "1");
    await expect(screen).toHaveCSS("opacity", "0");
    await expect(front.locator("span")).toHaveCSS("opacity", "0");
    await slide(page, 3, 0.6);
    await expect(screen).toHaveCSS("opacity", "1");
    await expect(front.locator("span")).toHaveCSS("opacity", "1");
    await expect(soldier).toHaveCSS("opacity", "0");
    await slide(page, 3, 0.15);
    await expect(soldier).toHaveCSS("opacity", "1");
    await expect(screen).toHaveCSS("opacity", "0");
    await page.mouse.up();
  });

  test("a drag moves through the animations both ways, and letting go plays on", async ({
    page,
  }) => {
    await open(page);
    await hold(page, 0, 0.1);
    for (let i = 1; i < 7; i++) await slide(page, i, 0.5);
    expect(await scene(page)).toBe("3");
    await expect(caption(page)).toContainText("Deploy your sovereign servers.");

    // Back from a later place: the tags that come after it are gone.
    await slide(page, 0, 0.9);
    await expectTagsOfTheMoment(page);
    const later = (await tagsAt(page)).tags.filter((t) => t.opacity === 1);
    await slide(page, 0, 0.2);
    await expectTagsOfTheMoment(page);
    const earlier = (await tagsAt(page)).tags.filter((t) => t.opacity === 1);
    expect(earlier.length).toBeLessThan(later.length);

    const held = (await tagsAt(page)).at;
    await page.mouse.up();
    await expect(banner(page)).toHaveAttribute("data-pb-motion", "run");
    await expect
      .poll(async () => (await tagsAt(page)).at)
      .toBeGreaterThan(held + 0.3);
    expect(await page.evaluate(() => String(getSelection()))).toBe("");

    // Paused, it stays where it is put.
    await banner(page).locator("[data-pb-pause]").click();
    await hold(page, 2, 0.6);
    await page.mouse.up();
    const stood = (await tagsAt(page)).at;
    await page.waitForTimeout(600);
    expect((await tagsAt(page)).at).toBe(stood);
    await expect(banner(page)).toHaveAttribute("data-pb-motion", "paused");
  });

  test("a drag back along the bar stays on the page, with the mouse and with a finger", async ({
    page,
  }) => {
    await open(page);
    const url = page.url();
    const middle = async (i: number) => {
      const box = (await segment(page, i).boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    // The page turn is judged on release, and would come a moment later.
    const stays = async () => {
      await page.waitForTimeout(1000);
      expect(page.url()).toBe(url);
      await expect(bar(page)).toHaveAttribute("aria-valuetext", /, 1 of 7$/);
    };

    await hold(page, 6, 0.5);
    await slide(page, 0, 0.5);
    await page.mouse.up();
    await stays();

    if (!isPhone(page)) return;
    await press(page, 6);
    const [from, to] = [await middle(6), await middle(0)];
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: string, x?: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type: type as "touchStart",
        touchPoints: x === undefined ? [] : [{ x, y: from.y }],
      });
    await touch("touchStart", from.x);
    for (let n = 1; n <= 8; n++)
      await touch("touchMove", from.x + ((to.x - from.x) * n) / 8);
    await touch("touchEnd");
    await stays();
  });

  test("a tag keeps its size when the bar comes back from the screen drawing back", async ({
    page,
  }) => {
    await open(page);
    await banner(page).locator("[data-pb-pause]").click();
    const sizes = () =>
      stage(page)
        .locator("li > span")
        .evaluateAll((tags) =>
          tags.map((t) => {
            const el = t as HTMLElement;
            return `${el.textContent} ${el.offsetWidth}x${el.offsetHeight}`;
          }),
        );
    await hold(page, 3, 0.6);
    await page.mouse.up();
    const direct = await sizes();
    // The screen has nearly drawn back: everything on it is scaled down.
    await hold(page, 3, 0.99);
    // A stage that changes size measures the tags again, as a late font does.
    const view = page.viewportSize()!;
    await page.setViewportSize({ width: view.width, height: view.height - 2 });
    await page.setViewportSize(view);
    await page.waitForTimeout(300);
    await slide(page, 3, 0.6);
    await page.mouse.up();
    await expect.poll(sizes).toEqual(direct);
  });

  test("the keyboard moves the bar from animation to animation", async ({
    page,
  }) => {
    await open(page);
    await bar(page).focus();
    for (const [key, text] of [
      ["End", "Deploy your sovereign servers, 7 of 7"],
      ["ArrowLeft", "Use products you need, 6 of 7"],
      ["Home", "Rifleman needs, 1 of 7"],
      ["ArrowRight", "Recon and forward observer needs, 2 of 7"],
    ]) {
      await page.keyboard.press(key);
      await expect(bar(page)).toHaveAttribute("aria-valuetext", text);
    }
    await expect(bar(page)).toBeFocused();
  });

  test("a swipe up from the bar scrolls the page and moves nothing", async ({
    page,
  }) => {
    test.skip(!isPhone(page), "touch only");
    await open(page);
    await expect(banner(page)).toHaveAttribute("data-pb-motion", "run");
    const before = (await segment(page, 5).boundingBox())!;
    const x = before.x + before.width / 2;
    const y = before.y + before.height / 2;
    // A finger's own events: Input.synthesizeScrollGesture scrolls nothing in headless Chromium on Linux.
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: string, to?: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type: type as "touchStart",
        touchPoints: to === undefined ? [] : [{ x, y: to }],
      });
    await touch("touchStart", y);
    for (let n = 1; n <= 15; n++) await touch("touchMove", y - n * 20);
    await touch("touchEnd");
    await expect
      .poll(async () => (await segment(page, 5).boundingBox())!.y)
      .toBeLessThan(before.y - 100);
    await expect(banner(page)).not.toHaveAttribute("data-pb-held", "");
    expect(await scene(page)).toBe("0");
  });

  test("the loop goes through the scenes by itself and round, and pause stops it", async ({
    page,
  }) => {
    await open(page);
    await expect(banner(page)).toHaveAttribute("data-pb-motion", "run");
    expect(await scene(page)).toBe("0");
    // Note every scene the banner goes through, so that a busy machine cannot miss one.
    await banner(page).evaluate((el) => {
      const seen: string[] = [];
      (window as unknown as { __scenes: string[] }).__scenes = seen;
      const note = () => {
        const now = el.dataset.pbScene ?? "";
        if (seen[seen.length - 1] !== now) seen.push(now);
      };
      new MutationObserver(note).observe(el, { attributes: true });
      note();
    });
    // 8 times the speed: a scene lasts a second or two, slow enough for a busy machine to see.
    await speedUp(page, 8);
    const scenes = () =>
      page.evaluate(
        () => (window as unknown as { __scenes: string[] }).__scenes,
      );
    await expect
      .poll(async () => (await scenes()).length, { timeout: 30000 })
      .toBeGreaterThanOrEqual(5);
    expect((await scenes()).slice(0, 5)).toEqual(["0", "1", "2", "3", "0"]);

    const pause = banner(page).locator("[data-pb-pause]");
    await expect(pause).toHaveAccessibleName("Pause the animation");
    await pause.click();
    await expect(banner(page)).toHaveAttribute("data-pb-motion", "paused");
    await expect(pause).toHaveAccessibleName("Play the animation");
    // The clocks stop with the next two frames: let a clock that had just run out finish its step.
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
    const stopped = [await scene(page), await shot(page)];
    // 1.5 s at 8 times the speed is 12 s of loop: it would have moved on.
    await page.waitForTimeout(1500);
    expect([await scene(page), await shot(page)]).toEqual(stopped);
    // Every clip stands still with it.
    expect(
      await banner(page).evaluate((el) =>
        [...el.querySelectorAll("video")].every((v) => v.paused),
      ),
    ).toBe(true);

    await pause.click();
    await expect(banner(page)).toHaveAttribute("data-pb-motion", "run");
    await expect
      .poll(async () => [await scene(page), await shot(page)], {
        timeout: 15000,
      })
      .not.toEqual(stopped);
  });

  test("scene 1 shows its three shots one after another", async ({ page }) => {
    await open(page);
    // Note every scene, shot and label the banner goes through, so that a busy machine cannot miss one.
    await banner(page).evaluate((el) => {
      const seen: string[] = [];
      (window as unknown as { __seen: string[] }).__seen = seen;
      const labels = [
        "Rifleman needs",
        "Recon and forward observer needs",
        "Drone pilot needs",
      ];
      const note = () => {
        const label = labels.find((l) => el.textContent?.includes(l)) ?? "";
        const now = `${el.dataset.pbScene}:${el.dataset.pbShot}:${label}`;
        if (seen[seen.length - 1] !== now) seen.push(now);
      };
      new MutationObserver(note).observe(el, {
        attributes: true,
        childList: true,
        subtree: true,
      });
      note();
    });
    // 8 times the speed: a shot lasts about a second, slow enough for a busy machine to see.
    await speedUp(page, 8);
    await expect
      .poll(
        () =>
          page.evaluate(() =>
            (window as unknown as { __seen: string[] }).__seen.some((s) =>
              s.startsWith("1:"),
            ),
          ),
        { timeout: 15000 },
      )
      .toBe(true);
    const seen = await page.evaluate(
      () => (window as unknown as { __seen: string[] }).__seen,
    );
    expect(seen.slice(0, 4)).toEqual([
      "0:0:Rifleman needs",
      "0:1:Recon and forward observer needs",
      "0:2:Drone pilot needs",
      expect.stringMatching(/^1:0:/),
    ]);
  });

  test("a shot's texts are a list, and each one sits inside the stage", async ({
    page,
  }) => {
    await open(page);
    await speedUp(page, 40);
    await pick(page, 0);
    const list = stage(page).locator("ul");
    await expect(list.getByRole("listitem")).toHaveCount(4);
    await expect(
      list.getByText("to know where the threat is, in the air and on land"),
    ).toHaveCount(1);
    await expectTextsInside(page);
    await expect(
      stage(page).getByText("Video: Finnish Defence Forces"),
    ).toBeVisible();
  });

  test("the tags come one at a time, each with time to be read before its shot ends", async ({
    page,
  }) => {
    await open(page);
    // Note every shot's pace off its animation styles, whatever it is set to,
    // as the banner goes through the shots: the styles do not change when the
    // clock is sped up.
    await banner(page).evaluate((el) => {
      const seen: Record<string, unknown> = {};
      (window as unknown as { __pace: typeof seen }).__pace = seen;
      const end = (node: Element) => {
        const c = getComputedStyle(node);
        return parseFloat(c.animationDelay) + parseFloat(c.animationDuration);
      };
      const note = () => {
        const clock = el.querySelector(".pb-fillbar");
        if (!clock) return;
        const { pbScene, pbShot } = (el as HTMLElement).dataset;
        seen[`${pbScene}:${pbShot}`] ??= {
          shot: end(clock),
          runs: getComputedStyle(clock).animationIterationCount,
          tags: [
            ...el.querySelectorAll(
              "[data-pb-stage] li:not([data-pb-label]) > span",
            ),
          ].map(end),
          loops: [...el.querySelectorAll("video")].some((v) => v.loop),
        };
      };
      new MutationObserver(note).observe(el, {
        attributes: true,
        childList: true,
        subtree: true,
      });
      note();
    });
    await speedUp(page, 8);
    type Pace = {
      shot: number;
      runs: string;
      tags: number[];
      loops: boolean;
    };
    const paces = () =>
      page.evaluate(
        () => (window as unknown as { __pace: Record<string, Pace> }).__pace,
      );
    const shots = ["0:0", "0:1", "0:2", "1:0", "1:1"];
    await expect
      .poll(async () => Object.keys(await paces()), { timeout: 20000 })
      .toEqual(expect.arrayContaining(shots));
    const all = await paces();
    for (const id of shots) {
      const { shot, runs, tags, loops } = all[id];
      expect(runs, id).toBe("1");
      expect(loops, id).toBe(false);
      tags.slice(1).forEach((t, i) => expect(t, id).toBeGreaterThan(tags[i]));
      expect(shot - tags[tags.length - 1], id).toBeGreaterThanOrEqual(2.5);
      // The two captions of the drawing: the first is alone for a while.
      if (id === "1:1") expect(tags[1] - tags[0]).toBeGreaterThanOrEqual(2);
    }
  });

  test("the clips wait: none is fetched before the banner is seen, then only the shot on and the next", async ({
    page,
  }) => {
    await page.goto("/en");
    await page.evaluate(() => window.scrollTo(0, 0));
    const preloads = () =>
      banner(page).evaluate((el) =>
        Object.fromEntries(
          [...el.querySelectorAll("video")].map((v) => [
            v.getAttribute("data-pb-video"),
            v.getAttribute("preload"),
          ]),
        ),
      );
    const before = await preloads();
    expect(Object.keys(before).sort()).toEqual([
      "needs/drone",
      "needs/observer",
      "needs/rifleman",
      "platform/phone",
    ]);
    // Nothing is named while the hero is all that is on screen.
    expect(Object.values(before).every((v) => v === "none")).toBe(true);

    await banner(page).scrollIntoViewIfNeeded();
    await expect(banner(page)).toHaveAttribute("data-pb-motion", "run");
    await expect
      .poll(async () =>
        Object.entries(await preloads())
          .filter(([, v]) => v === "auto")
          .map(([k]) => k)
          .sort(),
      )
      .toEqual(["needs/observer", "needs/rifleman"]);
  });

  test("the loop waits while the banner is out of view", async ({ page }) => {
    await page.goto("/en");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page
      .locator("[data-showcase-band]")
      .evaluate((el) => el.scrollIntoView({ block: "start" }));
    await speedUp(page, 40);
    await expect(banner(page)).toHaveAttribute("data-pb-motion", "paused");
    await page.waitForTimeout(800);
    expect(await scene(page)).toBe("0");
    // A scene that has not started shows its end state, not an empty first frame.
    expect(await animations(page)).toBe(0);
    await expect(
      banner(page).getByText("Rifleman needs", { exact: true }),
    ).toHaveCSS("opacity", "1");
    await banner(page).scrollIntoViewIfNeeded();
    await expect(banner(page)).toHaveAttribute("data-pb-motion", "run");
    await expect.poll(() => animations(page)).toBeGreaterThan(0);
  });

  test("a scene the keyboard picks while paused stands in its end state, and play plays it", async ({
    page,
  }) => {
    await open(page);
    const pause = banner(page).locator("[data-pb-pause]");
    await pause.click();
    await expect(banner(page)).toHaveAttribute("data-pb-motion", "paused");

    await bar(page).focus();
    await page.keyboard.press("End");
    await expect.poll(() => scene(page)).toBe("3");
    // Every copy of the box is on its unit and nothing plays.
    await expect(banner(page).locator("use")).toHaveCount(
      isPhone(page) ? 9 : 12,
    );
    await expect.poll(() => animations(page)).toBe(0);

    await page.keyboard.press("ArrowLeft");
    await expect(
      banner(page).locator("svg text", { hasText: "TAK" }),
    ).toHaveCSS("opacity", "1");
    await expect.poll(() => animations(page)).toBe(0);
    // The segment of the scene on show is filled whole, as its end state is.
    const fill = segment(page, 5).locator("[data-pb-fill]");
    await expect(fill).toHaveCount(1);
    expect(await fill.evaluate((el) => el.getAnimations().length)).toBe(0);

    // A footage scene picked while paused shows its poster with every pointer.
    await page.keyboard.press("Home");
    await expect.poll(() => animations(page)).toBe(0);
    await expect(stage(page).locator("ul").getByRole("listitem")).toHaveCount(
      4,
    );
    for (const li of await stage(page).locator("ul li").all()) {
      await expect(li.locator("span").first()).toHaveCSS("opacity", "1");
    }

    await pause.click();
    await expect(banner(page)).toHaveAttribute("data-pb-motion", "run");
    await expect.poll(() => animations(page)).toBeGreaterThan(0);
  });

  test("no sideways scroll", async ({ page }) => {
    await open(page);
    const overflow = await page.evaluate(() => {
      const scroller = [...document.querySelectorAll("div")].find(
        (d) =>
          /overflow-y-auto/.test(d.className) &&
          d.querySelector("[data-platform-banner]"),
      );
      return {
        doc: document.documentElement.scrollWidth - innerWidth,
        scroller: scroller ? scroller.scrollWidth - scroller.clientWidth : 0,
      };
    });
    expect(overflow.doc).toBeLessThanOrEqual(0);
    expect(overflow.scroller).toBeLessThanOrEqual(0);
    const box = await banner(page).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(
      page.viewportSize()!.width + 0.5,
    );
  });
});

test.describe("with reduced motion", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  test("nothing moves, no clip is fetched, and the bar jumps between the end states", async ({
    page,
  }) => {
    await open(page);
    await expect(banner(page)).toHaveAttribute("data-pb-motion", "still");
    expect(await scene(page)).toBe("0");
    // No animation at all, and no pause button: there is nothing to pause.
    expect(await animations(page)).toBe(0);
    await expect(banner(page).locator("[data-pb-pause]")).toHaveCount(0);
    expect(
      await banner(page).evaluate((el) =>
        [...el.querySelectorAll("video")].map((v) => v.getAttribute("preload")),
      ),
    ).toEqual(["none", "none", "none", "none"]);

    await expect(banner(page).locator("[data-pb-seg]")).toHaveCount(7);
    // Scene 1's end state: the poster, with all of the shot's pointers on it.
    await expect(
      page.getByRole("group", { name: /^Scene 1 of 4/ }),
    ).toBeVisible();
    await expect(stage(page).locator("ul").getByRole("listitem")).toHaveCount(
      4,
    );
    await expectTextsInside(page);

    await press(page, 6);
    expect(await scene(page)).toBe("3");
    await expect(
      page.getByRole("img", { name: /^Scene 4 of 4/ }),
    ).toBeVisible();
    // A copy of the box on every unit below the brigade: 3 + 9 (3 + 6 on a phone).
    await expect(banner(page).locator("use")).toHaveCount(
      isPhone(page) ? 9 : 12,
    );
    // Still still after the time a scene takes.
    await page.waitForTimeout(1000);
    expect(await scene(page)).toBe("3");
    expect(await animations(page)).toBe(0);

    // The segment of the animation on show is full.
    const full = await segment(page, 6).evaluate(
      (el) =>
        el.firstElementChild!.getBoundingClientRect().width /
        el.getBoundingClientRect().width,
    );
    expect(full).toBeCloseTo(1, 2);

    await press(page, 0);
    expect(await scene(page)).toBe("0");
  });

  test("on a short phone no tag leaves the picture or hides the banner's text", async ({
    page,
  }) => {
    test.skip(!isPhone(page), "the upright picture only");
    // What a phone shows with the browser's bars out.
    await page.setViewportSize({ width: 390, height: 664 });
    await open(page);
    for (let i = 0; i < 3; i++) {
      await press(page, i);
      await expectTextsInside(page);
      const title = (await banner(page).locator("h3").boundingBox())!;
      for (const tag of await stage(page).locator("li").all()) {
        const box = (await tag.boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(title.y);
      }
    }
  });

  test("the front page stands in its phone screen, scrolled, with every tag, at every size and language", async ({
    page,
  }) => {
    const sizes = sizesOf(page);
    const words = {
      en: ["the shared map", "live video", "chat and calls", "shared files"],
      fi: ["yhteinen kartta", "suora video", "tangenttipuhe"],
      sv: ["gemensam karta", "livevideo", "under uppbyggnad"],
    };
    for (const [locale, tags] of Object.entries(words)) {
      await page.goto(`/${locale}`);
      await banner(page).scrollIntoViewIfNeeded();
      await press(page, 3);
      for (const tag of tags)
        await expect(stage(page).getByText(tag)).toBeVisible();
      await expect(stage(page).locator("li")).toHaveCount(9);
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        // The screen is laid out again after the stage changes size.
        await expect
          .poll(
            () =>
              stage(page).evaluate((el) => {
                const s = el.getBoundingClientRect();
                const panel =
                  el.parentElement!.querySelector("[data-pb-panel] h3")!;
                const title = panel.getBoundingClientRect();
                const screen = el.querySelector("[data-pb-screen]")!;
                return [screen, ...el.querySelectorAll("li")]
                  .filter((node) => {
                    const r = node.getBoundingClientRect();
                    const hidesText =
                      r.left < title.right - 40 && r.bottom > title.top + 1;
                    return (
                      r.left < s.left ||
                      r.right > s.right ||
                      r.top < s.top ||
                      r.bottom > s.bottom ||
                      hidesText
                    );
                  })
                  .map((node) => node.textContent || "the screen");
              }),
            { message: `${locale} ${width}x${height}` },
          )
          .toEqual([]);
      }
    }
    // Polled: a resize starts the reduced-motion rule's 0.01 ms transitions,
    // which are gone by the next frame.
    await expect.poll(() => animations(page)).toBe(0);
  });

  test("the bar steps through the animations by hand", async ({ page }) => {
    await open(page);
    const labels = [
      "Rifleman needs",
      "Recon and forward observer needs",
      "Drone pilot needs",
    ];
    for (const [i, label] of labels.entries()) {
      await press(page, i);
      await expect(stage(page).getByText(label, { exact: true })).toBeVisible();
      expect(await shot(page)).toBe(String(i));
      await expectTextsInside(page);
    }

    // The soldier and the front page are one animation: still, it stands at
    // its end, with the screen's label in the place of the soldier's.
    await pick(page, 1);
    expect(await shot(page)).toBe("0");
    await expect(
      stage(page).getByText("Deploy App, your unit's front page"),
    ).toBeVisible();
    await expect(
      stage(page).locator("li", { hasText: "Access to tools" }),
    ).toHaveCSS("opacity", "0");
    await press(page, 4);
    await expect(stage(page).getByText("A server per unit")).toBeVisible();
    await expect(
      stage(page).getByText("Federate with each other, under construction"),
    ).toBeVisible();
    await expectTextsInside(page);
    // Units with a server each on the map, and the lines between some of them.
    await expect(stage(page).locator("[data-pb-unit]")).toHaveCount(
      isPhone(page) ? 3 : 4,
    );
    await expect(
      stage(page).locator("[data-pb-unit] [data-pb-server]"),
    ).toHaveCount(isPhone(page) ? 3 : 4);
    await expect(stage(page).locator("[data-pb-link]")).toHaveCount(
      isPhone(page) ? 1 : 2,
    );
    // The drawing is not footage to credit.
    await expect(
      stage(page).getByText("Video: Finnish Defence Forces"),
    ).toHaveCount(0);

    await pick(page, 2);

    // The bricks' tag lies inside the picture, above the banner's text.
    const tag = stage(page).locator("[data-pb-bricktag]");
    await expect(tag).toHaveText(/Products\s*that\s*make\s*up\s*capabilities/);
    const chip = (await tag.locator("rect").boundingBox())!;
    const frame = (await stage(page).boundingBox())!;
    const title = (await banner(page).locator("h3").boundingBox())!;
    expect(chip.x).toBeGreaterThanOrEqual(frame.x + 12);
    expect(chip.x + chip.width).toBeLessThanOrEqual(frame.x + frame.width - 12);
    expect(chip.y).toBeGreaterThanOrEqual(frame.y + 12);
    expect(chip.y + chip.height).toBeLessThanOrEqual(title.y);
  });
});
