import { cn } from "@/lib/utils";

/**
 * The sync's progress bar: the brand's pink running into its gold, with a
 * sheen while it moves. `thin` is the banner's hairline.
 */
export function OfflineProgress({
  value,
  active,
  thin,
  label,
  className,
}: {
  /** 0–1. */
  value: number;
  active: boolean;
  thin?: boolean;
  label?: string;
  className?: string;
}) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label={label}
      className={cn(
        "relative overflow-hidden rounded-full bg-foreground/10",
        thin ? "h-0.5" : "h-2.5",
        className,
      )}
    >
      <div
        className="absolute inset-y-0 left-0 overflow-hidden rounded-full bg-gradient-to-r from-eyebrow to-gold transition-[width] duration-300 ease-out"
        style={{ width: `${Math.max(percent, active ? 2 : 0)}%` }}
      >
        {active && <div className="offline-progress-sheen absolute inset-0" />}
      </div>
    </div>
  );
}
