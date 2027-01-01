import { cn } from "@/lib/utils";
import type { SlideStory } from "./useSlideStory";
import "./story.css";

/**
 * A dot of the deck's bar as the story's place marker: the slides before the
 * one on show, that one, and the ones to come.
 */
export function StoryDot({
  story,
  index,
  small = false,
  ...rest
}: {
  story: SlideStory;
  index: number;
  /** The phone's smaller dots. */
  small?: boolean;
} & Omit<React.ComponentProps<"button">, "className">) {
  const state = story.dotState(index);
  return (
    <button
      type="button"
      data-seg={index}
      data-state={state}
      aria-current={state === "now" ? "step" : undefined}
      className={cn(
        "shrink-0 rounded-full transition-all",
        small ? "size-1.5" : "size-2",
        state === "todo" ? "bg-muted hover:bg-muted-foreground" : "bg-primary",
        state === "now" && (small ? "w-4" : "w-5"),
      )}
      {...rest}
    />
  );
}
