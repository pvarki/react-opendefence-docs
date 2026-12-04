import { useTranslation } from "react-i18next";
import {
  useTextScaleIndex,
  setTextScaleIndex,
  TEXT_SCALE_STEPS,
} from "@/lib/textScale";
import { cn } from "@/lib/utils";

// Fixed px so the preview sizes ignore the text scale.
const PREVIEW_PX = [12, 14, 17, 20];

/** Four "A"s growing in size; the page itself is the live preview. */
export function TextSizeControl({ big }: { big?: boolean }) {
  const { t } = useTranslation();
  const index = useTextScaleIndex();

  return (
    <div
      role="radiogroup"
      aria-label={t("textSize.label")}
      className="grid grid-cols-4 gap-1 rounded-lg border border-border bg-background p-1"
    >
      {TEXT_SCALE_STEPS.map((step, i) => (
        <button
          key={step}
          type="button"
          role="radio"
          aria-checked={i === index}
          aria-label={`${t(`textSize.steps.${i}`)} (${Math.round(step * 100)} %)`}
          onClick={() => setTextScaleIndex(i)}
          className={cn(
            "flex items-center justify-center rounded-md leading-none font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
            big ? "h-11" : "h-9",
            i === index
              ? "bg-primary/12 text-primary ring-1 ring-primary/40"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
          style={{ fontSize: PREVIEW_PX[i] }}
        >
          A
        </button>
      ))}
    </div>
  );
}
