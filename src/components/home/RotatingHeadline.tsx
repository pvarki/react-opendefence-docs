import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useReducedMotion } from "@/components/reader/useReducedMotion";
import { cn } from "@/lib/utils";

const INTERVAL_MS = 3000;

/**
 * "Modern <situational awareness | instant messaging | …> to your unit." —
 * the middle line cycles so the heading says what the stack does.
 *
 * All items sit stacked in one grid cell, so the line is always as wide and
 * tall as the longest item and nothing below it jumps. The line is one row,
 * scaled down (never up) to fit the longest item in the current locale.
 *
 * The <h1> holds the whole list once, as one sentence (for search and
 * screen readers); reduced-motion users get a still
 * heading (WCAG 2.2.2). Hovering pauses the rotation.
 */
export function RotatingHeadline({ className }: { className?: string }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const items = t("home.titleItems", { returnObjects: true }) as string[];
  const prefix = t("home.titlePrefix");
  const suffix = t("home.titleSuffix");

  const [{ active, leaving }, setTurn] = useState({ active: 0, leaving: -1 });
  const [paused, setPaused] = useState(false);
  const count = items.length;

  useEffect(() => {
    if (reduced || paused || count < 2) return;
    const id = setInterval(() => {
      setTurn(({ active: n }) => ({ active: (n + 1) % count, leaving: n }));
    }, INTERVAL_MS);
    return () => clearInterval(id);
  }, [reduced, paused, count]);

  // Fit the rotating line to its box: scale = box width / widest item.
  const boxRef = useRef<HTMLSpanElement>(null);
  const scaleRef = useRef(1);
  const [fit, setFit] = useState(1);
  const itemsKey = items.join("|");
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      const kids = Array.from(box.children) as HTMLElement[];
      const widest = Math.max(0, ...kids.map((k) => k.offsetWidth));
      if (!widest) return;
      const natural = widest / scaleRef.current;
      scaleRef.current = Math.min(1, box.clientWidth / natural);
      setFit(scaleRef.current);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [itemsKey]);

  return (
    <div
      className={cn(
        "text-[40px] leading-[1.04] font-semibold tracking-[-0.035em] text-foreground md:text-[64px]",
        className,
      )}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
    >
      {/* The heading is the sentence alone: search results, outlines and
          screen readers read it, not the stacked words drawn below. */}
      <h1 className="sr-only">
        {prefix} {items.join(", ")} {suffix}
      </h1>
      <span aria-hidden className="block">
        <span className="block">{prefix}</span>
        <span
          ref={boxRef}
          className="grid justify-items-start py-[0.06em]"
          style={{ fontSize: `${fit}em` }}
        >
          {items.map((item, n) => (
            <span
              key={item}
              className={cn(
                "hero-word col-start-1 row-start-1 whitespace-nowrap",
                n === active
                  ? "hero-word-in"
                  : n === leaving
                    ? "hero-word-out"
                    : "invisible",
              )}
            >
              {item}
            </span>
          ))}
        </span>
        <span className="block">{suffix}</span>
      </span>
    </div>
  );
}
