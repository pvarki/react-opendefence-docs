import { describe, expect, it } from "vitest";
import { moveOf, pictureRatio, shapeOf, zoneOf } from "./storyModel";

const picture = (width: number, height: number, src = "/x.webp") => ({
  src,
  width,
  height,
});

describe("zoneOf", () => {
  it("cuts the picture in thirds", () => {
    expect(zoneOf(0, 300)).toBe("back");
    expect(zoneOf(99, 300)).toBe("back");
    expect(zoneOf(100, 300)).toBe("middle");
    expect(zoneOf(200, 300)).toBe("middle");
    expect(zoneOf(201, 300)).toBe("forward");
  });
});

describe("shapeOf", () => {
  it("puts a phone around a tall screenshot", () => {
    expect(shapeOf(picture(1080, 2340))).toBe("phone");
    expect(shapeOf(undefined)).toBe("phone");
  });

  it("puts a browser window around a picture wider than tall", () => {
    expect(shapeOf(picture(1440, 900))).toBe("desk");
    expect(shapeOf(picture(960, 600))).toBe("desk");
  });

  it("puts nothing around a diagram or a square picture", () => {
    expect(shapeOf(picture(1080, 1440, "/d/x.en.svg"))).toBe("plain");
    expect(shapeOf(picture(1600, 900, "/images/diagrams/x.webp"))).toBe(
      "plain",
    );
    expect(shapeOf(picture(1000, 1000))).toBe("plain");
    expect(shapeOf(picture(1080, 1440))).toBe("plain");
    expect(shapeOf(picture(700, 1000))).toBe("plain");
    expect(shapeOf(picture(690, 1000))).toBe("phone");
  });
});

describe("pictureRatio", () => {
  it("is a phone's where the size is unknown", () => {
    expect(pictureRatio({ src: "/x.webp" })).toBe(0.46);
    expect(pictureRatio(picture(1440, 900))).toBe(1.6);
  });
});

describe("moveOf", () => {
  const tap = { x: 0.5, y: 0.5 };

  it("goes towards the tap, else the frame breathes", () => {
    expect(moveOf({ tap })).toBe("tap");
    expect(moveOf({})).toBe("frame");
  });

  it("stands still under a clip and for a desk picture", () => {
    expect(moveOf({ tap, clip: "/c.mp4" })).toBe("none");
    expect(moveOf({ tap }, "desk")).toBe("none");
  });
});
