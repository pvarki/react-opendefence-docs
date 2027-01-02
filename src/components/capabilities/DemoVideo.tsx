import { type CSSProperties } from "react";
import { Pause, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CapabilityArt } from "@/components/home/CapabilityArt";
import { UnderConstructionChip } from "@/components/ui/under-construction-chip";
import { useMinWidth } from "@/hooks/use-min-width";
import { withBase } from "@/lib/base";
import { scenePoint, type Capability } from "@/lib/capabilities";
import { cn } from "@/lib/utils";
import { BEZEL, NS } from "./constants";
import type { DemoControl } from "./useDemo";

/**
 * The height of the row of scene segments under the frame: the segments' hit
 * area, at least 24 px at every text size. The frame's height gives it up, so
 * a caller that sizes a column from the frame (the home block) subtracts it.
 */
export const PROGRESS_ROW = "max(1.5rem, 24px)";

/** From this width the segments are wide enough to tap; under it the row is a readout. */
const TAPPABLE_ROW_PX = 640;

/**
 * A capability's demo video in a phone frame, and under it a row of thin
 * segments, one for each scene: the scenes played are filled, the one on show
 * fills as it runs, the rest are grey. From 640 px wide a segment is a button
 * that jumps to its scene. Under 640 px the segments are too narrow to tap, so
 * the row is a readout only (not focusable, one accessible name for the row).
 * The box is a size container: the frame fits it, less the row, by the video's
 * own width and height, so the caller gives it a height (a flex child that
 * stretches, or `h-*`) and `className` reshapes it. It plays by itself while in
 * view (see `useDemo`). A capability without a demo shows its drawing and the
 * Under construction chip instead, and no row.
 */
export function DemoVideo({
  capability,
  demo: { videoRef, sceneIndex, progress, playing, toggle, seek },
  className,
}: {
  capability: Capability;
  /** `useDemo(capability)`: the caller keeps it, to show the scene beside the video. */
  demo: DemoControl;
  className?: string;
}) {
  const { t } = useTranslation();
  const tappable = useMinWidth(TAPPABLE_ROW_PX);
  const { demo: file } = capability;

  if (!file) {
    return (
      <div
        data-demo-video={capability.key}
        data-demo-soon
        className={cn(
          "flex min-h-[12rem] min-w-0 flex-col items-center justify-center gap-2 overflow-hidden rounded-xl bg-code p-2",
          className,
        )}
      >
        <CapabilityArt capKey={capability.key} />
        <p className="text-sm text-muted-foreground">{t(`${NS}.demo.soon`)}</p>
        <UnderConstructionChip large />
      </div>
    );
  }

  const total = file.scenes.length;
  /** The title of the point a scene shows. */
  const sceneTitle = (i: number) => {
    const scene = file.scenes[i];
    const shown = scene && scenePoint(capability, scene);
    return shown
      ? t(`${NS}.${capability.key}.points.${shown.point.key}.title`)
      : (scene?.point ?? "");
  };
  return (
    <div
      data-demo-video={capability.key}
      className={cn(
        "flex min-h-[12rem] min-w-0 flex-1 basis-0 items-center justify-center overflow-hidden [container-type:size]",
        className,
      )}
    >
      <div
        data-demo-column
        className="grid"
        style={
          {
            "--b": `${BEZEL}rem`,
            "--r": file.width / file.height,
            "--p": PROGRESS_ROW,
            "--w":
              "max(1rem, min(calc(100cqw - 2 * var(--b)), calc((100cqh - 2 * var(--b) - var(--p)) * var(--r))))",
            width: "calc(var(--w) + 2 * var(--b))",
          } as CSSProperties
        }
      >
        <span
          data-cap-frame="device"
          className="relative box-content block overflow-hidden rounded-[1.25rem] bg-black p-[var(--b)] ring-1 ring-white/15"
          style={{ width: "var(--w)", aspectRatio: "var(--r)" }}
        >
          <video
            key={capability.key}
            ref={videoRef}
            src={withBase(file.video)}
            poster={withBase(file.poster)}
            width={file.width}
            height={file.height}
            muted
            playsInline
            loop
            preload="metadata"
            aria-label={t(`${NS}.${capability.key}.title`)}
            onClick={toggle}
            className="block size-full cursor-pointer rounded-[0.875rem] bg-black object-contain"
          />
          <button
            type="button"
            onClick={toggle}
            aria-label={t(`${NS}.demo.${playing ? "pause" : "play"}`)}
            className="absolute right-0.5 bottom-0.5 grid size-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
          >
            <span className="grid size-8 place-items-center rounded-full bg-black/60 text-white ring-1 ring-white/30">
              {playing ? (
                <Pause className="size-4" aria-hidden />
              ) : (
                <Play className="size-4" aria-hidden />
              )}
            </span>
          </button>
        </span>
        {tappable ? (
          <ol
            data-demo-progress
            className="m-0 flex list-none gap-1 p-0"
            style={{ height: "var(--p)" }}
          >
            {file.scenes.map((scene, i) => (
              <li key={scene.point} className="min-w-0 flex-1">
                <button
                  type="button"
                  data-seg={i}
                  aria-label={t(`${NS}.demo.scene`, {
                    title: sceneTitle(i),
                    n: i + 1,
                    total,
                  })}
                  aria-current={i === sceneIndex ? "step" : undefined}
                  onClick={() => seek(i)}
                  className="group flex size-full items-center focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                >
                  <SceneBar i={i} now={sceneIndex} progress={progress} />
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <div
            data-demo-progress
            role="img"
            aria-label={t(`${NS}.demo.scene`, {
              title: sceneTitle(sceneIndex),
              n: sceneIndex + 1,
              total,
            })}
            className="flex gap-1"
            style={{ height: "var(--p)" }}
          >
            {file.scenes.map((scene, i) => (
              <span
                key={scene.point}
                data-seg={i}
                className="flex min-w-0 flex-1 items-center"
              >
                <SceneBar i={i} now={sceneIndex} progress={progress} />
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * One scene's segment: filled when it is played, filling as it runs when it
 * is `now`, grey after.
 */
function SceneBar({
  i,
  now,
  progress,
}: {
  i: number;
  /** The index of the scene on show. */
  now: number;
  progress: number;
}) {
  const current = i === now;
  return (
    <span
      className={cn(
        "relative block w-full overflow-hidden rounded-full transition-colors duration-150",
        current
          ? "h-1.5 bg-primary/30"
          : "h-1 bg-muted-foreground/25 group-hover:bg-muted-foreground/40",
      )}
    >
      <span
        className={cn(
          "absolute inset-y-0 left-0 bg-primary",
          i < now && "w-full opacity-45",
          current && "transition-[width] duration-300 ease-linear",
        )}
        style={current ? { width: `${progress * 100}%` } : undefined}
      />
    </span>
  );
}
