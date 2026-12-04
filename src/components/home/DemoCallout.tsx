import { ArrowUpRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Eyebrow } from "@/components/ui/eyebrow";
import { withBase } from "@/lib/base";
import { cn } from "@/lib/utils";

export const DEMO_URL = "https://demo.opendefence.fi";

const PHONE = "/images/deployapp.png";

/** Green "live" dot with a soft ping (still under reduced motion). */
function LiveDot() {
  return (
    <span className="relative flex size-2" aria-hidden>
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" />
      <span className="relative inline-flex size-2 rounded-full bg-success" />
    </span>
  );
}

function DemoEyebrow() {
  const { t } = useTranslation();
  return (
    <Eyebrow as="span" className="flex items-center gap-2">
      <LiveDot />
      {t("home.demo.eyebrow")}
    </Eyebrow>
  );
}

/**
 * Desktop hero: a Deploy App phone screenshot fading into a card that
 * explains what the demo is, so a first-timer knows what they'll open.
 */
export function DemoShowcase({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <a
      href={DEMO_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("group relative block w-[19rem] xl:w-[21rem]", className)}
    >
      {/* glow behind the phone */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-10 -z-10 mx-auto h-72 w-64 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--od-eyebrow)_35%,transparent),transparent)] opacity-70 blur-2xl transition-opacity duration-300 group-hover:opacity-100"
      />
      <img
        src={withBase(PHONE)}
        alt={t("home.demo.phoneAlt")}
        width={840}
        height={1710}
        loading="lazy"
        decoding="async"
        className="mx-auto h-[23rem] w-auto rotate-[-3deg] drop-shadow-[0_30px_40px_rgb(0_0_0/0.5)] transition-transform duration-300 ease-out [mask-image:linear-gradient(to_bottom,#000_38%,transparent_74%)] group-hover:-translate-y-1.5 group-hover:rotate-0 xl:h-[26rem]"
      />
      <div className="relative -mt-28 rounded-xl border border-border bg-surface/95 p-5 shadow-2xl shadow-black/40 backdrop-blur-md transition-colors duration-150 group-hover:border-primary/50">
        <DemoEyebrow />
        <p className="mt-2.5 text-lg leading-snug font-semibold tracking-[-0.015em] text-foreground">
          {t("home.demo.title")}
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          {t("home.demo.desc")}
        </p>
        <span className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-cta px-3.5 py-2 text-sm font-medium text-cta-foreground transition-colors duration-150 group-hover:bg-cta-hover">
          {t("home.demo.cta")}
          <ArrowUpRight
            className="size-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden
          />
        </span>
      </div>
    </a>
  );
}

/**
 * Phones/tablets: the same offer as a card under the search. The phone peeks
 * in tilted from the right edge, the text keeps to the left, and the action
 * is a real button-sized target.
 */
export function DemoCard({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <a
      href={DEMO_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "group relative isolate flex max-w-xl overflow-hidden rounded-2xl border border-border bg-surface/90 py-4 pr-30 pl-4 backdrop-blur-sm transition-colors duration-150 hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:py-5 sm:pr-40 sm:pl-5",
        className,
      )}
    >
      {/* glow behind the phone */}
      <div
        aria-hidden
        className="absolute -right-10 -bottom-16 -z-10 size-56 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--od-eyebrow)_30%,transparent),transparent)]"
      />
      <img
        src={withBase(PHONE)}
        alt={t("home.demo.phoneAlt")}
        width={840}
        height={1710}
        loading="lazy"
        decoding="async"
        className="pointer-events-none absolute top-5 -right-1 w-26 rotate-[9deg] drop-shadow-[0_16px_24px_rgb(0_0_0/0.55)] transition-transform duration-300 ease-out [mask-image:linear-gradient(to_bottom,#000_50%,transparent_92%)] group-hover:-translate-y-1 group-hover:rotate-[6deg] sm:top-6 sm:right-2 sm:w-32"
      />
      <div className="min-w-0">
        <DemoEyebrow />
        <p className="mt-2 text-[17px] leading-snug font-semibold tracking-[-0.015em] text-balance text-foreground">
          {t("home.demo.title")}
        </p>
        <p className="mt-1 text-sm leading-relaxed text-pretty text-muted-foreground">
          {t("home.demo.short")}
        </p>
        <span className="mt-3.5 inline-flex items-center gap-1.5 rounded-lg bg-cta px-3.5 py-2 text-sm font-medium text-cta-foreground transition-colors duration-150 group-hover:bg-cta-hover">
          {t("home.demo.cta")}
          <ArrowUpRight
            className="size-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden
          />
        </span>
      </div>
    </a>
  );
}
