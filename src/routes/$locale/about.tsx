import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { sectionHead } from "@shared/seo";
import { ChevronDown } from "lucide-react";
import { HIDDEN_SECTIONS } from "@config/collections";
import { OrientationModal } from "@/components/shell/OrientationModal";
import { ShelfHero } from "@/components/shell/ShelfHero";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/section-label";
import { CONTACT_EMAIL } from "@/lib/introModal";
import { markOrientationSeen, type TrackKey } from "@/lib/orientationFlows";
import { PAGE_FRAME, SHELF_SCROLL } from "@/lib/pageFrame";
import { asLocale, useHead, useSeoStrings } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/$locale/about")({
  component: AboutPage,
});

/**
 * "Who are we?": the project, its goals, the contribute doors and the
 * foundation. Moved off the home page so it stays a calm entry point; the
 * footer links here.
 */
function AboutPage() {
  const { t } = useTranslation();
  const { locale } = Route.useParams();
  const seo = useSeoStrings();
  useHead(
    sectionHead(asLocale(locale), seo, {
      slug: "about",
      name: t("nav.about"),
      description: t("seo.aboutDescription"),
    }),
  );
  return (
    <div className={SHELF_SCROLL}>
      <ShelfHero eyebrow={t("nav.about")} title={t("footer.whoTitle")} />
      <div className={cn(PAGE_FRAME, "pt-6 pb-14 md:pt-8 md:pb-22")}>
        <AboutBody />
      </div>
      <SiteFooter />
    </div>
  );
}

/** Set at build time (e.g. repo variable LANDING_URL) — hidden when unset. */
const LANDING_URL = import.meta.env.VITE_LANDING_URL;

const DEV_DOCS_SHOWN = !HIDDEN_SECTIONS.includes("dev");

// The contribute/integrate/operate doors — each opens a guided orientation flow.
const CONTRIBUTE_DOORS: { track: TrackKey; labelKey: string }[] = [
  { track: "contribute", labelKey: "devShelf.contribute" },
  { track: "integrate", labelKey: "devShelf.integrate" },
  { track: "operate", labelKey: "devShelf.operate" },
];

function WithContactLink({ text }: { text: string }) {
  const [before, ...rest] = text.split(CONTACT_EMAIL);
  if (rest.length === 0) return <>{text}</>;
  return (
    <>
      {before}
      <a
        href={`mailto:${CONTACT_EMAIL}`}
        className="text-primary underline-offset-2 hover:underline"
      >
        {CONTACT_EMAIL}
      </a>
      {rest.join(CONTACT_EMAIL)}
    </>
  );
}

function AboutBody() {
  const { t } = useTranslation();
  const [orient, setOrient] = useState<TrackKey | null>(null);

  const goals = [
    { title: "footer.easyTitle", body: "footer.easyBody" },
    { title: "footer.interopTitle", body: "footer.interopBody" },
    { title: "footer.qualityTitle", body: "footer.qualityBody" },
  ];

  return (
    <section className="max-w-3xl">
      <p className="text-sm leading-relaxed text-foreground md:text-base">
        {t("footer.lead")}
      </p>
      <p className="mt-3 text-sm leading-relaxed text-foreground md:text-base">
        {t("footer.lead2")}
      </p>

      {/* Collapsed by default; native disclosure keeps it JS-free. */}
      <details className="group mt-5 rounded-lg border border-border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-base font-semibold select-none [&::-webkit-details-marker]:hidden">
          {t("footer.tellMore")}
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="px-4 pb-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("footer.core")}
          </p>

          {goals.map(({ title, body }) => (
            <div key={title}>
              <SectionLabel as="h3" className="mt-4">
                {t(title)}
              </SectionLabel>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {t(body)}
              </p>
            </div>
          ))}

          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            {t("footer.maintain")}
          </p>

          <p className="mt-4 text-sm">
            {t("footer.readMore")}{" "}
            {LANDING_URL ? (
              <a
                href={LANDING_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline-offset-2 hover:underline"
              >
                {LANDING_URL.replace(/^https?:\/\//, "")}
              </a>
            ) : (
              <span className="text-muted-foreground italic">
                {t("footer.siteUnderDev")}
              </span>
            )}
          </p>
        </div>
      </details>

      {/* The three doors for people who want to do more than read. They lead
          into the developer docs, so they are hidden along with them. */}
      {DEV_DOCS_SHOWN && (
        <div className="mt-8">
          <h2 className="text-base font-semibold text-foreground">
            {t("footer.contributeHeadline")}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {t("footer.contributeBody")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {CONTRIBUTE_DOORS.map(({ track, labelKey }) => (
              <Button
                key={track}
                variant="outline"
                size="sm"
                onClick={() => {
                  markOrientationSeen();
                  setOrient(track);
                }}
              >
                {t(labelKey)}
              </Button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-8">
        <h2 className="text-base font-semibold text-foreground">
          {t("footer.orgTitle")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
          <WithContactLink text={t("footer.orgBody")} />
        </p>
      </div>

      {DEV_DOCS_SHOWN && (
        <OrientationModal
          open={orient !== null}
          start={orient ?? "contribute"}
          onOpenChange={(o) => {
            if (!o) setOrient(null);
          }}
        />
      )}
    </section>
  );
}
