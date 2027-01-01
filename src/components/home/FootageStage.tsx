import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import { withBase } from "@/lib/base";
import { cn } from "@/lib/utils";
import { BoxArt } from "./BoxArt";
import { css } from "./css";
import { DeployScreen } from "./DeployScreen";
import { useScreenBox } from "./useScreenBox";
import { SCENES, WIDE } from "./platformScenes";
import { PER_PAGE, across, screenLayout, seen, type View } from "./stageView";
import { type Crop, type Place, type Pt, type Shot } from "./platformShots";

const NS = "home.platform";

/** Seconds into a shot: its label, its first pointer and the gap between pointers. */
const LABEL_AT = 0.3;
const FIRST_AT = 0.9;
const POINTER_STEP = 1.5;
/**
 * Seconds into the units: the first box lands and the gap between boxes, then
 * the first caption, the first line between boxes, the gap between lines and
 * the second caption (its dot: the text follows at 8.2 s, so that the shot
 * holds over 3 s after it). Each caption has at least 2.5 s on its own.
 */
const BOX_AT = 1;
const BOX_STEP = 0.6;
const CAPTION_AT = [3.2, 6.6];
const LINKS_AT = 5.6;
const LINK_STEP = 0.8;

/**
 * Seconds into the shot with the front page: the screen grows out of the
 * phone, the page scrolls down to its products, then a tag a card. Before the
 * page moves on to the next cards it waits a little longer. At the end the
 * screen draws back.
 */
const SCREEN_AT = 3.5;
const SCROLLS = [
  { at: 4.5, for: 0.8 },
  { at: 10.8, for: 0.6 },
];
const TAG_AT = 5.3;
const TAG_STEP = 1.3;
const PAGE_GAP = 2.5;
const OUT_FOR = 0.45;
/** The label changes its words once the old ones have gone. */
const RELABEL_AT = SCREEN_AT + 0.35;

/** A pointer's line takes 0.55 s after its dot, its text comes at the line's end. */
const TEXT_AFTER = 0.75;

/** Clips run a little slow, so that a shot's tags can be read over motion; then the last frame holds. */
const RATE = 0.95;

/** Length of a server box's stem in the units, as a fraction of the stage's width. */
const STEM = 0.035;

/** The story bar's touch target ends here: the label and the credit sit under it. */
const UNDER_BAR = "44px";

/** Where the credit sits for each corner. */
const CREDIT_AT = {
  tl: "top-[max(1.2%,44px)] left-[1.5%]",
  tr: "top-[max(1.2%,44px)] right-[1.5%]",
  bl: "bottom-[1.2%] left-[1.5%]",
  br: "right-[1.5%] bottom-[1.2%]",
};

/** Under this share of the crop's height on show, a phone's view is short. */
const SHORT = 0.9;

const pct = (n: number) => `${+(n * 100).toFixed(3)}%`;

/**
 * A line of the banner from `a` to `b` (fractions of the crop). It is a
 * plain element laid along the stage (a width, a turn and a growing scale), so
 * that it stays one crisp line at every size. Lengths are in units of the
 * stage's width, which a percentage of the width is.
 */
function Line({
  a,
  b,
  aspect,
  at: start,
  link,
}: {
  a: Pt;
  b: Pt;
  /** The stage's width over its height. */
  aspect: number;
  /** Seconds into the shot when it starts to grow. */
  at: number;
  /** Heavier and in the accent colour: a link between two server boxes. */
  link?: boolean;
}) {
  const dx = (b[0] - a[0]) * 100;
  const dy = ((b[1] - a[1]) * 100) / aspect;
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute block h-0 origin-[0_50%]"
      style={{
        left: pct(a[0]),
        top: pct(a[1]),
        width: `${Math.hypot(dx, dy)}%`,
        transform: `rotate(${Math.atan2(dy, dx)}rad)`,
      }}
    >
      <span
        className={cn(
          "pb-grow absolute inset-x-0 block origin-left rounded-full shadow-[0_0_0_1px_rgb(0_0_0/0.4)]",
          link
            ? "-top-[1.5px] h-[3px] bg-[var(--od-eyebrow)]"
            : "-top-px h-0.5 bg-white",
        )}
        style={css({ "--d": `${start}s` })}
      />
    </span>
  );
}

