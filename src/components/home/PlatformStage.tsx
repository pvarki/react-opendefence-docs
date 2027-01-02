import { useTranslation } from "react-i18next";
import { BoxArt } from "./BoxArt";
import { css } from "./css";
import { ShotOverlay } from "./FootageStage";
import {
  SCENES,
  treeLayout,
  wrapWords,
  type Geo,
  type TreeNode,
} from "./platformScenes";
import type { Crop } from "./platformShots";
import type { View } from "./stageView";

const NS = "home.platform";

/** Seconds into scene 3: its tag comes once the bricks have landed. */
const BRICK_TAG_AT = 5.8;

/** The width of a character of the mono font, and a line's height, in font sizes. */
const MONO_CH = 0.6;
const LINE = 1.3;

/** The tag on the bricks, in the look of the footage's tags: a dot, a line, mono on a dark chip. */
function BrickTag({ geo }: { geo: Geo }) {
  const { t } = useTranslation();
  const { x, y, chars, size, from } = geo.tag;
  const lines = wrapWords(t(`${NS}.scenes.bricks.tag`), chars);
  const pad = size * 0.6;
  const w = Math.max(...lines.map((l) => l.length)) * size * MONO_CH + 2 * pad;
  const h = lines.length * size * LINE + pad;
  // The line ends on the chip's lower edge, as near over its start as it can.
  const to: [number, number] = [
    Math.min(Math.max(from[0], x + pad), x + w - pad),
    y + h,
  ];
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  return (
    <g data-pb-bricktag>
      <g
        transform={`translate(${from[0]} ${from[1]}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`}
      >
        <line
          className="pb-grow"
          x2={Math.hypot(dx, dy)}
          stroke="#fff"
          strokeWidth={size * 0.14}
          style={css({ "--d": `${BRICK_TAG_AT + 0.2}s` })}
        />
      </g>
      <g transform={`translate(${from[0]} ${from[1]})`}>
        <circle
          className="pb-pop"
          r={size * 0.34}
          fill="#fff"
          stroke="rgb(0 0 0 / 0.5)"
          strokeWidth={size * 0.1}
          style={css({ "--d": `${BRICK_TAG_AT}s` })}
        />
      </g>
      <g className="pb-chip" style={css({ "--d": `${BRICK_TAG_AT + 0.75}s` })}>
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={size * 0.2}
          fill="rgb(0 0 0 / 0.85)"
        />
        <text
          className="font-mono"
          fill="#fff"
          fontWeight={600}
          style={{ fontSize: size }}
        >
          {lines.map((line, i) => (
            <tspan
              key={i}
              x={x + pad}
              y={y + pad / 2 + (i + 0.5) * size * LINE}
              dominantBaseline="central"
            >
              {line}
            </tspan>
          ))}
        </text>
      </g>
    </g>
  );
}

/** Scene 3: bricks drop onto the baseplate inside the box, one after another. */
function BricksScene({ geo }: { geo: Geo }) {
  return (
    <g className="pb-fade" style={css({ "--t": "0.4s" })}>
      <BoxArt geo={geo} labels animate />
      <BrickTag geo={geo} />
    </g>
  );
}

/** Seconds into scene 4: when each row of the tree is drawn, and when its boxes land. */
const ROW_DRAWN = [0.9, 1.4, 1.8];
const LAND_FROM = [0, 2.3, 3.4];
const LAND_STEP = [0, 0.16, 0.1];

/** The links between the levels are not built: the dashed amber of the BattleLog brick. */
const UNBUILT_DASH = "5 3.5";

const ROW_NAMES = ["brigade", "battalion", "company"] as const;

/** A connector from a node's tile down to its parent's: stem, bar, stem. */
function link(geo: Geo, from: TreeNode, to: TreeNode): string {
  const rows = geo.tree.rows;
  const a = rows[from.row];
  const b = rows[to.row];
  const y0 = a.y + a.th / 2;
  const y1 = b.y - b.th / 2;
  const mid = (y0 + y1) / 2;
  return `M${from.x} ${y0}V${mid}H${to.x}V${y1}`;
}

/**
 * Scene 4: the box shrinks onto the brigade at the top of the tree, the
 * battalions and the companies are drawn, and a small copy of the box flies
 * to each node, row by row.
 */
