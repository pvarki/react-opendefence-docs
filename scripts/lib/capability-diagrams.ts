/**
 * The drawing of a capability slide that has no screenshot. The generator
 * (`scripts/build-capability-books.ts`) calls `diagram(key, locale)` and writes
 * the SVG it gets to `public/images/capabilities/diagrams/<key>.<locale>.svg`.
 *
 * Which keys it asks for:
 *   - a job the shoot has not reached that has no still today: the job id with
 *     hyphens (`c2-picture-know`, `uav-browser-desk`);
 *   - a story slide with a `drawn` sentence: the slide's id
 *     (`c2-video-send-5`), or the `diagram.key` of the stories file.
 *
 * Each drawing is one idea, drawn as people, devices and the site's bricks, in
 * the style of the home page's pictures (`CapabilityArt`, the platform banner):
 * a soldier reads it at a glance, so it holds few words (twelve at most, none
 * under 36 units on a 1080 wide drawing) and it shows what its slide's text
 * says instead of saying it again. It is never a copy of an app's screen. A
 * part that is not built yet has the dashed look of the banner's "Yours" brick.
 *
 * The words are in `capability-diagram-words.ts`, in en, fi and sv. The SVG is
 * 1080 x 1440 (3:4, portrait, where a phone picture sits), has a `viewBox` of
 * whole numbers, and is the same for the same two arguments.
 */
import {
  Car,
  Check,
  CloudOff,
  Equal,
  Eye,
  KeyRound,
  Link2,
  Lock,
  MapPin,
  MessageSquare,
  Monitor,
  Phone,
  Play,
  Plus,
  QrCode,
  Radio,
  Sparkles,
  Star,
  Truck,
  UsersRound,
  Video,
  Map as MapIcon,
  type LucideIcon,
} from "lucide-react";
import type { Locale } from "../../shared/content-schema";
import {
  C,
  H,
  TONE,
  UNBUILT,
  W,
  arrow,
  badge,
  brick,
  canvas,
  chip,
  circle,
  drone,
  glyph,
  label,
  laptop,
  line,
  mapPatch,
  mark,
  mix,
  n,
  node,
  path,
  phone,
  plate,
  rack,
  rect,
  soldier,
  text,
  type Box,
} from "./capability-diagram-kit";
import { wordsOf, type Words } from "./capability-diagram-words";

type Draw = (w: Words) => string;

const CX = W / 2;
const LIGHT_BLUE = mix(C.info, "#ffffff", 0.3);

/** A name under a figure, as wide as `max`. */
const under = (
  s: string,
  x: number,
  y: number,
  max = 320,
  fill: string = C.text,
) => label(s, x, y, max, { fill });

/** An action camera: a body with a big lens. */
function actionCam(cx: number, cy: number, w: number): string {
  const h = w * 0.7;
  return [
    rect(
      { x: cx - w / 2, y: cy - h / 2, w, h },
      { r: w * 0.14, fill: C.surface2, stroke: C.border, sw: 5 },
    ),
    circle(cx - w * 0.04, cy, h * 0.31, {
      fill: C.code,
      stroke: C.gold,
      sw: 6,
    }),
    circle(cx - w * 0.04, cy, h * 0.12, { fill: mix(C.gold, C.bg, 0.4) }),
    rect(
      { x: cx + w * 0.2, y: cy - h * 0.34, w: w * 0.2, h: h * 0.2 },
      { r: 6, fill: C.border },
    ),
  ].join("");
}

/** The viewfinder brackets of a camera picture inside `b`. */
function viewfinder(b: Box, color: string = C.text): string {
  const m = Math.min(b.w, b.h) * 0.09;
  const k = Math.min(b.w, b.h) * 0.12;
  const corner = (x: number, y: number, sx: number, sy: number) =>
    path(`M${n(x)} ${n(y + sy * k)}L${n(x)} ${n(y)}L${n(x + sx * k)} ${n(y)}`, {
      stroke: color,
      sw: 7,
    });
  return [
    corner(b.x + m, b.y + m, 1, 1),
    corner(b.x + b.w - m, b.y + m, -1, 1),
    corner(b.x + m, b.y + b.h - m, 1, -1),
    corner(b.x + b.w - m, b.y + b.h - m, -1, -1),
  ].join("");
}

/** A map pin in a dark screen: the device shows a map. */
const onMap = (screen: Box, size: number): string =>
  glyph(MapPin, screen.x + screen.w / 2, screen.y + screen.h / 2, size, {
    color: C.info,
    sw: 1.8,
  });

/** Viewers of a stream: soldiers with an eye. */
function viewers(xs: number[], y: number, r: number): string {
  return xs
    .map(
      (x) =>
        soldier(x, y, r, { color: C.muted }) +
        badge(Eye, x + r * 0.72, y - r * 0.72, r * 0.36, C.eyebrow),
    )
    .join("");
}

