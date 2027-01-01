import {
  ClipboardCheck,
  Crosshair,
  Drone,
  FileLock2,
  MessagesSquare,
  Radio,
  Route,
  Split,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { NS } from "@/components/capabilities/constants";
import { cn } from "@/lib/utils";

/**
 * The drawings are SVG, one layout for narrow boxes and one for wide ones
 * (the box's own width decides, see `CapabilityArt`). Every icon carries its
 * label right under it. A layout is drawn at the size it is shown at, give or
 * take: the labels are `label` units tall and the narrowest box a layout
 * serves scales them to 11 px at the least.
 */
const LABEL = 12.5;

const ARROW = "M-3.5 -3.5 L2.5 0 L-3.5 3.5";
const DASHED = "stroke-border [stroke-dasharray:3_3] [stroke-width:1.2]";

interface Layout {
  w: number;
  h: number;
  /** A node's radius. */
  r: number;
  /** The lead node of the uav loop is a little bigger. */
  lead: number;
  /** The labels' size: the narrow layout is shown smallest, so its labels are drawn biggest. */
  label: number;
}

const COMPACT: Layout = { w: 146, h: 156, r: 12.5, lead: 15, label: 13.5 };
const WIDE: Layout = { w: 320, h: 150, r: 14, lead: 18, label: LABEL };

interface Spot {
  key: string;
  Icon: LucideIcon;
  x: number;
  y: number;
  /** The node that leads the picture: filled, in the accent colour. */
  lead?: boolean;
}

/** An icon in a circle, its label under it or to its right. */
function Node({
  spot,
  layout,
  place = "below",
}: {
  spot: Spot;
  layout: Layout;
  /** Where the label goes: under the icon, or beside it. */
  place?: "below" | "right" | "left";
}) {
  const { t } = useTranslation();
  const { Icon, x, y, lead } = spot;
  const r = lead ? layout.lead : layout.r;
  const size = Math.round(r * 1.15);
  return (
    <g>
      <circle
        cx={x}
        cy={y}
        r={r}
        className={
          lead
            ? "fill-primary"
            : "fill-surface stroke-border [stroke-width:1.2]"
        }
      />
      <Icon
        x={x - size / 2}
        y={y - size / 2}
        width={size}
        height={size}
        className={lead ? "text-primary-foreground" : "text-primary"}
      />
      <text
        x={
          place === "right"
            ? x + layout.lead + 8
            : place === "left"
              ? x - r - 8
              : x
        }
        y={place === "below" ? y + r + layout.label + 0.5 : y}
        textAnchor={
          place === "right" ? "start" : place === "left" ? "end" : "middle"
        }
        dominantBaseline={place === "below" ? undefined : "central"}
        style={{ fontSize: layout.label }}
        className="fill-foreground font-medium"
      >
        {t(`${NS}.art.${spot.key}`)}
      </text>
    </g>
  );
}

/** A phone with the map and three team dots, its label above it. */
function Phone({
  cx,
  top,
  w,
  h,
  label,
}: {
  cx: number;
  top: number;
  w: number;
  h: number;
  label: number;
}) {
  const { t } = useTranslation();
  const x = cx - w / 2;
  const screen = { x: x + 3, y: top + 6, w: w - 6, h: h - 12 };
  const wave = (y: number, k: number) =>
    `M${screen.x} ${y} C ${cx - w * 0.2} ${y - 9 * k}, ${cx + w * 0.1} ${y + 9 * k}, ${screen.x + screen.w} ${y - 3 * k}`;
  const dot = (dx: number, dy: number) => (
    <circle
      key={`${dx}${dy}`}
      cx={cx + w * dx}
      cy={top + h * dy}
      r={3}
      className="fill-primary"
    />
  );
  return (
    <g>
      <rect
        x={x}
        y={top}
        width={w}
        height={h}
        rx={7}
        className="fill-surface-2 stroke-border [stroke-width:1.4]"
      />
      <rect
        x={screen.x}
        y={screen.y}
        width={screen.w}
        height={screen.h}
        rx={3}
        className="fill-code"
      />
      <path
        d={wave(top + h * 0.6, 1)}
        className="fill-none stroke-border [stroke-width:1]"
      />
      <path
        d={wave(top + h * 0.85, 0.8)}
        className="fill-none stroke-border [stroke-width:1]"
      />
      {dot(-0.17, 0.25)}
      {dot(0.17, 0.45)}
      {dot(-0.1, 0.72)}
      <text
        x={cx}
        y={top - 5}
        textAnchor="middle"
        style={{ fontSize: label }}
        className="fill-foreground font-medium"
      >
        {t(`${NS}.art.map`)}
      </text>
    </g>
  );
}

/** Left and right of the phone: chat and voice above, video and files below. */
const C2_SPOTS: Omit<Spot, "x" | "y">[] = [
  { key: "chat", Icon: MessagesSquare },
  { key: "voice", Icon: Radio },
  { key: "video", Icon: Video },
  { key: "files", Icon: FileLock2 },
  { key: "users", Icon: Users },
];

/** A phone with the map and three team dots, joined to chat, voice, video, files and users. */
function C2Art({ layout }: { layout: Layout }) {
  const wide = layout === WIDE;
  const cx = layout.w / 2;
  const side = wide ? 58 : 32;
  // The phone's top, its label above it: the rest sits round it. The rows of
  // icons sit this far under the top.
  const top = 24;
  const [upper, lower] = wide ? [18, 78] : [17, 64];
  const [chat, voice, video, files, users] = C2_SPOTS;
  const spots: Spot[] = [
    { ...chat, x: side, y: top + upper },
    { ...voice, x: layout.w - side, y: top + upper },
    { ...video, x: side, y: top + lower },
    { ...files, x: layout.w - side, y: top + lower },
    { ...users, x: cx, y: layout.h - (wide ? 32 : 31) },
  ];
  const phone = { top, w: wide ? 40 : 34, h: 64, label: layout.label };
  const hub = { x: cx, y: phone.top + phone.h / 2 };
  return (
    <>
      {spots.map((s) => (
        <line
          key={s.key}
          x1={hub.x}
          y1={hub.y}
          x2={s.x}
          y2={s.y}
          className={DASHED}
        />
      ))}
      <Phone cx={cx} {...phone} />
      {spots.map((s) => (
        <Node key={s.key} spot={s} layout={layout} />
      ))}
    </>
  );
}

const CHAIN: { key: string; Icon: LucideIcon; angle: number }[] = [
  { key: "ask", Icon: Crosshair, angle: -90 },
  { key: "assign", Icon: Split, angle: -18 },
  { key: "plan", Icon: Route, angle: 54 },
  { key: "fly", Icon: Drone, angle: 126 },
  { key: "report", Icon: ClipboardCheck, angle: 198 },
];

/**
 * A narrow box: the chain as a racetrack. One stop under the next with its
 * label beside it, and a line back up on the right that closes the loop.
 */
function UavRace({ layout }: { layout: Layout }) {
  const x = 28;
  const top = 17;
  const step = 31;
  const end = top + (CHAIN.length - 1) * step;
  // The line that closes the loop: a bracket on the right, clear of the longest label.
  const arm = 8;
  const back = layout.w - 6;
  const spots: Spot[] = CHAIN.map(({ key, Icon }, i) => ({
    key,
    Icon,
    x,
    y: top + i * step,
    lead: key === "fly",
  }));
  return (
    <>
      <line x1={x} y1={top} x2={x} y2={end} className={DASHED} />
      <path
        d={`M${back - arm} ${end} H${back} V${top} H${back - arm}`}
        className={cn("fill-none", DASHED)}
      />
      {[...spots.slice(1).map((s) => s.y - step / 2)].map((y) => (
        <path
          key={y}
          d={ARROW}
          transform={`translate(${x} ${y}) rotate(90)`}
          className="fill-none stroke-subtle [stroke-width:1.4]"
        />
      ))}
      <path
        d={ARROW}
        transform={`translate(${back - arm} ${top}) rotate(180)`}
        className="fill-none stroke-subtle [stroke-width:1.4]"
      />
      {spots.map((s) => (
        <Node key={s.key} spot={s} layout={layout} place="right" />
      ))}
    </>
  );
}

/** The two nodes on the loop's flanks keep their label outside it, off the path. */
const SIDE: Record<string, "left" | "right"> = {
  assign: "right",
  report: "left",
};

/** A wide box: the mission chain as a loop, with the drone on the path. */
function UavLoop({ layout }: { layout: Layout }) {
  const rx = 72;
  const ry = 44;
  const cx = layout.w / 2;
  const cy = 66;
  const onLoop = (angle: number) => {
    const a = (angle * Math.PI) / 180;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), a };
  };
  const spots: Spot[] = CHAIN.map(({ key, Icon, angle }) => ({
    key,
    Icon,
    ...onLoop(angle),
    lead: key === "fly",
  }));
  // An arrowhead half way between two nodes, turned along the path.
  const heads = CHAIN.map(({ angle }) => {
    const { x, y, a } = onLoop(angle + 36);
    const turn =
      (Math.atan2(ry * Math.cos(a), -rx * Math.sin(a)) * 180) / Math.PI;
    return { angle, x, y, turn };
  });
  return (
    <>
      <ellipse
        cx={cx}
        cy={cy}
        rx={rx}
        ry={ry}
        className={cn("fill-none", DASHED)}
      />
      {heads.map((h) => (
        <path
          key={h.angle}
          d={ARROW}
          transform={`translate(${h.x} ${h.y}) rotate(${h.turn})`}
          className="fill-none stroke-subtle [stroke-width:1.4]"
        />
      ))}
      {spots.map((s) => (
        <Node
          key={s.key}
          spot={s}
          layout={layout}
          place={SIDE[s.key] ?? "below"}
        />
      ))}
    </>
  );
}

