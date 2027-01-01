import { useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { CapabilityStage } from "@/components/capabilities/CapabilityStage";
import { BEZEL, NS } from "@/components/capabilities/constants";
import { PROGRESS_ROW } from "@/components/capabilities/DemoVideo";
import { CAPABILITIES, type CapabilityKey } from "@/lib/capabilities";
import { cn } from "@/lib/utils";
import { TEXT_SCRIM } from "./backdrop";
import { BIG_TITLE } from "./HomeCards";
import { CapabilityArt } from "./CapabilityArt";

/**
 * The home page's look at what the platform does, in one view. The title, then
 * one row: the capability cards stacked in a column, the selected
 * capability's go-through in the phone frame, and the text of the step that
 * shows. A card selects; the text links to the capability's page.
 *
 * A card is a size container and takes one of three forms from its own size: a
 * drawing above its title (a phone), the same with the sentence (a desktop),
 * or the drawing beside title and sentence (a desktop with little height).
 *
 * The block is as tall as the visible area (the header and the tab bar
 * leave). From `lg` the row is a size container and the frame's column is as
 * wide as the frame is, so the frame with the row of scene segments under it
 * and the cards stand as tall as the row.
 * On a phone the text drops into a band below the cards and the frame (without
 * the capability's name, which the selected card shows), the row takes what
 * the band leaves and the frame is as large as fits it. A few more capabilities
 * still fit, with smaller drawings; from four the cards may run below the view.
 * The block's last line is the credit of the map in the pictures: very small
 * (9 px), in the lower right corner.
 */
export function Capabilities({ id }: { id: string }) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<CapabilityKey>(CAPABILITIES[0].key);
  const demo = CAPABILITIES.find((c) => c.key === selected)?.demo;
  return (
    <div
      data-cap-home
      className="flex h-[calc(100dvh-var(--header-h)-var(--tabbar-h)-1px)] min-h-min flex-col pt-7 pb-1 md:pt-10 md:pb-3 lg:max-h-[60rem]"
    >
      <div className={cn(TEXT_SCRIM, "w-fit pr-3 mb-3 md:mb-5")}>
        <h2 id={id} className={BIG_TITLE}>
          {t(`${NS}.official`)}
        </h2>
      </div>
      <div
        data-cap-home-row
        style={{ "--n": CAPABILITIES.length } as CSSProperties}
        className="contents lg:block lg:min-h-[calc(var(--n)*7rem+(var(--n)-1)*1rem)] lg:flex-1 lg:[container-type:size]"
      >
        <div
          style={
            {
              "--r": demo ? demo.width / demo.height : 54 / 117,
              "--b": `${BEZEL}rem`,
              // The row of scene segments under the frame, which the frame gives up.
              "--p": demo ? PROGRESS_ROW : "0px",
            } as CSSProperties
          }
          className="grid flex-1 grid-cols-[minmax(136px,30%)_minmax(0,1fr)] grid-rows-[1fr_auto] gap-x-3 gap-y-2 lg:h-full lg:grid-cols-[minmax(0,25rem)_calc((100cqh-2*var(--b)-var(--p))*var(--r)+2*var(--b))_minmax(13rem,1fr)] lg:grid-rows-1 lg:gap-x-8"
        >
          <ul
            aria-label={t(`${NS}.eyebrow`)}
            className="col-start-1 row-start-1 m-0 grid min-w-0 list-none auto-rows-[minmax(5rem,1fr)] gap-2 p-0 lg:auto-rows-[minmax(7rem,1fr)] lg:gap-4"
          >
            {CAPABILITIES.map((cap) => {
              const on = cap.key === selected;
              return (
                <li
                  key={cap.key}
                  className="min-h-0 min-w-0 [container-type:size]"
                >
                  <button
                    type="button"
                    data-cap-card={cap.key}
                    aria-pressed={on}
                    onClick={() => setSelected(cap.key)}
                    className={cn(
                      "group grid size-full min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] overflow-hidden rounded-xl border bg-surface text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      // A wide, short card puts the drawing beside its text.
                      "[@container(min-width:300px)_and_(max-height:267px)]:grid-cols-[40%_minmax(0,1fr)] [@container(min-width:300px)_and_(max-height:267px)]:grid-rows-1",
                      on
                        ? "border-primary bg-surface-2"
                        : "border-border hover:border-primary/50 hover:bg-surface-2",
                    )}
                  >
                    <span className="min-h-0 border-b border-border bg-code px-1 py-1 [@container(min-width:300px)_and_(max-height:267px)]:border-r [@container(min-width:300px)_and_(max-height:267px)]:border-b-0">
                      <CapabilityArt capKey={cap.key} fit />
                    </span>
                    <span className="px-2 py-1.5 @min-[240px]:px-4 @min-[240px]:py-3 [@container(min-width:300px)_and_(max-height:267px)]:self-center">
                      <span className="block text-[13px] leading-tight font-semibold break-words hyphens-auto text-foreground @min-[240px]:text-[1.0625rem] @min-[240px]:leading-snug">
                        {t(`${NS}.${cap.key}.title`)}
                      </span>
                      <span className="mt-1.5 hidden text-sm leading-relaxed text-muted-foreground [@container(min-width:240px)_and_(min-height:190px)]:block">
                        {t(`${NS}.${cap.key}.desc`)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <CapabilityStage
            selected={selected}
            videoClassName="col-start-2 row-start-1"
            textClassName="col-span-2 row-start-2 lg:col-span-1 lg:col-start-3 lg:row-start-1"
          />
        </div>
      </div>
      {/* The pictures show a map: its credit is the block's last line, very small, in the lower right corner, in the same view as the picture. */}
      <p
        data-cap-credit
        className={cn(
          TEXT_SCRIM,
          "mt-1 mb-0 ml-auto w-fit max-w-full shrink-0 text-right text-[9px] md:pr-3 leading-tight text-muted-foreground",
        )}
      >
        {t(`${NS}.credit`)}. {t(`${NS}.creditMml`)}
      </p>
    </div>
  );
}
