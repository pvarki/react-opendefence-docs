/**
 * The pictures of the "It's a platform" banner as data: slowed clips of the
 * Finnish Defence Forces and one drawn map, each with the points a pointer may
 * start from and the places its texts sit. A shot is one entry: a new clip,
 * or a swap of a stand-in, changes the entry and nothing else.
 *
 * Every position is a fraction of the crop (0,0 top left, 1,1 bottom right).
 * The `wide` crop is 16:9 and fills the stage from 1024 px. The `full` crop is
 * 9:16 and covers the stage on a phone; a phone's view is a little narrower
 * than 9:16, so the page cuts up to 6 % off each side and maps every place
 * through the cut (`View`), which keeps a line on the thing it names. The
 * places of a `full` crop lie in its middle 84 %, and its lowest 38 % is under
 * the banner's text: nothing that a tag points at is there.
 *
 * To swap a shot for a new cut, change in its entry:
 * - `seconds`, the time it takes on the stage (the clip may be shorter: its
 *   last frame holds);
 * - per crop: `video` and `poster` (a drawing has neither), `points`
 *   (the measured places pointers start from, read off the poster), each
 *   pointer's `from` (a name in `points`) and `text` place, the `label` place,
 *   and for the units `captions`, `units`, `frame` and `links`.
 * A line ends on the edge of its text that faces the thing it starts on, and
 * is at most a quarter of the crop's shorter side long (the test holds both).
 * Texts are keys under `home.platform.scenes.<scene>.<shot>` in the locale files.
 */

export type Crop = "wide" | "full";

/** The crop's own aspect ratio (width over height). */
export const ASPECT: Record<Crop, number> = { wide: 16 / 9, full: 9 / 16 };

/** A place on the crop, as fractions: x then y. */
export type Pt = readonly [x: number, y: number];

/**
 * Where a text sits. `at` is the end of its line (or its own edge, for a text
 * with no line) and the text grows from it to the right (`r`), to the left
 * (`l`) or both ways, centred on it (`m`), at most `w` of the crop wide. `v`
 * is which part of the text is level with `at`: its middle (default), its top
 * or its bottom. `em` limits the width further, in the text's own em.
 */
export interface Place {
  at: Pt;
  side: "l" | "m" | "r";
  w: number;
  em?: number;
  v?: "t" | "c" | "b";
}

/**
 * A caption on the units' drawing: its line starts on the server of the unit
 * `server` (an index into `units`) or on the link `link` (into `links`). The
 * text stands on the end of its line, centred on it (`side: "m"`, `v: "b"`).
 */
export interface CaptionAt {
  of: { server: number } | { link: number };
  text: Place;
}

/** A unit on the drawing: its letter, the middle of its frame and where its server stands. */
export interface Unit {
  name: string;
  at: Pt;
  server: "left" | "right" | "below";
}

/** A pointer: a dot on the picture at `points[from]`, a line that grows to its text. */
export interface PointerAt {
  from: string;
  text: Place;
  /**
   * A second line of the same text, grown with the first: from `points[from]`
   * to `to` (where the first line ends, if not given).
   */
  also?: { from: string; to?: Pt };
}

export interface ShotCrop {
  /** Under `public/images/platform/`, from the site root. A drawing has none. */
  poster?: string;
  /** Under `public/videos/platform/`. A drawing has none: the overlay draws it. */
  video?: string;
  /** Measured on the poster: where a pointer may start. */
  points: Record<string, Pt>;
  /** The shot's label, a text with no line. */
  label?: Place;
  /** One per entry of the shot's `pointers`, in order. */
  pointers: PointerAt[];
  /** One per entry of the shot's `captions`, in order (the units'). */
  captions?: CaptionAt[];
  /** The units: the drawing's map symbols. */
  units?: Unit[];
  /** The units: the width of a unit's frame, as a fraction of the crop. */
  frame?: number;
  /** The units: which servers a dashed line joins, in the order the lines come. */
  links?: [number, number][];
  /**
   * The corner the credit sits in: one that no text reaches (default `br` for
   * the wide crop, `tr` for the full one). A drawing has none.
   */
  credit?: "tl" | "tr" | "bl" | "br" | null;
  /** The credit takes two lines, to stay beside what is in the picture. */
  wrapCredit?: boolean;
}

