import { useState, type CSSProperties } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { DEFAULT_LOCALE } from "@shared/content-schema";
import { ArrowLabel } from "@/components/home/HomeCards";
import { ShelfIndicator } from "@/components/shell/ShelfIndicator";
import { Eyebrow } from "@/components/ui/eyebrow";
import {
  CAPABILITIES,
  capabilityByKey,
  scenePoint,
  type Capability,
  type CapabilityKey,
} from "@/lib/capabilities";
import { PAGE_FRAME } from "@/lib/pageFrame";
import { cn } from "@/lib/utils";
import { BEZEL, NS } from "./constants";
import { DemoVideo, PROGRESS_ROW } from "./DemoVideo";
import { useDemo, type DemoControl } from "./useDemo";

/**
 * The top of the Capabilities shelf, in one view: the text on the left, the
 * go-through of the chosen capability in a phone frame on the right, at every
 * width. The view is as tall as the visible area (the header and the tab bar
 * leave), and on a tall desktop it stops at 60 rem.
 *
 * Left, top to bottom: the shelf dots (a phone), the eyebrow, the title, one
 * sentence, the capabilities as buttons, the step that now plays, and the link
 * to the chosen capability's book. A button chooses and plays that capability
 * from the start. On a phone the buttons are rows of icon and title only.
 *
 * The row is a size container: the frame's column is as wide as the frame is
 * (`DemoVideo` sizes the frame from its box), but on a phone no wider than 55 %
 * of the row, so that the text keeps 45 % of it, and no wider than leaves the
 * text 9 rem (rem grows with the text size), the least at which the text and
 * the buttons still fit the view with a third capability. The text column
 * never gets narrower than its longest word (`min-content`), whatever the
 * language. A capability without a demo shows its drawing and the Under
 * construction chip where the frame is.
 */
export function ShelfOverview() {
  const { t } = useTranslation();
  const locale = useParams({ strict: false }).locale ?? DEFAULT_LOCALE;
  const [selected, setSelected] = useState<CapabilityKey>(CAPABILITIES[0].key);
  const cap = capabilityByKey(selected) ?? CAPABILITIES[0];
  const demo = useDemo(cap);

  const choose = (key: CapabilityKey) => {
    if (key !== selected) {
      setSelected(key);
      return;
    }
    // The chosen one again: from the start.
    demo.seek(0);
    if (!demo.playing) demo.toggle();
  };

  return (
    <section
      data-cap-view
      aria-labelledby="cap-shelf-title"
      className={cn(
        PAGE_FRAME,
        "flex h-[calc(100dvh-var(--header-h)-var(--tabbar-h)-1px)] min-h-min shrink-0 flex-col pt-2 pb-3 md:py-6 lg:max-h-[60rem]",
      )}
    >
      <div
        data-cap-row
        style={{ "--n": CAPABILITIES.length } as CSSProperties}
        className="min-h-[calc(var(--n)*3.5rem+19rem)] flex-1 [container-type:size] md:min-h-[calc(var(--n)*3.5rem+16rem)]"
      >
        <div
          style={
            {
              "--r": cap.demo ? cap.demo.width / cap.demo.height : 54 / 117,
              "--b": `${BEZEL}rem`,
              // The row of scene segments under the frame, which the frame gives up.
              "--p": cap.demo ? PROGRESS_ROW : "0px",
            } as CSSProperties
          }
          className="grid h-full grid-cols-[minmax(min-content,1fr)_minmax(0,min(calc((100cqh-2*var(--b)-var(--p))*var(--r)+2*var(--b)),min(calc(55cqw-0.75rem),calc(100cqw-9rem-0.75rem))))] grid-rows-[minmax(0,1fr)] gap-x-3 md:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] md:gap-x-8"
        >
          <div className="flex min-h-0 min-w-0 flex-col md:justify-center">
            <ShelfIndicator className="-mt-2 -mb-2 -ml-1 md:hidden [&_a]:h-[44px]" />
            <Eyebrow className="text-[0.8125rem] md:text-[0.8125rem]">
              {t(`${NS}.eyebrow`)}
            </Eyebrow>
            <h1
              id="cap-shelf-title"
              className="mt-1 text-[1.25rem] leading-[1.15] font-semibold tracking-[-0.03em] text-balance break-words text-foreground sm:text-[1.75rem] md:mt-2 md:text-[2.5rem]"
            >
              {t(`${NS}.title`)}
            </h1>
            <p className="mt-2 text-[0.8125rem] leading-snug text-pretty text-muted-foreground md:mt-3 md:text-[1.0625rem] md:leading-relaxed">
              {t("capabilities.shelf.intro")}
            </p>
            <ul
              aria-label={t(`${NS}.eyebrow`)}
              className="m-0 mt-3 flex list-none flex-col gap-1.5 p-0 md:mt-5 md:gap-2.5"
            >
              {CAPABILITIES.map((c) => (
                <li key={c.key} className="min-w-0">
                  <CapabilityButton
                    capability={c}
                    on={c.key === selected}
                    onChoose={() => choose(c.key)}
                  />
                </li>
              ))}
            </ul>
            <StepText cap={cap} demo={demo} />
            <Link
              to="/$locale/$"
              params={{ locale, _splat: `capabilities/${cap.key}` }}
              data-cap-guide-link
              className="group mt-1 -mb-1 -ml-1.5 inline-flex min-h-[44px] w-fit items-center rounded-md px-1.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:mt-2"
            >
              <ArrowLabel className="text-[0.8125rem] md:text-base">
                {t("capabilities.shelf.openGuide")}
              </ArrowLabel>
            </Link>
          </div>
          <DemoVideo
            capability={cap}
            demo={demo}
            className={cn(
              !cap.demo &&
                "self-stretch md:h-full md:max-h-[40rem] md:self-center",
            )}
          />
        </div>
      </div>
    </section>
  );
}

