/**
 * What the "It's a platform" banner shows and when: its four scenes (two of
 * slowed footage with pointers and a drawing of units, then the bricks and the deploy drawings), the
 * bricks of the third, the organisation tree of the fourth, and the little
 * logic of the loop. Plain data and functions, so that the drawing
 * (`PlatformStage`, `FootageStage`) and the banner (`PlatformBanner`) only lay
 * it out.
 */
import {
  DRONE,
  OBSERVER,
  PHONE,
  RIFLEMAN,
  UNITS,
  type Shot,
} from "./platformShots";

export interface FootageScene {
  /** The key under `home.platform.scenes`. */
  id: "needs" | "platform";
  kind: "footage";
  shots: readonly Shot[];
  /** The scene's texts, under `scenes.<id>`: the first is its headline. */
  lines: readonly string[];
}

export interface DrawnScene {
  id: "bricks" | "deploy";
  kind: "drawn";
  lines: readonly string[];
  /**
   * Seconds it takes: its motion, then its end state held long enough to read
   * each of its lines (0.3 s a word and 2 s more, at least).
   */
  seconds: number;
}

export type Scene = FootageScene | DrawnScene;

/**
 * The scenes in the order they play. A fifth scene is one more entry. The
 * statement of a scene (its `lines`) shows with the stage for as long as the
 * scene runs.
 */
export const SCENES: readonly Scene[] = [
  {
    id: "needs",
    kind: "footage",
    shots: [RIFLEMAN, OBSERVER, DRONE],
    lines: ["statement", "answer"],
  },
  {
    id: "platform",
    kind: "footage",
    shots: [PHONE, UNITS],
    lines: ["statement"],
  },
  { id: "bricks", kind: "drawn", lines: ["caption", "text"], seconds: 9.5 },
  {
    id: "deploy",
    kind: "drawn",
    lines: ["caption", "text", "extra", "links"],
    seconds: 9,
  },
];

export const SCENE_COUNT = SCENES.length;

/**
 * The animations in the order they play, each a segment of the story bar: a
 * footage scene has one a shot, a drawn one is one.
 */
export const SEGMENTS: readonly {
  scene: number;
  shot: number;
  seconds: number;
}[] = SCENES.flatMap((s, scene) =>
  s.kind === "footage"
    ? s.shots.map(({ seconds }, shot) => ({ scene, shot, seconds }))
    : [{ scene, shot: 0, seconds: s.seconds }],
);

/** Seconds scene `i` takes: its shots' time in turn, or a drawn scene's own. */
export const sceneSeconds = (scene: Scene): number =>
  scene.kind === "footage"
    ? scene.shots.reduce((sum, shot) => sum + shot.seconds, 0)
    : scene.seconds;

/** The scene after `scene`, round and round. */
export const nextScene = (scene: number): number => (scene + 1) % SCENE_COUNT;

/** The shots of scene `scene`: none for a drawn one. */
export const shotsOf = (scene: number): readonly Shot[] => {
  const s = SCENES[scene];
  return s.kind === "footage" ? s.shots : [];
};

/**
 * The clips to fetch while shot `shot` of scene `scene` is on: its own, and
 * the one that plays after it (the next shot of the scene, or the first shot
 * of the next scene when that one has footage). Every other clip waits.
 * Returned as `<scene id>/<shot id>`.
 */
export function shotsToLoad(scene: number, shot: number): string[] {
  const here = shotsOf(scene);
  const ids: string[] = [];
  const name = (sc: number, s: Shot) => `${SCENES[sc].id}/${s.id}`;
  if (here[shot]) ids.push(name(scene, here[shot]));
  if (here[shot + 1]) ids.push(name(scene, here[shot + 1]));
  else {
    const after = nextScene(scene);
    const first = shotsOf(after)[0];
    if (first) ids.push(name(after, first));
  }
  return ids;
}

export type Motion =
  /** A scene plays and the loop goes on. */
  | "run"
  /** The picture stands where it is: out of view, or the reader paused it. */
  | "paused"
  /** Nothing moves at all (reduced motion, Data Saver): the end states switch by hand. */
  | "still";

