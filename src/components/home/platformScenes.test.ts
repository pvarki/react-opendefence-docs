import { describe, expect, it } from "vitest";
import {
  BRICKS,
  COMPACT,
  SCENES,
  SCENE_COUNT,
  SEGMENTS,
  WIDE,
  motionOf,
  nextScene,
  packBricks,
  playsScene,
  sceneSeconds,
  shotsOf,
  shotsToLoad,
  treeLayout,
  wrapWords,
  type Brick,
  type Geo,
} from "./platformScenes";
import {
  ASPECT,
  type Crop,
  type Place,
  type Pt,
  type Shot,
} from "./platformShots";
import {
  PER_PAGE,
  SCREEN_ASPECT,
  screenLayout,
  type ScreenBox,
} from "./stageView";

describe("nextScene", () => {
  it("goes round the four scenes, forever", () => {
    expect(SCENE_COUNT).toBe(4);
    expect(nextScene(0)).toBe(1);
    expect(nextScene(3)).toBe(0);
    expect(nextScene(nextScene(nextScene(nextScene(0))))).toBe(0);
  });
});

describe("SCENES", () => {
  it("plays the needs, the platform, the bricks and the deploy, in that order", () => {
    expect(SCENES.map((s) => s.id)).toEqual([
      "needs",
      "platform",
      "bricks",
      "deploy",
    ]);
    expect(SCENES.map((s) => s.kind)).toEqual([
      "footage",
      "footage",
      "drawn",
      "drawn",
    ]);
  });

  it("gives the scene 1 three shots and the scene 2 a phone and the units", () => {
    expect(
      SCENES[0].kind === "footage" && SCENES[0].shots.map((s) => s.id),
    ).toEqual(["rifleman", "observer", "drone"]);
    expect(
      SCENES[1].kind === "footage" && SCENES[1].shots.map((s) => s.id),
    ).toEqual(["phone", "units"]);
  });

  it("makes a footage scene as long as its shots, and a drawn one its own time", () => {
    for (const scene of SCENES) {
      const parts =
        scene.kind === "footage"
          ? scene.shots.map((shot) => shot.seconds)
          : [scene.seconds];
      expect(sceneSeconds(scene)).toBe(parts.reduce((a, b) => a + b, 0));
      for (const seconds of parts) expect(seconds).toBeGreaterThan(0);
    }
  });

  it("says something in every scene: a first line, then the rest", () => {
    for (const scene of SCENES) expect(scene.lines.length).toBeGreaterThan(0);
    expect(SCENES.map((s) => s.lines)).toEqual([
      ["statement", "answer"],
      ["statement"],
      ["caption", "text"],
      ["caption", "text", "extra", "links"],
    ]);
  });
});

describe("SEGMENTS", () => {
  it("has one a shot and one a drawn scene, in order, in groups of 3, 2, 1, 1", () => {
    expect(SEGMENTS.map((s) => s.scene)).toEqual([0, 0, 0, 1, 1, 2, 3]);
    expect(SEGMENTS.map((s) => s.shot)).toEqual([0, 1, 2, 0, 1, 0, 0]);
  });

  it("gives each scene its own length in all", () => {
    SCENES.forEach((scene, i) => {
      const own = SEGMENTS.filter((s) => s.scene === i);
      expect(own.reduce((sum, s) => sum + s.seconds, 0)).toBe(
        sceneSeconds(scene),
      );
    });
  });
});

describe("shotsOf", () => {
  it("has shots for a footage scene and none for a drawn one", () => {
    expect(shotsOf(0)).toHaveLength(3);
    expect(shotsOf(1)).toHaveLength(2);
    expect(shotsOf(2)).toHaveLength(0);
    expect(shotsOf(3)).toHaveLength(0);
  });
});

