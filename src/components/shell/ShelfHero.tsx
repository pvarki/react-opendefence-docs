import type { ReactNode } from "react";
import { PAGE_FRAME } from "@/lib/pageFrame";
import { ShelfIndicator } from "@/components/shell/ShelfIndicator";
import { Eyebrow } from "@/components/ui/eyebrow";
import { cn } from "@/lib/utils";

export function ShelfHero({
  eyebrow,
  title,
  subtitle,
  className,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn(PAGE_FRAME, "pt-6 md:pt-14", className)}>
      <ShelfIndicator className="-ml-1 mb-3 md:hidden" />
      {eyebrow && <Eyebrow className="mb-3">{eyebrow}</Eyebrow>}
      <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.03em] break-words text-foreground md:text-[40px]">
        {title}
      </h1>
      {subtitle && (
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground md:mt-3 md:text-[17px]">
          {subtitle}
        </p>
      )}
    </header>
  );
}
