import { useTranslation } from "react-i18next";
import { Download, MonitorSmartphone, Share, SquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { usePwaInstall } from "@/lib/pwa/install";
import { cn } from "@/lib/utils";

/**
 * "Install this site as an app" — the native prompt button on Chromium,
 * manual steps on iOS/iPadOS Safari (Add to Home Screen) and desktop Safari
 * (Add to Dock), nothing when already installed or unsupported.
 *
 * `card` is the home-page panel; `compact` fits the settings menu; `row` is
 * one line with an icon, for the intro modal's last slide.
 */
export function PwaInstallPrompt({
  variant = "compact",
  className,
}: {
  variant?: "card" | "compact" | "row";
  className?: string;
}) {
  const { t } = useTranslation();
  const { canInstall, showIosHint, showMacHint, install } = usePwaInstall();

  if (!canInstall && !showIosHint && !showMacHint) return null;

  const action = canInstall ? (
    <Button
      size={variant === "card" ? "lg" : "sm"}
      className="shrink-0"
      onClick={() => void install()}
    >
      <Download />
      {t("pwa.install")}
    </Button>
  ) : (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      {showIosHint ? (
        <Share className="size-4 shrink-0 text-primary" aria-hidden />
      ) : (
        <SquarePlus className="size-4 shrink-0 text-primary" aria-hidden />
      )}
      {t(showIosHint ? "pwa.iosHint" : "pwa.macHint")}
    </p>
  );

  if (variant === "row") {
    return (
      <div
        className={cn(
          "flex items-center gap-3 rounded-xl border border-border bg-surface p-3",
          className,
        )}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-primary">
          <MonitorSmartphone className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">
            {t("pwa.title")}
          </p>
          {canInstall ? (
            <p className="text-xs text-muted-foreground">{t("pwa.eyebrow")}</p>
          ) : (
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
              {t(showIosHint ? "pwa.iosHint" : "pwa.macHint")}
            </p>
          )}
        </div>
        {canInstall && (
          <Button size="sm" className="shrink-0" onClick={() => void install()}>
            <Download />
            {t("pwa.install")}
          </Button>
        )}
      </div>
    );
  }

  if (variant === "compact") {
    return (
      <div
        className={cn(
          "rounded-lg border border-border bg-background p-3",
          className,
        )}
      >
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t("pwa.lead")}
        </p>
        <div className="mt-2">{action}</div>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="pwa-install-title"
      className={cn(
        "relative isolate flex flex-col gap-5 overflow-hidden rounded-2xl border border-border bg-surface p-5 md:flex-row md:items-center md:gap-8 md:p-8",
        className,
      )}
    >
      {/* accent glow behind the icon */}
      <div
        aria-hidden
        className="absolute -top-24 -left-24 -z-10 size-72 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--od-eyebrow)_18%,transparent),transparent)]"
      />
      <span className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-primary">
        <MonitorSmartphone className="size-7" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <Eyebrow>{t("pwa.eyebrow")}</Eyebrow>
        <h2
          id="pwa-install-title"
          className="mt-1.5 text-xl font-semibold tracking-[-0.02em] text-foreground md:text-2xl"
        >
          {t("pwa.title")}
        </h2>
        <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-pretty text-muted-foreground md:text-base">
          {t("pwa.lead")}
        </p>
      </div>
      <div className="md:max-w-64">{action}</div>
    </section>
  );
}