/** A bus: one line down from `from`, across `xs` at `busY`, an arrow down to each. */
function fanOut(
  from: [number, number],
  xs: number[],
  busY: number,
  toY: number,
  color: string,
): string {
  return [
    line(from[0], from[1], from[0], busY, { stroke: color, sw: 8 }),
    line(Math.min(...xs), busY, Math.max(...xs), busY, {
      stroke: color,
      sw: 8,
    }),
    ...xs.map((x) =>
      arrow(
        [
          [x, busY],
          [x, toY],
        ],
        { color, w: 8 },
      ),
    ),
  ].join("");
}

// ---------------------------------------------------------------------------
// Comms
// ---------------------------------------------------------------------------

/** Four ways to talk: chat and push-to-talk in ATAK, calls in Element X. */
const ways: Draw = (w) => {
  const cols = [
    {
      cx: 290,
      name: w.atak,
      t: "c" as const,
      nodes: [
        [MessageSquare, w.chat],
        [Radio, w.ptt],
      ] as [LucideIcon, string][],
    },
    {
      cx: 790,
      name: w.elementX,
      t: "a" as const,
      nodes: [
        [Phone, w.voiceCall],
        [Video, w.videoCall],
      ] as [LucideIcon, string][],
    },
  ];
  const out: string[] = [];
  for (const col of cols) {
    const tone = TONE[col.t];
    const top = 370;
    out.push(
      chip(col.cx, 240, col.name, {
        w: 340,
        h: 104,
        fill: tone.base,
        color: C.bg,
        size: 56,
      }),
    );
    out.push(phone(col.cx, top, 440, 900).svg);
    col.nodes.forEach(([Icon, name], i) => {
      const cy = top + 270 + i * 370;
      out.push(
        node(Icon, col.cx, cy, 112, {
          color: tone.base,
          ring: tone.base,
          sw: 6,
        }),
      );
      out.push(under(name, col.cx, cy + 112 + 58, 380));
    });
  }
  return out.join("");
};

// ---------------------------------------------------------------------------
// Manage
// ---------------------------------------------------------------------------

/** Each unit runs its own server, online or cut off: soldiers on a server that needs no cloud. */
const server: Draw = (w) => {
  const out: string[] = [];
  out.push(node(CloudOff, CX, 200, 112, { color: C.muted }));
  out.push(text(w.internet, 700, 200, { anchor: "start", fill: C.muted }));
  // The line to the internet is cut.
  out.push(line(CX, 330, CX, 385, { stroke: C.muted, sw: 6 }));
  out.push(line(CX, 445, CX, 490, { stroke: C.muted, sw: 6 }));
  out.push(
    path(`M${CX - 22} 398L${CX + 22} 432M${CX + 22} 398L${CX - 22} 432`, {
      stroke: C.danger,
      sw: 8,
    }),
  );
  out.push(
    rect(
      { x: 72, y: 490, w: 936, h: 850 },
      { r: 56, fill: C.surface, stroke: C.border, sw: 4, opacity: 0.7 },
    ),
  );
  out.push(rack(CX, 750, 340, 390));
  out.push(text(w.server, 760, 750, { anchor: "start" }));
  const xs = [210, 400, 680, 870];
  out.push(fanOut([CX, 955], xs, 1030, 1096, C.eyebrow));
  for (const x of xs) out.push(soldier(x, 1190, 84));
  return out.join("");
};

/** The admin shares an invite code, approves, and one account opens every app. */
const users: Draw = (w) => {
  const out: string[] = [];
  // Row one: the admin, the code, the new soldier.
  out.push(soldier(190, 290, 120));
  out.push(badge(Star, 276, 204, 42, C.gold));
  out.push(under(w.admin, 190, 470, 340));
  out.push(
    rect(
      { x: 420, y: 150, w: 240, h: 280 },
      { r: 32, fill: C.surface2, stroke: C.gold, sw: 5 },
    ),
  );
  out.push(glyph(QrCode, CX, 290, 170, { color: C.gold, sw: 1.7 }));
  out.push(under(w.inviteCode, CX, 470, 340));
  out.push(soldier(890, 290, 120));
  out.push(badge(Check, 976, 204, 42, C.success));
  out.push(under(w.newSoldier, 890, 470, 340));
  out.push(
    arrow(
      [
        [326, 290],
        [404, 290],
      ],
      { w: 8 },
    ),
  );
  out.push(
    arrow(
      [
        [676, 290],
        [754, 290],
      ],
      { w: 8 },
    ),
  );
  // Row two: one key.
  out.push(
    arrow(
      [
        [890, 528],
        [890, 790],
        [668, 790],
      ],
      { w: 8 },
    ),
  );
  out.push(
    node(KeyRound, CX, 790, 112, { color: C.gold, ring: C.gold, sw: 6 }),
  );
  // Row three: every app.
  out.push(
    arrow(
      [
        [CX, 918],
        [CX, 1040],
      ],
      { w: 8, color: C.gold },
    ),
  );
  (["c", "a", "b", "d", "b"] as const).forEach((t, i) => {
    out.push(
      brick(
        { x: 82 + i * 186, y: 1090, w: 172, h: 140 },
        { tone: t, studs: 2 },
      ),
    );
  });
  out.push(text(w.everyApp, CX, 1310));
  return out.join("");
};

