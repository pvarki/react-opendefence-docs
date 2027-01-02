import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { css } from "./css";
import {
  BRICKS,
  packBricks,
  type Geo,
  type PlacedBrick,
} from "./platformScenes";

const NS = "home.platform";

const tone = (t: string, shade = "") => `var(--pb-${t}${shade})`;
const PLATE_HI = "color-mix(in oklab, var(--od-accent) 72%, white)";

/** Seconds into scene 1 that brick number `order` starts to drop. */
const dropAt = (order: number) => 0.5 + order * 0.72;

/**
 * A brick falls from a little more than its own height above its row, but
 * starts no higher than the bottom of the box's label: inside the box, under
 * the label, through nothing that is already there. `top` is the top of its
 * studs where it lands.
 */
const fallOf = (geo: Geo, top: number) => {
  const labelBottom = geo.box.y + 22 + geo.fBox / 2 + 3;
  return -Math.min(
    geo.brickH * 1.15 + geo.studH,
    Math.max(0, top - labelBottom),
  );
};

/**
 * Where the baseplate's top, its first stud and the first stud of the bricks'
 * grid are, in the drawing's units. The baseplate has one stud more on each side.
 */
function grid(geo: Geo) {
  const { box, capacity, stud, plateH } = geo;
  const plateX = box.x + (box.w - (capacity + 2) * stud) / 2;
  return {
    plateX,
    x0: plateX + stud,
    plateTop: box.y + box.h - 10 - plateH,
  };
}

function BrickArt({
  placed,
  geo,
  labels,
  animate,
  fadeText,
}: {
  placed: PlacedBrick;
  geo: Geo;
  labels: boolean;
  animate: boolean;
  fadeText: boolean;
}) {
  const { t } = useTranslation();
  const { brick, row, col, order } = placed;
  const { stud, brickH, studH } = geo;
  const { x0, plateTop } = grid(geo);
  const mine = !brick.name;
  const x = x0 + col * stud + 1;
  const w = brick.studs * stud - 2;
  const y = plateTop - (row + 1) * brickH;
  const sw = stud * 0.56;
  const cy = y + brickH / 2;
  const fill = mine ? "none" : tone(brick.tone);
  const edge = mine
    ? { stroke: "var(--od-text-muted)", strokeDasharray: "5 4" }
    : {};
  const name = brick.name ?? t(`${NS}.bricks.yours`);
  const gives = t(`${NS}.bricks.${mine ? "yoursGives" : brick.key}`);
  return (
    <g
      className={animate ? "pb-drop" : undefined}
      style={css({
        "--d": `${dropAt(order)}s`,
        "--fall": `${fallOf(geo, y - studH)}px`,
      })}
    >
      {Array.from({ length: brick.studs }, (_, i) => (
        <rect
          key={i}
          x={x0 + (col + i + 0.5) * stud - sw / 2}
          y={y - studH}
          width={sw}
          height={studH + 2}
          rx={3}
          style={{ fill: mine ? "none" : tone(brick.tone, "-hi") }}
          strokeWidth={mine ? 1.2 : 0}
          {...edge}
        />
      ))}
      <rect
        x={x}
        y={y}
        width={w}
        height={brickH}
        rx={brickH * 0.14}
        style={{ fill }}
        strokeWidth={mine ? 1.4 : 0}
        {...edge}
      />
      {!mine && (
        <>
          <rect
            x={x + 4}
            y={y + 2}
            width={w - 8}
            height={2.5}
            rx={1.25}
            style={{ fill: tone(brick.tone, "-hi") }}
            opacity={0.7}
          />
          <rect
            x={x + 1}
            y={y + brickH - 5}
            width={w - 2}
            height={4}
            rx={2}
            style={{ fill: tone(brick.tone, "-lo") }}
          />
        </>
      )}
      {brick.building && (
        <rect
          x={x - 2}
          y={y - 2}
          width={w + 4}
          height={brickH + 4}
          rx={brickH * 0.14 + 2}
          fill="none"
          stroke="var(--od-warning)"
          strokeWidth={1.8}
          strokeDasharray="5 3.5"
        />
      )}
      {labels && (
        <>
          <text
            className={fadeText ? "pb-gone" : undefined}
            x={x + w / 2}
            y={cy - geo.fGives * 0.6}
            textAnchor="middle"
            dominantBaseline="central"
            fontWeight={650}
            style={{
              fontSize: geo.fName,
              fill: mine ? "var(--od-text)" : "var(--od-bg)",
            }}
          >
            {name}
          </text>
          <text
            className={fadeText ? "pb-gone" : undefined}
            x={x + w / 2}
            y={cy + geo.fName * 0.62}
            textAnchor="middle"
            dominantBaseline="central"
            style={{
              fontSize: geo.fGives,
              fill: mine ? "var(--od-text-muted)" : "var(--od-bg)",
            }}
          >
            {gives}
          </text>
        </>
      )}
    </g>
  );
}

