import type { CSSProperties } from "react";

/** Inline custom properties (`--d`, `--t`, ...) as a style object. */
export const css = (vars: Record<string, string | number>) =>
  vars as CSSProperties;
