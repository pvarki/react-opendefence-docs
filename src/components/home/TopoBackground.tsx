import { TOPO_MAJOR, TOPO_MINOR, TOPO_VIEWBOX } from "./topoPaths";
import { cn } from "@/lib/utils";

/**
 * Themeable topographic map for the hero. Inline SVG so the --od-topo-*
 * tokens apply; it fades in from the right over a soft radial glow.
 * Purely decorative.
 */
export function TopoBackground({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0", className)}
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_90%_at_100%_0%,var(--od-hero-from),transparent_70%)]" />
      <svg
        viewBox={TOPO_VIEWBOX}
        preserveAspectRatio="xMaxYMid slice"
        className="absolute inset-0 h-full w-full opacity-60 [mask-image:linear-gradient(to_left,black_25%,transparent_95%)] md:opacity-100 md:[mask-image:linear-gradient(to_left,black_35%,transparent_80%)]"
      >
        <defs>
          <pattern
            id="od-topo-grid"
            width="80"
            height="80"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M80 0H0V80"
              fill="none"
              stroke="var(--od-topo-grid)"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#od-topo-grid)" />
        <path
          d={TOPO_MINOR}
          fill="none"
          stroke="var(--od-topo-minor)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={TOPO_MAJOR}
          fill="none"
          stroke="var(--od-topo-major)"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}