/** A tall picture of a phone's screen, and where its product cards are (fractions of the picture). */
export interface Screen {
  /** The key of its own texts under the scene's: `<id>.label`, `<id>.pointers.<tag>`. */
  id: string;
  /** Under `public/images/platform/`, from the site root. */
  picture: string;
  width: number;
  height: number;
  /** The keys of its tags, in the order they grow. */
  tags: readonly string[];
  /** The tagged cards, top to bottom, one per entry of `tags`. */
  cards: readonly { x: number; y: number; w: number; h: number }[];
}

export interface Shot {
  /**
   * A phone screen that grows out of `points.phone` part way into the shot,
   * over its own picture, dimmed and blurred. The stage lays it out.
   */
  screen?: Screen;
  /** The shot's key under its scene's texts. */
  id: string;
  /** Seconds on the stage. */
  seconds: number;
  /** It has a label text (`<id>.label`). */
  label: boolean;
  /** The keys of its pointer texts (`<id>.pointers.<key>`), in the order they grow. */
  pointers: string[];
  /** The keys of the units' captions (`<id>.<key>`), in the order they show. */
  captions?: string[];
  crops: Record<Crop, ShotCrop>;
}

/** The file names of a clip and its poster, from the site root. */
const clip = (name: string, crop: string) => ({
  video: `/videos/platform/${name}-${crop}.mp4`,
  poster: `/images/platform/${name}-${crop}.webp`,
});

/**
 * Scene 1, shot 1: a rifleman. 6.9 s of clip.
 * Source: https://www.youtube.com/watch?v=70yf8IHDWNI at 155.3 to 156.7 s
 * (INTTI – Palvelustehtävät, Puolustusvoimat, uploaded 2024-02-15).
 */
const RIFLEMAN: Shot = {
  id: "rifleman",
  seconds: 8.5,
  label: true,
  pointers: ["threat", "talk", "chat"],
  crops: {
    wide: {
      ...clip("rifleman-b", "wide"),
      points: {
        eyes: [0.377, 0.242],
        hands: [0.445, 0.33],
        rifle: [0.65, 0.31],
      },
      label: { at: [0.03, 0.03], side: "r", w: 0.3, v: "t" },
      pointers: [
        { from: "eyes", text: { at: [0.47, 0.14], side: "r", w: 0.33 } },
        { from: "rifle", text: { at: [0.75, 0.39], side: "r", w: 0.23 } },
        { from: "hands", text: { at: [0.535, 0.515], side: "r", w: 0.25 } },
      ],
    },
    full: {
      ...clip("rifleman-b", "full"),
      points: { eyes: [0.29, 0.3], hands: [0.4, 0.4], rifle: [0.82, 0.35] },
      label: { at: [0.05, 0.025], side: "r", w: 0.55, v: "t" },
      pointers: [
        {
          from: "eyes",
          text: { at: [0.4, 0.178], side: "m", w: 0.6, v: "b" },
        },
        {
          from: "rifle",
          text: { at: [0.66, 0.45], side: "m", w: 0.52, v: "t" },
        },
        {
          from: "hands",
          text: { at: [0.24, 0.47], side: "m", w: 0.32, v: "t" },
        },
      ],
    },
  },
};

/**
 * Scene 1, shot 2: an observer with binoculars. 7.0 s of clip.
 * Source: https://www.youtube.com/watch?v=p1AsUoMiu-Q at 27.28 to 28.68 s
 * (Dynamic Front 25 – Multinational Fires in Finland, Puolustusvoimat,
 * uploaded 2024-11-29).
 */
