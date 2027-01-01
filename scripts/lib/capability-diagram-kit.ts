/**
 * The parts the capability drawings are made of: the wine theme's colours as
 * plain values (an SVG file cannot read the page's CSS variables), text with
 * a width estimate, and the few shapes the drawings share: people, devices,
 * bricks, arrows. The drawings themselves are in `capability-diagrams.ts`.
 *
 * Everything is drawn on a 1080 x 1440 canvas (3:4, portrait, like the phone
 * pictures it sits beside). The drawings are small when shown, so the smallest
 * text is 36 units (about 10 px on a phone) and most is 44 or more.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { LucideIcon } from "lucide-react";

export const W = 1080;
export const H = 1440;

/** The wine theme's tokens (`src/theme.css`), as values. */
export const C = {
  bg: "#161416",
  surface: "#1f1d1f",
  surface2: "#282528",
  border: "#353135",
  text: "#f3eff2",
  muted: "#a49ca2",
  accent: "#823553",
  eyebrow: "#de6ca6",
  gold: "#e8a530",
  code: "#0f0e0f",
  info: "#5b8def",
  success: "#4caf7a",
  warning: "#e8a530",
  danger: "#e0565b",
  heroFrom: "#2a0f20",
  topoMajor: "#b04876",
} as const;

const hex = (n: number) =>
  Math.round(Math.min(255, Math.max(0, n)))
    .toString(16)
    .padStart(2, "0");

/** `a` with `t` (0 to 1) of `b` mixed in. */
export function mix(a: string, b: string, t: number): string {
  const p = (s: string, i: number) =>
    parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => hex(p(a, i) * (1 - t) + p(b, i) * t)).join("")}`;
}

/** The bricks' tones (`--pb-a` to `--pb-d`): base, lit edge, shaded edge. */
export interface Tone {
  base: string;
  hi: string;
  lo: string;
}
const tone = (base: string): Tone => ({
  base,
  hi: mix(base, "#ffffff", 0.32),
  lo: mix(base, "#000000", 0.32),
});
/** Matrix pink, Voice and MediaMTX gold, TAK blue, CryptPad green. */
export const TONE = {
  a: tone(C.eyebrow),
  b: tone(C.gold),
  c: tone(C.info),
  d: tone(C.success),
} as const;
export type ToneKey = keyof typeof TONE;

/** A number as short text. */
export const n = (x: number): string => String(Math.round(x * 10) / 10);

const FONT =
  "'Inter Variable', Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** About how wide `s` is at `size`, in the same units. Generous on purpose. */
export function textWidth(s: string, size: number, weight = 650): number {
  let em = 0;
  for (const ch of s) {
    if ("ilj.,:;!|'’ ".includes(ch)) em += 0.3;
    else if ("ftr()[]-–/°".includes(ch)) em += 0.42;
    else if ("mwMW@".includes(ch)) em += 0.92;
    else if (/[A-ZÅÄÖ]/.test(ch)) em += 0.7;
    else if (/[0-9]/.test(ch)) em += 0.62;
    else if (ch === "…") em += 1;
    else em += 0.57;
  }
  return em * size * (weight >= 600 ? 1.04 : 1);
}

/** The largest size up to `size` at which `s` fits `max`, never under `min`. */
export function fit(s: string, max: number, size = 50, min = 36): number {
  let at = size;
  while (textWidth(s, at) > max && at > min) at -= 2;
  if (textWidth(s, at) > max) {
    throw new Error(`"${s}" does not fit ${max} units at ${min}.`);
  }
  return at;
}

export interface TextOpts {
  size?: number;
  weight?: number;
  fill?: string;
  anchor?: "start" | "middle" | "end";
}

/** A line of text, `y` is its visual middle. */
export function text(
  s: string,
  x: number,
  y: number,
  o: TextOpts = {},
): string {
  const { size = 50, weight = 650, fill = C.text, anchor = "middle" } = o;
  return `<text x="${n(x)}" y="${n(y + size * 0.35)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`;
}

