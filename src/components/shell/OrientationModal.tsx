import { useState, type FormEvent } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Mail,
  Send,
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
import { useIsMobile } from "@/hooks/use-mobile";
import { CONTACT_EMAIL } from "@/lib/introModal";
import { mailtoUrl } from "@/lib/mailto";
import {
  SELECTOR,
  visibleFlow,
  type Option,
  type TrackKey,
} from "@/lib/orientationFlows";
import { GITHUB_URL } from "@/lib/projectLinks";
import { DEV_SHELF_SHOWN } from "@/lib/shelfNav";
import { cn } from "@/lib/utils";

const fieldClass =
  "w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-[max(16px,1rem)] text-foreground transition-colors placeholder:text-subtle hover:border-muted-foreground/40 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none";

const COMPOSE_FORM_ID = "orient-compose";

const optionClass =
  "flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-4 py-3.5 text-left text-base font-medium text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/**
 * RPG-style orientation flow: a short branching questionnaire that ends by
 * routing the visitor to a relevant doc page. The home "doors" open it directly
 * into a track (contribute/integrate/operate); the /dev shelf opens it on the
 * track selector. Dialog on desktop, Drawer on mobile — mirrors IntroModal.
 *
 * While the developer docs are hidden, the link steps are left out and the
 * flow ends on a screen pointing to GitHub and the contact address.
 */