function Drawing({
  capKey,
  layout,
  className,
}: {
  capKey: "c2" | "uav";
  layout: Layout;
  className: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${layout.w} ${layout.h}`}
      aria-hidden
      focusable="false"
      className={cn("mx-auto", className)}
    >
      {capKey === "c2" ? (
        <C2Art layout={layout} />
      ) : layout === WIDE ? (
        <UavLoop layout={layout} />
      ) : (
        <UavRace layout={layout} />
      )}
    </svg>
  );
}

/**
 * A capability's drawing, with a text label on every icon at every width. It
 * is drawn twice, a narrow layout and a wide one, and the box it sits in (a
 * size container) picks: the wide one from 316 px, so that its labels never
 * render under 11 px. Decoration: the card's title names the capability.
 *
 * By default the drawing is as wide as its box allows (up to 210 or 380 px)
 * and as tall as that makes it. With `fit` it fills a box that has a height
 * of its own instead (the box gives the height, `h-full` all the way down)
 * and is as large as fits both ways.
 */
export function CapabilityArt({
  capKey,
  fit = false,
}: {
  capKey: "c2" | "uav";
  fit?: boolean;
}) {
  const size = fit ? "h-full w-full" : "h-auto w-full";
  return (
    <span
      className={cn(
        "block w-full [container-type:inline-size]",
        fit && "h-full",
      )}
    >
      <Drawing
        capKey={capKey}
        layout={COMPACT}
        className={cn(size, !fit && "max-w-[210px]", "@min-[316px]:hidden")}
      />
      <Drawing
        capKey={capKey}
        layout={WIDE}
        className={cn(
          size,
          !fit && "max-w-[380px]",
          "hidden @min-[316px]:block",
        )}
      />
    </span>
  );
}