function Dot({ at, crop, delay }: { at: Pt; crop: Crop; delay: number }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute block -translate-x-1/2 -translate-y-1/2"
      style={{ left: pct(at[0]), top: pct(at[1]) }}
    >
      <span
        className={cn(
          "pb-pop block rounded-full bg-white shadow-[0_0_0_1.5px_rgb(0_0_0/0.5)]",
          crop === "wide" ? "size-3" : "size-2.5",
        )}
        style={css({ "--d": `${delay}s` })}
      />
    </span>
  );
}

/**
 * On a short screen a tag that hangs under its line's end sits on it instead:
 * half a tag higher, clear of the banner's text.
 */
const lifted = (place: Place, view: View): Place =>
  place.v === "t" && view.ay < SHORT ? { ...place, v: "c" } : place;

/** Where a text's box sits: its line's end level with `place.at`, growing to the side. */
function placeStyle(place: Place, view: View): CSSProperties {
  const [x, y] = seen(place.at, view);
  const v = place.v ?? "c";
  const w = across(place.w, view);
  return {
    left: pct(x),
    top: pct(y),
    maxWidth: place.em ? `min(${pct(w)}, ${place.em}em)` : pct(w),
    transform: `translate(${
      place.side === "l" ? "-100%" : place.side === "m" ? "-50%" : "0"
    }, ${v === "c" ? "-50%" : v === "b" ? "-100%" : "0"})`,
  };
}

/**
 * A text that wraps keeps the width it was allowed to wrap in, which leaves an
 * empty end on its chip and a line ending short of the words. This sets the
 * chip to its longest line, again when the stage changes size or the font
 * comes in.
 */
function useHug(ref: RefObject<HTMLElement | null>, text: string) {
  useLayoutEffect(() => {
    const el = ref.current;
    const stage = el?.closest("[data-pb-stage]");
    if (!el || !stage) return;
    let on = true;
    const hug = () => {
      if (!on) return;
      el.style.width = "";
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = [...(range.getClientRects?.() ?? [])];
      if (lines.length === 0) return;
      // The rects are as drawn: a screen that draws back has scaled them down.
      const scale = el.getBoundingClientRect().width / el.offsetWidth || 1;
      const width =
        (Math.max(...lines.map((r) => r.right)) -
          Math.min(...lines.map((r) => r.left))) /
        scale;
      const s = getComputedStyle(el);
      const edges = [
        s.paddingLeft,
        s.paddingRight,
        s.borderLeftWidth,
        s.borderRightWidth,
      ].reduce((sum, v) => sum + (parseFloat(v) || 0), 0);
      el.style.width = `${Math.ceil(width + edges) + 1}px`;
    };
    hug();
    const watch = new ResizeObserver(hug);
    watch.observe(stage);
    void document.fonts?.ready.then(hug);
    return () => {
      on = false;
      watch.disconnect();
    };
  }, [ref, text]);
}

/**
 * A tag on the picture: console style, as Deploy App sets its badges (mono,
 * semibold, squared corners), on a quiet dark chip that reads over any frame.
 */
function Chip({
  place,
  view,
  delay,
  leaves,
  label,
  children,
}: {
  place: Place;
  view: View;
  delay: number;
  /** Seconds into the shot when it goes, if it goes before the shot ends. */
  leaves?: number;
  label?: boolean;
  children: string;
}) {
  const style = placeStyle(place, view);
  // The label keeps under the story bar.
  if (label) style.top = `max(${style.top}, ${UNDER_BAR})`;
  const ref = useRef<HTMLSpanElement>(null);
  useHug(ref, children);
  return (
    <li
      data-pb-label={label ? "" : undefined}
      className={cn(
        "absolute m-0 w-max list-none p-0",
        leaves !== undefined && "pb-leave",
      )}
      style={css({
        ...style,
        ...(leaves !== undefined && { "--out": `${leaves}s` }),
      })}
    >
      <span
        ref={ref}
        className={cn(
          "pb-chip block rounded-[3px] bg-black/80 px-[0.6em] py-[0.3em] font-mono leading-[1.3] font-semibold text-balance text-white",
          label && "border-l-[0.25em] border-[var(--od-accent)]",
        )}
        style={css({ "--d": `${delay}s` })}
      >
        {children}
      </span>
    </li>
  );
}

/**
 * The units' server box: the platform box of scene 3 in small, solid, and its
 * foot on the end of a stem that grows up from its group.
 */