describe("shotsToLoad", () => {
  it("fetches the shot on and the one after it, never every clip at once", () => {
    expect(shotsToLoad(0, 0)).toEqual(["needs/rifleman", "needs/observer"]);
    expect(shotsToLoad(0, 1)).toEqual(["needs/observer", "needs/drone"]);
  });

  it("fetches the next scene's first shot while the last shot of a scene is on", () => {
    expect(shotsToLoad(0, 2)).toEqual(["needs/drone", "platform/phone"]);
    expect(shotsToLoad(1, 0)).toEqual(["platform/phone", "platform/units"]);
    expect(shotsToLoad(1, 1)).toEqual(["platform/units"]);
  });

  it("fetches the first shot of the scene that comes after a drawn scene, when that is the next", () => {
    expect(shotsToLoad(2, 0)).toEqual([]);
    expect(shotsToLoad(3, 0)).toEqual(["needs/rifleman"]);
  });

  it("never names more than two clips", () => {
    for (let scene = 0; scene < SCENE_COUNT; scene++) {
      for (let shot = 0; shot < Math.max(1, shotsOf(scene).length); shot++) {
        expect(shotsToLoad(scene, shot).length).toBeLessThanOrEqual(2);
      }
    }
  });
});

const CROPS: Crop[] = ["wide", "full"];
const SHOTS: Shot[] = SCENES.flatMap((s) =>
  s.kind === "footage" ? [...s.shots] : [],
);

const inside = (p: Pt) => p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1;

/** Where a text's box can reach at most, as fractions of the crop: the box's width, not its height. */
const reach = (place: Place): [number, number] =>
  place.side === "r"
    ? [place.at[0], place.at[0] + place.w]
    : place.side === "l"
      ? [place.at[0] - place.w, place.at[0]]
      : [place.at[0] - place.w / 2, place.at[0] + place.w / 2];

describe.each(SHOTS.map((s) => [s.id, s] as [string, Shot]))(
  "the shot %s",
  (_, shot) => {
    it.each(CROPS)("has its %s crop in place", (crop) => {
      const data = shot.crops[crop];
      if (shot.id === "units") {
        // A drawing: no clip, no picture, nothing to credit.
        expect(data.video).toBeUndefined();
        expect(data.poster).toBeUndefined();
        expect(data.credit).toBeNull();
        return;
      }
      expect(data.video).toMatch(
        new RegExp(`^/videos/platform/[a-z-]+-${crop}\\.mp4$`),
      );
      expect(data.poster).toMatch(
        new RegExp(`^/images/platform/[a-z-]+-${crop}\\.webp$`),
      );
    });

    it("lays the points of its full crop inside the middle 84 %, and its head and hands in the upper 58 %", () => {
      const data = shot.crops.full;
      for (const [x, y] of Object.values(data.points)) {
        expect(x).toBeGreaterThanOrEqual(0.08);
        expect(x).toBeLessThanOrEqual(0.92);
        expect(y).toBeGreaterThanOrEqual(0.08);
        expect(y).toBeLessThanOrEqual(0.58);
      }
    });

    it("keeps the texts of its full crop off the lowest 38 %, which lies under the banner's text", () => {
      const data = shot.crops.full;
      const places = [
        ...(data.label ? [data.label] : []),
        ...(data.captions ?? []).map((c) => c.text),
        ...data.pointers.map((p) => p.text),
      ];
      for (const place of places) expect(place.at[1]).toBeLessThanOrEqual(0.6);
    });

    it.each(CROPS)(
      "keeps every place of its %s crop on the picture",
      (crop) => {
        const data = shot.crops[crop];
        for (const p of Object.values(data.points))
          expect(inside(p)).toBe(true);
        for (const u of data.units ?? []) expect(inside(u.at)).toBe(true);
        const places = [
          ...(data.label ? [data.label] : []),
          ...(data.captions ?? []).map((c) => c.text),
          ...data.pointers.map((p) => p.text),
        ];
        for (const place of places) {
          expect(inside(place.at)).toBe(true);
          const [from, to] = reach(place);
          // A text never leaves the stage, whatever its length.
          expect(from).toBeGreaterThanOrEqual(0);
          expect(to).toBeLessThanOrEqual(1);
        }
      },
    );

    it.each(CROPS)(
      "has one place and one start for each pointer of its %s crop",
      (crop) => {
        const data = shot.crops[crop];
        expect(Boolean(data.label)).toBe(shot.label);
        expect(data.pointers).toHaveLength(shot.pointers.length);
        for (const p of data.pointers) {
          expect(data.points[p.from], p.from).toBeDefined();
          if (p.also) {
            expect(data.points[p.also.from], p.also.from).toBeDefined();
            if (p.also.to) expect(inside(p.also.to)).toBe(true);
          }
        }
        expect(data.captions?.length ?? 0).toBe(shot.captions?.length ?? 0);
      },
    );

    it.each(CROPS)(
      "keeps every pointer of its %s crop short: a quarter of the shorter side at most",
      (crop) => {
        const data = shot.crops[crop];
        // In units of the crop's height.
        const limit = 0.25 * Math.min(ASPECT[crop], 1);
        for (const { from, text } of data.pointers) {
          const [x, y] = data.points[from];
          expect(
            Math.hypot((text.at[0] - x) * ASPECT[crop], text.at[1] - y),
            from,
          ).toBeLessThanOrEqual(limit);
        }
      },
    );
  },
);