function DeployScene({ geo }: { geo: Geo }) {
  const { t } = useTranslation();
  const { tree, box } = geo;
  const nodes = treeLayout(tree.counts, tree.x0, tree.x1);
  const k = (r: number) => tree.rows[r].mw / box.w;
  /** The small box on a node: its top left, and the scale from the full box. */
  const place = (n: TreeNode) => {
    const s = k(n.row);
    const row = tree.rows[n.row];
    const mw = row.mw;
    const mh = box.h * s;
    return {
      s,
      tx: n.x - mw / 2 - box.x * s,
      ty: row.y - mh / 2 - box.y * s,
    };
  };
  const top = place(nodes[0][0]);
  return (
    <g>
      <defs>
        <g id="pb-mini">
          <BoxArt geo={geo} labels={false} animate={false} />
        </g>
      </defs>
      {nodes.map((row, r) => (
        <g
          key={r}
          className="pb-fade"
          style={css({ "--d": `${ROW_DRAWN[r]}s`, "--t": "0.4s" })}
        >
          <text
            x={tree.labelX}
            y={tree.rows[r].y}
            dominantBaseline="central"
            className="fill-muted-foreground"
            style={{ fontSize: geo.fRow }}
          >
            {t(`${NS}.rows.${ROW_NAMES[r]}`)}
          </text>
          {r > 0 &&
            row.map((n) => (
              <path
                key={`l${n.index}`}
                d={link(geo, nodes[r - 1][n.parent ?? 0], n)}
                fill="none"
                className="stroke-border"
                strokeWidth={1.6}
                strokeDasharray={UNBUILT_DASH}
              />
            ))}
          {row.map((n) => (
            <rect
              key={`t${n.index}`}
              x={n.x - tree.rows[r].tw / 2}
              y={tree.rows[r].y - tree.rows[r].th / 2}
              width={tree.rows[r].tw}
              height={tree.rows[r].th}
              rx={7}
              className="fill-surface stroke-border"
              strokeWidth={1.4}
            />
          ))}
        </g>
      ))}
      {nodes.slice(1).flatMap((row, i) => {
        const r = i + 1;
        return row.map((n) => {
          const delay = LAND_FROM[r] + n.index * LAND_STEP[r];
          const at = place(n);
          const parent = nodes[r - 1][n.parent ?? 0];
          const py = tree.rows[r - 1].y;
          const cy = tree.rows[r].y;
          return (
            <g key={`${r}-${n.index}`}>
              <path
                className="pb-fade"
                d={link(geo, parent, n)}
                fill="none"
                stroke="var(--od-warning)"
                strokeWidth={1.8}
                strokeDasharray={UNBUILT_DASH}
                style={css({ "--d": `${delay}s`, "--t": "0.4s" })}
              />
              <g
                className="pb-fly"
                style={css({
                  "--d": `${delay}s`,
                  "--dx": `${parent.x - n.x}px`,
                  "--dy": `${py - cy}px`,
                  transformOrigin: `${n.x}px ${cy}px`,
                })}
              >
                <g transform={`translate(${at.tx} ${at.ty}) scale(${at.s})`}>
                  <use href="#pb-mini" />
                </g>
              </g>
            </g>
          );
        });
      })}
      <g
        className="pb-shrink"
        style={css({
          "--d": "0.35s",
          "--tx": `${top.tx}px`,
          "--ty": `${top.ty}px`,
          "--k": top.s,
        })}
      >
        <BoxArt geo={geo} labels animate={false} fadeText />
      </g>
    </g>
  );
}

/**
 * The stage's picture for scene `scene` (an index into `SCENES`). A drawn
 * scene is an svg: it sits in the part of the stage above the text (the banner
 * measures the text and sets `--pb-panel`). A footage scene is what goes over the pictures, which the
 * banner keeps in place under it. Remount it (a new `key`) to play the scene
 * again from its start.
 */
export function PlatformStage({
  geo,
  scene,
  shot,
  crop,
  view,
  still,
}: {
  geo: Geo;
  scene: number;
  /** The shot on show, for a footage scene. */
  shot: number;
  /** Which crop is on: the wide one from 1024 px, the full one (9:16) under it. */
  crop: Crop;
  view: View;
  /** Nothing moves: reduced motion or Data Saver. */
  still: boolean;
}) {
  const current = SCENES[scene];
  if (current.kind === "footage") {
    return (
      <ShotOverlay
        key={shot}
        sceneId={current.id}
        shot={current.shots[shot]}
        crop={crop}
        view={view}
        still={still}
      />
    );
  }
  return (
    <div className="absolute inset-x-0 top-0 bottom-[var(--pb-panel,40%)] flex items-center justify-center px-3 pt-[44px] pb-1">
      <svg
        viewBox={`0 0 ${geo.w} ${geo.h}`}
        aria-hidden
        focusable="false"
        className="block size-full"
      >
        {current.id === "bricks" ? (
          <BricksScene geo={geo} />
        ) : (
          <DeployScene geo={geo} />
        )}
      </svg>
    </div>
  );
}
