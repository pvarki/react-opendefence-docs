import { Link, useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { DEFAULT_LOCALE } from "@shared/content-schema";
import { TEXT_SCRIM } from "@/components/home/backdrop";
import { ArrowLabel } from "@/components/home/HomeCards";
import {
  CAPABILITIES,
  capabilityByKey,
  scenePoint,
  type CapabilityKey,
} from "@/lib/capabilities";
import { cn } from "@/lib/utils";
import { NS } from "./constants";
import { DemoVideo } from "./DemoVideo";
import { useDemo } from "./useDemo";

/**
 * The home block's stage: the selected capability's go-through (its demo
 * video) in the phone frame, and the text of the step that shows: the
 * capability's name, the step's title and text, and the link to its page. The
 * video follows `selected`.
 *
 * The stage draws no box of its own (`display: contents`): its two parts are
 * cells of the caller's grid, and the caller places them with `videoClassName`
 * and `textClassName`, so the same two parts sit beside each other on a desktop
 * and one above the other on a phone.
 *
 * Every step's text, of every capability, sits in one grid cell and only the
 * one that shows is visible, so the text is as tall as the longest and nothing
 * jumps when the step or the capability changes. A capability without a demo
 * shows its sentence instead.
 */
export function CapabilityStage({
  selected,
  videoClassName,
  textClassName,
}: {
  selected: CapabilityKey;
  videoClassName?: string;
  textClassName?: string;
}) {
  const { t } = useTranslation();
  const locale = useParams({ strict: false }).locale ?? DEFAULT_LOCALE;
  const cap = capabilityByKey(selected) ?? CAPABILITIES[0];
  const demo = useDemo(cap);
  const own = `${NS}.${cap.key}`;
  // Every step of every capability, so that the text is as tall as the longest
  // of all and does not change height with the card that is selected.
  const steps = CAPABILITIES.flatMap((c) =>
    (c.demo?.scenes ?? []).flatMap((scene, i) => {
      const shown = scenePoint(c, scene);
      return shown ? [{ cap: c.key, i, key: shown.point.key }] : [];
    }),
  );
  return (
    <div data-cap-stage={cap.key} className="contents">
      <DemoVideo
        capability={cap}
        demo={demo}
        className={cn(!cap.demo && "self-stretch", videoClassName)}
      />
      <div
        data-cap-text
        className={cn(
          TEXT_SCRIM,
          "flex min-w-0 flex-col justify-center gap-1.5 lg:max-w-[22rem] lg:self-center sm:gap-3",
          textClassName,
        )}
      >
        <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-primary uppercase max-md:hidden sm:text-xs">
          {t(`${own}.title`)}
        </p>
        <div className="grid">
          {steps.map(({ cap: capKey, i, key }) => {
            const on = capKey === cap.key && i === demo.sceneIndex;
            return (
              <div
                key={`${capKey}.${key}`}
                data-cap-scene={on ? key : undefined}
                className={cn("col-start-1 row-start-1", !on && "invisible")}
              >
                <h3 className="text-[0.9375rem] leading-snug font-semibold text-balance text-foreground sm:text-lg">
                  {t(`${NS}.${capKey}.points.${key}.title`)}
                </h3>
                <p className="mt-1.5 text-[0.8125rem] leading-snug text-pretty text-muted-foreground sm:mt-2 sm:text-sm sm:leading-relaxed">
                  {t(`${NS}.${capKey}.points.${key}.text`)}
                </p>
              </div>
            );
          })}
          {!cap.demo && (
            <p className="col-start-1 row-start-1 text-[0.8125rem] leading-snug text-pretty text-muted-foreground sm:text-sm sm:leading-relaxed">
              {t(`${own}.desc`)}
            </p>
          )}
        </div>
        <Link
          to="/$locale/$"
          params={{ locale, _splat: `capabilities/${cap.key}` }}
          className="group -mx-1.5 -my-2 inline-flex min-h-11 w-fit items-center rounded-md px-1.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <ArrowLabel className="text-[0.8125rem] sm:text-sm">
            {t(`${NS}.open`)}
          </ArrowLabel>
        </Link>
      </div>
    </div>
  );
}