/** The server of a unit: a rack and its soldiers, in a panel of their own. */
function unitRack(x: number, name: string): string {
  const cx = x + 220;
  const xs = [cx - 130, cx, cx + 130];
  return [
    rect(
      { x, y: 220, w: 440, h: 1020 },
      { r: 48, fill: C.surface, stroke: C.border, sw: 4 },
    ),
    label(name, cx, 300, 380),
    rack(cx, 560, 300, 360),
    fanOut([cx, 742], xs, 850, 930, C.eyebrow),
    ...xs.map((px) => soldier(px, 1040, 66)),
  ].join("");
}

/** Two unit servers with a link between them that is not built yet. */
const nextServersApart: Draw = (w) => {
  const out: string[] = [];
  out.push(unitRack(60, w.unit));
  out.push(unitRack(580, w.otherUnit));
  out.push(line(430, 560, 650, 560, { ...UNBUILT, sw: 9 }));
  out.push(
    chip(CX, 560, w.link, {
      w: 190,
      h: 90,
      fill: C.bg,
      stroke: C.warning,
      dash: "10 7",
      size: 42,
    }),
  );
  return out.join("");
};

/** Two units' servers: the map shared, chat and video kept, one list of groups and roles. */
const nextServers: Draw = (w) => {
  const out: string[] = [];
  const panels = [
    { x: 72, name: w.unit },
    { x: 608, name: w.otherUnit },
  ];
  const rowsY = [470, 660, 850];
  const icons = [MapIcon, MessageSquare, Video];
  for (const p of panels) {
    const cx = p.x + 200;
    out.push(
      rect(
        { x: p.x, y: 220, w: 400, h: 740 },
        { r: 44, fill: C.surface, stroke: C.border, sw: 4 },
      ),
    );
    out.push(label(p.name, cx, 295, 370));
    rowsY.forEach((y, i) => {
      out.push(
        rect(
          { x: cx - 150, y: y - 76, w: 300, h: 152 },
          { r: 30, fill: C.surface2 },
        ),
      );
      out.push(
        glyph(icons[i], cx, y, 96, {
          color: i === 0 ? C.eyebrow : C.muted,
          sw: 1.7,
        }),
      );
    });
  }
  // The map is shared by a link that is not built yet; chat and video stay in each unit.
  out.push(line(472, 470, 608, 470, { ...UNBUILT, sw: 9 }));
  out.push(
    node(Link2, CX, 470, 46, {
      color: C.warning,
      fill: C.bg,
      ring: C.warning,
      sw: 5,
      dash: "10 7",
    }),
  );
  for (const y of [660, 850]) {
    out.push(glyph(Lock, CX, y, 64, { color: C.muted, sw: 1.8 }));
  }
  // One list of groups and roles over both.
  out.push(path(`M272 960V1084M808 960V1084`, { ...UNBUILT, sw: 7 }));
  out.push(
    rect(
      { x: 72, y: 1084, w: 936, h: 160 },
      {
        r: 40,
        fill: mix(C.bg, C.warning, 0.08),
        stroke: C.warning,
        sw: 5,
        dash: UNBUILT.dash,
      },
    ),
  );
  out.push(glyph(UsersRound, 190, 1164, 88, { color: C.warning, sw: 1.8 }));
  out.push(label(w.groupsRoles, 260, 1164, 700, { size: 52, anchor: "start" }));
  return out.join("");
};

// ---------------------------------------------------------------------------
// More: the platform
// ---------------------------------------------------------------------------

/** The base: Deploy App holds the users, every app plugs into it. */
const platform: Draw = (w) => {
  const out: string[] = [];
  const pl = { x: 90, y: 1060, w: 900, h: 230 };
  const bw = 440;
  const bh = 230;
  const row = (i: number) => pl.y - bh * i;
  const b = (x: number, i: number, tone: "a" | "b" | "c" | "d", name: string) =>
    brick({ x, y: row(i), w: bw, h: bh }, { tone, studs: 4, name, size: 60 });
  out.push(b(320, 3, "b", w.mediamtx));
  out.push(b(90, 2, "b", w.voice), b(550, 2, "d", w.cryptpad));
  out.push(b(90, 1, "c", w.tak), b(550, 1, "a", w.matrix));
  out.push(plate(pl, 9));
  [-2, -1, 0, 1, 2].forEach((i) =>
    out.push(
      soldier(CX + i * 132, pl.y + 82, 48, {
        color: C.text,
        ring: mix(C.accent, "#ffffff", 0.3),
      }),
    ),
  );
  out.push(
    text(w.deployApp, CX, pl.y + 182, {
      size: 58,
      fill: "#ffffff",
      weight: 700,
    }),
  );
  return out.join("");
};

