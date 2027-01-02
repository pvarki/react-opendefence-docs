import type { ReactNode } from "react";
import { withBase } from "@/lib/base";
import { css } from "./css";
import type { Pt, Screen } from "./platformShots";
import type { ScreenBox, ScreenLayout } from "./stageView";
import "./deployScreen.css";

const pct = (n: number) => `${+(n * 100).toFixed(3)}%`;

/**
 * A phone screen with a page on it. It grows out of `from` (the phone in the
 * shot behind it), scrolls its page from stop to stop and lights each card as
 * its tag comes. Without motion it stands at the last stop.
 */
export function DeployScreen({
  screen,
  layout,
  stage,
  from,
  at,
  scrolls,
  cardsAt,
}: {
  screen: Screen;
  layout: ScreenLayout;
  stage: ScreenBox;
  /** A place on the stage, as fractions. */
  from: Pt;
  /** Seconds into the shot: the screen grows, the page scrolls, the cards light. */
  at: number;
  /** One for each of the layout's stops. */
  scrolls: readonly { at: number; for: number }[];
  cardsAt: number[];
}) {
  const { x, y, width, height, zoom, tops } = layout;
  const round = width * stage.w * 0.11;
  return (
    <div
      aria-hidden
      data-pb-screen
      className="pb-screen absolute overflow-hidden"
      style={css({
        left: pct(x),
        top: pct(y),
        width: pct(width),
        height: pct(height),
        borderRadius: `${round}px`,
        "--d": `${at}s`,
        "--dx": `${(from[0] - x - width / 2) * stage.w}px`,
        "--dy": `${(from[1] - y - height / 2) * stage.h}px`,
      })}
    >
      <div
        className="relative w-full origin-top"
        style={{ transform: `scale(${zoom})` }}
      >
        {/* A box a stop, each moving on from the one outside it. */}
        {tops.reduceRight<ReactNode>(
          (page, stop, i) => (
            <div
              className="pb-scroll"
              style={css({
                "--d": `${scrolls[i].at}s`,
                "--t": `${scrolls[i].for}s`,
                transform: `translateY(${pct((tops[i - 1] ?? 0) - stop)})`,
              })}
            >
              {page}
            </div>
          ),
          <div className="relative">
            <img
              src={withBase(screen.picture)}
              width={screen.width}
              height={screen.height}
              className="block h-auto w-full"
              alt=""
              draggable={false}
            />
            {cardsAt.map((delay, i) => {
              const card = screen.cards[i];
              return (
                <span
                  key={i}
                  className="pb-fade absolute block border-[var(--od-eyebrow)]"
                  style={css({
                    left: pct(card.x),
                    top: pct(card.y),
                    width: pct(card.w),
                    height: pct(card.h),
                    borderWidth: "2px",
                    borderRadius: `${round * 0.7}px`,
                    "--d": `${delay}s`,
                  })}
                />
              );
            })}
          </div>,
        )}
      </div>
    </div>
  );
}
