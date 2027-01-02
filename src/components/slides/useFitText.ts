import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

interface FitTextOptions {
  /**
   * Smallest font size (px). The floor that still guarantees a fit for the
   * most verbose caption in the corpus; below it the box scrolls as a last
   * resort so the deck layout can never break.
   */
  min?: number;
  /** Largest font size (px) — how big short captions are allowed to grow. */
  max?: number;
}

/**
 * Picks the largest font size in [min, max] at which `contentRef` still fits
 * inside `boxRef` — in both height and width. Re-fits when the box resizes
 * (window/dvh changes), once web fonts load, and whenever min/max change.
 *
 * The box must own a *definite* height (independent of its text), so the
 * result is stable: scaling the content never changes the box, so there is no
 * measure → grow → measure feedback loop.
 */
export function useFitText<
  B extends HTMLElement = HTMLDivElement,
  C extends HTMLElement = HTMLDivElement,
>({ min = 13, max = 24 }: FitTextOptions = {}) {
  const boxRef = useRef<B>(null);
  const contentRef = useRef<C>(null);
  const [fontSize, setFontSize] = useState(max);

  const fit = useCallback(() => {
    const box = boxRef.current;
    const content = contentRef.current;
    if (!box || !content) return;
    const maxH = box.clientHeight;
    const maxW = box.clientWidth;
    if (maxH <= 0 || maxW <= 0) return;

    const fits = (px: number) => {
      content.style.fontSize = `${px}px`;
      return content.scrollHeight <= maxH && content.scrollWidth <= maxW;
    };

    let best = min;
    if (fits(max)) {
      best = max;
    } else {
      // Binary search the largest size that fits — ~7 steps is sub-pixel.
      let lo = min;
      let hi = max;
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) {
          best = mid;
          lo = mid;
        } else {
          hi = mid;
        }
      }
    }
    // Down, never up: rounding up can cross the size at which a line wraps.
    best = Math.floor(best * 100) / 100;
    content.style.fontSize = `${best}px`;
    setFontSize(best);
  }, [min, max]);

  useLayoutEffect(() => {
    fit();
  }, [fit]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    // A ResizeObserver also reports the size it starts with, which the layout
    // effect above has just fitted: only a changed size needs another pass. It
    // watches the text as well as its box: a button or a font that lands after
    // the fit changes the text's height, not the box's.
    const seen = new Map<Element, string>();
    const observer = new ResizeObserver((entries) => {
      let moved = false;
      for (const { target, contentRect } of entries) {
        const size = `${contentRect.width}x${contentRect.height}`;
        const before = seen.get(target);
        if (before !== undefined && before !== size) moved = true;
        seen.set(target, size);
      }
      if (moved) fit();
    });
    observer.observe(box);
    if (contentRef.current) observer.observe(contentRef.current);
    let cancelled = false;
    // Web fonts shift text metrics — re-fit once they are ready.
    if (document.fonts && document.fonts.status !== "loaded") {
      void document.fonts.ready.then(() => {
        if (!cancelled) fit();
      });
    }
    // A font that a later slide or a button first asks for arrives after the
    // ones above: each batch that loads moves the text, so fit again.
    const onFonts = () => {
      if (!cancelled) fit();
    };
    document.fonts?.addEventListener("loadingdone", onFonts);
    return () => {
      cancelled = true;
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", onFonts);
    };
  }, [fit]);

  return { boxRef, contentRef, fontSize };
}
