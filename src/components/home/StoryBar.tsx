import {
  useRef,
  type AnimationEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { cn } from "@/lib/utils";
import { SEGMENTS } from "./platformScenes";
import "./storyBar.css";

/** The segment under `x` (a gap belongs to the one before it), and how far into it `x` is. */
function placeAt(bar: HTMLElement, x: number): [number, number] {
  const rects = [...bar.querySelectorAll("[data-pb-seg]")].map((el) =>
    el.getBoundingClientRect(),
  );
  const i = Math.max(0, rects.filter((r) => r.left <= x).length - 1);
  const { left, width } = rects[i];
  return [i, Math.min(1, Math.max(0, (x - left) / width))];
}

/**
 * The story bar: one segment an animation, the scenes parted by a wider gap.
 * A segment is full when its animation has played, fills as it plays and is
 * faint when it is still to come. The fill's own animation is the clock: when
 * it ends, the next animation starts. The bar is a slider that the visitor
 * presses and drags to move through the animations.
 */
export function StoryBar({
  now,
  epoch,
  running,
  held,
  label,
  valueText,
  onStep,
  onHold,
  onSeek,
  onRelease,
  onCancel,
  onEnd,
}: {
  /** The animation on show, an index into `SEGMENTS`. */
  now: number;
  epoch: number;
  /** The clock is on: the fill runs or stands part way. Otherwise it is full. */
  running: boolean;
  /** A finger or the mouse is on it: the pill it is on stands out. */
  held: boolean;
  label: string;
  valueText: string;
  /** The keyboard picks an animation. */
  onStep: (i: number) => void;
  /** A finger or the mouse is down. */
  onHold: () => void;
  /** It is at `part` (0 to 1) of animation `i`. */
  onSeek: (i: number, part: number) => void;
  onRelease: () => void;
  /** The browser took the touch over (the page scrolls): nothing was meant. */
  onCancel: () => void;
  onEnd: () => void;
}) {
  const down = useRef(false);
  const seek = (e: PointerEvent<HTMLElement>) =>
    onSeek(...placeAt(e.currentTarget, e.clientX));
  const drop = (then: () => void) => {
    if (!down.current) return;
    down.current = false;
    then();
  };
  const last = SEGMENTS.length - 1;
  const step = (e: KeyboardEvent) => {
    const to = {
      ArrowLeft: Math.max(0, now - 1),
      ArrowRight: Math.min(last, now + 1),
      Home: 0,
      End: last,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    onStep(to);
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={1}
      aria-valuemax={SEGMENTS.length}
      aria-valuenow={now + 1}
      aria-valuetext={valueText}
      data-pb-bar
      className={cn(
        // 44 px to take hold of, over a soft dark fade that keeps the pills clear on snow.
        "relative z-20 col-start-1 row-start-1 flex h-[44px] touch-pan-y self-start bg-gradient-to-b from-black/60 to-transparent px-3 select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring lg:px-4",
        held ? "cursor-grabbing" : "cursor-grab",
      )}
      onKeyDown={step}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        down.current = true;
        onHold();
        seek(e);
      }}
      onPointerMove={(e) => {
        if (down.current) seek(e);
      }}
      onPointerUp={() => drop(onRelease)}
      onPointerCancel={() => drop(onCancel)}
      onLostPointerCapture={() => drop(onRelease)}
    >
      {SEGMENTS.map(({ scene, seconds }, i) => (
        // The whole height of the bar is the pill's to point at.
        <span
          key={i}
          className={cn(
            "group flex h-full min-w-0 flex-1 items-center",
            i > 0 &&
              (SEGMENTS[i - 1].scene === scene
                ? "ml-1.5 lg:ml-2.5"
                : "ml-3.5 lg:ml-6"),
          )}
        >
          <span
            data-pb-seg={i}
            data-pb-group={scene}
            className={cn(
              "relative block h-[8px] w-full overflow-hidden rounded-full bg-zinc-300/75 shadow-[0_0_0_1px_rgb(0_0_0/0.45),0_1px_5px_rgb(0_0_0/0.55)] transition-[height] duration-100 group-hover:h-[12px]",
              held && i === now && "h-[12px]",
            )}
          >
            {i <= now && (
              <span
                key={`${i}-${epoch}`}
                data-pb-fill
                className={cn(
                  "absolute inset-0 origin-left bg-primary",
                  i === now && running && "pb-fillbar",
                )}
                style={{ animationDuration: `${seconds}s` }}
                onAnimationEnd={
                  i === now
                    ? (e: AnimationEvent) => {
                        if (e.animationName === "pb-fill") onEnd();
                      }
                    : undefined
                }
              />
            )}
          </span>
        </span>
      ))}
    </div>
  );
}