/** Other map apps and video devices join the server. */
const bring: Draw = (w) => {
  const out: string[] = [];
  out.push(rack(CX, 730, 300, 340));
  out.push(text(w.server, 720, 730, { anchor: "start" }));
  // Map apps above.
  const lap = laptop(215, 260, 260, 170);
  out.push(lap.svg, onMap(lap.screen, 64));
  out.push(under(w.winTak, 215, 425, 300));
  const p1 = phone(CX, 140, 136, 250);
  out.push(p1.svg, onMap(p1.screen, 58));
  out.push(under(w.iTak, CX, 440, 300));
  const p2 = phone(890, 140, 136, 250);
  out.push(p2.svg, onMap(p2.screen, 58));
  out.push(under(w.takTracker, 890, 440, 300));
  out.push(
    line(215, 470, 215, 510, { stroke: C.info, sw: 8 }),
    line(CX, 485, CX, 510, { stroke: C.info, sw: 8 }),
    line(890, 485, 890, 510, { stroke: C.info, sw: 8 }),
    line(215, 510, 890, 510, { stroke: C.info, sw: 8 }),
    arrow(
      [
        [CX, 510],
        [CX, 548],
      ],
      { color: C.info, w: 8 },
    ),
  );
  // Video from a camera and a drone below.
  out.push(actionCam(300, 1150, 220));
  out.push(under(w.camera, 300, 1290, 320));
  out.push(drone(780, 1130, 230, { color: C.gold }));
  out.push(under(w.drone, 780, 1290, 320));
  out.push(
    line(300, 1070, 300, 985, { stroke: C.gold, sw: 8 }),
    line(780, 1010, 780, 985, { stroke: C.gold, sw: 8 }),
    line(300, 985, 780, 985, { stroke: C.gold, sw: 8 }),
    arrow(
      [
        [CX, 985],
        [CX, 912],
      ],
      { color: C.gold, w: 8 },
    ),
  );
  return out.join("");
};

/** What is missing is built as an empty brick that plugs in, and a button on the bar. */
const build: Draw = (w) => {
  const out: string[] = [];
  // ATAK's bar at the edge of the map.
  const p = phone(CX, 70, 380, 570);
  out.push(p.svg);
  out.push(mapPatch({ ...p.screen }, { r: 30, seed: 3 }));
  const bar = {
    x: p.screen.x + p.screen.w - 96,
    y: p.screen.y + 60,
    w: 76,
    h: 340,
  };
  out.push(rect(bar, { r: 32, fill: C.surface2, stroke: C.border, sw: 3 }));
  (["c", "a", "b"] as const).forEach((t, i) => {
    out.push(
      rect(
        { x: bar.x + 10, y: bar.y + 14 + i * 78, w: 56, h: 56 },
        { r: 15, fill: TONE[t].base },
      ),
    );
  });
  const last = bar.y + 14 + 3 * 78;
  out.push(
    rect(
      { x: bar.x + 10, y: last, w: 56, h: 56 },
      { r: 15, stroke: UNBUILT.stroke, sw: 4, dash: "9 6" },
    ),
  );
  out.push(
    glyph(Plus, bar.x + 38, last + 28, 34, { color: C.warning, sw: 2.6 }),
  );
  out.push(text(w.atak, CX, 692));
  // The base, with an empty brick that plugs in.
  const pl = { x: 90, y: 1250, w: 900, h: 110 };
  const top = pl.y - 170;
  out.push(
    brick(
      { x: 90, y: top, w: 290, h: 170 },
      { tone: "c", studs: 3, name: w.tak, size: 48 },
    ),
    brick(
      { x: 395, y: top, w: 290, h: 170 },
      { tone: "a", studs: 3, name: w.matrix, size: 48 },
    ),
    brick(
      { x: 700, y: top, w: 290, h: 170 },
      { tone: "b", studs: 3, name: w.voice, size: 48 },
    ),
    brick(
      { x: 395, y: top - 270, w: 290, h: 170 },
      { unbuilt: true, studs: 3, name: w.yours, size: 52 },
    ),
  );
  out.push(
    arrow(
      [
        [540, top - 84],
        [540, top - 30],
      ],
      { color: C.warning, w: 7 },
    ),
  );
  out.push(plate(pl, 9));
  out.push(
    text(w.deployApp, CX, pl.y + 58, {
      size: 48,
      fill: "#ffffff",
      weight: 700,
    }),
  );
  return out.join("");
};

// ---------------------------------------------------------------------------
// Picture
// ---------------------------------------------------------------------------