describe("the tags of scene 1", () => {
  const byId = (id: string) => SHOTS.find((s) => s.id === id)!;

  it("come in the order threat, hot mic, chat, and the hot mic starts on the rifle", () => {
    const rifleman = byId("rifleman");
    expect(rifleman.pointers).toEqual(["threat", "talk", "chat"]);
    for (const crop of CROPS) {
      expect(rifleman.crops[crop].pointers.map((p) => p.from)).toEqual([
        "eyes",
        "rifle",
        "hands",
      ]);
    }
  });

  it("give the observer a fourth, the call, which comes last", () => {
    expect(byId("observer").pointers).toEqual([
      "mark",
      "receive",
      "share",
      "call",
    ]);
  });

  it.each(CROPS)(
    "tie the drone pilot's video tag to the antenna and the controller of the %s crop, on a spot of its own",
    (crop) => {
      const drone = byId("drone");
      const data = drone.crops[crop];
      const share = data.pointers[drone.pointers.indexOf("share")];
      const corridors = data.pointers[drone.pointers.indexOf("corridors")];
      expect(share.from).toBe("antenna");
      expect(corridors.from).toBe("controller");
      expect(data.points[share.also!.from]).not.toEqual(
        data.points[corridors.from],
      );
    },
  );
});

describe("the front page's phone screen", () => {
  const shot = SHOTS.find((s) => s.id === "phone")!;
  const screen = shot.screen!;

  it("names what each card gives, and grows out of the soldier's phone in the same shot", () => {
    expect(screen.tags).toEqual([
      "tak",
      "mediamtx",
      "matrix",
      "cryptpad",
      "voice",
      "battlelog",
    ]);
    expect(screen.cards).toHaveLength(screen.tags.length);
    for (const crop of CROPS)
      expect(shot.crops[crop].points.phone).toBeDefined();
    expect(screen.picture).toMatch(/^\/images\/platform\/[a-z-]+\.webp$/);
    screen.cards.forEach((card, i) => {
      expect(card.x + card.w).toBeLessThanOrEqual(1);
      expect(card.y + card.h).toBeLessThanOrEqual(1);
      if (i > 0) {
        const above = screen.cards[i - 1];
        expect(card.y).toBeGreaterThan(above.y + above.h);
      }
    });
  });

  // The stages of 1440x900, 1280x720, 390x844, 384x832 and 360x780.
  it.each<[Crop, ScreenBox]>([
    [
      "wide",
      { w: 1361, h: 766, labelBottom: 59, textTop: 580, textRight: 655 },
    ],
    [
      "wide",
      { w: 1099, h: 618, labelBottom: 61, textTop: 440, textRight: 660 },
    ],
    ["full", { w: 390, h: 719, labelBottom: 44, textTop: 508, textRight: 374 }],
    ["full", { w: 384, h: 707, labelBottom: 44, textTop: 495, textRight: 368 }],
    ["full", { w: 360, h: 655, labelBottom: 41, textTop: 498, textRight: 344 }],
  ])("lays the %s screen and its tags inside the stage %o", (crop, box) => {
    for (const still of [false, true]) {
      const at = screenLayout(screen, screen.tags, crop, box, still);
      expect(at.x).toBeGreaterThan(0);
      expect(at.x + at.width).toBeLessThan(1);
      expect(at.y).toBeGreaterThan(0);
      // Above the banner's text, or beside it.
      if (crop === "full")
        expect((at.y + at.height) * box.h).toBeLessThanOrEqual(box.textTop);
      else expect(at.x * box.w).toBeGreaterThan(box.textRight);
      // Moving, a phone's shape; still, as narrow as shows every card at once.
      if (!still)
        expect((at.height * box.h) / (at.width * box.w)).toBeCloseTo(
          SCREEN_ASPECT,
        );
      const per = still ? screen.cards.length : PER_PAGE;
      expect(at.tops).toHaveLength(Math.ceil(screen.cards.length / per));
      // Every tagged card shows whole where the page stops for it.
      const page = (at.width * box.w * at.zoom * screen.height) / screen.width;
      screen.cards.forEach((card, i) => {
        const stop = at.tops[Math.floor(i / per)];
        expect(card.y).toBeGreaterThanOrEqual(stop);
        expect((card.y + card.h - stop) * page).toBeLessThanOrEqual(
          at.height * box.h,
        );
      });
      at.pointers.forEach(({ from, text }, i) => {
        // An upright stage has one column of tags, right of the screen.
        if (crop === "full" && !still) expect(text.side).toBe("r");
        else if (i % 2) expect(text.side).toBe("r");
        expect(inside(at.points[from])).toBe(true);
        const [start, end] = reach(text);
        expect(start * box.w).toBeGreaterThanOrEqual(11.9);
        expect(end * box.w).toBeLessThanOrEqual(box.w - 11.9);
        // Room for a word of ten mono letters, and a short line to it.
        expect(text.w * box.w).toBeGreaterThanOrEqual(90);
        expect(
          Math.abs(text.at[0] - at.points[from][0]) * box.w,
        ).toBeLessThanOrEqual(0.25 * Math.min(box.w, box.h));
      });
    }
  });
});

