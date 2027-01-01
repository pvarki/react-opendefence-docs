import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { Pause, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useMinWidth } from "@/hooks/use-min-width";
import { cn } from "@/lib/utils";
import { FootageVideos } from "./FootageStage";
import { PlatformStage } from "./PlatformStage";
import {
  COMPACT,
  SCENES,
  SEGMENTS,
  WIDE,
  motionOf,
  playsScene,
  shotsToLoad,
} from "./platformScenes";
import { ASPECT, type Crop } from "./platformShots";
import { StoryBar } from "./StoryBar";
import { coverView, wholeView, type View } from "./stageView";

const NS = "home.platform";

/**
 * From this width the stage is a centred 16:9 frame with the wide crop of the
 * footage; under it the stage is the whole view, with the full (9:16) crop (on
 * a tablet held upright, a centred 9:16 column of it: a 16:9 frame that narrow
 * has no room for the tags beside the text). At every width the text lies on
 * the stage.
 */
const WIDE_PX = 1024;

type SaveData = Navigator & {
  connection?: EventTarget & { saveData?: boolean };
};

const reducedQuery = () => matchMedia("(prefers-reduced-motion: reduce)");

/** False with reduced motion or Data Saver on: then nothing moves by itself. */
function useMayAnimate(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const reduced = reducedQuery();
      const connection = (navigator as SaveData).connection;
      reduced.addEventListener("change", onChange);
      connection?.addEventListener("change", onChange);
      return () => {
        reduced.removeEventListener("change", onChange);
        connection?.removeEventListener("change", onChange);
      };
    },
    () =>
      !reducedQuery().matches &&
      (navigator as SaveData).connection?.saveData !== true,
    () => true,
  );
}

/**
 * True while enough of the element is on screen: a third and a bit, so that a
 * phone on its side, which never shows half of it, still plays.
 */
function useInView(ref: RefObject<Element | null>): boolean {
  // Without an observer there is no way to tell: let it play.
  const [inView, setInView] = useState(
    () => typeof IntersectionObserver !== "function",
  );
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver !== "function") return;
    const watch = new IntersectionObserver(
      ([entry]) =>
        setInView(entry.isIntersecting && entry.intersectionRatio >= 0.35),
      { threshold: [0, 0.35] },
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref]);
  return inView;
}

/**
 * What the stage shows of its crop (see `View`). The wide crop is the stage's
 * own aspect ratio; a phone's view is narrower than the full 9:16 crop, which
 * covers it and loses a little on each side.
 */
function useStageView(stage: RefObject<HTMLElement | null>, crop: Crop): View {
  const [view, setView] = useState<View>(() => wholeView(ASPECT[crop]));
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      const next = crop === "wide" ? wholeView(ASPECT.wide) : coverView(w, h);
      setView((prev) =>
        Math.abs(prev.ax - next.ax) < 0.001 &&
        Math.abs(prev.ay - next.ay) < 0.001 &&
        Math.abs(prev.aspect - next.aspect) < 0.001
          ? prev
          : next,
      );
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [stage, crop]);
  return view;
}

/**
 * Tells a drawn scene how much of the stage the text takes: it sets
 * `--pb-panel` on the stage to the text's height, and the drawing sits above it.
 */
function usePanelHeight(
  panel: RefObject<HTMLElement | null>,
  stage: RefObject<HTMLElement | null>,
) {
  useLayoutEffect(() => {
    const p = panel.current;
    const s = stage.current;
    if (!p || !s) return;
    const measure = () =>
      s.style.setProperty("--pb-panel", `${p.offsetHeight}px`);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(p);
    return () => watch.disconnect();
  }, [panel, stage]);
}

/**
 * The text of the banner, on the stage's lower part over a dark gradient: over
 * the whole width on a phone, in the lower left corner of a desktop's frame.
 */
const PANEL = cn(
  "relative z-10 col-start-1 row-start-1 self-end bg-gradient-to-t from-black/90 from-30% via-black/75 to-transparent px-4 pt-10 pb-4 text-white",
  // A short phone: less air and smaller text, so that the tags keep their room.
  "[@media(max-width:1100px)_and_(max-height:820px)]:pt-6",
  "lg:w-[min(44rem,66%)] lg:justify-self-start lg:bg-[radial-gradient(125%_125%_at_0%_100%,rgb(0_0_0/0.9)_40%,rgb(0_0_0/0.7)_62%,transparent_80%)] lg:px-6 lg:pb-5",
);

/**
 * "It's an open platform.": one stage, four scenes, in a loop. Scene 1 and 2 are
 * slowed footage of Finnish soldiers with pointers that grow from them to
 * short tags (and a drawing of units with a platform server over each group);
 * scene 3 drops toy bricks (the products) onto a baseplate (Deploy App) inside
 * a box (the platform); scene 4 shrinks that box and deploys a copy to every
 * unit of an organisation tree. Each scene says something (its statement);
 * the story bar across the top fills as each animation runs and moves to any
 * place of them. The text lies on the stage, at the
 * bottom: on a phone the stage is the whole view, from 1024 px a centred 16:9
 * frame as large as the view under the site header holds. The loop runs only
 * while enough of the banner is in view and never with reduced motion or Data
 * Saver: then the end states switch by hand, on the bar.
 */