function ServerBox({
  block,
  crop,
  view,
  size,
  order,
}: {
  block: Pt;
  crop: Crop;
  view: View;
  /** The box's width as a fraction of the stage. */
  size: number;
  order: number;
}) {
  const { box } = WIDE;
  const start = BOX_AT + order * BOX_STEP;
  const top: Pt = [block[0], block[1] - STEM * view.aspect];
  return (
    <>
      <Dot at={block} crop={crop} delay={start - 0.2} />
      <Line a={block} b={top} aspect={view.aspect} at={start} />
      <span
        aria-hidden
        className="pointer-events-none absolute block -translate-x-1/2 -translate-y-full"
        style={{ left: pct(top[0]), top: pct(top[1]), width: pct(size) }}
      >
        <svg
          viewBox={`${box.x - 3} ${box.y - 3} ${box.w + 6} ${box.h + 6}`}
          className="pb-land block h-auto w-full overflow-visible"
          style={css({ "--d": `${start + 0.45}s` })}
          focusable="false"
        >
          <BoxArt geo={WIDE} labels={false} animate={false} />
        </svg>
      </span>
    </>
  );
}

/** The centre of the server box above a group, as fractions of the stage. */
function boxCentre(block: Pt, view: View, size: number): Pt {
  const { box } = WIDE;
  const height = size * ((box.h + 6) / (box.w + 6)) * view.aspect;
  return [block[0], block[1] - STEM * view.aspect - height / 2];
}

/**
 * What goes over a shot's picture: its label, its pointers (a dot, a line that
 * grows, a text on a dark chip, one after another) or, for the units, the
 * server boxes and the lines between some of them, and the credit. Its texts
 * are a list that stays in the page from the first frame; only their look
 * comes in with the clock. Every animation here starts with the shot and is
 * timed by its delay, so that the story bar can show any moment of it.
 */
