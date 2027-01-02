import { describe, expect, it } from "vitest";
import en from "@/locales/en.json";
import fi from "@/locales/fi.json";
import sv from "@/locales/sv.json";
import { splitAccent } from "./looks";

describe("splitAccent", () => {
  it("cuts the title around the accent words", () => {
    expect(splitAccent("See how it works", "how it")).toEqual([
      "See ",
      "how it",
      " works",
    ]);
  });

  it("colours nothing when the words are not in the title", () => {
    expect(splitAccent("See how", "works")).toEqual(["See how", "", ""]);
  });
});

describe.each([
  ["en", en],
  ["fi", fi],
  ["sv", sv],
])("%s title accents", (_, locale) => {
  const { accent, ...titles } = locale.home.titles;

  it("name words of their own title, for every title", () => {
    expect(Object.keys(accent).sort()).toEqual(Object.keys(titles).sort());
    for (const [name, title] of Object.entries(titles)) {
      expect(title).toContain(accent[name as keyof typeof accent]);
    }
  });
});