describe("wrapWords", () => {
  it("breaks between words, no line longer than asked", () => {
    expect(wrapWords("Products that make up capabilities", 21)).toEqual([
      "Products that make up",
      "capabilities",
    ]);
  });

  it("leaves a word that is too long whole on its own line", () => {
    expect(wrapWords("a suorituskyvyt b", 5)).toEqual([
      "a",
      "suorituskyvyt",
      "b",
    ]);
  });
});

describe("the units", () => {
  const units = SHOTS.find((s) => s.id === "units")!;

  it.each(CROPS)(
    "joins some of the servers of the %s crop, never all and never one to itself",
    (crop) => {
      const { units: on = [], links = [] } = units.crops[crop];
      expect(on.length).toBeGreaterThanOrEqual(3);
      expect(links.length).toBeGreaterThanOrEqual(1);
      const joined = new Set(links.flat());
      expect(joined.size).toBeLessThan(on.length);
      for (const [a, b] of links) {
        expect(a).not.toBe(b);
        expect(on[a]).toBeDefined();
        expect(on[b]).toBeDefined();
      }
    },
  );

  it.each(CROPS)(
    "keeps the units and their servers of the %s crop on the picture",
    (crop) => {
      const { units: on = [], frame = 0 } = units.crops[crop];
      // A server reaches 0.65 of a frame's width past its unit's frame.
      const reachX = frame * (0.5 + 0.65);
      // The frame's width in crop heights.
      const fw = frame * ASPECT[crop];
      // The banner's text covers the lowest 38 % of the full crop.
      const floor = crop === "full" ? 0.62 : 1;
      for (const { at, server } of on) {
        expect(at[0] - reachX).toBeGreaterThanOrEqual(0.02);
        expect(at[0] + reachX).toBeLessThanOrEqual(0.98);
        // Above: half the frame and the size mark. Below: half the frame,
        // and the server where it stands under the unit.
        expect(at[1] - fw * (1 / 3 + 0.24)).toBeGreaterThanOrEqual(0);
        expect(
          at[1] + fw * (1 / 3 + (server === "below" ? 0.65 : 0)),
        ).toBeLessThanOrEqual(floor);
      }
    },
  );
});

