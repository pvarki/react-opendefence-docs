import type { ReactNode } from "react";
import { PAGE_FRAME } from "@/lib/pageFrame";
import { TopoBackground } from "./TopoBackground";

/**
 * A full-bleed band for the home page's showcase block: the wrapper sits
 * outside the page frame and its backdrop sits behind the content (`isolate`,
 * `-z-10`). The title banner above it gives the air, so the band has no margin
 * of its own. It only paints: the band adds no padding, so the block inside
 * keeps its own fit. It never
 * shrinks (`shrink-0`): in the page's flex column an `overflow-hidden` item
 * would otherwise give up its whole height.
 *
 * The backdrop is the hero's map turned half a revolution, with quieter
 * contour lines, on a near-black field (the hero's glow colour at 25 % over
 * black, so that the site's themes recolour it).
 */
export function ShowcaseBand({
  id,
  children,
}: {
  /** The id of the heading inside, which labels the section. */
  id: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      data-showcase-band
      className="relative isolate shrink-0 overflow-hidden border-y border-border bg-[color-mix(in_srgb,var(--od-hero-from)_25%,black)]"
    >
      <TopoBackground className="od-band-art -z-10 rotate-180 opacity-55 [&>div:first-child]:opacity-40" />
      <div className={PAGE_FRAME}>{children}</div>
    </section>
  );
}
