import { expect, it } from "vitest";
import { findLocaleRoot } from "./products";

it("requires the requested language even when there is only one book", () => {
  const en = { id: "english", title: "En" };
  const fi = { id: "finnish", title: " FI " };
  expect(findLocaleRoot([en], "fi")).toBeUndefined();
  expect(findLocaleRoot([fi], "en")).toBeUndefined();
  expect(findLocaleRoot([en, fi], "fi")).toBe(fi);
  expect(findLocaleRoot([fi])).toBe(fi);
  expect(findLocaleRoot([fi, en])).toBe(en);
});
