import { expect, test } from "@playwright/test";

// The banner shows in the installed app; this flag shows it in a tab.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("od-orient-seen-v1", "1");
    localStorage.setItem("od-intro-seen-v1", "1");
    localStorage.setItem("od-offline-banner", "1");
  });
});

test("syncing from the banner puts every picture on the device", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "one full sync is enough");
  test.setTimeout(180_000);
  await page.goto("/en");

  const banner = page.getByRole("region", { name: "Offline use" });
  await banner.getByRole("button", { name: "Sync now" }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading")).toHaveText(
    "Take every guide with you",
  );
  await dialog.getByRole("button", { name: /^Download/ }).click();
  await expect(dialog.getByRole("progressbar")).toBeVisible();
  await expect(dialog.getByRole("heading")).toHaveText("Ready offline", {
    timeout: 150_000,
  });

  const cached = await page.evaluate(async () => {
    const manifest = await (await fetch("/content/offline/en.json")).json();
    const names = [
      "content-images",
      "site-images",
      "content-files",
      "api-specs",
      "release-docs",
    ];
    const have = new Set<string>();
    for (const name of names) {
      for (const req of await (await caches.open(name)).keys()) {
        have.add(new URL(req.url).pathname);
      }
    }
    return (manifest.assets as { url: string }[]).filter(
      (a) => !have.has(a.url),
    ).length;
  });
  expect(cached).toBe(0);

  // Nothing left to offer.
  await dialog.getByRole("button", { name: "Done" }).click();
  await page.reload();
  await page.waitForTimeout(2500);
  await expect(banner.getByRole("button", { name: "Sync now" })).toHaveCount(0);
});

test("the banner opens the sheet, and stays away once dismissed", async ({
  page,
}) => {
  await page.goto("/en");
  const banner = page.getByRole("region", { name: "Offline use" });
  await banner.getByRole("button", { name: "Sync now" }).click();

  const sheet = page.getByRole("dialog");
  await expect(
    sheet.getByText("Pictures and files", { exact: true }),
  ).toBeVisible();
  await expect(
    sheet.getByRole("button", { name: /^Download \d/ }),
  ).toBeEnabled();
  await sheet.getByRole("button", { name: "Not now" }).click();
  await expect(sheet).toBeHidden();

  await banner.getByRole("button", { name: "Not now" }).click();
  await expect(banner).toBeHidden();
  await page.reload();
  await page.waitForTimeout(2500);
  await expect(banner).toBeHidden();
});