const OBSERVER: Shot = {
  id: "observer",
  seconds: 10,
  label: true,
  pointers: ["mark", "receive", "share", "call"],
  crops: {
    wide: {
      ...clip("observer", "wide"),
      points: {
        binoculars: [0.441, 0.35],
        headset: [0.235, 0.19],
        hands: [0.54, 0.42],
        // The plug of the radio's lead on the headset: no handset or mouth mic shows.
        mic: [0.262, 0.302],
      },
      label: { at: [0.03, 0.03], side: "r", w: 0.27, v: "t" },
      pointers: [
        { from: "binoculars", text: { at: [0.545, 0.19], side: "r", w: 0.33 } },
        { from: "headset", text: { at: [0.16, 0.235], side: "l", w: 0.15 } },
        { from: "hands", text: { at: [0.65, 0.48], side: "r", w: 0.3 } },
        { from: "mic", text: { at: [0.17, 0.38], side: "l", w: 0.155 } },
      ],
    },
    full: {
      ...clip("observer", "full"),
      points: {
        binoculars: [0.475, 0.325],
        headset: [0.1, 0.22],
        hands: [0.68, 0.42],
        mic: [0.1, 0.31],
      },
      label: { at: [0.05, 0.025], side: "r", w: 0.56, v: "t" },
      pointers: [
        {
          from: "binoculars",
          text: { at: [0.66, 0.235], side: "m", w: 0.34, v: "b" },
        },
        {
          from: "headset",
          text: { at: [0.08, 0.17], side: "r", w: 0.48, v: "b" },
        },
        {
          from: "hands",
          text: { at: [0.73, 0.47], side: "m", w: 0.42, v: "t" },
        },
        {
          from: "mic",
          text: { at: [0.22, 0.432], side: "m", w: 0.34, v: "t" },
        },
      ],
    },
  },
};

/**
 * Scene 1, shot 3: a drone pilot whose face does not show. 7.0 s of clip.
 * Source: https://www.youtube.com/watch?v=xZ5LrnoX5E0 at 12.0 to 13.5 s
 * (LAY LOW, BLEND IN AND FIGHT BACK, Puolustusvoimat, uploaded 2026-05-04).
 */
const DRONE: Shot = {
  id: "drone",
  seconds: 8.5,
  label: true,
  pointers: ["fire", "corridors", "share"],
  crops: {
    wide: {
      ...clip("drone-b", "wide"),
      points: {
        goggles: [0.3, 0.125],
        controller: [0.16, 0.675],
        sticks: [0.205, 0.695],
        antenna: [0.503, 0.41],
      },
      label: { at: [0.02, 0.03], side: "r", w: 0.22, v: "t" },
      pointers: [
        { from: "goggles", text: { at: [0.2, 0.26], side: "l", w: 0.2 } },
        {
          from: "controller",
          text: { at: [0.11, 0.55], side: "m", w: 0.18, v: "b" },
        },
        {
          from: "antenna",
          text: { at: [0.54, 0.3], side: "r", w: 0.17 },
          also: { from: "sticks" },
        },
      ],
    },
    full: {
      ...clip("drone-b", "full"),
      wrapCredit: true,
      points: {
        goggles: [0.45, 0.145],
        controller: [0.13, 0.56],
        sticks: [0.24, 0.55],
        antenna: [0.91, 0.14],
      },
      label: { at: [0.05, 0.025], side: "r", w: 0.3, v: "t" },
      pointers: [
        { from: "goggles", text: { at: [0.406, 0.24], side: "l", w: 0.36 } },
        {
          from: "controller",
          text: { at: [0.2, 0.46], side: "m", w: 0.3, v: "b" },
        },
        {
          from: "antenna",
          text: { at: [0.8, 0.26], side: "m", w: 0.3, v: "t" },
          also: { from: "sticks", to: [0.7, 0.3] },
        },
      ],
    },
  },
};

/**
 * Deploy App's front page, the user view of the public demo, as one tall
 * picture. It is shown in a phone screen that scrolls down the product cards,
 * three at a time, while tags name what each gives.
 * Source: https://demo.opendefence.fi (a screenshot, callsign DEMO01).
 */
