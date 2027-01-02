import type { Slide } from "@shared/content-schema";

export type Zone = "back" | "middle" | "forward";

/**
 * Where across the picture a tap landed, in thirds. The left goes back and the
 * right goes on. The middle goes on too, unless the picture has something of
 * its own to do: a clip to play again, a desk picture to enlarge.
 */
export function zoneOf(x: number, width: number): Zone {
  if (x < width / 3) return "back";
  return x > (width * 2) / 3 ? "forward" : "middle";
}

/** Width over height of a slide's picture. */
export function pictureRatio(image: Slide["images"][number] | undefined) {
  return image?.width && image.height ? image.width / image.height : 0.46;
}

/** From this ratio up a picture gets no phone frame: a drawn diagram is about 0.75 wide to tall, a phone screen about 0.46. */
export const PLAIN_FRAME_RATIO = 0.7;

/**
 * What stands around a slide's picture: a phone around a phone screenshot, a
 * browser window around a desk screenshot (wider than tall), nothing around a
 * drawn diagram or a picture that is about square.
 */
export type Shape = "phone" | "desk" | "plain";

export function shapeOf(image: Slide["images"][number] | undefined): Shape {
  if (image && /\.svg(\?|#|$)|\/diagrams\//i.test(image.src)) return "plain";
  const ratio = pictureRatio(image);
  if (ratio > 1) return "desk";
  return ratio >= PLAIN_FRAME_RATIO ? "plain" : "phone";
}

/**
 * How a slide's picture comes on: drawing back from the tap point to the whole
 * picture inside the screen, or the whole frame breathing when there is no
 * point (nothing of the screen is cropped, whatever sits at its edge). Both
 * rest on the whole picture. Still under a clip that moves by itself,
 * and for a desk picture, which is shown whole.
 */
export type Move = "tap" | "frame" | "none";

export function moveOf(
  slide: Pick<Slide, "tap" | "clip">,
  shape: Shape = "phone",
): Move {
  if (slide.clip || shape === "desk") return "none";
  return slide.tap ? "tap" : "frame";
}