/** A label that shrinks to fit `max` (never under 36). */
export function label(
  s: string,
  x: number,
  y: number,
  max: number,
  o: TextOpts = {},
): string {
  return text(s, x, y, { ...o, size: fit(s, max, o.size ?? 50) });
}

// ---------------------------------------------------------------------------
// Icons: lucide's own drawings, the set the site's other pictures use
// ---------------------------------------------------------------------------

const inners = new Map<LucideIcon, string>();

function iconInner(Icon: LucideIcon): string {
  let inner = inners.get(Icon);
  if (inner === undefined) {
    const svg = renderToStaticMarkup(createElement(Icon));
    const m = /^<svg[^>]*>([\s\S]*)<\/svg>$/.exec(svg);
    if (!m) throw new Error("An icon did not render as an svg.");
    inner = m[1];
    inners.set(Icon, inner);
  }
  return inner;
}

/** An icon centred at `cx`, `cy`, `size` wide. */
export function glyph(
  Icon: LucideIcon,
  cx: number,
  cy: number,
  size: number,
  o: { color?: string; sw?: number } = {},
): string {
  const { color = C.eyebrow, sw = 1.8 } = o;
  // A few icons fill a dot with `currentColor`: in a file that is no colour at all.
  const inner = iconInner(Icon).replace(/currentColor/g, color);
  return `<g transform="translate(${n(cx - size / 2)} ${n(cy - size / 2)}) scale(${n(size / 24)})" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
}

// ---------------------------------------------------------------------------
// Canvas
// ---------------------------------------------------------------------------

/** Ids for clip paths and gradients: the same drawing always gets the same ones. */
let uid = 0;
export const newId = (p: string): string => `${p}${++uid}`;

/** A drawing: the dark ground, with the hero's glow behind the top. */
export function canvas(body: string): string {
  uid = 0;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}">`,
    `<defs><radialGradient id="glow" cx="50%" cy="0%" r="85%"><stop offset="0" stop-color="${C.heroFrom}"/><stop offset="1" stop-color="${C.bg}"/></radialGradient></defs>`,
    `<rect width="${W}" height="${H}" fill="${C.bg}"/>`,
    `<rect width="${W}" height="${H}" fill="url(#glow)"/>`,
    body,
    `</svg>`,
    ``,
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function rect(
  b: Box,
  o: {
    r?: number;
    fill?: string;
    stroke?: string;
    sw?: number;
    dash?: string;
    opacity?: number;
  } = {},
): string {
  const { r = 0, fill = "none", stroke, sw = 4, dash, opacity } = o;
  return `<rect x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${n(b.h)}" rx="${n(r)}" fill="${fill}"${
    stroke
      ? ` stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ""}`
      : ""
  }${opacity !== undefined ? ` opacity="${opacity}"` : ""}/>`;
}

