import type { CSSProperties } from "react";

/**
 * The title banners' picture: a dawn sky and a spruce horizon. The trees are three static
 * masks (public/images/titles), filled from the colour of the section below.
 * `index` moves them, so each of the five titles shows its own stretch.
 */
export function Forest({ index }: { index: number }) {
  return (
    <div
      aria-hidden
      className="od-forest-art"
      style={{ "--i": index } as CSSProperties}
    >
      <i className="od-forest-far" />
      <i className="od-forest-mid" />
      <i className="od-forest-near" />
      <i className="od-forest-flank od-forest-left" />
      <i className="od-forest-flank od-forest-right" />
    </div>
  );
}