const FRONT_PAGE: Screen = {
  id: "deploy",
  picture: "/images/platform/deploy-home.webp",
  width: 780,
  height: 4416,
  tags: ["tak", "mediamtx", "matrix", "cryptpad", "voice", "battlelog"],
  cards: [
    { x: 0.041, y: 0.0833, w: 0.9179, h: 0.139 },
    { x: 0.041, y: 0.2332, w: 0.9179, h: 0.1492 },
    { x: 0.041, y: 0.3933, w: 0.9179, h: 0.139 },
    { x: 0.041, y: 0.5433, w: 0.9179, h: 0.139 },
    { x: 0.041, y: 0.6932, w: 0.9179, h: 0.1494 },
    { x: 0.041, y: 0.8534, w: 0.9179, h: 0.139 },
  ],
};

/**
 * Scene 2, shot 1: a soldier using a phone, a still with a slow push in (6.5 s
 * of clip, then its last frame), and out of that phone the front page.
 * Source: https://www.youtube.com/watch?v=011bFYajGfk at 11.6 s, one frame
 * (Yhteiskunnan turvana – Paikallispuolustusharjoitukset 1/26, Puolustusvoimat,
 * uploaded 2026-03-12).
 */
const PHONE: Shot = {
  id: "phone",
  seconds: 18,
  label: true,
  pointers: ["login"],
  screen: FRONT_PAGE,
  crops: {
    wide: {
      ...clip("phone", "wide"),
      points: { phone: [0.58, 0.39] },
      label: { at: [0.03, 0.03], side: "r", w: 0.42, v: "t" },
      pointers: [
        { from: "phone", text: { at: [0.66, 0.47], side: "r", w: 0.3 } },
      ],
    },
    full: {
      ...clip("phone", "full"),
      points: { phone: [0.66, 0.4] },
      label: { at: [0.05, 0.025], side: "r", w: 0.9, v: "t" },
      pointers: [
        {
          from: "phone",
          text: { at: [0.64, 0.47], side: "m", w: 0.62, v: "t" },
        },
      ],
    },
  },
};

/**
 * Scene 2, shot 2: units side by side on a map, drawn for this site
 * (`UnitsMap`, no footage). Each unit's server comes in turn, then dashed
 * lines join some of the servers. A photo can take its place later: give the
 * crops a `video` and a `poster` and drop the `units`.
 */
const UNITS: Shot = {
  id: "units",
  seconds: 10.5,
  label: false,
  pointers: [],
  captions: ["server", "federate"],
  crops: {
    wide: {
      credit: null,
      points: {},
      pointers: [],
      captions: [
        {
          of: { server: 3 },
          text: { at: [1019 / 1280, 262 / 720], side: "m", w: 0.22, v: "b" },
        },
        {
          of: { link: 0 },
          text: { at: [388 / 1280, 178 / 720], side: "m", w: 0.3, v: "b" },
        },
      ],
      units: [
        { name: "A", at: [172 / 1280, 334 / 720], server: "right" },
        { name: "B", at: [548 / 1280, 244 / 720], server: "below" },
        { name: "C", at: [818 / 1280, 420 / 720], server: "left" },
        { name: "D", at: [1096 / 1280, 372 / 720], server: "left" },
      ],
      frame: 84 / 1280,
      links: [
        [0, 1],
        [1, 2],
      ],
    },
    full: {
      credit: null,
      points: {},
      pointers: [],
      captions: [
        {
          of: { server: 2 },
          text: { at: [524 / 720, 650 / 1280], side: "m", w: 0.4, v: "b" },
        },
        {
          of: { link: 0 },
          text: { at: [352 / 720, 262 / 1280], side: "m", w: 0.72, v: "b" },
        },
      ],
      units: [
        { name: "A", at: [142 / 720, 372 / 1280], server: "right" },
        { name: "B", at: [560 / 720, 434 / 1280], server: "left" },
        { name: "C", at: [250 / 720, 718 / 1280], server: "right" },
      ],
      frame: 96 / 720,
      links: [[0, 1]],
    },
  },
};

export { RIFLEMAN, OBSERVER, DRONE, PHONE, UNITS };
