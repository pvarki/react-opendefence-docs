import type { Crop, PointerAt, Pt, Screen } from "./platformShots";

/**
 * What the stage shows of the crop. A phone's view is a little narrower than
 * the 9:16 crop (or, on a short screen, a little wider): `ax` and `ay` are the
 * fractions of the crop's width and height that are on show (1 when all is),
 * and `aspect` is the stage's own width over height. The picture is centred
 * across and hangs from the top: a short screen (a browser's bars showing)
 * cuts only its bottom, which lies under the text. Every place of a crop
 * goes through `seen` and every width through `across` before it is drawn, so
 * that a line still starts on the thing it names.
 */
export interface View {
  ax: number;
  ay: number;
  aspect: number;
}

/** The view of a crop whose stage has exactly its aspect ratio: all of it shows. */
export const wholeView = (aspect: number): View => ({ ax: 1, ay: 1, aspect });

/** The view of a 9:16 crop under a stage `width` by `height` that it covers. */
export function coverView(width: number, height: number): View {
  const aspect = width / height;
  const crop = 9 / 16;
  return {
    ax: Math.min(1, aspect / crop),
    ay: Math.min(1, crop / aspect),
    aspect,
  };
}

export const seen = (p: Pt, v: View): Pt => [
  0.5 + (p[0] - 0.5) / v.ax,
  p[1] / v.ay,
];

export const across = (w: number, v: View) => w / v.ax;

/** A phone screen's height over its width. */
export const SCREEN_ASPECT = 21 / 9;

/** Cards the screen holds at a time: then its page scrolls on, and their tags go. */
export const PER_PAGE = 3;

/** The page is drawn back a little in the screen, so that three cards fit it whole. */
const ZOOM = 0.9;

/** The least room beside an upright stage's screen for its column of tags. */
const COLUMN = 138;

/** What the stage measures for a phone screen on it, in its own pixels. */
export interface ScreenBox {
  w: number;
  h: number;
  /** The shot's label ends here, and the banner's text starts here. */
  labelBottom: number;
  textTop: number;
  /** The right edge of the banner's text. */
  textRight: number;
}

export interface ScreenLayout {
  /** The screen, as fractions of the stage. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** The width of the page in the screen, as a share of the screen's. */
  zoom: number;
  /**
   * Where the page stops, one place for every `PER_PAGE` cards: how far down
   * the picture (a fraction of it) the screen's top is.
   */
  tops: number[];
  /** Where each tag's line starts (a card's edge) and where its text sits. */
  points: Record<string, Pt>;
  pointers: PointerAt[];
}

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(Math.max(n, lo), hi);

/**
 * Lays out a phone screen on the stage, whole. On the wide stage it stands
 * right of the banner's text with the tags on both sides of it; on the upright
 * one between the shot's label and the banner's text, at the left, with its
 * tags in a column beside it. `still` (nothing moves) has no scroll: the
 * screen is as narrow as it takes to show every card at once.
 */
export function screenLayout(
  screen: Screen,
  keys: readonly string[],
  crop: Crop,
  box: ScreenBox,
  still = false,
): ScreenLayout {
  const wide = crop === "wide";
  const edge = 12;
  // Under the story bar on the wide stage, under the shot's label on a phone.
  const bandTop = wide ? Math.max(0.035 * box.h, 48) : box.labelBottom + 8;
  const band = wide ? 0.915 * box.h - bandTop : box.textTop - 8 - bandTop;
  const per = still ? screen.cards.length : PER_PAGE;
  const ratio = screen.height / screen.width;
  const groups = Array.from(
    { length: Math.ceil(screen.cards.length / per) },
    (_, i) => screen.cards.slice(i * per, (i + 1) * per),
  );
  const first = screen.cards[0];
  const last = screen.cards[screen.cards.length - 1];
  const whole = last.y + last.h - first.y + 0.012;
  const zoom = still ? 1 : ZOOM;
  const width = still
    ? band / (whole * ratio)
    : Math.min(band / SCREEN_ASPECT, wide ? box.w : box.w - 2 * edge - COLUMN);
  const height = still ? band : width * SCREEN_ASPECT;
  const top = bandTop + (band - height) / 2;
  const centred = (box.w - width) / 2;
  const left = wide
    ? // Still, the first card's tag is level with the label: a little further right.
      Math.max((still ? 0.66 : 0.64) * box.w - width / 2, box.textRight + 24)
    : still
      ? centred
      : clamp(box.w - edge - width - COLUMN, edge, centred);
  const pageW = width * zoom;
  const pageH = pageW * ratio;
  const pageLeft = left + (width - pageW) / 2;
  /** The share of the picture that the screen shows. */
  const shows = height / pageH;
  const tops = groups.map((cards) => {
    const end = cards[cards.length - 1];
    return clamp(
      still ? first.y - 0.006 : (cards[0].y + end.y + end.h - shows) / 2,
      0,
      Math.max(0, 1 - shows),
    );
  });
  const points: Record<string, Pt> = {};
  const pointers = keys.map((key, i): PointerAt => {
    const card = screen.cards[i];
    const y = top + (card.y + card.h / 2 - tops[Math.floor(i / per)]) * pageH;
    let side: "l" | "r" = i % 2 === 0 && (wide || still) ? "l" : "r";
    // Beside the banner's text a tag on the left would lie on it.
    if (wide && y > box.textTop - 24 && left - box.textRight < 220) side = "r";
    const dir = side === "l" ? -1 : 1;
    const start =
      pageLeft + (side === "l" ? card.x : card.x + card.w) * pageW - dir * 2;
    const end = (side === "l" ? left : left + width) + dir * 12;
    const room = side === "l" ? end - edge : box.w - edge - end;
    points[key] = [start / box.w, y / box.h];
    return {
      from: key,
      text: {
        at: [end / box.w, y / box.h],
        side,
        w: Math.min(room / box.w, wide ? 0.24 : 0.6),
      },
    };
  });
  return {
    x: left / box.w,
    y: top / box.h,
    width: width / box.w,
    height: height / box.h,
    zoom,
    tops,
    points,
    pointers,
  };
}