export function circle(
  cx: number,
  cy: number,
  r: number,
  o: { fill?: string; stroke?: string; sw?: number; dash?: string } = {},
): string {
  const { fill = "none", stroke, sw = 4, dash } = o;
  return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${fill}"${
    stroke
      ? ` stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ""}`
      : ""
  }/>`;
}

export function path(
  d: string,
  o: {
    fill?: string;
    stroke?: string;
    sw?: number;
    dash?: string;
    opacity?: number;
    cap?: boolean;
  } = {},
): string {
  const { fill = "none", stroke, sw = 4, dash, opacity, cap = true } = o;
  return `<path d="${d}" fill="${fill}"${
    stroke
      ? ` stroke="${stroke}" stroke-width="${sw}"${cap ? ` stroke-linecap="round" stroke-linejoin="round"` : ""}${dash ? ` stroke-dasharray="${dash}"` : ""}`
      : ""
  }${opacity !== undefined ? ` opacity="${opacity}"` : ""}/>`;
}

export const line = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  o: { stroke?: string; sw?: number; dash?: string } = {},
): string =>
  path(`M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`, {
    stroke: o.stroke ?? C.muted,
    sw: o.sw ?? 5,
    dash: o.dash,
  });

/** The dashed look of a part that is not built yet: the banner's "Yours" brick. */
export const UNBUILT = { stroke: C.warning, dash: "22 14" } as const;

/** A flow arrow along `pts` (a polyline), its head at the last point. */
export function arrow(
  pts: [number, number][],
  o: { color?: string; w?: number; dash?: string; both?: boolean } = {},
): string {
  const { color = C.eyebrow, w = 8, dash, both = false } = o;
  const headLen = w * 3.2;
  const headHalf = w * 1.7;
  const out: string[] = [];
  const p = pts.map(([x, y]) => [x, y] as [number, number]);
  const head = (tip: [number, number], from: [number, number]) => {
    const a = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
    const bx = tip[0] - Math.cos(a) * headLen;
    const by = tip[1] - Math.sin(a) * headLen;
    const px = -Math.sin(a) * headHalf;
    const py = Math.cos(a) * headHalf;
    out.push(
      `<path d="M${n(tip[0])} ${n(tip[1])}L${n(bx + px)} ${n(by + py)}L${n(bx - px)} ${n(by - py)}Z" fill="${color}" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>`,
    );
    return [bx, by] as [number, number];
  };
  const last = p.length - 1;
  const tipBase = head(p[last], p[last - 1]);
  const startBase = both ? head(p[0], p[1]) : p[0];
  const body = [startBase, ...p.slice(1, last), tipBase];
  out.unshift(
    path(`M${body.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}`, {
      stroke: color,
      sw: w,
      dash,
    }),
  );
  return out.join("");
}

// ---------------------------------------------------------------------------
// People and devices
// ---------------------------------------------------------------------------

/** A soldier, head and shoulders under a helmet, in a round tile. */
export function soldier(
  cx: number,
  cy: number,
  r: number,
  o: { color?: string; ring?: string } = {},
): string {
  const { color = C.eyebrow, ring = C.border } = o;
  const dark = mix(color, "#000000", 0.4);
  const head = { x: cx, y: cy - r * 0.2, r: r * 0.27 };
  return [
    circle(cx, cy, r, { fill: C.surface, stroke: ring, sw: 4 }),
    path(
      `M${n(cx - r * 0.56)} ${n(cy + r * 0.62)}C${n(cx - r * 0.56)} ${n(cy + r * 0.2)} ${n(cx - r * 0.3)} ${n(cy + r * 0.1)} ${n(cx)} ${n(cy + r * 0.1)}C${n(cx + r * 0.3)} ${n(cy + r * 0.1)} ${n(cx + r * 0.56)} ${n(cy + r * 0.2)} ${n(cx + r * 0.56)} ${n(cy + r * 0.62)}Z`,
      { fill: color },
    ),
    circle(head.x, head.y, head.r, { fill: color }),
    // The helmet: a cap over the top of the head and a narrow brim.
    path(
      `M${n(head.x - head.r * 1.18)} ${n(head.y - head.r * 0.15)}A${n(head.r * 1.18)} ${n(head.r * 1.2)} 0 0 1 ${n(head.x + head.r * 1.18)} ${n(head.y - head.r * 0.15)}Z`,
      { fill: dark },
    ),
    rect(
      {
        x: head.x - head.r * 1.42,
        y: head.y - head.r * 0.25,
        w: head.r * 2.84,
        h: head.r * 0.3,
      },
      { r: head.r * 0.15, fill: dark },
    ),
  ].join("");
}

/** A phone, standing, with its screen dark. Returns the svg and the screen's box. */
export function phone(
  cx: number,
  top: number,
  w: number,
  h: number,
  o: { ring?: string } = {},
): { svg: string; screen: Box } {
  const x = cx - w / 2;
  const pad = w * 0.045;
  const screen = {
    x: x + pad,
    y: top + pad * 1.6,
    w: w - pad * 2,
    h: h - pad * 3.2,
  };
  const svg = [
    rect(
      { x, y: top, w, h },
      { r: w * 0.12, fill: C.surface2, stroke: o.ring ?? C.border, sw: 5 },
    ),
    rect(screen, { r: w * 0.085, fill: C.code }),
    rect(
      { x: cx - w * 0.1, y: top + pad * 0.45, w: w * 0.2, h: pad * 0.6 },
      { r: pad * 0.3, fill: C.border },
    ),
  ].join("");
  return { svg, screen };
}

/** A server rack: three units with their lights. */
export function rack(
  cx: number,
  cy: number,
  w: number,
  h: number,
  o: { ring?: string } = {},
): string {
  const x = cx - w / 2;
  const y = cy - h / 2;
  const gap = h * 0.05;
  const unitH = (h - gap * 4) / 3;
  const parts = [
    rect(
      { x, y, w, h },
      { r: w * 0.09, fill: C.surface2, stroke: o.ring ?? C.border, sw: 5 },
    ),
  ];
  for (let i = 0; i < 3; i++) {
    const uy = y + gap + i * (unitH + gap);
    parts.push(
      rect(
        { x: x + gap * 1.2, y: uy, w: w - gap * 2.4, h: unitH },
        { r: unitH * 0.18, fill: C.code },
      ),
      circle(x + gap * 1.2 + unitH * 0.42, uy + unitH / 2, unitH * 0.13, {
        fill: C.success,
      }),
      circle(x + gap * 1.2 + unitH * 0.8, uy + unitH / 2, unitH * 0.13, {
        fill: C.muted,
      }),
      rect(
        { x: x + w * 0.5, y: uy + unitH * 0.42, w: w * 0.32, h: unitH * 0.16 },
        { r: unitH * 0.08, fill: C.border },
      ),
    );
  }
  return parts.join("");
}

/** A laptop: the screen and the base. Returns the svg and the screen's box. */
export function laptop(
  cx: number,
  cy: number,
  w: number,
  h: number,
  o: { ring?: string; dash?: string } = {},
): { svg: string; screen: Box } {
  const x = cx - w / 2;
  const top = cy - h / 2;
  const bezel = w * 0.03;
  const screen = {
    x: x + bezel,
    y: top + bezel,
    w: w - bezel * 2,
    h: h - bezel * 2,
  };
  const svg = [
    rect(
      { x, y: top, w, h },
      {
        r: w * 0.04,
        fill: C.surface2,
        stroke: o.ring ?? C.border,
        sw: 5,
        dash: o.dash,
      },
    ),
    rect(screen, { r: w * 0.02, fill: C.code }),
    rect(
      { x: x - w * 0.07, y: top + h + 8, w: w * 1.14, h: h * 0.075 },
      { r: h * 0.04, fill: C.surface2, stroke: C.border, sw: 4 },
    ),
  ].join("");
  return { svg, screen };
}

/** A quadcopter from above: four rotors round a body with its camera. */
export function drone(
  cx: number,
  cy: number,
  s: number,
  o: { color?: string } = {},
): string {
  const { color = C.eyebrow } = o;
  const a = s * 0.34;
  const rr = s * 0.2;
  const parts: string[] = [];
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    parts.push(
      line(cx, cy, cx + dx * a, cy + dy * a, { stroke: C.muted, sw: s * 0.05 }),
      circle(cx + dx * a, cy + dy * a, rr, {
        fill: mix(C.muted, C.bg, 0.72),
        stroke: C.muted,
        sw: s * 0.028,
      }),
      circle(cx + dx * a, cy + dy * a, s * 0.035, { fill: C.muted }),
    );
  }
  parts.push(
    rect(
      { x: cx - s * 0.17, y: cy - s * 0.15, w: s * 0.34, h: s * 0.3 },
      { r: s * 0.09, fill: color },
    ),
    circle(cx, cy + s * 0.02, s * 0.085, {
      fill: C.bg,
      stroke: mix(color, "#ffffff", 0.5),
      sw: s * 0.025,
    }),
  );
  return parts.join("");
}

/** A round tile with an icon in it: the site's own node. */
export function node(
  Icon: LucideIcon,
  cx: number,
  cy: number,
  r: number,
  o: {
    color?: string;
    fill?: string;
    ring?: string;
    sw?: number;
    dash?: string;
  } = {},
): string {
  const {
    color = C.eyebrow,
    fill = C.surface,
    ring = C.border,
    sw = 4,
    dash,
  } = o;
  return [
    circle(cx, cy, r, { fill, stroke: ring, sw, dash }),
    glyph(Icon, cx, cy, r * 1.05, { color }),
  ].join("");
}

/** A small round badge with a tick, for "approved". */
export function badge(
  Icon: LucideIcon,
  cx: number,
  cy: number,
  r: number,
  fill: string,
): string {
  return [
    circle(cx, cy, r, { fill, stroke: C.bg, sw: 5 }),
    glyph(Icon, cx, cy, r * 1.15, { color: C.bg, sw: 2.6 }),
  ].join("");
}

// ---------------------------------------------------------------------------
// Bricks: the platform banner's toy bricks
// ---------------------------------------------------------------------------

export interface BrickOpts {
  tone?: ToneKey;
  /** Studs on top. */
  studs?: number;
  /** The empty brick of a part that is not built: no fill, dashed. */
  unbuilt?: boolean;
  /** The text, in the drawing's language. */
  name?: string;
  size?: number;
}

/** A brick with its studs; `b.y` is the top of its body. Returns the svg. */
export function brick(b: Box, o: BrickOpts = {}): string {
  const { tone: t = "a", studs = 3, unbuilt = false, name, size = 46 } = o;
  const tn = TONE[t];
  const studW = Math.min(b.w / studs, 110) * 0.56;
  const studH = Math.min(b.h * 0.16, 20);
  const parts: string[] = [];
  for (let i = 0; i < studs; i++) {
    const sx = b.x + ((i + 0.5) * b.w) / studs - studW / 2;
    parts.push(
      rect(
        { x: sx, y: b.y - studH, w: studW, h: studH + 4 },
        unbuilt
          ? { r: 5, stroke: UNBUILT.stroke, sw: 3, dash: "10 7" }
          : { r: 5, fill: tn.hi },
      ),
    );
  }
  if (unbuilt) {
    parts.push(
      rect(b, {
        r: b.h * 0.12,
        fill: mix(C.bg, C.warning, 0.07),
        stroke: UNBUILT.stroke,
        sw: 5,
        dash: UNBUILT.dash,
      }),
    );
  } else {
    parts.push(
      rect(b, { r: b.h * 0.12, fill: tn.base }),
      rect(
        { x: b.x + 10, y: b.y + 5, w: b.w - 20, h: 6 },
        { r: 3, fill: tn.hi, opacity: 0.7 },
      ),
      rect(
        { x: b.x + 3, y: b.y + b.h - 13, w: b.w - 6, h: 10 },
        { r: 5, fill: tn.lo },
      ),
    );
  }
  if (name) {
    parts.push(
      label(name, b.x + b.w / 2, b.y + b.h / 2 - 2, b.w - 36, {
        size,
        fill: unbuilt ? C.text : C.bg,
        weight: 700,
      }),
    );
  }
  return parts.join("");
}

/** The baseplate: the accent colour with a row of studs. `b.y` is its top. */
export function plate(b: Box, studs: number): string {
  const studW = (b.w / studs) * 0.56;
  const hi = mix(C.accent, "#ffffff", 0.28);
  const parts: string[] = [];
  for (let i = 0; i < studs; i++) {
    parts.push(
      rect(
        {
          x: b.x + ((i + 0.5) * b.w) / studs - studW / 2,
          y: b.y - 18,
          w: studW,
          h: 22,
        },
        { r: 5, fill: hi },
      ),
    );
  }
  parts.push(
    rect(b, { r: 14, fill: C.accent }),
    rect(
      { x: b.x + 12, y: b.y + 5, w: b.w - 24, h: 5 },
      { r: 2.5, fill: hi, opacity: 0.55 },
    ),
  );
  return parts.join("");
}

// ---------------------------------------------------------------------------
// A patch of map: contours and a track, clipped to its box
// ---------------------------------------------------------------------------

/** Closed, slightly uneven loops round a point: the site's topo lines. */
function loop(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  k: number,
): string {
  const pts: [number, number][] = [];
  const steps = 14;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wob = 1 + 0.09 * Math.sin(a * 3 + k) + 0.05 * Math.sin(a * 5 + k * 2);
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob]);
  }
  // A smooth closed curve through the points (Catmull-Rom to Bezier).
  const at = (i: number) => pts[(i + steps) % steps];
  let d = `M${n(at(0)[0])} ${n(at(0)[1])}`;
  for (let i = 0; i < steps; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    d += `C${n(p1[0] + (p2[0] - p0[0]) / 6)} ${n(p1[1] + (p2[1] - p0[1]) / 6)} ${n(p2[0] - (p3[0] - p1[0]) / 6)} ${n(p2[1] - (p3[1] - p1[1]) / 6)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return `${d}Z`;
}