export function ShotOverlay({
  sceneId,
  shot,
  crop,
  view: shotView,
  still,
}: {
  sceneId: string;
  shot: Shot;
  crop: Crop;
  view: View;
  /** Nothing moves: a phone screen shows every card at once. */
  still: boolean;
}) {
  const { t } = useTranslation();
  const view = shotView;
  const root = useRef<HTMLDivElement>(null);
  const measured = useScreenBox(root, Boolean(shot.screen));
  const screen =
    shot.screen && measured
      ? screenLayout(shot.screen, shot.screen.tags, crop, measured, still)
      : null;
  const data = shot.crops[crop];
  /** A screen's places are the stage's own, not a crop's. */
  const flat: View = { ax: 1, ay: 1, aspect: view.aspect };
  const pageOf = (i: number) => Math.floor(i / PER_PAGE);
  const cardAt = (i: number) => TAG_AT + i * TAG_STEP + pageOf(i) * PAGE_GAP;
  const text = (key: string, of = shot.id) =>
    t(`${NS}.scenes.${sceneId}.${of}.${key}`);
  /**
   * The pointers: the picture's own, which go when a screen comes, then the
   * screen's, each of which goes as its page scrolls on.
   */
  const marks = [
    ...data.pointers.map((p, i) => ({
      key: shot.pointers[i],
      words: text(`pointers.${shot.pointers[i]}`),
      from: seen(data.points[p.from], view),
      also: p.also && {
        from: seen(data.points[p.also.from], view),
        to: seen(p.also.to ?? p.text.at, view),
      },
      to: seen(p.text.at, view),
      place: p.text,
      view,
      at: FIRST_AT + i * POINTER_STEP,
      leaves: shot.screen ? SCREEN_AT : undefined,
    })),
    ...(screen?.pointers ?? []).map((p, i) => ({
      key: p.from,
      words: text(`pointers.${p.from}`, shot.screen!.id),
      from: screen!.points[p.from],
      also: undefined,
      to: p.text.at,
      place: p.text,
      view: flat,
      at: cardAt(i),
      leaves: screen!.tops.length > 1 ? SCROLLS[pageOf(i) + 1]?.at : undefined,
    })),
  ];
  const blocks = (data.blocks ?? []).map((b) => seen(b, view));
  const size = across(data.box ?? 0.1, view);
  const boxes = blocks.map((b) => boxCentre(b, view, size));
  /** Where a caption's line starts: the top edge of a box, or the middle of a link. */
  const captions = (data.captions ?? []).map(({ of, text: place }) => {
    let from: Pt;
    if ("box" in of) {
      const [x, y] = boxes[of.box];
      from = [x, 2 * y - (blocks[of.box][1] - STEM * view.aspect)];
    } else {
      const [i, j] = data.links![of.link];
      from = [(boxes[i][0] + boxes[j][0]) / 2, (boxes[i][1] + boxes[j][1]) / 2];
    }
    return { from, place };
  });
  const credit =
    data.credit === undefined ? (crop === "wide" ? "br" : "tr") : data.credit;
  return (
    <div
      ref={root}
      className={cn(
        "pb-footage absolute inset-0 text-white",
        shot.screen && "pb-out",
        crop === "wide"
          ? "text-[clamp(13px,1.75cqw,19px)]"
          : "text-[clamp(13px,3.55cqw,15px)]",
      )}
      style={
        screen
          ? css({
              "--d": `${shot.seconds - OUT_FOR}s`,
              "--t": `${OUT_FOR}s`,
              transformOrigin: `${pct(screen.x + screen.width / 2)} ${pct(screen.y + screen.height / 2)}`,
            })
          : undefined
      }
    >
      {shot.screen && screen && measured && (
        <DeployScreen
          screen={shot.screen}
          layout={screen}
          stage={measured}
          from={seen(data.points.phone, view)}
          at={SCREEN_AT}
          scrolls={SCROLLS}
          cardsAt={shot.screen.tags.map((_, i) => cardAt(i))}
        />
      )}
      {marks.map(({ key, from, to, also, view: on, at, leaves }) => (
        <div
          key={key}
          className={cn(
            "pointer-events-none absolute inset-0",
            leaves !== undefined && "pb-leave",
          )}
          style={
            leaves === undefined ? undefined : css({ "--out": `${leaves}s` })
          }
        >
          <Dot at={from} crop={crop} delay={at} />
          <Line a={from} b={to} aspect={on.aspect} at={at + 0.2} />
          {also && (
            <>
              <Dot at={also.from} crop={crop} delay={at} />
              <Line
                a={also.from}
                b={also.to}
                aspect={on.aspect}
                at={at + 0.2}
              />
            </>
          )}
        </div>
      ))}
      {(data.links ?? []).map(([i, j], n) => (
        <Line
          key={`link-${i}-${j}`}
          a={boxes[i]}
          b={boxes[j]}
          aspect={view.aspect}
          at={LINKS_AT + n * LINK_STEP}
          link
        />
      ))}
      {blocks.map((b, i) => (
        <ServerBox
          key={i}
          block={b}
          crop={crop}
          view={view}
          size={size}
          order={i}
        />
      ))}
      {captions.map(({ from, place }, i) => (
        <Fragment key={i}>
          <Dot at={from} crop={crop} delay={CAPTION_AT[i]} />
          <Line
            a={from}
            b={seen(place.at, view)}
            aspect={view.aspect}
            at={CAPTION_AT[i] + 0.2}
          />
        </Fragment>
      ))}
      <ul className="m-0 list-none p-0">
        {shot.label && data.label && (
          <Chip
            place={data.label}
            view={view}
            delay={LABEL_AT}
            leaves={shot.screen ? SCREEN_AT : undefined}
            label
          >
            {text("label")}
          </Chip>
        )}
        {shot.screen && data.label && (
          <Chip place={data.label} view={view} delay={RELABEL_AT} label>
            {text("label", shot.screen.id)}
          </Chip>
        )}
        {marks.map((m) => (
          <Chip
            key={m.key}
            place={lifted(m.place, m.view)}
            view={m.view}
            delay={m.at + TEXT_AFTER}
            leaves={m.leaves}
          >
            {m.words}
          </Chip>
        ))}
        {(shot.captions ?? []).map((key, i) => (
          <Chip
            key={key}
            place={captions[i].place}
            view={view}
            delay={CAPTION_AT[i] + TEXT_AFTER}
          >
            {text(key)}
          </Chip>
        ))}
      </ul>
      {credit && (
        <span
          className={cn(
            "pointer-events-none absolute rounded-[3px] bg-black/55 px-1.5 py-1 text-[max(11px,0.7em)] leading-none font-medium text-white/90",
            CREDIT_AT[credit],
            data.wrapCredit &&
              "max-w-[6rem] text-right leading-tight text-balance",
            // A screen's tags take the corners: the credit goes as it comes.
            shot.screen && "pb-leave",
          )}
          style={shot.screen ? css({ "--out": `${SCREEN_AT}s` }) : undefined}
        >
          {t(`${NS}.credit`)}
        </span>
      )}
    </div>
  );
}