describe("motionOf", () => {
  const on = { mayAnimate: true, inView: true, userPaused: false };

  it("runs while the banner is in view and nobody paused it", () => {
    expect(motionOf(on)).toBe("run");
  });

  it("pauses when it is out of view or the reader paused it", () => {
    expect(motionOf({ ...on, inView: false })).toBe("paused");
    expect(motionOf({ ...on, userPaused: true })).toBe("paused");
  });

  it("stands still with reduced motion or Data Saver, whatever else is true", () => {
    expect(motionOf({ ...on, mayAnimate: false })).toBe("still");
    expect(
      motionOf({ mayAnimate: false, inView: false, userPaused: true }),
    ).toBe("still");
  });
});

describe("playsScene", () => {
  it("plays while the loop runs, started or not", () => {
    expect(playsScene("run", false)).toBe(true);
    expect(playsScene("run", true)).toBe(true);
  });

  it("keeps a started scene where a pause froze it", () => {
    expect(playsScene("paused", true)).toBe(true);
  });

  it("shows the end state of a scene that has not started, never its empty first frame", () => {
    expect(playsScene("paused", false)).toBe(false);
  });

  it("plays nothing without motion, started or not", () => {
    expect(playsScene("still", false)).toBe(false);
    expect(playsScene("still", true)).toBe(false);
  });
});

