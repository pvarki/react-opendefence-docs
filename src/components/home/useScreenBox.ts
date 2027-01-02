import { useLayoutEffect, useState, type RefObject } from "react";
import type { ScreenBox } from "./stageView";

/**
 * What a phone screen on the stage must keep clear of, measured: the shot's
 * label above and the banner's text below. Null until measured.
 */
export function useScreenBox(
  root: RefObject<HTMLElement | null>,
  on: boolean,
): ScreenBox | null {
  const [box, setBox] = useState<ScreenBox | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    const stage = el?.closest<HTMLElement>("[data-pb-stage]");
    const panel = stage?.parentElement?.querySelector("[data-pb-panel]");
    if (!on || !el || !stage || !panel) return;
    const measure = () => {
      // Offsets, not client rects: the label may be moving in.
      const labels = [...el.querySelectorAll<HTMLElement>("li[data-pb-label]")];
      const s = stage.getBoundingClientRect();
      const title = panel.querySelector("h3")!.getBoundingClientRect();
      // The words' own right edge: their box is wider than they are.
      const words = document.createRange();
      const text = [
        ...panel.querySelectorAll('h3, [aria-hidden="false"] p'),
      ].flatMap((node) => {
        words.selectNodeContents(node);
        return [...words.getClientRects()].map((r) => r.right);
      });
      setBox({
        w: stage.clientWidth,
        h: stage.clientHeight,
        // The labels hang from their place.
        labelBottom: Math.max(
          0,
          ...labels.map((l) => l.offsetTop + l.offsetHeight),
        ),
        textTop: title.top - s.top,
        textRight: Math.max(0, ...text) - s.left,
      });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(stage);
    watch.observe(panel);
    void document.fonts?.ready.then(measure);
    return () => watch.disconnect();
  }, [root, on]);
  return box;
}
