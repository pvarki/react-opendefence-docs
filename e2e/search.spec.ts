import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("od-intro-seen-v1", "1");
    localStorage.setItem("od-orient-seen-v1", "1");
  });
});

test("a clicked suggestion leaves the keyboard in the search box", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "the palette is desktop");
  await page.goto("/en");
  await page.getByRole("button", { name: /^Search docs/ }).click();
  const palette = page.getByRole("dialog");
  await palette.getByRole("button", { name: "ATAK", exact: true }).click();

  const input = palette.getByRole("combobox");
  await expect(input).toBeFocused();
  await page.keyboard.type(" maps");
  await expect(input).toHaveValue("ATAK maps");
});