export function motionOf({
  mayAnimate,
  inView,
  userPaused,
}: {
  /** False with reduced motion or Data Saver on. */
  mayAnimate: boolean;
  /** Enough of the banner is on screen (35 % or more). */
  inView: boolean;
  userPaused: boolean;
}): Motion {
  if (!mayAnimate) return "still";
  return userPaused || !inView ? "paused" : "run";
}

/**
 * Whether the stage plays its keyframes. While a scene runs it does, and a
 * scene that has started stays where a pause froze it. A scene that has not
 * started (first view out of sight, or picked while paused) shows its end
 * state, never its empty first frame. Without motion nothing plays.
 */
export const playsScene = (motion: Motion, started: boolean): boolean =>
  motion === "run" || (motion === "paused" && started);

/**
 * The colours a brick takes. They are the site's own tokens (the theme's
 * accent, the gold, the blue and the green), set on the stage as `--pb-a` to
 * `--pb-d`, so that every theme recolours the bricks.
 */
export type Tone = "a" | "b" | "c" | "d";

export interface Brick {
  /** The key under `home.platform.bricks`. */
  key: string;
  /** The product's name, as it is written everywhere. Without one the brick is the reader's own. */
  name?: string;
  /** Width in studs. */
  studs: number;
  tone: Tone;
  /** Not in a release yet: it carries the site's Under construction look, a dashed edge. */
  building?: boolean;
}

/**
 * The products on the platform today, in the order they drop in, then the
 * empty brick for the reader's own integration. A new product is one more line.
 */
export const BRICKS: readonly Brick[] = [
  { key: "tak", name: "TAK", studs: 3, tone: "c" },
  { key: "matrix", name: "Matrix", studs: 3, tone: "a" },
  { key: "voice", name: "Voice", studs: 3, tone: "b" },
  { key: "battlelog", name: "BattleLog", studs: 3, tone: "c", building: true },
  { key: "mediamtx", name: "MediaMTX", studs: 3, tone: "b" },
  { key: "cryptpad", name: "CryptPad", studs: 3, tone: "d" },
  { key: "yours", studs: 3, tone: "a" },
];

export interface PlacedBrick {
  brick: Brick;
  /** The order it drops in. */
  order: number;
  /** Row from the baseplate up, 0 first. */
  row: number;
  /** First stud of the brick, from the left edge of the baseplate. */
  col: number;
}

/**
 * Lays the bricks in rows of `capacity` studs, in order, from the baseplate
 * up. A row that is not full is centred on the stud grid, so that the seams
 * of two rows never sit on top of each other. A brick wider than a row sits
 * alone.
 */
export function packBricks(
  bricks: readonly Brick[],
  capacity: number,
): PlacedBrick[] {
  const rows: Brick[][] = [];
  let used = 0;
  for (const brick of bricks) {
    if (rows.length === 0 || used + brick.studs > capacity) {
      rows.push([]);
      used = 0;
    }
    rows[rows.length - 1].push(brick);
    used += brick.studs;
  }
  const placed: PlacedBrick[] = [];
  let order = 0;
  rows.forEach((row, r) => {
    const width = row.reduce((sum, b) => sum + b.studs, 0);
    let col = Math.max(0, Math.floor((capacity - width) / 2));
    for (const brick of row) {
      placed.push({ brick, order: order++, row: r, col });
      col += brick.studs;
    }
  });
  return placed;
}

/**
 * Breaks a text into lines of at most `chars` characters, between words: the
 * tag on the bricks is drawn text in a mono font, which does not wrap itself.
 * A longer word stays whole on its own line.
 */
export function wrapWords(text: string, chars: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + word.length + 1 <= chars)
      lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

export interface TreeNode {
  row: number;
  index: number;
  /** Centre, in the drawing's units. */
  x: number;
  /** The index of its parent in the row above, none for the top. */
  parent: number | null;
}

/**
 * The organisation tree: `counts[r]` nodes in row `r`. The last row is spread
 * evenly over `x0` to `x1`; every node above sits over its children, which
 * are shared out evenly.
 */
