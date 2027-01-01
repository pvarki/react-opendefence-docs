import { describe, expect, it } from "vitest";
import {
  ALL_COLLECTIONS,
  CAPABILITY_COLLECTIONS,
  HIDDEN_SECTIONS,
  UNDER_CONSTRUCTION_SECTIONS,
  validateCollectionConfig,
} from "../config/collections";

describe("the collection registry", () => {
  it("passes its own validation, repo books included", () => {
    expect(() => validateCollectionConfig()).not.toThrow();
  });

  it("holds the two capability books, built from this repository", () => {
    expect(CAPABILITY_COLLECTIONS.map((c) => [c.slug, c.collectionId])).toEqual(
      [
        ["capabilities/c2", "0c2b0a11-6f1e-4c55-9d3a-5b7e2a9c1c20"],
        ["capabilities/uav", "0c2b0a11-6f1e-4c55-9d3a-5b7e2a9c1a57"],
      ],
    );
    for (const book of CAPABILITY_COLLECTIONS) {
      expect(book.section).toBe("capabilities");
      expect(book.source).toBe("repo");
    }
  });

  it("marks no other book as built from this repository", () => {
    const repo = ALL_COLLECTIONS.filter((c) => c.source === "repo");
    expect(repo).toEqual(CAPABILITY_COLLECTIONS);
  });

  it("lists the repo books last, so no other book's order changes", () => {
    const tail = ALL_COLLECTIONS.slice(-CAPABILITY_COLLECTIONS.length);
    expect(tail).toEqual(CAPABILITY_COLLECTIONS);
  });

  it("neither hides the capabilities section nor marks it under construction", () => {
    expect(HIDDEN_SECTIONS).not.toContain("capabilities");
    expect(UNDER_CONSTRUCTION_SECTIONS).not.toContain("capabilities");
  });
});
