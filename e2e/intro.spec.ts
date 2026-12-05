import { expect, test } from "@playwright/test";

// First visit: the intro opens on its own; the orientation tour stays away.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("od-orient-seen-v1", "1");
  });
});

test("the intro steps with the arrow keys and leaves the page behind alone", async ({
  page,
}, testInfo) => {
  await page.goto("/en");
  const intro = page.getByRole("dialog");
  await expect(intro).toBeVisible();
  await expect(intro.getByRole("heading")).toHaveText(
    "Welcome to OpenDefence Docs",
  );

  // Phones have no arrow keys (and the sheet does not take focus): tap.
  for (let i = 0; i < 2; i++) {
    if (testInfo.project.name === "mobile") {
      await intro.getByRole("button", { name: "Next" }).click();
    } else {
      await page.keyboard.press("ArrowRight");
    }
  }
  await expect(intro.getByRole("heading")).toHaveText(
    "Guides to use or work on",
  );
  await expect(intro.getByRole("link", { name: /feedback/ })).toHaveAttribute(
    "href",
    /^mailto:/,
  );
  // Nor does a swipe or a trackpad flick on it reach the page behind.
  await intro.evaluate((el) => {
    const touch = (type: string, clientX: number) =>
      el.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 1,
          pointerType: "touch",
          clientX,
          clientY: 300,
          bubbles: true,
        }),
      );
    touch("pointerdown", 300);
    touch("pointerup", 100);
    for (let i = 0; i < 10; i++) {
      el.dispatchEvent(new WheelEvent("wheel", { deltaX: 30, bubbles: true }));
    }
  });
  // The arrows turned the intro's slides, not the home page's sections.
  await expect(page).toHaveURL(/\/en\/?$/);

  await intro.getByRole("button", { name: "Get started" }).click();
  await expect(intro).toBeHidden();
  expect(
    await page.evaluate(() => localStorage.getItem("od-intro-seen-v1")),
  ).toBe("1");
});

test("Skip closes the intro, and it does not come back", async ({ page }) => {
  await page.goto("/en");
  await page.getByRole("dialog").getByRole("button", { name: "Skip" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
});
