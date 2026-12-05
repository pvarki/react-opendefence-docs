import { useEffect, useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Check, CircleAlert, CloudDownload, X } from "lucide-react";
import { DEFAULT_LOCALE } from "@shared/content-schema";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  checkOffline,
  dismissOfflineBanner,
  offlineBannerDismissed,
  offlineSupported,
  openOfflineSync,
  useOfflineSync,
} from "@/lib/pwa/offlineSync";
import { formatBytes } from "@/lib/pwa/offlineFormat";
import { useOnline } from "@/lib/pwa/useOnline";
import { IS_STANDALONE } from "@/lib/standalone";
import { cn } from "@/lib/utils";
import { OfflineProgress } from "./OfflineProgress";

/** Shows the banner in a browser tab too: for testing it without installing. */
const FORCE_KEY = "od-offline-banner";

function installedOrForced(): boolean {
  if (IS_STANDALONE) return true;
  try {
    return localStorage.getItem(FORCE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Top-of-screen nudge in the installed app: its guides' pictures and files
 * are not all on the device yet, so offer to download them (the dialog does
 * the work). While a sync runs with the dialog closed, it shows the
 * progress; when it ends, the outcome.
 */
export function OfflineBanner() {
  const { t, i18n } = useTranslation();
  const params = useParams({ strict: false });
  const locale = params.locale ?? DEFAULT_LOCALE;
  const online = useOnline();
  const { status, sync } = useOfflineSync(locale);
  const [enabled] = useState(() => offlineSupported() && installedOrForced());
  const [dismissed, setDismissed] = useState(false);
  /** The finished sync whose "ready" message has had its time. */
  const [doneSeen, setDoneSeen] = useState<number>();

  // Look once the app has settled, and again when the connection is back.
  useEffect(() => {
    if (!enabled || !online) return;
    const id = setTimeout(() => void checkOffline(locale), 1500);
    return () => clearTimeout(id);
  }, [enabled, online, locale]);

  // "Ready offline" for a few seconds after a sync, then out of the way.
  const doneAt = sync.phase === "done" ? sync.at : undefined;
  useEffect(() => {
    if (doneAt === undefined) return;
    const id = setTimeout(() => setDoneSeen(doneAt), 6000);
    return () => clearTimeout(id);
  }, [doneAt]);

  if (!enabled) return null;

  const lang = i18n.language || locale;
  let content: React.ReactNode = null;
  let value: number | undefined;

  if (sync.phase === "syncing" || sync.phase === "checking") {
    // Of everything, like the dialog: what was there plus what came since.
    const done = sync.phase === "syncing" ? sync.doneBytes : 0;
    const fraction = status?.totalBytes
      ? (status.totalBytes - status.missingBytes + done) / status.totalBytes
      : 0;
    value = fraction;
    content = (
      <>
        <Spinner className="size-4 shrink-0 text-eyebrow" aria-hidden />
        <p className="min-w-0 truncate font-medium text-foreground">
          {t("offline.banner.syncing")}
        </p>
        <span className="mr-auto shrink-0 text-muted-foreground tabular-nums">
          {/* No numbers for another language's sync. */}
          {status &&
            new Intl.NumberFormat(lang, { style: "percent" }).format(
              Math.floor(fraction * 100) / 100,
            )}
        </span>
        <Button size="sm" variant="ghost" onClick={openOfflineSync}>
          {t("offline.banner.show")}
        </Button>
      </>
    );
  } else if (sync.phase === "done" && doneSeen !== sync.at) {
    content = (
      <>
        <Check className="size-4 shrink-0 text-success" aria-hidden />
        <p className="min-w-0 flex-1 leading-snug font-medium text-foreground">
          {t("offline.banner.done")}
        </p>
      </>
    );
  } else if (sync.phase === "failed") {
    content = (
      <>
        <CircleAlert className="size-4 shrink-0 text-warning" aria-hidden />
        <p className="min-w-0 flex-1 leading-snug text-foreground">
          {t("offline.banner.failed")}
        </p>
        <Button size="sm" variant="ghost" onClick={openOfflineSync}>
          {t("offline.banner.show")}
        </Button>
      </>
    );
  } else if (
    sync.phase === "idle" &&
    online &&
    status &&
    status.missing.length > 0 &&
    !dismissed &&
    !offlineBannerDismissed(status)
  ) {
    content = (
      <>
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-gold/30 bg-brand text-gold">
          <CloudDownload className="size-4" aria-hidden />
        </span>
        <p className="min-w-0 flex-1 leading-snug">
          <span className="font-medium text-foreground">
            {t("offline.banner.title")}
          </span>
          <span className="hidden text-muted-foreground sm:inline">
            {" "}
            {t("offline.banner.body", {
              size: formatBytes(status.missingBytes, lang),
            })}
          </span>
        </p>
        <Button
          size="sm"
          onClick={openOfflineSync}
          className="shrink-0 rounded-lg"
        >
          {t("offline.banner.sync")}
        </Button>
        <button
          type="button"
          aria-label={t("offline.banner.dismiss")}
          onClick={() => {
            dismissOfflineBanner(status);
            setDismissed(true);
          }}
          className="-mr-1 flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <X className="size-4" />
        </button>
      </>
    );
  }

  if (!content) return null;

  return (
    <div
      role="region"
      aria-label={t("offline.banner.label")}
      className="relative shrink-0 animate-in border-b border-border bg-[linear-gradient(90deg,color-mix(in_oklab,var(--od-brand)_55%,var(--od-bg)),var(--od-surface)_70%)] duration-300 fade-in slide-in-from-top-2"
    >
      <div
        className={cn(
          "mx-auto flex min-h-12 max-w-screen-2xl items-center gap-3 px-3 py-1.5 text-sm md:px-6",
        )}
      >
        {content}
      </div>
      {value !== undefined && (
        <OfflineProgress
          thin
          active
          value={value}
          className="absolute inset-x-0 bottom-0 rounded-none"
        />
      )}
    </div>
  );
}