describe("BRICKS", () => {
  it("ends with one empty brick, the reader's own", () => {
    const empty = BRICKS.filter((b) => !b.name);
    expect(empty).toHaveLength(1);
    expect(BRICKS[BRICKS.length - 1]).toBe(empty[0]);
  });

  it("marks the product that is not in a release as under construction", () => {
    expect(BRICKS.filter((b) => b.building).map((b) => b.key)).toEqual([
      "battlelog",
    ]);
  });

  it("has a key for each brick, once", () => {
    const keys = BRICKS.map((b) => b.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("packBricks", () => {
  const spans = (capacity: number) => {
    const placed = packBricks(BRICKS, capacity);
    return placed.map((p) => ({
      key: p.brick.key,
      row: p.row,
      from: p.col,
      to: p.col + p.brick.studs,
    }));
  };

  it("keeps the order the bricks drop in and every brick once", () => {
    const placed = packBricks(BRICKS, 9);
    expect(placed.map((p) => p.order)).toEqual(BRICKS.map((_, i) => i));
    expect(placed.map((p) => p.brick.key)).toEqual(BRICKS.map((b) => b.key));
  });

  it("fills a row before it starts the next, and stays inside the baseplate", () => {
    for (const capacity of [8, 9, 12]) {
      const placed = spans(capacity);
      for (const p of placed) {
        expect(p.from).toBeGreaterThanOrEqual(0);
        expect(p.to).toBeLessThanOrEqual(capacity);
      }
      const rows = Math.max(...placed.map((p) => p.row)) + 1;
      for (let r = 0; r < rows; r++) {
        const row = placed.filter((p) => p.row === r);
        // No two bricks of a row overlap.
        const sorted = [...row].sort((a, b) => a.from - b.from);
        sorted.forEach((p, i) => {
          if (i > 0) expect(p.from).toBeGreaterThanOrEqual(sorted[i - 1].to);
        });
      }
    }
  });

  it("lays seven 3-stud bricks in rows of 3, 3 and 1 on a baseplate of 9 studs", () => {
    const placed = spans(9);
    expect(placed.map((p) => p.row)).toEqual([0, 0, 0, 1, 1, 1, 2]);
    expect(placed.map((p) => p.from)).toEqual([0, 3, 6, 0, 3, 6, 3]);
  });

  it("centres a row that is not full, so the seams of two rows differ", () => {
    const placed = spans(12);
    expect(placed.filter((p) => p.row === 0).map((p) => p.from)).toEqual([
      0, 3, 6, 9,
    ]);
    // The second row holds 9 studs of 12: one stud in from the left.
    expect(placed.filter((p) => p.row === 1).map((p) => p.from)).toEqual([
      1, 4, 7,
    ]);
  });

  it("lets one product more mean one more brick, not a new layout", () => {
    const more: Brick[] = [
      ...BRICKS.slice(0, -1),
      { key: "extra", name: "Extra", studs: 3, tone: "d" },
      BRICKS[BRICKS.length - 1],
    ];
    const placed = packBricks(more, 9);
    expect(placed).toHaveLength(BRICKS.length + 1);
    expect(placed[placed.length - 1].brick.name).toBeUndefined();
    expect(placed.filter((p) => p.row === 2)).toHaveLength(2);
  });

  it("puts a brick wider than a row alone on a row", () => {
    const wide: Brick = { key: "wide", name: "Wide", studs: 5, tone: "a" };
    const placed = packBricks([BRICKS[0], wide, BRICKS[1]], 4);
    expect(placed.map((p) => [p.row, p.col])).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
    ]);
  });
});

describe("treeLayout", () => {
  it("has the nodes asked for in each row", () => {
    const rows = treeLayout([1, 3, 9], 0, 360);
    expect(rows.map((r) => r.length)).toEqual([1, 3, 9]);
  });

  it("spreads the last row evenly over the width", () => {
    const rows = treeLayout([1, 3, 9], 0, 360);
    expect(rows[2].map((n) => n.x)).toEqual([
      20, 60, 100, 140, 180, 220, 260, 300, 340,
    ]);
  });

  it("puts each node over its children, and the brigade in the middle", () => {
    const rows = treeLayout([1, 3, 9], 0, 360);
    expect(rows[1].map((n) => n.x)).toEqual([60, 180, 300]);
    expect(rows[0][0].x).toBe(180);
  });

  it("tells every node who its parent is", () => {
    const rows = treeLayout([1, 3, 9], 0, 360);
    expect(rows[2].map((n) => n.parent)).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2]);
    expect(rows[1].map((n) => n.parent)).toEqual([0, 0, 0]);
    expect(rows[0][0].parent).toBeNull();
  });

  it("takes fewer companies on a phone: two to a battalion", () => {
    const rows = treeLayout([1, 3, 6], 0, 300);
    expect(rows[2].map((n) => n.parent)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(rows[1].map((n) => n.x)).toEqual([50, 150, 250]);
  });
});

describe.each([
  ["wide", WIDE],
  ["compact", COMPACT],
] as [string, Geo][])("the %s drawing", (_, geo) => {
  const { box, tree } = geo;

  it("has the aspect ratio of the footage it shares the stage with", () => {
    const ratio = geo === WIDE ? 16 / 9 : 4 / 5;
    expect(geo.w / geo.h).toBeCloseTo(ratio, 1);
  });

  it("keeps the box inside the stage", () => {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.w).toBeLessThanOrEqual(geo.w);
    expect(box.y + box.h).toBeLessThanOrEqual(geo.h);
  });

  it("fits the baseplate, with a stud more on each side, inside the box", () => {
    expect((geo.capacity + 2) * geo.stud).toBeLessThanOrEqual(box.w);
  });

  it("leaves room for the box's name over the top row of bricks", () => {
    const rows =
      Math.max(...packBricks(BRICKS, geo.capacity).map((p) => p.row)) + 1;
    const stack = 10 + geo.plateH + rows * geo.brickH + geo.studH;
    expect(box.h - stack).toBeGreaterThanOrEqual(26);
  });

  it("keeps the labels at 11 px or more", () => {
    for (const size of [
      geo.fName,
      geo.fGives,
      geo.fBox,
      geo.fPlate,
      geo.fRow,
      geo.tag.size,
    ]) {
      expect(size).toBeGreaterThanOrEqual(11);
    }
  });

  it("holds a small box in every tile, and the tiles inside the stage", () => {
    const aspect = box.w / box.h;
    for (const row of tree.rows) {
      expect(row.mw / aspect).toBeLessThanOrEqual(row.th);
      expect(row.mw).toBeLessThanOrEqual(row.tw);
      expect(row.y - row.th / 2).toBeGreaterThanOrEqual(0);
      expect(row.y + row.th / 2).toBeLessThanOrEqual(geo.h);
    }
    expect(tree.rows).toHaveLength(tree.counts.length);
  });

  it("gives the leaf tiles room side by side", () => {
    const pitch = (tree.x1 - tree.x0) / tree.counts[tree.counts.length - 1];
    expect(tree.rows[tree.rows.length - 1].tw).toBeLessThan(pitch);
    expect(tree.x1).toBeLessThanOrEqual(geo.w);
  });
});