/** An isometric sheet: `iso(u, v)` maps 0..1 on the sheet to the drawing. */
function sheet(cx: number, cy: number, hw: number, hh: number) {
  const iso = (u: number, v: number): [number, number] => [
    cx + (u - v) * hw,
    cy + (u + v - 1) * hh,
  ];
  const poly = (pts: [number, number][]) =>
    pts.map(([x, y]) => `${n(x)} ${n(y)}`).join("L");
  return { iso, poly };
}

/** Feeds as map layers in a browser, with corridors drawn on top. */
const desk: Draw = (w) => {
  const out: string[] = [];
  out.push(
    rect(
      { x: 60, y: 90, w: 960, h: 1260 },
      { r: 56, stroke: UNBUILT.stroke, sw: 6, dash: UNBUILT.dash },
    ),
  );
  out.push(glyph(Monitor, 150, 176, 72, { color: C.text, sw: 1.7 }));
  out.push(text(w.battleLog, 215, 176, { anchor: "start", size: 52 }));
  const cx = 650;
  const hw = 300;
  const hh = 124;
  const layers = [
    { cy: 1170, color: C.muted, name: w.map },
    { cy: 930, color: C.eyebrow, name: w.feedPlatoon },
    { cy: 690, color: C.info, name: w.feedUav },
    { cy: 450, color: C.success, name: w.corridor },
  ];
  layers.forEach((l, i) => {
    const s = sheet(cx, l.cy, hw, hh);
    const outline = s.poly([
      s.iso(0, 0),
      s.iso(1, 0),
      s.iso(1, 1),
      s.iso(0, 1),
    ]);
    out.push(
      path(`M${outline}Z`, {
        fill: mix(C.bg, l.color, i === 0 ? 0.1 : 0.2),
        stroke: l.color,
        sw: 5,
      }),
    );
    if (i === 0) {
      const topo = mix(C.topoMajor, C.bg, 0.4);
      out.push(
        path(
          `M${s.poly([s.iso(0.25, 0.3), s.iso(0.4, 0.2), s.iso(0.55, 0.32), s.iso(0.48, 0.5), s.iso(0.3, 0.52)])}Z`,
          { stroke: topo, sw: 4 },
        ),
        path(
          `M${s.poly([s.iso(0.55, 0.6), s.iso(0.72, 0.55), s.iso(0.85, 0.7), s.iso(0.7, 0.85), s.iso(0.55, 0.78)])}Z`,
          { stroke: topo, sw: 4 },
        ),
      );
    }
    if (i === 1) {
      for (const [u, v] of [
        [0.3, 0.3],
        [0.62, 0.42],
        [0.45, 0.72],
      ] as const) {
        const [x, y] = s.iso(u, v);
        out.push(
          path(
            `M${n(x)} ${n(y - 26)}L${n(x + 42)} ${n(y)}L${n(x)} ${n(y + 26)}L${n(x - 42)} ${n(y)}Z`,
            { fill: l.color, stroke: C.bg, sw: 4 },
          ),
        );
      }
    }
    if (i === 2) {
      out.push(
        path(
          `M${s.poly([s.iso(0.15, 0.7), s.iso(0.4, 0.55), s.iso(0.55, 0.35), s.iso(0.85, 0.3)])}`,
          { stroke: l.color, sw: 9 },
        ),
      );
      const [x, y] = s.iso(0.85, 0.3);
      out.push(circle(x, y, 22, { fill: l.color, stroke: C.bg, sw: 4 }));
    }
    if (i === 3) {
      out.push(
        path(
          `M${s.poly([s.iso(0.2, 0.25), s.iso(0.8, 0.2), s.iso(0.85, 0.5), s.iso(0.25, 0.6)])}Z`,
          {
            fill: mix(C.bg, l.color, 0.3),
            stroke: l.color,
            sw: 7,
            dash: "20 12",
          },
        ),
      );
    }
    const [lx, ly] = s.iso(0, 0.5);
    out.push(
      line(lx - 12, ly, 330, ly, { stroke: l.color, sw: 4, dash: "4 12" }),
    );
    out.push(
      label(l.name, 306, ly, 230, {
        anchor: "end",
        fill: l.color === C.info ? LIGHT_BLUE : l.color,
      }),
    );
  });
  return out.join("");
};

/** A speech bubble with a question mark, its tail down or none. */
function bubble(b: Box, tail: "down" | "none"): string {
  const t =
    tail === "down"
      ? `M${n(b.x + b.w / 2 - 26)} ${n(b.y + b.h - 2)}L${n(b.x + b.w / 2)} ${n(b.y + b.h + 34)}L${n(b.x + b.w / 2 + 26)} ${n(b.y + b.h - 2)}Z`
      : "";
  return [
    rect(b, { r: b.h * 0.32, fill: C.surface2, stroke: C.border, sw: 4 }),
    t ? path(t, { fill: C.surface2 }) : "",
    text("?", b.x + b.w / 2, b.y + b.h / 2 - 2, {
      size: Math.min(110, b.h * 0.72),
      fill: C.eyebrow,
      weight: 700,
    }),
  ].join("");
}

