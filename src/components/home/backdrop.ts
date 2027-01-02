/**
 * A soft plate behind the step text, so that the muted text keeps its contrast
 * where the map draws a contour under it: black at 15 % (never lighter than
 * the field, so no pale box shows) and the backdrop behind it blurred, both
 * fading out at the edges. It reaches past the text on the left, the top and
 * the bottom, and stops at the right edge, so that it never sticks out of the
 * block. Written out whole so Tailwind sees the class.
 */
export const TEXT_SCRIM =
  "relative isolate before:pointer-events-none before:absolute before:-inset-y-2 before:-left-3 before:right-0 before:-z-10 before:bg-black/15 before:backdrop-blur-[14px] before:[mask-image:linear-gradient(to_right,transparent,#000_0.75rem,#000_calc(100%-0.75rem),transparent),linear-gradient(to_bottom,transparent,#000_0.5rem,#000_calc(100%-0.5rem),transparent)] before:[mask-composite:intersect]";
