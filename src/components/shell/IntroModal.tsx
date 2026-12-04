import { useEffect, useRef, useState } from "react";
import { useParams, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  Mail,
  Maximize2,
  X,
} from "lucide-react";
import { DEFAULT_LOCALE } from "@shared/content-schema";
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
import { Button } from "@/components/ui/button";
import { PwaInstallPrompt } from "@/components/shell/PwaInstallPrompt";
import { useIsMobile } from "@/hooks/use-mobile";
import { CONTACT_EMAIL, OPEN_INTRO_EVENT } from "@/lib/introModal";
import { stripBase, withBase } from "@/lib/base";
import { cn } from "@/lib/utils";

const SEEN_KEY = "od-intro-seen-v1";

const SLIDES = [
  { key: "slide1", img: "/images/onboarding/welcome.webp" },
  { key: "slide2", img: "/images/onboarding/products.webp" },
  // A shot of the reader itself: its top left matters most.
  { key: "slide3", img: "/images/onboarding/docs.webp", top: true },
] as const;

function introSeen(): boolean {
  try {
    return !!localStorage.getItem(SEEN_KEY);
  } catch {
    // private mode / storage blocked
    return false;
  }
}

/**
 * First-visit welcome: three slides, each a picture over a short text.
 * A dialog on desktop, a bottom sheet on phones; reopened from the settings
 * menu via openIntroModal().
 */