/** Know reads the marks near you and answers a question: the marks, Know, the answer or the question. */
function know(w: Words, answer: boolean): string {
  const out: string[] = [];
  // The marks near you.
  out.push(mapPatch({ x: 90, y: 100, w: 900, h: 340 }, { seed: 2 }));
  out.push(mark(Car, 430, 250, 100));
  out.push(mark(Truck, 770, 205, 100));
  out.push(circle(230, 330, 22, { fill: C.info, stroke: C.bg, sw: 5 }));
  out.push(circle(230, 330, 40, { stroke: C.info, sw: 4 }));
  // Know, not built yet.
  out.push(
    arrow(
      [
        [CX, 458],
        [CX, 586],
      ],
      { w: 8 },
    ),
  );
  out.push(
    brick({ x: 330, y: 612, w: 420, h: 150 }, { unbuilt: true, studs: 3 }),
  );
  out.push(glyph(Sparkles, 420, 687, 70, { color: C.warning, sw: 1.8 }));
  out.push(text(w.know, 590, 687, { size: 58 }));
  if (answer) {
    // The question comes in, the answer names the marks it used.
    out.push(bubble({ x: 60, y: 625, w: 180, h: 124 }, "none"));
    out.push(
      arrow(
        [
          [256, 687],
          [312, 687],
        ],
        { w: 8 },
      ),
    );
    out.push(
      arrow(
        [
          [CX, 782],
          [CX, 888],
        ],
        { w: 8 },
      ),
    );
    out.push(
      rect(
        { x: 120, y: 910, w: 840, h: 390 },
        { r: 48, fill: C.surface2, stroke: C.border, sw: 4 },
      ),
    );
    (
      [
        [Car, w.vehicle, 1015],
        [Truck, w.truck, 1190],
      ] as [LucideIcon, string, number][]
    ).forEach(([Icon, name, y]) => {
      out.push(mark(Icon, 240, y, 104));
      out.push(text(name, 330, y, { anchor: "start", size: 58 }));
    });
  } else {
    // The question: a soldier types it.
    out.push(
      arrow(
        [
          [CX, 912],
          [CX, 790],
        ],
        { w: 8 },
      ),
    );
    out.push(bubble({ x: 390, y: 940, w: 300, h: 160 }, "down"));
    out.push(soldier(CX, 1270, 104));
  }
  return out.join("");
}

const knowAnswer: Draw = (w) => know(w, true);
const knowAsk: Draw = (w) => know(w, false);

// ---------------------------------------------------------------------------
// Video
// ---------------------------------------------------------------------------

/** A phone, an action camera and a drone send live video to the server. */
const videoSend: Draw = (w) => {
  const out: string[] = [];
  const p = phone(190, 130, 150, 270);
  out.push(p.svg, viewfinder(p.screen, C.muted));
  out.push(under(w.phone, 190, 445, 300));
  out.push(actionCam(CX, 265, 230));
  out.push(under(w.camera, CX, 445, 300));
  out.push(drone(890, 265, 250, { color: C.gold }));
  out.push(under(w.drone, 890, 445, 300));
  for (const x of [190, CX, 890]) {
    out.push(line(x, 490, x, 545, { stroke: C.gold, sw: 8 }));
  }
  out.push(line(190, 545, 890, 545, { stroke: C.gold, sw: 8 }));
  out.push(
    arrow(
      [
        [CX, 545],
        [CX, 618],
      ],
      { color: C.gold, w: 8 },
    ),
  );
  out.push(rack(CX, 800, 320, 330));
  out.push(text(w.server, 740, 800, { anchor: "start" }));
  const xs = [250, CX, 830];
  out.push(fanOut([CX, 965], xs, 1035, 1100, C.gold));
  out.push(viewers(xs, 1200, 84));
  return out.join("");
};

/** The camera app is set up: it sends to the server, everyone on the server watches. */
const videoSendReady: Draw = (w) => {
  const out: string[] = [];
  out.push(
    chip(CX, 110, w.openTakIcu, {
      w: 440,
      h: 100,
      fill: TONE.c.base,
      color: C.bg,
      size: 52,
    }),
  );
  const p = phone(CX, 210, 330, 520);
  out.push(p.svg);
  out.push(viewfinder(p.screen, C.text));
  out.push(
    circle(CX, p.screen.y + p.screen.h - 88, 34, {
      fill: C.danger,
      stroke: C.text,
      sw: 6,
    }),
  );
  out.push(
    arrow(
      [
        [CX, 752],
        [CX, 840],
      ],
      { color: C.gold, w: 9 },
    ),
  );
  out.push(glyph(Radio, 660, 796, 72, { color: C.gold, sw: 1.9 }));
  out.push(rack(CX, 985, 300, 270));
  out.push(text(w.server, 720, 985, { anchor: "start" }));
  const xs = [250, CX, 830];
  out.push(fanOut([CX, 1120], xs, 1165, 1218, C.gold));
  out.push(viewers(xs, 1300, 66));
  return out.join("");
};

