/** Page column: 1120px max, 16px gutter on phones. */
export const PAGE_FRAME = "mx-auto w-full max-w-[70rem] px-4 md:px-8";

/**
 * The scroller of a shelf-level page. pan-y: a sideways touch is never the
 * browser's to pan — otherwise it cancels the pointer after a few px and the
 * shelf swipe (useShelfSwipe) never sees the swipe end. It has to sit on the
 * scroller itself: a scroll container resets what its ancestors restrict.
 */
export const SHELF_SCROLL =
  "flex h-full flex-col overflow-y-auto touch-pan-y touch-pinch-zoom";

/**
 * A step guide's deck (and the head above it) widens past the 48rem text
 * column into the spare width of its container (cqi), up to 10rem a side.
 * Written out whole so Tailwind sees the class.
 */
export const GUIDE_BLEED =
  "md:mx-[calc(-1*clamp(0px,(100cqi_-_48rem)/2,10rem))]";
