import { describe, expect, it } from "vitest";
import type { Demo } from "@/lib/capabilities";
import { sceneProgress } from "./useDemo";

const demo: Demo = {
  video: "/v.mp4",
  poster: "/v.webp",
  width: 540,
  height: 1170,
  scenes: [
    { point: "a.one", at: 0 },
    { point: "a.two", at: 8 },
    { point: "a.three", at: 20 },
  ],
};

describe("sceneProgress", () => {
  it("is the share of the scene that has played", () => {
    expect(sceneProgress(demo, 0, 0, 30)).toBe(0);
    expect(sceneProgress(demo, 0, 4, 30)).toBe(0.5);
    expect(sceneProgress(demo, 1, 14, 30)).toBe(0.5);
  });

  it("ends the last scene at the video's end", () => {
    expect(sceneProgress(demo, 2, 25, 30)).toBe(0.5);
    expect(sceneProgress(demo, 2, 30, 30)).toBe(1);
  });

  it("stays between 0 and 1", () => {
    expect(sceneProgress(demo, 1, 3, 30)).toBe(0);
    expect(sceneProgress(demo, 1, 99, 30)).toBe(1);
  });

  it("is 0 until the video knows its length, and for no such scene", () => {
    expect(sceneProgress(demo, 2, 25, NaN)).toBe(0);
    expect(sceneProgress(demo, 2, 25, Infinity)).toBe(0);
    expect(sceneProgress(demo, 3, 25, 30)).toBe(0);
  });

  it("rounds to a half percent", () => {
    expect(sceneProgress(demo, 0, 1 / 3, 30)).toBe(0.04);
  });
});