export function PlatformBanner({ id }: { id: string }) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const wide = useMinWidth(WIDE_PX);
  const mayAnimate = useMayAnimate();
  const inView = useInView(rootRef);
  /**
   * The animation on show (`seg`, an index into `SEGMENTS`). `epoch` counts
   * the animations started: a new one plays from its start. `seek` is the
   * place the bar was moved to, in seconds into the animation.
   */
  const [at, setAt] = useState({
    seg: 0,
    epoch: 0,
    seek: null as number | null,
  });
  const [userPaused, setUserPaused] = useState(false);
  /** The bar is held: nothing plays. */
  const [held, setHeld] = useState(false);
  /** Where the animation was when the bar was taken hold of. */
  const before = useRef({ seg: 0, seek: null as number | null });
  /** The scene (by epoch) that has played from its start at least once. */
  const [startedEpoch, setStartedEpoch] = useState(-1);
  /** The banner has been in view: the clips may be fetched. */
  const [seen, setSeen] = useState(false);
  const { seg, epoch, seek } = at;
  const { scene, shot } = SEGMENTS[seg];
  const motion = motionOf({
    mayAnimate,
    inView,
    userPaused: userPaused || held,
  });
  // A place the bar was moved to is drawn by its animations, playing or not.
  const animate =
    motion !== "still" &&
    (seek !== null || playsScene(motion, startedEpoch === epoch));
  const geo = wide ? WIDE : COMPACT;
  const crop: Crop = wide ? "wide" : "full";
  const view = useStageView(stageRef, crop);

  usePanelHeight(panelRef, stageRef);

  // Noted while rendering, so that a scene that starts never shows an end state first.
  if (motion === "run" && startedEpoch !== epoch) setStartedEpoch(epoch);
  if (inView && !seen) setSeen(true);

  const go = useCallback(
    (next: number, to: number | null = null) =>
      setAt((p) => ({
        seg: next,
        seek: to,
        epoch: to !== null && next === p.seg ? p.epoch : p.epoch + 1,
      })),
    [],
  );

  // Every part of an animation starts with it, so one time places them all.
  // Again a frame later, for what is drawn only once the stage is measured.
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (at.seek === null || !el) return;
    const ms = at.seek * 1000;
    const place = () => {
      for (const a of el.getAnimations?.({ subtree: true }) ?? [])
        if ("animationName" in a) a.currentTime = ms;
    };
    place();
    const frame = requestAnimationFrame(place);
    return () => cancelAnimationFrame(frame);
  }, [at]);

  const line = (i: number, key: string) =>
    t(`${NS}.scenes.${SCENES[i].id}.${key}`);
  /** What an animation is called: its label, a drawing's first words. */
  const nameOf = (i: number) => {
    const s = SCENES[SEGMENTS[i].scene];
    if (s.kind !== "footage")
      return line(SEGMENTS[i].scene, s.lines[0]).replace(/\.$/, "");
    const sh = s.shots[SEGMENTS[i].shot];
    const key = sh.label ? "label" : sh.captions![0];
    return t(`${NS}.scenes.${s.id}.${sh.id}.${key}`);
  };
  const scenes = SCENES.map((_, i) => i);
  const current = SCENES[scene];
  const footage = current.kind === "footage";

  /** How far the animation on show is, in seconds, if it has a clock. */
  const playedTo = (): number | null => {
    const fill = rootRef.current?.querySelector(".pb-fillbar");
    const ms = fill?.getAnimations?.()[0]?.currentTime;
    return typeof ms === "number" ? ms / 1000 : null;
  };

  return (
    <section
      ref={rootRef}
      aria-labelledby={id}
      data-platform-banner
      data-pb-scene={scene}
      data-pb-shot={shot}
      data-pb-motion={motion}
      data-pb-held={held ? "" : undefined}
      className={cn(
        "shrink-0 bg-surface md:border-y md:border-border",
        motion !== "run" && "pb-paused",
      )}
    >
      <div className="grid grid-cols-1 md:max-lg:mx-auto md:max-lg:w-[calc((100svh_-_var(--header-h)_-_var(--tabbar-h)_-_2px)*9/16)] md:max-lg:max-w-full [@media(max-width:1023px)_and_(max-height:500px)]:mx-auto [@media(max-width:1023px)_and_(max-height:500px)]:w-[min(22.5rem,100%)] lg:mx-auto lg:my-3 lg:w-[min(100%_-_4rem,(100svh_-_var(--header-h)_-_var(--tabbar-h)_-_1.75rem)*16/9)] lg:overflow-hidden lg:rounded-xl lg:border lg:border-border">
        <div
          ref={stageRef}
          role={footage ? "group" : "img"}
          aria-label={line(scene, "alt")}
          data-pb-stage
          data-pb-crop={crop}
          className={cn(
            "pb-stage relative col-start-1 row-start-1 h-[calc(100svh-var(--header-h)-var(--tabbar-h))] w-full md:max-lg:h-[calc(100svh-var(--header-h)-var(--tabbar-h)-2px)] overflow-hidden bg-code [container-type:inline-size]",
            "lg:aspect-video lg:h-auto",
            // A phone on its side is too low for the upright picture: it keeps a
            // phone's size and the page scrolls.
            "[@media(max-width:1023px)_and_(max-height:500px)]:h-[40rem]",
            animate && "pb-anim",
          )}
        >
          <FootageVideos
            crop={crop}
            view={view}
            scene={scene}
            shot={shot}
            epoch={epoch}
            playing={motion === "run"}
            load={mayAnimate && seen ? shotsToLoad(scene, shot) : []}
            at={at}
          />
          <PlatformStage
            key={`${scene}-${epoch}`}
            geo={geo}
            scene={scene}
            shot={shot}
            crop={crop}
            view={view}
            still={motion === "still"}
          />
        </div>
        {/* A drag along the bar is not the site's swipe between its shelves. */}
        <div data-swipe-scope className="contents">
          <StoryBar
            now={seg}
            epoch={epoch}
            running={animate}
            held={held}
            label={t(`${NS}.bar`)}
            valueText={t(`${NS}.segment`, {
              title: nameOf(seg),
              n: seg + 1,
              total: SEGMENTS.length,
            })}
            onStep={go}
            onHold={() => {
              before.current = { seg, seek: playedTo() };
              setHeld(true);
            }}
            onSeek={(i, part) =>
              // Short of the very end, where the clock would call the next one.
              go(
                i,
                mayAnimate
                  ? Math.min(
                      part * SEGMENTS[i].seconds,
                      SEGMENTS[i].seconds - 0.05,
                    )
                  : null,
              )
            }
            onRelease={() => setHeld(false)}
            onCancel={() => {
              setHeld(false);
              go(before.current.seg, before.current.seek);
            }}
            onEnd={() => go((seg + 1) % SEGMENTS.length)}
          />
        </div>
        <div ref={panelRef} data-pb-panel className={PANEL}>
          <div className="flex items-center gap-3">
            <h3
              id={id}
              className="text-[22px] [@media(max-width:1100px)_and_(max-height:820px)]:text-[17px] leading-tight font-semibold tracking-[-0.025em] lg:text-[clamp(22px,2.4vw,32px)]"
            >
              {t(`${NS}.title`)}
            </h3>
            {motion !== "still" && (
              <button
                type="button"
                data-pb-pause
                onClick={() => setUserPaused((p) => !p)}
                aria-label={t(`${NS}.${userPaused ? "play" : "pause"}`)}
                className="-my-2.5 ml-auto grid size-11 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring lg:ml-0"
              >
                <span className="grid size-8 place-items-center rounded-full bg-black/60 text-white ring-1 ring-white/30">
                  {userPaused ? (
                    <Play className="size-4" aria-hidden />
                  ) : (
                    <Pause className="size-4" aria-hidden />
                  )}
                </span>
              </button>
            )}
          </div>
          <div
            aria-live="off"
            className="mt-1 grid max-w-[34rem] lg:max-w-[38rem]"
          >
            {scenes.map((i) => (
              <div
                key={i}
                data-pb-caption={i}
                aria-hidden={scene !== i}
                className={cn(
                  "col-start-1 row-start-1 transition-opacity duration-300",
                  scene === i ? "opacity-100" : "opacity-0",
                )}
              >
                {SCENES[i].lines.map((key, n) => (
                  <p
                    key={key}
                    data-pb-answer={key === "answer" ? "" : undefined}
                    className={
                      n === 0
                        ? "text-[min(0.875rem,17px)] [@media(max-width:1100px)_and_(max-height:820px)]:text-[12px] leading-snug font-semibold text-pretty lg:max-w-[min(34rem,36vw)] lg:text-[clamp(0.875rem,1.25vw,1.125rem)]"
                        : key === "answer"
                          ? "mt-1.5 [@media(max-width:1100px)_and_(max-height:820px)]:mt-1 [@media(max-width:1100px)_and_(max-height:820px)]:text-[12.5px] text-[min(0.9375rem,18px)] leading-snug font-bold text-pretty text-[color-mix(in_oklab,var(--color-primary)_65%,white)] lg:text-[clamp(0.9375rem,1.4vw,1.25rem)]"
                          : "mt-1 [@media(max-width:1100px)_and_(max-height:820px)]:text-[11.5px] text-[min(0.75rem,14.4px)] leading-snug text-pretty text-white/80 lg:max-w-[min(34rem,36vw)] lg:text-[clamp(0.8125rem,1.05vw,0.9375rem)]"
                    }
                  >
                    {line(i, key)}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
