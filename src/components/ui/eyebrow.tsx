import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Small mono UPPERCASE label above a heading, in the theme's accent tone. */
export function Eyebrow({
  as: Tag = "p",
  className,
  children,
}: {
  as?: "p" | "span" | "h2" | "h3";
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag
      className={cn(
        "font-mono text-[11px] font-semibold tracking-[0.14em] text-eyebrow uppercase md:text-xs",
        className,
      )}
    >
      {children}
    </Tag>
  );
}
