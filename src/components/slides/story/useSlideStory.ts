import { useCallback, useMemo, useState } from "react";
import { usePane } from "@/components/reader/paneContext";
import type { Zone } from "./storyModel";
import { useMotionAllowed } from "./useStoryEnv";

/** What every slide of the deck shares. */
export interface StoryShared {
  /** False under reduced motion and Data Saver: the picture stands still. */
  motion: boolean;
  /** A tap on a side of slide `index`'s picture. */
  step: (index: number, zone: Zone) => void;
}

/** What one slide is told; primitives, so a slide re-renders only on a change. */
export interface SlideStoryProps {
  story?: StoryShared;
  /** The slide on show, on the page on show. */
  now?: boolean;
  /** How often the slide has come on show: its motion starts over on a change. */
  run?: number;
  /** The slide on show or the next one: a clip is loaded for it. */
  near?: boolean;
}

/** The attributes the story puts on the deck's section. */
export interface StorySectionProps {
  "data-story"?: "";
  "data-motion"?: "on" | "off";
}

type DotState = "done" | "now" | "todo";

/**
 * The story laid over the capability books' slide decks: the dots as the place
 * marker, the taps on the picture and the motion inside the slide on show. The
 * reader moves the deck; nothing moves it by itself. With `on` false (a product
 * guide) everything it hands back is empty.
 */
export function useSlideStory({
  on,
  selected,
  goTo,
}: {
  on: boolean;
  selected: number;
  goTo: (index: number) => void;
}) {
  const active = usePane()?.isCurrent ?? true;
  const motion = useMotionAllowed();

  // Each time a slide comes on show (the deck moved, or the page was turned
  // to) its motion starts over.
  const [seen, setSeen] = useState(() => ({
    selected,
    active,
    runs: { [selected]: 1 } as Record<number, number>,
  }));
  if (seen.selected !== selected || seen.active !== active) {
    setSeen({
      selected,
      active,
      runs: { ...seen.runs, [selected]: (seen.runs[selected] ?? 0) + 1 },
    });
  }

  const step = useCallback(
    (index: number, zone: Zone) => {
      // The deck stops at its ends by itself.
      goTo(Math.max(0, index + (zone === "back" ? -1 : 1)));
    },
    [goTo],
  );
  const shared = useMemo<StoryShared>(() => ({ motion, step }), [motion, step]);

  const section: StorySectionProps = on
    ? { "data-story": "", "data-motion": motion ? "on" : "off" }
    : {};

  return {
    on,
    section,
    dotState: (index: number): DotState =>
      index < selected ? "done" : index === selected ? "now" : "todo",
    /** What slide `index` is told. */
    slideProps: (index: number): SlideStoryProps =>
      on
        ? {
            story: shared,
            now: active && index === selected,
            run: seen.runs[index] ?? 0,
            near: index === selected || index === selected + 1,
          }
        : {},
  };
}

export type SlideStory = ReturnType<typeof useSlideStory>;