/**
 * The whole platform: the box, the baseplate (Deploy App) with its studs, and
 * the bricks on it. `animate` gives the bricks their fall; `labels` the
 * texts, which the small copies in scene 2 leave out.
 */
export function BoxArt({
  geo,
  labels,
  animate,
  fadeText = false,
}: {
  geo: Geo;
  labels: boolean;
  animate: boolean;
  /** The texts are gone in the end state (scene 2 shrinks the box), and fade out. */
  fadeText?: boolean;
}) {
  const { t } = useTranslation();
  const { box, capacity, stud, studH, plateH } = geo;
  const { plateX, plateTop } = grid(geo);
  const sw = stud * 0.56;
  return (
    <g>
      {labels && (
        <rect
          className={animate ? "pb-fade" : undefined}
          x={box.x - 3}
          y={box.y - 3}
          width={box.w + 6}
          height={box.h + 6}
          rx={17}
          fill="none"
          stroke="var(--od-eyebrow)"
          strokeWidth={6}
          opacity={0.22}
          style={css({ "--d": "5.5s", "--t": "0.6s" })}
        />
      )}
      <rect
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        rx={14}
        className="fill-surface"
        stroke="var(--od-eyebrow)"
        strokeWidth={labels ? 2 : 1.5}
        style={{ vectorEffect: "non-scaling-stroke" }}
      />
      {Array.from({ length: capacity + 2 }, (_, i) => (
        <rect
          key={i}
          x={plateX + (i + 0.5) * stud - sw / 2}
          y={plateTop - studH}
          width={sw}
          height={studH + 2}
          rx={3}
          style={{ fill: PLATE_HI }}
        />
      ))}
      <rect
        x={plateX}
        y={plateTop}
        width={(capacity + 2) * stud}
        height={plateH}
        rx={5}
        style={{ fill: "var(--od-accent)" }}
      />
      <rect
        x={plateX + 4}
        y={plateTop + 2}
        width={(capacity + 2) * stud - 8}
        height={2.5}
        rx={1.25}
        style={{ fill: PLATE_HI }}
        opacity={0.7}
      />
      {labels && (
        <text
          className={fadeText ? "pb-gone" : undefined}
          x={box.x + box.w / 2}
          y={plateTop + plateH / 2 + 0.5}
          textAnchor="middle"
          dominantBaseline="central"
          fontWeight={650}
          style={{ fontSize: geo.fPlate, fill: "var(--od-accent-fg)" }}
        >
          Deploy App
        </text>
      )}
      {packBricks(BRICKS, capacity).map((p) => (
        <BrickArt
          key={p.brick.key}
          placed={p}
          geo={geo}
          labels={labels}
          animate={animate}
          fadeText={fadeText}
        />
      ))}
      {/* After the bricks, so that nothing that falls ever paints over it. */}
      {labels && (
        <text
          x={box.x + 16}
          y={box.y + 22}
          dominantBaseline="central"
          className={cn("fill-foreground", fadeText && "pb-gone")}
          fontWeight={650}
          style={{ fontSize: geo.fBox }}
        >
          {t(`${NS}.box`)}
        </text>
      )}
    </g>
  );
}