export function OrientationModal({
  open,
  start,
  onOpenChange,
}: {
  open: boolean;
  start: TrackKey | "selector";
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const params = useParams({ strict: false });
  const locale = params.locale ?? DEFAULT_LOCALE;
  const isMobile = useIsMobile();

  const [track, setTrack] = useState<TrackKey | null>(
    start === "selector" ? null : start,
  );
  const [qIndex, setQIndex] = useState(0);
  const [chosen, setChosen] = useState<Option | null>(null);
  const [finished, setFinished] = useState(false);
  // "Email us" → a compose step; sending hands it to the mail app.
  const [composing, setComposing] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [handedOff, setHandedOff] = useState(false);

  // Reset to the start whenever the modal (re)opens. Render-phase update (not an
  // effect): React discards this render and re-runs with fresh state, no flicker.
  const [session, setSession] = useState<TrackKey | "selector" | null>(
    open ? start : null,
  );
  if (open && session !== start) {
    setSession(start);
    setTrack(start === "selector" ? null : start);
    setQIndex(0);
    setChosen(null);
    setFinished(false);
    setComposing(false);
    setMessage("");
    setHandedOff(false);
  } else if (!open && session !== null) {
    setSession(null);
  }

  const onSelector = track === null;
  const flow = track ? visibleFlow(track, DEV_SHELF_SHOWN) : [];
  const question = track ? flow[qIndex] : SELECTOR;
  const headerTitleKey = onSelector
    ? "orient.selector.title"
    : `orient.${track}.title`;
  const headerLeadKey = onSelector ? undefined : `orient.${track}.lead`;
  // A chosen link option shows a confirmation before navigating; everything else
  // reveals an info/transition body in place.
  const chosenTarget = chosen?.target;
  const bodyKey =
    chosen && !chosenTarget
      ? onSelector
        ? "orient.selector.transition"
        : chosen.bodyKey
      : undefined;

  const choose = (opt: Option) => {
    if (opt.close) {
      onOpenChange(false);
      return;
    }
    setChosen(opt); // info, track, or link option → revealed/confirmed in place
  };

  const goNext = () => {
    if (onSelector && chosen?.track) {
      setTrack(chosen.track);
      setQIndex(0);
      setChosen(null);
      return;
    }
    if (!track) return;
    // Past the last shown step: the "get in touch" end screen.
    if (qIndex >= flow.length - 1) {
      setFinished(true);
      return;
    }
    setChosen(null);
    setQIndex((i) => i + 1);
  };

  const startCompose = () => {
    if (track) setSubject(t(`orient.compose.subject.${track}`));
    setHandedOff(false);
    setComposing(true);
  };

  const sendMail = (e: FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    window.location.href = mailtoUrl(CONTACT_EMAIL, subject.trim(), message);
    setHandedOff(true);
  };

  const goBack = () => {
    if (composing) {
      setComposing(false); // back to GitHub / email
      return;
    }
    if (finished) {
      setFinished(false); // back to the last answer
      return;
    }
    if (chosen) {
      setChosen(null);
      return;
    }
    if (track && qIndex > 0) {
      setQIndex((i) => i - 1);
      return;
    }
    if (track && start === "selector") {
      setTrack(null); // back to the track selector
      return;
    }
    onOpenChange(false); // first screen → close
  };

  const headerTitle = t(headerTitleKey);

  const content = (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-bold">{headerTitle}</h2>
        {headerLeadKey && !composing && (
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {t(headerLeadKey)}
          </p>
        )}
      </div>

      {composing ? (
        <form
          id={COMPOSE_FORM_ID}
          onSubmit={sendMail}
          className="flex flex-col gap-3"
        >
          <div>
            <p className="text-base font-semibold">
              {t("orient.compose.title")}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {t("orient.compose.lead", { email: CONTACT_EMAIL })}
            </p>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-foreground">
              {t("orient.compose.subjectLabel")}
            </span>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={150}
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-foreground">
              {t("orient.compose.messageLabel")}
            </span>
            <textarea
              autoFocus
              required
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={1500}
              placeholder={t("orient.compose.placeholder")}
              className={cn(fieldClass, "min-h-32 resize-y leading-relaxed")}
            />
          </label>
          {handedOff && (
            <p
              role="status"
              className="rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm leading-relaxed text-muted-foreground"
            >
              {t("orient.compose.handedOff", { email: CONTACT_EMAIL })}
            </p>
          )}
        </form>
      ) : finished ? (
        <div className="flex flex-col gap-3">
          <p className="text-base font-semibold">{t("orient.end.title")}</p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("orient.end.body")}
          </p>
          <div className="flex flex-col gap-2 pt-1">
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={optionClass}
            >
              <span>{t("orient.end.github")}</span>
              <ArrowUpRight className="size-4 shrink-0 opacity-60" />
            </a>
            <button
              type="button"
              onClick={startCompose}
              className={optionClass}
            >
              <span className="min-w-0">
                {t("orient.end.contact")}
                <span className="block text-sm font-normal text-muted-foreground">
                  {CONTACT_EMAIL}
                </span>
              </span>
              <Mail className="size-4 shrink-0 opacity-60" />
            </button>
          </div>
        </div>
      ) : chosenTarget ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("orient.confirm")}
          </p>
          <p className="text-base font-semibold text-foreground">
            {t(chosen!.key)}
          </p>
        </div>
      ) : bodyKey ? (
        <p className="text-sm leading-relaxed whitespace-pre-line text-foreground">
          {t(bodyKey)}
        </p>
      ) : (
        <>
          <p className="text-base font-semibold">{t(question.promptKey)}</p>
          {question.leadKey && (
            <p className="-mt-2 text-sm leading-relaxed text-muted-foreground">
              {t(question.leadKey)}
            </p>
          )}
          <div className="flex flex-col gap-2">
            {question.options.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => choose(opt)}
                className={optionClass}
              >
                <span>{t(opt.key)}</span>
                {opt.target && (
                  <ChevronRight className="size-4 shrink-0 opacity-60" />
                )}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="flex gap-2">
          <Button size="lg" variant="outline" onClick={goBack}>
            <ChevronLeft />
            {t("orient.back")}
          </Button>
          {composing ? (
            <Button
              size="lg"
              type="submit"
              form={COMPOSE_FORM_ID}
              disabled={!message.trim()}
            >
              <Send />
              {t("orient.compose.send")}
            </Button>
          ) : chosenTarget ? (
            <Button size="lg" asChild>
              <Link
                to={chosenTarget.to}
                params={
                  chosenTarget.splat
                    ? { locale, _splat: chosenTarget.splat }
                    : { locale }
                }
                onClick={() => onOpenChange(false)}
              >
                {t("orient.continue")}
                <ChevronRight />
              </Link>
            </Button>
          ) : (
            bodyKey &&
            !finished && (
              <Button size="lg" onClick={goNext}>
                {t("orient.continue")}
                <ChevronRight />
              </Button>
            )
          )}
        </div>
        {track ? (
          <div className="flex gap-1.5" aria-hidden>
            {flow.map((q, i) => (
              <span
                key={q.promptKey}
                className={cn(
                  "size-1.5 rounded-full transition-colors",
                  i === qIndex ? "bg-primary" : "bg-muted-foreground/30",
                )}
              />
            ))}
          </div>
        ) : (
          <span />
        )}
      </div>
    </div>
  );

  return isMobile ? (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[90dvh]">
        <DrawerTitle className="sr-only">{headerTitle}</DrawerTitle>
        <DrawerDescription className="sr-only" />
        <div className="overflow-y-auto p-4 pb-8">{content}</div>
      </DrawerContent>
    </Drawer>
  ) : (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] max-w-lg flex-col overflow-y-auto">
        <DialogTitle className="sr-only">{headerTitle}</DialogTitle>
        <DialogDescription className="sr-only" />
        {content}
      </DialogContent>
    </Dialog>
  );
}
