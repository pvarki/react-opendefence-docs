import { css } from "./css";
import type { Crop, Pt, ShotCrop, Unit } from "./platformShots";
import { TOPO_MAJOR, TOPO_MINOR } from "./topoPaths";

/** The drawing's own coordinates for each crop. */
const SPACE: Record<Crop, readonly [number, number]> = {
  wide: [1280, 720],
  full: [720, 1280],
};

interface Style {
  /** Line width of symbols and links. */
  line: number;
  text: number;
  /** Width of the break in the contours along a symbol and its server. */
  halo: number;
  /** The site's contour art (1200 x 800), moved and scaled under the units. */
  ground: string;
  road: string;
  water: string;
}

const STYLE: Record<Crop, Style> = {
  wide: {
    line: 2.4,
    text: 16,
    halo: 16,
    ground: "translate(-20 -60) scale(1.1)",
    road: "M-20 424C90 404 190 392 300 408S560 512 720 508S906 524 934 612S950 700 952 740",
    water:
      "M1300 452C1236 462 1196 486 1188 530C1181 570 1196 590 1160 612C1118 636 1060 616 1018 650C986 676 990 712 972 740H1300Z",
  },
  full: {
    line: 3.4,
    text: 24,
    halo: 24,
    ground: "translate(-620 -40) scale(1.7)",
    road: "M-20 490C90 476 200 492 320 522S520 548 600 514S700 430 740 414",
    water:
      "M-20 730C30 728 76 752 96 786C118 822 188 806 232 842C280 880 256 930 300 972C340 1012 330 1070 300 1300H-20Z",
  },
};

/** Size of the server mark, and the gap of its joining line, per frame width. */
const MARK = 0.48;
const GAP = 0.17;

const fade = (d: number) => css({ "--d": `${d}s`, "--t": "0.5s" });

function serverOf({ server }: Unit, [x, y]: Pt, w: number): Pt {
  const h = (w * 2) / 3;
  const far = w * GAP + (w * MARK) / 2;
  if (server === "below") return [x, y + h / 2 + far];
  return [x + (server === "left" ? -1 : 1) * (w / 2 + far), y];
}

/**
 * `a` moved towards `b` to the edge of the server mark around it. Sideways, it
 * lands on the middle of one of the two boxes, not in the gap between them.
 */
function edge(a: Pt, b: Pt, w: number): Pt {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const half = (w * MARK) / 2;
  if (Math.abs(dx) > Math.abs(dy)) {
    const box = (Math.sign(dy) || 1) * 0.3 * w * MARK;
    return [a[0] + Math.sign(dx) * half, a[1] + box];
  }
  const t = half / Math.max(Math.abs(dx), Math.abs(dy));
  return [a[0] + dx * t, a[1] + dy * t];
}

interface Mark {
  unit: Unit;
  /** The middle of the unit's frame, and the frame's width. */
  at: Pt;
  w: number;
  look: Style;
  /** Drawn first in the ground colour, this wide, to break the contours. */
  halo?: number;
}

/**
 * A unit as maps draw it: a frame with its branch mark, one size mark above
 * (the same for all) and its letter beside it.
 */
function Symbol({ unit, at: [x, y], w, look, halo }: Mark) {
  const { line, text } = look;
  const h = (w * 2) / 3;
  const left = x - w / 2;
  const top = y - h / 2;
  const right = unit.server === "left";
  return (
    <>
      <path
        d={`M${left} ${top}h${w}v${h}h${-w}zM${left} ${top}l${w} ${h}M${left + w} ${top}l${-w} ${h}M${x} ${top - w * 0.07}v${-w * 0.17}`}
        fill={halo ? "var(--od-bg)" : "none"}
        strokeWidth={halo ?? line}
        strokeLinejoin={halo ? "round" : undefined}
      />
      <text
        x={right ? left + w + text * 0.5 : left - text * 0.5}
        y={y}
        textAnchor={right ? "start" : "end"}
        dominantBaseline="central"
        stroke={halo ? "var(--od-bg)" : "none"}
        strokeWidth={halo && halo * 0.75}
        strokeLinejoin="round"
        fontWeight={600}
        style={{ fontFamily: "var(--font-mono)", fontSize: text }}
      >
        {unit.name}
      </text>
    </>
  );
}

/** The server mark (lucide's `server`) and the line that joins it to its unit. */
function Server({ unit, at, w, look, halo }: Mark) {
  const { line } = look;
  const h = (w * 2) / 3;
  const size = w * MARK;
  const [x, y] = at;
  const [sx, sy] = serverOf(unit, at, w);
  const dir = unit.server === "left" ? -1 : 1;
  const join =
    unit.server === "below"
      ? `M${x} ${y + h / 2}V${sy - size / 2}`
      : `M${x + (dir * w) / 2} ${y}H${sx - (dir * size) / 2}`;
  // The art spans 2 to 22 of lucide's 24 units.
  const k = size / 20;
  return (
    <>
      <path d={join} fill="none" strokeWidth={halo ?? line} />
      <g
        transform={`translate(${sx - 12 * k} ${sy - 12 * k}) scale(${k})`}
        fill={halo ? "var(--od-bg)" : "none"}
        strokeWidth={(halo ?? line) / k}
        strokeLinejoin={halo ? "round" : undefined}
        strokeLinecap="round"
      >
        <rect x="2" y="2" width="20" height="8" rx="2" />
        <rect x="2" y="14" width="20" height="8" rx="2" />
        <path d="M6 6h.01M6 18h.01" strokeWidth="3.2" />
      </g>
    </>
  );
}

