import { describe, expect, it } from "vitest";
import {
  ALL_COLLECTIONS,
  CAPABILITY_COLLECTIONS,
  HIDDEN_SECTIONS,
  UNDER_CONSTRUCTION_SECTIONS,
  validateCollectionConfig,
} from "../config/collections";

describe("the collection registry", () => {
  it("passes its own validation", () => {
    expect(() => validateCollectionConfig()).not.toThrow();
  });

  it("holds the two capability books, as ordinary books", () => {
    expect(CAPABILITY_COLLECTIONS.map((c) => c.slug)).toEqual([
      "capabilities/c2",
      "capabilities/uav",
    ]);
    for (const book of CAPABILITY_COLLECTIONS) {
      expect(book.section).toBe("capabilities");
      expect(book.collectionId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
      expect(book.labels).toEqual({
        fi: expect.any(String),
        sv: expect.any(String),
      });
    }
  });

  it("gives every book its own collection id", () => {
    const ids = ALL_COLLECTIONS.map((c) => c.collectionId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("lists the capability books last, so no other book's order changes", () => {
    const tail = ALL_COLLECTIONS.slice(-CAPABILITY_COLLECTIONS.length);
    expect(tail).toEqual(CAPABILITY_COLLECTIONS);
  });

  it("neither hides the capabilities section nor marks it under construction", () => {
    expect(HIDDEN_SECTIONS).not.toContain("capabilities");
    expect(UNDER_CONSTRUCTION_SECTIONS).not.toContain("capabilities");
  });
});