export function treeLayout(
  counts: readonly number[],
  x0: number,
  x1: number,
): TreeNode[][] {
  const rows: TreeNode[][] = [];
  const last = counts.length - 1;
  const pitch = (x1 - x0) / counts[last];
  rows[last] = Array.from({ length: counts[last] }, (_, i) => ({
    row: last,
    index: i,
    x: x0 + (i + 0.5) * pitch,
    parent: null,
  }));
  for (let r = last - 1; r >= 0; r--) {
    const below = rows[r + 1];
    const n = counts[r];
    rows[r] = Array.from({ length: n }, (_, i) => {
      const from = Math.floor((i * below.length) / n);
      const to = Math.floor(((i + 1) * below.length) / n);
      const kids = below.slice(from, Math.max(to, from + 1));
      for (const kid of kids) kid.parent = i;
      return {
        row: r,
        index: i,
        x: kids.reduce((sum, k) => sum + k.x, 0) / kids.length,
        parent: null,
      };
    });
  }
  return rows;
}

/**
 * The stage is drawn at the size it is shown at (the banner sizes its box to
 * the drawing's own width), so the labels' sizes here are the sizes on screen:
 * none is under 11. The stage has the aspect ratio of the footage it also
 * shows: 16:9 from 1024 px (the wide drawing). Under that the stage is the whole
 * view (the compact drawing, 4:5). Either sits in the part above the text.
 * Every colour is a site token: the bricks take `--pb-a` to `--pb-d` (set in
 * index.css), the rest the theme's own.
 */
export interface Geo {
  /** The viewBox. */
  w: number;
  h: number;
  /** The box that holds the whole platform. */
  box: { x: number; y: number; w: number; h: number };
  /**
   * Studs a row of bricks takes from side to side, and the width of one stud.
   * The baseplate is one stud wider on each side, so that its studs show.
   */
  capacity: number;
  stud: number;
  brickH: number;
  studH: number;
  plateH: number;
  /**
   * The tag on the bricks: its top left, how many mono characters a line
   * takes, its font size, and where its line starts (on a product brick).
   */
  tag: {
    x: number;
    y: number;
    chars: number;
    size: number;
    from: [number, number];
  };
  /** Font sizes of the brick's name, what it gives, the box, the baseplate, a row's name. */
  fName: number;
  fGives: number;
  fBox: number;
  fPlate: number;
  fRow: number;
  tree: {
    /** Nodes in each row, from the top. */
    counts: number[];
    /** Where the leaf row spreads: left and right edge. */
    x0: number;
    x1: number;
    labelX: number;
    /** Per row: centre height, the node's tile, and the width of the small box on it. */
    rows: { y: number; tw: number; th: number; mw: number }[];
  };
}

export const WIDE: Geo = {
  w: 480,
  h: 270,
  box: { x: 6, y: 5, w: 468, h: 260 },
  capacity: 9,
  stud: 41,
  brickH: 58,
  studH: 9,
  plateH: 28,
  fName: 13,
  fGives: 11.5,
  fBox: 13,
  fPlate: 12,
  fRow: 11.5,
  // Beside the reader's own brick, over the right product brick of the second row.
  tag: { x: 300, y: 40, chars: 23, size: 11, from: [390, 119] },
  tree: {
    counts: [1, 3, 9],
    x0: 86,
    x1: 474,
    labelX: 10,
    rows: [
      { y: 46, tw: 100, th: 58, mw: 92 },
      { y: 140, tw: 66, th: 40, mw: 58 },
      { y: 228, tw: 40, th: 28, mw: 34 },
    ],
  },
};

export const COMPACT: Geo = {
  w: 328,
  h: 410,
  box: { x: 4, y: 4, w: 320, h: 402 },
  capacity: 6,
  stud: 39.5,
  brickH: 58,
  studH: 8,
  plateH: 28,
  fName: 14,
  fGives: 12.5,
  fBox: 14,
  fPlate: 13,
  fRow: 12,
  // Above the stack, its line passing right of the reader's own brick.
  tag: { x: 112, y: 54, chars: 21, size: 15, from: [254, 203] },
  tree: {
    counts: [1, 3, 6],
    x0: 76,
    x1: 324,
    labelX: 6,
    rows: [
      { y: 64, tw: 76, th: 92, mw: 64 },
      { y: 206, tw: 58, th: 68, mw: 50 },
      { y: 338, tw: 38, th: 44, mw: 30 },
    ],
  },
};
