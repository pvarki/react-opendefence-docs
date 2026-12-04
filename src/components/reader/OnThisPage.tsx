import { useEffect, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { AlignLeft, ListOrdered } from "lucide-react";
import type { Heading } from "@shared/content-schema";
import type { DeckState } from "@/components/reader/paneContext";
import { cn } from "@/lib/utils";

/** How far below the pane's top a heading counts as the one being read. */
const SPY_OFFSET = 96;

const ROW =
  "-ml-px flex w-full gap-2.5 border-l py-1.5 pr-1 pl-3.5 text-left text-[13px] leading-snug transition-colors focus-visible:text-foreground focus-visible:outline-none";
const ROW_ON = "border-primary font-medium text-primary";
const ROW_OFF =
  "border-transparent text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground";

/**
 * The right-hand rail of a wide screen. A step guide lists its steps and
 * follows the deck (a click jumps to the step); an article lists its
 * headings and follows the scroll.
 */
export function OnThisPage({
  steps,
  deck,
  headings,
  scrollRef,
  className,
}: {
  /** The guide's step titles, in order. */
  steps?: string[];
  deck?: DeckState;
  headings: Heading[];
  scrollRef: RefObject<HTMLElement | null>;
  className?: string;
}) {
  const { t } = useTranslation();

  if (steps && steps.length > 1) {
    return (
      <Rail
        label={t("reader.steps")}
        icon={<ListOrdered className="size-3.5" aria-hidden />}
        className={className}
      >
        {steps.map((title, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => deck?.goTo(i)}
              aria-current={deck?.selected === i ? "step" : undefined}
              className={cn(ROW, deck?.selected === i ? ROW_ON : ROW_OFF)}
            >
              <span
                className={cn(
                  "w-4 shrink-0 text-right tabular-nums",
                  deck?.selected === i ? "text-primary" : "text-subtle",
                )}
              >
                {i + 1}
              </span>
              <span className="min-w-0">{title}</span>
            </button>
          </li>
        ))}
      </Rail>
    );
  }

  if (headings.length > 1) {
    return (
      <HeadingRail
        headings={headings}
        scrollRef={scrollRef}
        label={t("reader.onThisPage")}
        className={className}
      />
    );
  }
  return null;
}

function Rail({
  label,
  icon,
  className,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <nav aria-label={label} className={className}>
      <p className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-foreground">
        {icon}
        {label}
      </p>
      <ol className="border-l border-border">{children}</ol>
    </nav>
  );
}

function HeadingRail({
  headings,
  scrollRef,
  label,
  className,
}: {
  headings: Heading[];
  scrollRef: RefObject<HTMLElement | null>;
  label: string;
  className?: string;
}) {
  const [active, setActive] = useState(headings[0]?.id);

  // The heading being read: the last one scrolled past the pane's top.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const onScroll = () => {
      const top = root.getBoundingClientRect().top + SPY_OFFSET;
      let current = headings[0]?.id;
      for (const h of headings) {
        const el = find(root, h.id);
        if (el && el.getBoundingClientRect().top <= top) current = h.id;
      }
      setActive(current);
    };
    onScroll();
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => root.removeEventListener("scroll", onScroll);
  }, [headings, scrollRef]);

  return (
    <Rail
      label={label}
      icon={<AlignLeft className="size-3.5" aria-hidden />}
      className={className}
    >
      {headings.map((h) => (
        <li key={h.id}>
          <button
            type="button"
            onClick={() => {
              const root = scrollRef.current;
              const el = root && find(root, h.id);
              el?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            aria-current={active === h.id ? "location" : undefined}
            className={cn(
              ROW,
              h.depth === 3 && "pl-6",
              active === h.id ? ROW_ON : ROW_OFF,
            )}
          >
            {h.text}
          </button>
        </li>
      ))}
    </Rail>
  );
}

/** By id within this pane: neighbour panes carry headings with the same ids. */
function find(root: HTMLElement, id: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
}