/**
 * The pictures, all in place under the stage's overlay. One is on (a shot of
 * the scene on show); the others wait with their poster. Only the clips named
 * in `load` are fetched, so the page never takes them all at the start. The
 * clock of a shot is in `ShotOverlay`; here a clip only follows it: it starts
 * from its first frame when its shot starts (or from where the story bar put
 * it), plays while the banner runs and stands where a pause froze it. A clip that cannot play (a battery saver)
 * leaves its poster. A drawing has no clip: it is a picture that the stage
 * pushes in slowly while its shot runs (and not at all with reduced motion).
 */
export function FootageVideos({
  crop,
  view,
  scene,
  shot,
  epoch,
  playing,
  load,
  at,
}: {
  crop: Crop;
  view: View;
  scene: number;
  shot: number;
  /** Counts the scenes started: a new one plays its first shot from the start. */
  epoch: number;
  playing: boolean;
  /** `<scene id>/<shot id>` of the clips that may be fetched now. */
  load: readonly string[];
  /** A new object each time the shot starts or the bar moves: `seek` seconds into it. */
  at: { seek: number | null };
}) {
  const videos = useRef(new Map<string, HTMLVideoElement>());
  const current = SCENES[scene];
  const onId =
    current.kind === "footage"
      ? `${current.id}/${current.shots[shot].id}`
      : null;

  // A shot starts from its first frame, or stands where the bar put it; past
  // its end, on the last frame.
  useEffect(() => {
    for (const [id, el] of videos.current) {
      if (id !== onId) el.pause();
      else {
        el.playbackRate = RATE;
        el.defaultPlaybackRate = RATE;
        const to = (at.seek ?? 0) * RATE;
        try {
          el.currentTime = el.duration ? Math.min(to, el.duration) : to;
        } catch {
          // No data yet: it starts from the beginning anyway.
        }
      }
    }
  }, [onId, crop, at]);

  useEffect(() => {
    const el = onId ? videos.current.get(onId) : undefined;
    if (!el) return;
    // `play` would start a clip that has ended all over: it rests instead.
    if (!playing) el.pause();
    else if (!el.ended) void el.play().catch(() => undefined);
  }, [onId, crop, playing, at]);

  return (
    <div aria-hidden className="absolute inset-0">
      {SCENES.flatMap((sc) =>
        sc.kind === "footage"
          ? sc.shots.map((sh) => {
              const id = `${sc.id}/${sh.id}`;
              const c = sh.crops[crop];
              const on = id === onId;
              const fetched = on || load.includes(id);
              if (!c.video) {
                const push = c.push ? seen(c.push, view) : [0.5, 0.5];
                return (
                  <img
                    // A new scene start remounts the picture, so that its push in starts over.
                    key={`${id}-${crop}-${on ? epoch : 0}`}
                    data-pb-video={id}
                    data-on={on ? "" : undefined}
                    className="pb-vid pb-push absolute inset-0 size-full object-cover object-top"
                    style={css({
                      "--dur": `${sh.seconds}s`,
                      transformOrigin: `${pct(push[0])} ${pct(push[1])}`,
                    })}
                    src={fetched ? withBase(c.poster) : undefined}
                    alt=""
                    draggable={false}
                  />
                );
              }
              return (
                <Fragment key={`${id}-${crop}`}>
                  <video
                    ref={(el) => {
                      if (el) videos.current.set(id, el);
                      else videos.current.delete(id);
                    }}
                    data-pb-video={id}
                    data-on={on ? "" : undefined}
                    className={cn(
                      "pb-vid absolute inset-0 size-full object-cover object-top",
                      // Behind the screen it blurs, on the shot's clock.
                      on && sh.screen && "pb-back",
                    )}
                    style={css({ "--d": `${SCREEN_AT}s` })}
                    src={withBase(c.video)}
                    poster={fetched ? withBase(c.poster) : undefined}
                    preload={load.includes(id) ? "auto" : "none"}
                    muted
                    playsInline
                    disablePictureInPicture
                    tabIndex={-1}
                  />
                  {sh.screen && (
                    // Fetched with its scene's first clip, drawn by the overlay.
                    <img
                      data-pb-picture={id}
                      hidden
                      src={
                        on || load.some((l) => l.startsWith(`${sc.id}/`))
                          ? withBase(sh.screen.picture)
                          : undefined
                      }
                      alt=""
                    />
                  )}
                </Fragment>
              );
            })
          : [],
      )}
    </div>
  );
}
