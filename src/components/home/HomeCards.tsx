import type { ReactNode } from "react";
import { ArrowRight, ChevronRight, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Eyebrow } from "@/components/ui/eyebrow";
import { withBase } from "@/lib/base";
import { cn } from "@/lib/utils";
import { HomeLink, type HomeTarget } from "./HomeLink";

/** Whole card is the link; hover lifts the surface and nudges the arrow. */
const CARD =
  "group flex h-full flex-col rounded-xl border border-border bg-surface transition-colors duration-150 hover:border-primary/50 hover:bg-surface-2";

/** Text link with an arrow that nudges 3px on hover (of itself or its card). */
export function ArrowLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-sm font-medium text-primary",
        className,
      )}
    >
      {children}
      <ArrowRight
        className="size-3.5 transition-transform duration-150 group-hover:translate-x-[3px]"
        aria-hidden
      />
    </span>
  );
}

/** The capabilities band's title, as large as the other section headings. */
export const BIG_TITLE =
  "text-[26px] leading-tight font-semibold tracking-[-0.025em] text-foreground md:text-[32px]";

/**
 * Eyebrow (optional) + title on the left, an optional "see all" text link on the right.
 * `sub` is one line under the title.
 */
export function SectionHeader({
  id,
  eyebrow,
  title,
  sub,
  action,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 md:mb-8">
      <div>
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h2
          id={id}
          className={cn(
            "text-[26px] leading-tight font-semibold tracking-[-0.025em] text-foreground md:text-[32px]",
            eyebrow && "mt-2",
          )}
        >
          {title}
        </h2>
        {sub && (
          <p className="mt-2 text-base text-muted-foreground md:text-[17px]">
            {sub}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

/**
 * Quick-start step: icon tile, title, one sentence, text link. A compact row
 * on mobile. The order is carried by the surrounding <ol>, not by numbers.
 */
export function StepCard({
  locale,
  target,
  icon: Icon,
  title,
  description,
  cta,
}: {
  locale: string;
  target: HomeTarget;
  icon: LucideIcon;
  title: string;
  description: string;
  cta: string;
}) {
  return (
    <HomeLink
      locale={locale}
      target={target}
      className={cn(
        CARD,
        "flex-row items-start gap-4 p-4 md:flex-col md:gap-0 md:p-6",
      )}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 transition-colors duration-150 group-hover:bg-primary/15 md:size-11">
        <Icon className="size-5 text-primary" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 md:mt-5 md:flex md:w-full md:flex-1 md:flex-col">
        <span className="block text-[15px] font-semibold text-foreground md:text-[17px]">
          {title}
        </span>
        <span className="mt-1 block text-sm leading-relaxed text-muted-foreground md:mt-2">
          {description}
        </span>
        <ArrowLabel className="mt-3 md:mt-auto md:pt-6">{cta}</ArrowLabel>
      </span>
    </HomeLink>
  );
}

/**
 * Product card: eyebrow, title, one sentence, divider, text link. On phones
 * a list row instead — mark, title and sentence, chevron — so four apps read
 * at a glance rather than as squeezed half-width cards.
 */
export function ProductCard({
  locale,
  target,
  eyebrow,
  title,
  description,
  logo,
  icon: Icon,
  cta,
}: {
  locale: string;
  target: HomeTarget;
  eyebrow: string;
  title: string;
  description: string;
  /** Brand mark from public/images/; falls back to `icon` in a tile. */
  logo?: string;
  icon: LucideIcon;
  cta: string;
}) {
  const { t } = useTranslation();
  const mark = (className: string) =>
    logo ? (
      <img
        src={withBase(logo)}
        alt={t("common.logo", { name: title })}
        aria-hidden
        loading="lazy"
        className={cn("shrink-0 object-contain", className)}
      />
    ) : (
      <span
        className={cn(
          "flex shrink-0 items-center justify-center rounded-lg border border-border bg-background",
          className,
        )}
      >
        <Icon className="size-5 text-primary" aria-hidden />
      </span>
    );

  return (
    <HomeLink
      locale={locale}
      target={target}
      className={cn(
        CARD,
        "flex-row items-center gap-3.5 p-3.5 sm:flex-col sm:items-stretch sm:gap-0 sm:p-5 md:p-6",
      )}
    >
      {mark("size-11 sm:hidden")}
      <span className="min-w-0 flex-1 sm:flex sm:flex-col">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <Eyebrow as="span" className="hidden sm:block">
              {eyebrow}
            </Eyebrow>
            <span className="block text-[15px] leading-snug font-semibold text-foreground sm:mt-1.5 md:text-[17px]">
              {title}
            </span>
          </span>
          {mark("hidden size-11 sm:flex")}
        </span>
        <span className="mt-0.5 block text-sm leading-snug text-muted-foreground sm:mt-2 sm:flex-1 sm:leading-relaxed">
          {description}
        </span>
        <span className="mt-5 hidden border-t border-border pt-4 sm:block">
          <ArrowLabel>{cta}</ArrowLabel>
        </span>
      </span>
      <ChevronRight
        className="size-4 shrink-0 text-subtle transition-colors duration-150 group-hover:text-primary sm:hidden"
        aria-hidden
      />
    </HomeLink>
  );
}

export interface RoleLink {
  label: string;
  target: HomeTarget;
}

/**
 * "Browse by role" column: icon + title, three links, an "all" link. On
 * phones each role is a card of full-width rows — real tap targets, no
 * half-width columns that wrap every label.
 */
export function RoleColumn({
  locale,
  icon: Icon,
  title,
  links,
  all,
}: {
  locale: string;
  icon: LucideIcon;
  title: string;
  links: RoleLink[];
  all: RoleLink;
}) {
  const row =
    "flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 transition-colors duration-150 max-md:hover:bg-surface-2 md:inline-flex md:px-0 md:py-1";
  return (
    <div className="rounded-xl border border-border bg-surface p-1.5 md:rounded-none md:border-0 md:bg-transparent md:p-0">
      <h3 className="flex items-center gap-2 px-3 pt-2.5 pb-1.5 text-[15px] font-semibold text-foreground md:p-0 md:text-base">
        <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 md:size-auto md:bg-transparent">
          <Icon className="size-4 text-primary" aria-hidden />
        </span>
        {title}
      </h3>
      <ul className="md:mt-3 md:space-y-1">
        {links.map((l) => (
          <li key={l.label}>
            <HomeLink
              locale={locale}
              target={l.target}
              className={cn(
                row,
                "group text-[15px] text-foreground/90 hover:text-foreground md:text-sm md:text-muted-foreground",
              )}
            >
              {l.label}
              <ChevronRight
                className="size-4 shrink-0 text-subtle transition-colors group-hover:text-primary md:hidden"
                aria-hidden
              />
            </HomeLink>
          </li>
        ))}
      </ul>
      <div className="mx-3 mt-1 border-t border-border md:hidden" />
      <HomeLink
        locale={locale}
        target={all.target}
        className={cn(row, "group mt-1 md:mt-3")}
      >
        <ArrowLabel>{all.label}</ArrowLabel>
      </HomeLink>
    </div>
  );
}