/** A map: dark ground, contour lines, and a track through it. Returns svg. */
export function mapPatch(
  b: Box,
  o: { r?: number; track?: boolean; seed?: number } = {},
): string {
  const { r = 36, track = true, seed = 1 } = o;
  const id = newId("mp");
  const cx = b.x + b.w * (0.3 + 0.1 * Math.sin(seed));
  const cy = b.y + b.h * (0.55 + 0.1 * Math.cos(seed));
  const loops = [0.16, 0.3, 0.46, 0.64, 0.84].map((f, i) =>
    path(loop(cx, cy, b.w * f, b.h * f * 1.05, seed + i), {
      stroke:
        i % 2 === 0
          ? mix(C.topoMajor, C.bg, 0.6)
          : mix(C.topoMajor, C.bg, 0.78),
      sw: i % 2 === 0 ? 3 : 2.4,
    }),
  );
  const road = track
    ? path(
        `M${n(b.x - 10)} ${n(b.y + b.h * 0.74)}C${n(b.x + b.w * 0.3)} ${n(b.y + b.h * 0.5)} ${n(b.x + b.w * 0.55)} ${n(b.y + b.h * 0.92)} ${n(b.x + b.w + 10)} ${n(b.y + b.h * 0.42)}`,
        { stroke: mix(C.muted, C.bg, 0.62), sw: 10 },
      )
    : "";
  return [
    `<clipPath id="${id}"><rect x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${n(b.h)}" rx="${n(r)}"/></clipPath>`,
    rect(b, { r, fill: C.code }),
    `<g clip-path="url(#${id})">${loops.join("")}${road}</g>`,
    rect(b, { r, stroke: C.border, sw: 4 }),
  ].join("");
}

/** A mark on the map: a rounded square in a tone with an icon cut into it. */
export function mark(
  Icon: LucideIcon,
  cx: number,
  cy: number,
  s: number,
  color: string = C.gold,
): string {
  return [
    rect(
      { x: cx - s / 2, y: cy - s / 2, w: s, h: s },
      { r: s * 0.24, fill: color, stroke: C.bg, sw: 5 },
    ),
    glyph(Icon, cx, cy, s * 0.62, { color: C.bg, sw: 2.2 }),
  ].join("");
}

/** A pill with a word in it. */
export function chip(
  cx: number,
  cy: number,
  s: string,
  o: {
    w?: number;
    h?: number;
    fill?: string;
    color?: string;
    stroke?: string;
    dash?: string;
    size?: number;
  } = {},
): string {
  const {
    h = 84,
    fill = C.surface2,
    color = C.text,
    stroke,
    dash,
    size = 44,
  } = o;
  const w = o.w ?? textWidth(s, size) + 64;
  return [
    rect(
      { x: cx - w / 2, y: cy - h / 2, w, h },
      { r: h / 2, fill, stroke, sw: 4, dash },
    ),
    label(s, cx, cy, w - 40, { size, fill: color }),
  ].join("");
}