/** ATAK's UAS Tool shows the drone's camera and sends it on; Deploy App fills in the settings. */
const videoUas: Draw = (w) => {
  const out: string[] = [];
  out.push(drone(600, 215, 240, { color: C.gold }));
  out.push(
    arrow(
      [
        [600, 345],
        [600, 425],
      ],
      { color: C.gold, w: 8, dash: "20 14" },
    ),
  );
  const p = phone(600, 440, 320, 520);
  out.push(p.svg);
  out.push(viewfinder(p.screen, C.text));
  out.push(glyph(Video, 600, 700, 110, { color: C.gold, sw: 1.7 }));
  out.push(text(w.uasTool, 790, 700, { anchor: "start", size: 48 }));
  // Deploy App fills in the settings once.
  out.push(
    chip(210, 700, w.deployApp, {
      w: 320,
      h: 100,
      fill: C.accent,
      color: "#ffffff",
      size: 46,
    }),
  );
  out.push(
    arrow(
      [
        [382, 700],
        [428, 700],
      ],
      { color: C.eyebrow, w: 8 },
    ),
  );
  out.push(
    arrow(
      [
        [600, 978],
        [600, 1072],
      ],
      { color: C.gold, w: 9 },
    ),
  );
  out.push(rack(600, 1200, 280, 240));
  out.push(text(w.server, 780, 1200, { anchor: "start" }));
  return out.join("");
};

/** The drone's video in ATAK's player, beside the map where the drone moves. */
const videoAtak: Draw = (w) => {
  const out: string[] = [];
  out.push(mapPatch({ x: 100, y: 120, w: 880, h: 560 }, { seed: 4 }));
  out.push(
    path(`M210 560C330 470 400 540 520 430C640 330 720 390 800 250`, {
      stroke: C.gold,
      sw: 8,
      dash: "8 22",
    }),
  );
  out.push(circle(800, 250, 58, { fill: C.surface, stroke: C.gold, sw: 6 }));
  out.push(drone(800, 250, 88, { color: C.gold }));
  out.push(chip(250, 190, w.map, { h: 72, w: 190, size: 40 }));
  // The player under it.
  out.push(
    rect(
      { x: 100, y: 780, w: 880, h: 500 },
      { r: 36, fill: C.code, stroke: C.border, sw: 4 },
    ),
  );
  out.push(
    viewfinder({ x: 100, y: 850, w: 880, h: 420 }, mix(C.muted, C.bg, 0.3)),
  );
  out.push(circle(540, 1060, 100, { fill: C.surface2, stroke: C.gold, sw: 6 }));
  out.push(glyph(Play, 550, 1060, 88, { color: C.gold, sw: 2 }));
  out.push(chip(250, 850, w.video, { h: 72, w: 200, size: 40 }));
  out.push(
    chip(840, 850, w.live, {
      h: 72,
      w: 170,
      size: 40,
      fill: C.danger,
      color: "#ffffff",
    }),
  );
  // The drone on the map is the one in the video.
  out.push(
    path(`M800 312C800 520 690 600 650 775`, {
      stroke: C.gold,
      sw: 5,
      dash: "4 14",
    }),
  );
  return out.join("");
};

// ---------------------------------------------------------------------------
// The browser: BattleLog
// ---------------------------------------------------------------------------

/** Three rows of requests on a screen. */
function requestRows(b: Box): string {
  const parts: string[] = [];
  for (let i = 0; i < 3; i++) {
    const ry = b.y + b.h * 0.14 + i * (b.h * 0.27);
    parts.push(
      rect(
        { x: b.x + b.w * 0.1, y: ry, w: b.w * 0.8, h: b.h * 0.19 },
        { r: 14, fill: C.surface2 },
      ),
      circle(b.x + b.w * 0.2, ry + b.h * 0.095, b.h * 0.05, {
        fill: i === 0 ? C.eyebrow : C.muted,
      }),
      rect(
        {
          x: b.x + b.w * 0.32,
          y: ry + b.h * 0.075,
          w: b.w * 0.45,
          h: b.h * 0.04,
        },
        { r: 8, fill: C.border },
      ),
    );
  }
  return parts.join("");
}

