import { useEffect, useRef, type CSSProperties, type MouseEvent } from "react";
import type { Slide } from "@shared/content-schema";
import { SlideImage } from "@/components/slides/SlideImage";
import { moveOf, pictureRatio, shapeOf, zoneOf } from "./storyModel";
import type { SlideStoryProps } from "./useSlideStory";
import "./story.css";

type Image = Slide["images"][number];

/**
 * A slide's picture in the picture side of a deck, with the story drawn over
 * it: the red ring at `tap`, the picture's entrance, and a clip where the slide
 * has one. A phone screenshot keeps its phone frame, a desk screenshot sits in
 * a browser window, a diagram stands as it is.
 *
 * It fills the room the deck gives it (a size container) and is as large as
 * that room lets the picture be, never cropped. `run` counts how often the
 * slide has come on show: it restarts the drawing, and a slide that was never
 * on has none.
 */
export function StoryPicture({
  slide,
  image,
  index,
  onEnlarge,
  story,
  now = false,
  run = 0,
  near = false,
}: SlideStoryProps & {
  slide: Slide;
  image: Image;
  /** Where the slide stands in the deck. */
  index: number;
  onEnlarge: () => void;
}) {
  const motion = story?.motion ?? false;
  const { tap } = slide;
  const shape = shapeOf(image);
  const phase = run === 0 ? "idle" : run % 2 ? "a" : "b";

  // The browser sends no click for a swipe or a scroll.
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const zone = zoneOf(e.clientX - box.left, box.width);
    if (zone === "middle") {
      const video = e.currentTarget.querySelector("video");
      if (video) {
        video.currentTime = 0;
        video.play().catch(() => {});
        return;
      }
      if (shape === "desk") {
        onEnlarge();
        return;
      }
    }
    story?.step(index, zone);
  };

  return (
    <div className="story-stage absolute inset-0 flex items-center justify-center">
      <div
        className="story-frame"
        // What a tap lands on: the picture, not the room around it.
        data-story-hit
        onClick={onClick}
        data-shape={shape}
        data-move={moveOf(slide, shape)}
        data-phase={phase}
        style={
          {
            "--r": pictureRatio(image),
            "--ox": `${(tap?.x ?? 0.5) * 100}%`,
            "--oy": `${(tap?.y ?? 0.5) * 100}%`,
          } as CSSProperties
        }
      >
        <div className="story-screen">
          <div className="story-pic">
            <SlideImage
              image={image}
              fallbackAlt={slide.title}
              className="h-full w-full duration-200"
              spinnerClassName="size-8"
            />
            {slide.clip && motion && (
              <StoryClip src={slide.clip} now={now} run={run} near={near} />
            )}
            {tap && run > 0 && (
              <span
                key={run}
                aria-hidden
                className="story-tap"
                style={{ left: `${tap.x * 100}%`, top: `${tap.y * 100}%` }}
              >
                <span className="story-ring" />
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * A short silent video in place of the picture. It is loaded when its slide is
 * the next one, plays once each time the slide comes on show and rests on its
 * last frame. It is invisible until it plays: the picture under it is its
 * poster.
 */
function StoryClip({
  src,
  now,
  run,
  near,
}: {
  src: string;
  now: boolean;
  run: number;
  near: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);

  // Next in line: fetch it now (it started with `preload="none"`). Before the
  // effect below: a load() after its play() would abort it.
  useEffect(() => {
    if (near) video.current?.load();
  }, [near]);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (!now) {
      el.pause();
      return;
    }
    // Each arrival shows the picture again and starts the clip over.
    delete el.dataset.live;
    if (el.readyState > 0) el.currentTime = 0;
    // A refused play (a browser rule) leaves the picture showing.
    el.play().catch(() => {});
  }, [now, run]);

  return (
    <video
      ref={video}
      className="story-clip"
      src={src}
      muted
      playsInline
      preload={near ? "auto" : "none"}
      disablePictureInPicture
      tabIndex={-1}
      aria-hidden
      onPlaying={(e) => {
        e.currentTarget.dataset.live = "";
      }}
    />
  );
}