/** One capability: icon, title and, from `md`, its sentence. The chosen one is accented. */
function CapabilityButton({
  capability,
  on,
  onChoose,
}: {
  capability: Capability;
  on: boolean;
  onChoose: () => void;
}) {
  const { t } = useTranslation();
  const Icon = capability.icon;
  return (
    <button
      type="button"
      data-cap-card={capability.key}
      aria-pressed={on}
      onClick={onChoose}
      className={cn(
        "group flex min-h-[44px] w-full min-w-0 items-center gap-2 rounded-xl border px-1.5 py-1.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:gap-3.5 md:px-4 md:py-2.5",
        on
          ? "border-primary bg-surface-2"
          : "border-border bg-surface hover:border-primary/50 hover:bg-surface-2",
      )}
    >
      <Icon className="size-4 shrink-0 text-primary md:size-5" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-[0.8125rem] leading-tight font-semibold break-words text-foreground md:text-[0.9375rem]">
          {t(`${NS}.${capability.key}.title`)}
        </span>
        <span className="mt-0.5 block text-[0.8125rem] leading-snug text-muted-foreground max-md:hidden [@container(max-height:36rem)]:hidden">
          {t(`${NS}.${capability.key}.desc`)}
        </span>
      </span>
    </button>
  );
}

/**
 * The step that now plays: its title and text, changing with the scene, in a
 * polite live region. Every step of every capability sits in one grid cell, so
 * that the text is as tall as the longest and nothing under it moves when the
 * step or the capability changes. A capability without a demo shows its
 * sentence on a phone, where the buttons do not.
 */
function StepText({ cap, demo }: { cap: Capability; demo: DemoControl }) {
  const { t } = useTranslation();
  const steps = CAPABILITIES.flatMap((c) =>
    (c.demo?.scenes ?? []).flatMap((scene) => {
      const shown = scenePoint(c, scene);
      return shown ? [{ cap: c.key, key: shown.point.key }] : [];
    }),
  );
  const scene = cap.demo?.scenes[demo.sceneIndex];
  const now = scene ? scenePoint(cap, scene) : undefined;
  return (
    <div
      data-cap-text
      className="mt-3 grid min-w-0 md:mt-5 [&>*]:col-start-1 [&>*]:row-start-1"
    >
      {steps.map(({ cap: capKey, key }) => (
        <Step
          key={`${capKey}.${key}`}
          title={t(`${NS}.${capKey}.points.${key}.title`)}
          text={t(`${NS}.${capKey}.points.${key}.text`)}
          className="invisible"
          hidden
        />
      ))}
      <div aria-live="polite" aria-atomic="true">
        {now ? (
          <Step
            data-cap-scene={now.point.key}
            title={t(`${NS}.${cap.key}.points.${now.point.key}.title`)}
            text={t(`${NS}.${cap.key}.points.${now.point.key}.text`)}
          />
        ) : (
          <p className="text-[0.8125rem] leading-snug text-pretty text-muted-foreground md:hidden">
            {t(`${NS}.${cap.key}.desc`)}
          </p>
        )}
      </div>
    </div>
  );
}

function Step({
  title,
  text,
  className,
  hidden,
  ...rest
}: {
  title: string;
  text: string;
  className?: string;
  hidden?: boolean;
  "data-cap-scene"?: string;
}) {
  return (
    <div className={className} aria-hidden={hidden || undefined} {...rest}>
      <p className="text-[0.875rem] leading-snug font-semibold text-balance text-foreground md:text-lg">
        {title}
      </p>
      <p className="mt-1 text-[0.8125rem] leading-snug text-pretty text-muted-foreground md:mt-1.5 md:text-[0.9375rem] md:leading-relaxed">
        {text}
      </p>
    </div>
  );
}