/** The same requests and missions in ATAK and in BattleLog, with a view for each role. */
const browser: Draw = (w) => {
  const out: string[] = [];
  const p = phone(200, 200, 290, 520);
  out.push(p.svg, requestRows(p.screen));
  out.push(under(w.atak, 200, 780, 300));
  const lap = laptop(740, 400, 480, 320, {
    ring: C.warning,
    dash: UNBUILT.dash,
  });
  out.push(lap.svg, requestRows(lap.screen));
  out.push(under(w.battleLog, 740, 780, 420));
  out.push(glyph(Equal, 420, 400, 80, { color: C.eyebrow, sw: 2.4 }));
  // A view for each role.
  const xs = [210, CX, 870];
  const names = [w.hq, w.toc, w.droneTeam];
  for (const x of xs)
    out.push(line(x, 1030, x, 920, { stroke: C.eyebrow, sw: 7 }));
  out.push(line(xs[0], 920, xs[2], 920, { stroke: C.eyebrow, sw: 7 }));
  out.push(
    arrow(
      [
        [740, 920],
        [740, 836],
      ],
      { w: 8 },
    ),
  );
  xs.forEach((x, i) => {
    out.push(soldier(x, 1140, 84));
    out.push(under(names[i], x, 1285, 330));
  });
  return out.join("");
};

/** BattleLog draws the corridors and the missions on one map, for HQ and the TOC. */
const deskUav: Draw = (w) => {
  const out: string[] = [];
  const lap = laptop(CX, 470, 840, 560, {
    ring: C.warning,
    dash: UNBUILT.dash,
  });
  out.push(lap.svg);
  out.push(mapPatch(lap.screen, { r: 20, seed: 5 }));
  const s = lap.screen;
  const at = (dx: number, dy: number): [number, number] => [s.x + dx, s.y + dy];
  // A corridor and two missions' routes, named at the right of them.
  const corridor = [
    at(90, 330),
    at(250, 140),
    at(500, 170),
    at(530, 380),
    at(240, 440),
  ];
  out.push(
    path(`M${corridor.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`, {
      fill: mix(C.bg, C.info, 0.22),
      stroke: C.info,
      sw: 7,
      dash: "20 12",
    }),
  );
  out.push(arrow([at(150, 370), at(290, 280), at(440, 310)], { w: 9 }));
  out.push(
    arrow([at(200, 215), at(330, 205), at(450, 225)], {
      w: 9,
      color: mix(C.eyebrow, "#ffffff", 0.2),
    }),
  );
  out.push(
    chip(...at(655, 255), w.mission, {
      w: 240,
      h: 70,
      size: 40,
      fill: C.bg,
      stroke: C.eyebrow,
      color: C.eyebrow,
    }),
    chip(...at(655, 385), w.corridor, {
      w: 240,
      h: 70,
      size: 40,
      fill: C.bg,
      stroke: C.info,
      color: LIGHT_BLUE,
    }),
  );
  out.push(chip(s.x + 150, s.y + 62, w.battleLog, { w: 280, h: 64, size: 38 }));
  // Two people work from it.
  const xs = [330, 750];
  const names = [w.hq, w.toc];
  xs.forEach((x, i) => {
    out.push(
      arrow(
        [
          [x, 1015],
          [x, 905],
        ],
        { w: 7 },
      ),
    );
    out.push(soldier(x, 1125, 92));
    out.push(under(names[i], x, 1285, 330));
  });
  return out.join("");
};

// ---------------------------------------------------------------------------
// The registry
// ---------------------------------------------------------------------------

/**
 * Every drawing, by the key the generator asks for. A slide that needs the
 * picture of another key is an alias: the same drawing, its own file.
 */
const DRAWINGS: Record<string, Draw> = {
  "c2-comms-ways": ways,
  "c2-manage-server": server,
  "c2-manage-users": users,
  "c2-manage-next": nextServers,
  "c2-manage-next-1": nextServersApart,
  "c2-manage-next-2": nextServers,
  "c2-more-platform": platform,
  "c2-more-bring": bring,
  "c2-more-build": build,
  "c2-picture-desk": desk,
  "c2-picture-know": knowAnswer,
  "c2-picture-know-1": knowAsk,
  "c2-picture-know-2": knowAnswer,
  "c2-video-send": videoSend,
  "c2-video-send-5": videoSendReady,
  "c2-video-uas": videoUas,
  "c2-video-uas-5": videoUas,
  "c2-video-atak": videoAtak,
  "uav-browser-browser": browser,
  "uav-browser-desk": deskUav,
};

/** The keys that have a drawing. */
export const DIAGRAM_KEYS: readonly string[] = Object.keys(DRAWINGS);

/** The stand-in for a key with no drawing. */
function standIn(key: string, locale: Locale): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
    `<!-- no drawing for ${key} ${locale} -->`,
    `<rect width="${W}" height="${H}" fill="${C.bg}"/>`,
    `<rect x="240" y="480" width="600" height="480" rx="48" fill="none" stroke="${C.muted}" stroke-width="8" stroke-dasharray="32 24"/>`,
    `</svg>`,
    ``,
  ].join("\n");
}

export function diagram(key: string, locale: Locale): string {
  const draw = DRAWINGS[key];
  return draw ? canvas(draw(wordsOf(locale))) : standIn(key, locale);
}
