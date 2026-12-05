import { useEffect, useRef, useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  Check,
  CircleAlert,
  CloudDownload,
  CloudOff,
  HardDrive,
  X,
} from "lucide-react";
import { DEFAULT_LOCALE } from "@shared/content-schema";
import { TopoBackground } from "@/components/home/TopoBackground";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Spinner } from "@/components/ui/spinner";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  OPEN_OFFLINE_EVENT,
  cancelOfflineSync,
  checkOffline,
  offlineSupported,
  resetOfflineSync,
  startOfflineSync,
  useOfflineSync,
} from "@/lib/pwa/offlineSync";
import {
  estimateLeft,
  formatBytes,
  formatDuration,
} from "@/lib/pwa/offlineFormat";
import { useOnline } from "@/lib/pwa/useOnline";
import { cn } from "@/lib/utils";
import { OfflineProgress } from "./OfflineProgress";

type View =
  | "checking"
  | "unavailable"
  | "ready"
  | "start"
  | "syncing"
  | "done"
  | "failed";

/**
 * "Use offline": what of this language's guides is on the device, and a
 * download of the rest with its progress. A dialog on desktop, a bottom sheet
 * on phones; opened from the offline banner and the settings menu.
 */
export function OfflineSyncDialog() {
  const { t, i18n } = useTranslation();
  const params = useParams({ strict: false });
  const locale = params.locale ?? DEFAULT_LOCALE;
  const lang = i18n.language || locale;
  const isMobile = useIsMobile();
  const online = useOnline();
  const { status, sync } = useOfflineSync(locale);

  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState(false);
  const [free, setFree] = useState<number>();
  /** A service worker is active: its install stored the app, search and pages. */
  const [appReady, setAppReady] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const primaryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onOpen = () => {
      setChecked(false);
      setOpen(true);
    };
    window.addEventListener(OPEN_OFFLINE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_OFFLINE_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    void checkOffline(locale).finally(() => setChecked(true));
    void navigator.storage
      ?.estimate?.()
      .then(({ quota, usage }) => {
        if (quota !== undefined && usage !== undefined) setFree(quota - usage);
      })
      .catch(() => {});
  }, [open, locale]);

  useEffect(() => {
    if (!open || !offlineSupported()) return;
    let live = true;
    // Stays pending while the worker installs, and for good if that fails.
    void navigator.serviceWorker.ready.then(() => live && setAppReady(true));
    return () => {
      live = false;
    };
  }, [open]);

  // A clock for the time-left estimate.
  useEffect(() => {
    if (sync.phase !== "syncing") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [sync.phase]);

  const view: View =
    sync.phase === "syncing" || sync.phase === "checking"
      ? "syncing"
      : sync.phase === "done"
        ? "done"
        : sync.phase === "failed"
          ? "failed"
          : !status
            ? checked
              ? "unavailable"
              : "checking"
            : status.missing.length === 0
              ? "ready"
              : "start";

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    // A finished sync's screen has been seen: next time, the start screen.
    if (!next && (view === "done" || view === "failed")) resetOfflineSync();
  };

  const start = () => void startOfflineSync(locale);
  const size = (bytes: number) => formatBytes(bytes, lang);

  // Device-wide totals: what was there before this sync, plus its progress.
  const syncing = sync.phase === "syncing" ? sync : null;
  const totalFiles = status?.totalFiles ?? 0;
  const totalBytes = status?.totalBytes ?? 0;
  const haveFiles = status
    ? totalFiles - status.missing.length + (syncing?.doneFiles ?? 0)
    : 0;
  const haveBytes = status
    ? totalBytes - status.missingBytes + (syncing?.doneBytes ?? 0)
    : 0;
  const mediaThere = view === "done" || view === "ready";
  const fraction = mediaThere ? 1 : totalBytes ? haveBytes / totalBytes : 0;
  const left = syncing
    ? estimateLeft(
        syncing.doneBytes,
        syncing.totalBytes,
        now - syncing.startedAt,
      )
    : undefined;

  const allThere = mediaThere && appReady;

  const badge = (
    <div
      className={cn(
        "relative flex size-14 items-center justify-center rounded-2xl border shadow-lg shadow-black/40",
        allThere
          ? "border-success/40 bg-success/15 text-success"
          : view === "failed"
            ? "border-warning/40 bg-warning/15 text-warning"
            : "border-gold/30 bg-brand text-gold",
      )}
    >
      {allThere ? (
        <Check className="size-7" strokeWidth={2.5} />
      ) : view === "failed" ? (
        <CircleAlert className="size-7" />
      ) : !online ? (
        <CloudOff className="size-7" />
      ) : (
        <CloudDownload
          className={cn("size-7", view === "syncing" && "animate-pulse")}
        />
      )}
    </div>
  );

  const title = allThere
    ? t("offline.dialog.doneTitle")
    : view === "failed"
      ? t("offline.dialog.failedTitle")
      : t("offline.dialog.title");
  const description = allThere
    ? t("offline.dialog.doneBody")
    : view === "failed" && sync.phase === "failed"
      ? sync.failed
        ? t("offline.dialog.failedBody", { count: sync.failed })
        : t("offline.dialog.unavailable")
      : view === "unavailable"
        ? t("offline.dialog.unavailable")
        : t("offline.dialog.body");

  const hero = (
    <div className="relative overflow-hidden border-b border-border px-5 py-5 md:px-6">
      <TopoBackground />
      <div className="relative flex items-center gap-4">
        {badge}
        <p className="font-mono text-[11px] tracking-[0.14em] text-eyebrow uppercase">
          {t("offline.dialog.eyebrow")}
        </p>
      </div>
    </div>
  );

  const rows: {
    label: string;
    value: string;
    state: "ready" | "busy" | "todo";
  }[] = [
    {
      label: t("offline.dialog.app"),
      value: appReady ? t("offline.dialog.ready") : "…",
      state: appReady ? "ready" : "busy",
    },
    {
      label: t("offline.dialog.pages"),
      value: appReady ? t("offline.dialog.ready") : "…",
      state: appReady ? "ready" : "busy",
    },
    {
      label: t("offline.dialog.media"),
      value: mediaThere
        ? t("offline.dialog.ready")
        : status
          ? t("offline.dialog.files", { done: haveFiles, total: totalFiles })
          : "…",
      state: mediaThere ? "ready" : view === "syncing" ? "busy" : "todo",
    },
  ];

  const checklist = (
    <ul className="divide-y divide-border rounded-xl border border-border bg-surface/60">
      {rows.map((row) => (
        <li
          key={row.label}
          className="flex items-center gap-3 px-3.5 py-2.5 text-sm"
        >
          <span
            className={cn(
              "flex size-5 shrink-0 items-center justify-center rounded-full",
              row.state === "ready" && "bg-success/20 text-success",
              row.state === "busy" && "text-eyebrow",
              row.state === "todo" && "border border-border text-subtle",
            )}
          >
            {row.state === "ready" ? (
              <Check className="size-3" strokeWidth={3} />
            ) : row.state === "busy" ? (
              <Spinner className="size-4" aria-hidden />
            ) : null}
          </span>
          <span className="flex-1 text-foreground">{row.label}</span>
          <span
            className={cn(
              "text-[13px] tabular-nums",
              row.state === "ready" ? "text-success" : "text-muted-foreground",
            )}
          >
            {row.value}
          </span>
        </li>
      ))}
    </ul>
  );

  const progress = status && !mediaThere && view !== "unavailable" && (
    <div aria-live="polite">
      <div className="flex items-end justify-between gap-3">
        <p className="text-4xl leading-none font-semibold tracking-tight tabular-nums">
          {Math.floor(fraction * 100)}
          <span className="ml-0.5 text-xl text-muted-foreground">%</span>
        </p>
        <p className="text-[13px] text-muted-foreground tabular-nums">
          {t("offline.dialog.bytes", {
            done: size(haveBytes),
            total: size(totalBytes),
          })}
        </p>
      </div>
      <OfflineProgress
        className="mt-3"
        value={fraction}
        active={view === "syncing"}
        label={t("offline.dialog.media")}
      />
      <p className="mt-2 flex min-h-5 items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>
          {view === "syncing"
            ? sync.phase === "checking"
              ? t("offline.dialog.checking")
              : left !== undefined
                ? t("offline.dialog.eta", { time: formatDuration(left, lang) })
                : t("offline.dialog.starting")
            : t("offline.dialog.toDownload", {
                size: size(status.missingBytes),
              })}
        </span>
        {free !== undefined && (
          <span className="flex items-center gap-1.5">
            <HardDrive className="size-3.5" aria-hidden />
            {t("offline.dialog.free", { size: size(free) })}
          </span>
        )}
      </p>
    </div>
  );

  const note =
    !online && !allThere ? (
      <p className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[13px] text-foreground">
        <CloudOff className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
        {t("offline.dialog.offline")}
      </p>
    ) : view === "syncing" ? (
      <p className="text-xs text-subtle">{t("offline.dialog.keepOpen")}</p>
    ) : null;

  const text = (
    <div className="space-y-5">
      <div>
        {isMobile ? (
          <DrawerTitle className="text-xl font-semibold tracking-tight">
            {title}
          </DrawerTitle>
        ) : (
          <DialogTitle className="text-xl font-semibold tracking-tight">
            {title}
          </DialogTitle>
        )}
        {isMobile ? (
          <DrawerDescription className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            {description}
          </DrawerDescription>
        ) : (
          <DialogDescription className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            {description}
          </DialogDescription>
        )}
      </div>
      {view === "checking" ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner aria-hidden />
          {t("offline.dialog.checking")}
        </p>
      ) : view !== "unavailable" ? (
        <>
          {progress}
          {checklist}
        </>
      ) : null}
      {note}
    </div>
  );

  const secondary =
    view === "syncing"
      ? { label: t("offline.dialog.stop"), onClick: cancelOfflineSync }
      : view === "start" || view === "failed"
        ? {
            label: t("offline.dialog.notNow"),
            onClick: () => handleOpenChange(false),
          }
        : null;
  const primary =
    view === "syncing"
      ? {
          label: t("offline.dialog.hide"),
          onClick: () => handleOpenChange(false),
        }
      : view === "start"
        ? {
            label: t("offline.dialog.start", {
              size: size(status?.missingBytes ?? 0),
            }),
            onClick: start,
            disabled: !online,
          }
        : view === "failed"
          ? {
              label: t("offline.dialog.retry"),
              onClick: start,
              disabled: !online,
            }
          : {
              label: t("offline.dialog.close"),
              onClick: () => handleOpenChange(false),
            };

  const actions = (
    <div className={cn("flex gap-2", !isMobile && "justify-end")}>
      {secondary && (
        <Button
          variant="ghost"
          size="lg"
          onClick={secondary.onClick}
          className={cn(
            isMobile ? "flex-1" : "mr-auto",
            "text-muted-foreground",
          )}
        >
          {secondary.label}
        </Button>
      )}
      <Button
        ref={primaryRef}
        size="lg"
        onClick={primary.onClick}
        disabled={"disabled" in primary && primary.disabled}
        className={cn(isMobile ? "flex-[2]" : "min-w-36")}
      >
        {view === "start" && <CloudDownload />}
        {primary.label}
      </Button>
    </div>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={handleOpenChange}>
        <DrawerContent className="max-h-[92dvh]">
          <div className="flex min-h-0 flex-col">
            <div className="overflow-y-auto">
              {hero}
              <div className="px-5 pt-5 pb-4">{text}</div>
            </div>
            <div className="border-t border-border px-4 pt-3 pb-5">
              {actions}
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          primaryRef.current?.focus();
        }}
        // Pinned from the top: changing screens grow downwards instead of
        // re-centring the dialog.
        className="top-[max(1.5rem,calc(50dvh_-_18rem))] flex max-h-[calc(100dvh_-_max(1.5rem,calc(50dvh_-_18rem))_-_1.5rem)] max-w-[30rem] translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl p-0 shadow-2xl shadow-black/60 sm:max-w-[30rem]"
      >
        <div className="min-h-0 overflow-y-auto">
          {hero}
          <div className="px-6 pt-5 pb-6">{text}</div>
        </div>
        <div className="border-t border-border bg-surface/60 px-6 py-4">
          {actions}
        </div>
        <button
          type="button"
          onClick={() => handleOpenChange(false)}
          aria-label={t("common.close")}
          className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" />
        </button>
      </DialogContent>
    </Dialog>
  );
}