/**
 * The units seen from above on a map: contours, a road and a lake, the units
 * side by side, each with its own server, and dashed lines between some of the
 * servers for the links that are not built yet. A line runs to each tag from
 * what it names; the tags themselves are the overlay's. Drawn in the crop's
 * own space, which `xMidYMin slice` lays where `seen` puts the tags.
 */
export function UnitsMap({
  crop,
  data,
  serversAt,
  linksAt,
  tagsAt,
}: {
  crop: Crop;
  data: ShotCrop;
  /** Seconds into the shot: when each unit's server comes, each link and each tag's line. */
  serversAt: (unit: number) => number;
  linksAt: (link: number) => number;
  tagsAt: readonly number[];
}) {
  const look = STYLE[crop];
  const [W, H] = SPACE[crop];
  const { line } = look;
  const scaled = ([x, y]: Pt): Pt => [x * W, y * H];
  const w = (data.frame ?? 0) * W;
  const units = (data.units ?? []).map((unit) => ({
    unit,
    at: scaled(unit.at),
  }));
  const servers = units.map(({ unit, at }) => serverOf(unit, at, w));
  const links = (data.links ?? []).map(([i, j]): [Pt, Pt] => [
    edge(servers[i], servers[j], w),
    edge(servers[j], servers[i], w),
  ]);
  const leaders = (data.captions ?? []).map(({ of, text }) => {
    const to = scaled(text.at);
    let from: Pt;
    if ("server" in of) {
      // From the side of the mark that faces the tag.
      from = edge(servers[of.server], to, w);
    } else {
      // On the link, under the tag's middle.
      const [a, b] = links[of.link];
      const f = (to[0] - a[0]) / (b[0] - a[0]);
      const g = f > 0.15 && f < 0.85 ? f : 0.5;
      from = [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g];
    }
    return { from, to };
  });
  return (
    <svg
      data-pb-units
      aria-hidden
      focusable="false"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMin slice"
      className="pointer-events-none absolute inset-0 size-full bg-[var(--od-bg)]"
    >
      <g fill="none">
        <g transform={look.ground}>
          <path
            d={TOPO_MINOR}
            stroke="var(--od-topo-minor)"
            strokeOpacity={0.55}
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={TOPO_MAJOR}
            stroke="var(--od-topo-major)"
            strokeOpacity={0.35}
            vectorEffect="non-scaling-stroke"
          />
        </g>
        {/* A lake: flat, its shore one thin line. */}
        <path
          d={look.water}
          fill="color-mix(in oklab, var(--od-info) 14%, var(--od-bg))"
          stroke="color-mix(in oklab, var(--od-info) 40%, var(--od-bg))"
          vectorEffect="non-scaling-stroke"
        />
        {/* A road, cased: a grey line with the ground down its middle. */}
        <path
          d={look.road}
          stroke="color-mix(in oklab, var(--od-text-subtle) 60%, var(--od-bg))"
          strokeWidth={line * 3}
        />
        <path d={look.road} stroke="var(--od-bg)" strokeWidth={line} />
      </g>
      {units.map(({ unit, at }, i) => {
        const mark = { unit, at, w, look };
        return (
          <g key={unit.name} data-pb-unit={unit.name}>
            {/* Both breaks lie under both marks, so neither cuts a line. */}
            <g fill="var(--od-bg)" stroke="var(--od-bg)">
              <Symbol {...mark} halo={look.halo} />
            </g>
            <g
              className="pb-fade"
              style={fade(serversAt(i))}
              stroke="var(--od-bg)"
            >
              <Server {...mark} halo={look.halo} />
            </g>
            <g fill="var(--od-info)" stroke="var(--od-info)">
              <Symbol {...mark} />
            </g>
            <g
              className="pb-fade"
              style={fade(serversAt(i))}
              stroke="var(--od-info)"
              data-pb-server
            >
              <Server {...mark} />
            </g>
          </g>
        );
      })}
      {links.map(([a, b], n) => (
        <line
          key={n}
          data-pb-link
          className="pb-fade"
          style={fade(linksAt(n))}
          x1={a[0]}
          y1={a[1]}
          x2={b[0]}
          y2={b[1]}
          stroke="var(--od-gold)"
          strokeWidth={line}
          strokeDasharray={`${line * 3.5} ${line * 2.5}`}
        />
      ))}
      {leaders.map(({ from, to }, i) => (
        <g key={i} className="pb-fade" style={fade(tagsAt[i])}>
          <line
            x1={from[0]}
            y1={from[1]}
            x2={to[0]}
            y2={to[1]}
            stroke="white"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
          <circle cx={from[0]} cy={from[1]} r={line * 1.6} fill="white" />
        </g>
      ))}
    </svg>
  );
}
