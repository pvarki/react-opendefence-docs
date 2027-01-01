import { describe, expect, it } from "vitest";
import { SHELF_LABEL_KEYS, SHELF_STOPS, shelfStopIndex } from "./shelfNav";

describe("SHELF_STOPS", () => {
  it("walks Home, Capabilities, Guides, Advanced while Develop is hidden", () => {
    expect(SHELF_STOPS.map((s) => s.path)).toEqual([
      "",
      "capabilities",
      "guides",
      "advanced",
    ]);
  });

  it("has no Deploy App stop: its book cover is reached from Guides", () => {
    expect(SHELF_STOPS.map((s) => s.id)).not.toContain("deploy-app");
  });

  it("labels every stop with a nav string", () => {
    for (const stop of SHELF_STOPS) {
      expect(SHELF_LABEL_KEYS[stop.id], stop.id).toMatch(/^nav\./);
    }
    expect(SHELF_LABEL_KEYS.capabilities).toBe("nav.capabilities");
  });
});

describe("shelfStopIndex", () => {
  it("finds Home and each shelf page by its exact path", () => {
    expect(shelfStopIndex("/en", "en")).toBe(0);
    expect(shelfStopIndex("/en/capabilities", "en")).toBe(1);
    expect(shelfStopIndex("/en/guides", "en")).toBe(2);
    expect(shelfStopIndex("/en/advanced", "en")).toBe(3);
  });

  it("ignores a trailing slash and follows the locale", () => {
    expect(shelfStopIndex("/en/guides/", "en")).toBe(2);
    expect(shelfStopIndex("/fi/capabilities/", "fi")).toBe(1);
    expect(shelfStopIndex("/fi/capabilities", "en")).toBe(-1);
  });

  it("takes only the shelf page for the Capabilities stop, not a capability's book", () => {
    expect(shelfStopIndex("/en/capabilities", "en")).toBe(1);
    expect(shelfStopIndex("/fi/capabilities/", "fi")).toBe(1);
    expect(shelfStopIndex("/en/capabilities/c2", "en")).toBe(-1);
    expect(shelfStopIndex("/fi/capabilities/uav/", "fi")).toBe(-1);
    expect(
      shelfStopIndex("/en/capabilities/c2/tap-the-map-aB3dE5fG7h", "en"),
    ).toBe(-1);
    expect(shelfStopIndex("/en/guides/c2", "en")).toBe(-1);
  });

  it("is -1 below a stop and on book covers, which keep their own swipe", () => {
    expect(shelfStopIndex("/en/deploy-app", "en")).toBe(-1);
    expect(shelfStopIndex("/en/guides/tak-guide", "en")).toBe(-1);
    expect(shelfStopIndex("/en/deploy-app/adding-users-x", "en")).toBe(-1);
  });
});
