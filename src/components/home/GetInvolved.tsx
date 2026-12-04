import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  GitPullRequest,
  Mail,
  Puzzle,
  Server,
  type LucideIcon,
} from "lucide-react";
import { GithubMark } from "@/components/shell/GuideIssuesLink";
import { OrientationModal } from "@/components/shell/OrientationModal";
import { Eyebrow } from "@/components/ui/eyebrow";
import { CONTACT_EMAIL } from "@/lib/introModal";
import { markOrientationSeen, type TrackKey } from "@/lib/orientationFlows";
import { GITHUB_URL } from "@/lib/projectLinks";

/**
 * "Want to contribute, integrate or operate?" — three doors for people who
 * want to do more than read. Each opens its guided orientation flow (dialog
 * on desktop, drawer on phones). Cards from md up, list rows on phones.
 */
const DOORS: { track: TrackKey; icon: LucideIcon }[] = [
  { track: "contribute", icon: GitPullRequest },
  { track: "integrate", icon: Puzzle },
  { track: "operate", icon: Server },
];

const LINK =
  "inline-flex items-center gap-1.5 rounded-sm font-medium text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function GetInvolved({ id }: { id: string }) {
  const { t } = useTranslation();
  const [orient, setOrient] = useState<TrackKey | null>(null);

  return (
    <div className="relative isolate overflow-hidden rounded-2xl border border-border bg-surface px-4 pt-7 pb-5 md:px-10 md:pt-12 md:pb-8">
      {/* accent glow, top right */}
      <div
        aria-hidden
        className="absolute -top-40 -right-32 -z-10 size-112 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--od-eyebrow)_22%,transparent),transparent)]"
      />
      <div className="max-w-2xl px-1 md:px-0">
        <Eyebrow>{t("home.involve.eyebrow")}</Eyebrow>
        <h2
          id={id}
          className="mt-2 text-[26px] leading-tight font-semibold tracking-[-0.025em] text-balance text-foreground md:text-[32px]"
        >
          {t("footer.contributeHeadline")}
        </h2>
        <p className="mt-3 text-base leading-relaxed text-pretty text-muted-foreground">
          {t("footer.contributeBody")}
        </p>
      </div>

      <ul className="mt-6 grid gap-2 md:mt-10 md:gap-3 lg:grid-cols-3 lg:gap-4">
        {DOORS.map(({ track, icon: Icon }) => (
          <li key={track}>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => {
                markOrientationSeen();
                setOrient(track);
              }}
              className="group flex h-full w-full items-start gap-3.5 rounded-xl border border-border bg-background/60 p-3.5 text-left backdrop-blur-sm transition-[border-color,background-color,box-shadow] duration-150 hover:border-primary/50 hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:flex-col lg:items-stretch lg:gap-0 lg:p-6 lg:hover:shadow-lg lg:hover:shadow-black/30"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-primary transition-colors duration-150 group-hover:border-primary/40 group-hover:bg-primary/10 lg:size-10">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="hidden text-[11px] font-semibold tracking-wider text-subtle uppercase lg:mt-5 lg:block">
                  {t(`home.involve.audience.${track}`)}
                </span>
                <span className="text-base font-semibold tracking-[-0.015em] text-foreground lg:mt-1 lg:text-lg">
                  {t(`devShelf.${track}`)}
                </span>
                <span className="mt-1 text-sm leading-snug text-muted-foreground lg:mt-2 lg:flex-1 lg:leading-relaxed">
                  {t(`home.involve.${track}`)}
                </span>
                <span className="mt-5 hidden items-center gap-1.5 text-sm font-medium text-primary lg:inline-flex">
                  {t(`home.involve.ctaFor.${track}`)}
                  <ArrowRight
                    className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.75"
                    aria-hidden
                  />
                </span>
              </span>
              <ChevronRight
                className="size-4 shrink-0 self-center text-subtle transition-colors group-hover:text-primary lg:hidden"
                aria-hidden
              />
            </button>
          </li>
        ))}
      </ul>

      {/* For those who would rather ask, or read the code first. */}
      <div className="mt-5 flex flex-col gap-3 border-t border-border px-1 pt-5 text-sm md:mt-8 md:flex-row md:items-center md:justify-between md:px-0">
        <p className="text-muted-foreground">{t("home.involve.talk")}</p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <a href={`mailto:${CONTACT_EMAIL}`} className={LINK}>
            <Mail className="size-4 text-primary" aria-hidden />
            {CONTACT_EMAIL}
          </a>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className={LINK}
          >
            <GithubMark className="size-4 text-primary" />
            {t("home.involve.github")}
            <ArrowUpRight className="size-3.5 text-subtle" aria-hidden />
          </a>
        </div>
      </div>

      <OrientationModal
        open={orient !== null}
        start={orient ?? "contribute"}
        onOpenChange={(o) => {
          if (!o) setOrient(null);
        }}
      />
    </div>
  );
}