export function IntroModal() {
  const { t } = useTranslation();
  const params = useParams({ strict: false });
  const locale = params.locale ?? DEFAULT_LOCALE;
  const pathname = useRouterState({
    select: (s) => stripBase(s.location.pathname),
  });
  const isHome = pathname.replace(/\/$/, "") === `/${locale}`;
  const isMobile = useIsMobile();

  // Open once on the homepage when never seen. Closing marks it seen, so it
  // never reappears unless reopened via openIntroModal(). Lazy init (not an
  // effect) — IntroModal mounts once at root.
  const [open, setOpen] = useState(() => isHome && !introSeen());
  const [step, setStep] = useState(0);
  const [enlarged, setEnlarged] = useState(false);
  const nextRef = useRef<HTMLButtonElement>(null);

  const markSeen = () => {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // ignore
    }
  };

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) markSeen();
  };

  useEffect(() => {
    const reopen = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener(OPEN_INTRO_EVENT, reopen);
    return () => window.removeEventListener(OPEN_INTRO_EVENT, reopen);
  }, []);

  // Warm the cache so the next picture is there when the step changes.
  useEffect(() => {
    if (!open) return;
    for (const s of SLIDES) new Image().src = withBase(s.img);
  }, [open]);

  const slide = SLIDES[step];
  const total = SLIDES.length;
  const isFirst = step === 0;
  const isLast = step === total - 1;
  const imageSrc = withBase(slide.img);
  const title = t(`intro.${slide.key}.title`);

  const back = () => setStep((s) => Math.max(0, s - 1));
  const next = () => (isLast ? handleOpenChange(false) : setStep((s) => s + 1));

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight" && !isLast) {
      e.preventDefault();
      next();
    } else if (e.key === "ArrowLeft" && !isFirst) {
      e.preventDefault();
      back();
    }
  };

  const Title = isMobile ? DrawerTitle : DialogTitle;
  const Description = isMobile ? DrawerDescription : DialogDescription;

  const hero = (
    <div
      className={cn(
        "relative isolate aspect-[12/7] overflow-hidden bg-surface-2",
        isMobile ? "rounded-xl border border-border" : "border-b border-border",
      )}
    >
      <img
        key={slide.key}
        src={imageSrc}
        alt={title}
        aria-hidden
        className={cn(
          "size-full object-cover duration-500 animate-in fade-in-0",
          "top" in slide && slide.top && "object-top-left",
        )}
      />
      {/* Fades the picture into the panel below it. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/45 to-transparent"
      />
      <button
        type="button"
        onClick={() => setEnlarged(true)}
        aria-label={t("slides.fullscreen")}
        className="absolute right-3 bottom-3 flex size-8 items-center justify-center rounded-lg bg-black/55 text-white/85 backdrop-blur-sm transition-colors outline-none hover:bg-black/75 hover:text-white focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Maximize2 className="size-4" />
      </button>
    </div>
  );

  const progress = (
    <div className="flex items-center gap-1.5">
      {SLIDES.map((s, i) => (
        <button
          key={s.key}
          type="button"
          aria-label={`${i + 1} / ${total}`}
          aria-current={i === step ? "step" : undefined}
          onClick={() => setStep(i)}
          // A generous hit area around a thin bar.
          className="group flex h-6 items-center outline-none"
        >
          <span
            className={cn(
              "block h-1 rounded-full transition-all duration-300 group-focus-visible:ring-2 group-focus-visible:ring-ring",
              i === step
                ? "w-8 bg-primary"
                : i < step
                  ? "w-4 bg-primary/45 group-hover:bg-primary/70"
                  : "w-4 bg-muted-foreground/25 group-hover:bg-muted-foreground/50",
            )}
          />
        </button>
      ))}
    </div>
  );

  const text = (
    <div key={slide.key} className="duration-300 animate-in fade-in-0">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold tracking-wider text-primary uppercase">
          {t(`intro.${slide.key}.eyebrow`)}
        </p>
        {progress}
      </div>
      <Title className="mt-1.5 text-[22px] leading-tight font-semibold tracking-[-0.02em] text-balance text-foreground">
        {title}
      </Title>
      <Description className="mt-2.5 text-[15px] leading-relaxed text-pretty text-muted-foreground">
        {t(`intro.${slide.key}.body`)}
      </Description>
      {isLast && (
        <div className="mt-5 space-y-2">
          <PwaInstallPrompt variant="row" />
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="group flex items-center gap-3 rounded-xl border border-border bg-surface p-3 transition-colors outline-none hover:border-primary/40 hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-primary">
              <Mail className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-foreground">
                {t("intro.contact")}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {CONTACT_EMAIL}
              </span>
            </span>
            <ArrowUpRight
              className="size-4 shrink-0 text-subtle transition-colors group-hover:text-primary"
              aria-hidden
            />
          </a>
        </div>
      )}
    </div>
  );

  const actions = (
    <div className={cn("flex items-center gap-2", !isMobile && "justify-end")}>
      <Button
        variant={isFirst ? "ghost" : "outline"}
        size="lg"
        onClick={isFirst ? () => handleOpenChange(false) : back}
        className={cn(
          isMobile ? "flex-1" : "mr-auto",
          isFirst && "text-muted-foreground",
        )}
      >
        {!isFirst && <ChevronLeft />}
        {isFirst ? t("intro.skip") : t("intro.back")}
      </Button>
      <Button
        ref={nextRef}
        size="lg"
        onClick={next}
        className={cn(isMobile ? "flex-[2]" : "min-w-32")}
      >
        {isLast ? t("intro.finish") : t("intro.next")}
        <ArrowRight />
      </Button>
    </div>
  );

  return (
    <>
      {/* Fullscreen image viewer — click anywhere to dismiss. */}
      <Dialog open={enlarged} onOpenChange={setEnlarged}>
        <DialogContent
          showCloseButton={false}
          onClick={() => setEnlarged(false)}
          className="flex h-[95dvh] max-w-[95vw] items-center justify-center border-none bg-black/95 p-2 sm:max-w-[95vw]"
        >
          <DialogTitle className="sr-only">{title}</DialogTitle>
          <DialogDescription className="sr-only" />
          <img
            src={imageSrc}
            alt={title}
            className="max-h-[90dvh] max-w-[90vw] object-contain"
          />
        </DialogContent>
      </Dialog>

      {isMobile ? (
        <Drawer open={open} onOpenChange={handleOpenChange}>
          <DrawerContent className="max-h-[92dvh]" onKeyDown={onKeyDown}>
            <div className="flex min-h-0 flex-col">
              <div className="overflow-y-auto px-4 pt-4">
                {hero}
                <div className="pt-5 pb-2">{text}</div>
              </div>
              <div className="border-t border-border px-4 pt-3 pb-5">
                {actions}
              </div>
            </div>
          </DrawerContent>
        </Drawer>
      ) : (
        <Dialog open={open} onOpenChange={handleOpenChange}>
          <DialogContent
            showCloseButton={false}
            onKeyDown={onKeyDown}
            // Start on the primary action, not the picture's enlarge button.
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              nextRef.current?.focus();
            }}
            // Pinned from the top: a longer slide grows downwards instead of
            // re-centring the whole dialog.
            className="top-[max(1.5rem,calc(50dvh_-_19rem))] flex max-h-[calc(100dvh_-_max(1.5rem,calc(50dvh_-_19rem))_-_1.5rem)] max-w-[34rem] translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl p-0 shadow-2xl shadow-black/60 sm:max-w-[34rem]"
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
              className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-lg bg-black/55 text-white/85 backdrop-blur-sm transition-colors outline-none hover:bg-black/75 hover:text-white focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" />
            </button>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
