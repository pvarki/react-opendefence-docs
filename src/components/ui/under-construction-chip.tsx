import { Construction } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

/**
 * The site's one Under construction mark: book cards, the home section.
 * `large` is for pages whose text is never under 13 px (the capability pages).
 */
export function UnderConstructionChip({
  className,
  large,
}: {
  className?: string;
  large?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-1 rounded-sm bg-warning px-1.5 py-0.5 font-mono leading-none font-bold text-warning-foreground uppercase",
        large
          ? "text-[0.8125rem] tracking-normal"
          : "text-[10px] tracking-wide",
        className,
      )}
    >
      <Construction className={large ? "size-3.5" : "size-3"} aria-hidden />
      {t("reader.underConstruction.title")}
    </span>
  );
}
