import type { ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { homeHead } from "@shared/seo";
import {
  AppWindow,
  Clapperboard,
  FileLock2,
  Map as MapIcon,
  MessagesSquare,
  Code2,
  LogIn,
  Server,
  ShieldCheck,
  User,
  UserPlus,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { HIDDEN_SECTIONS } from "@config/collections";
import { Capabilities } from "@/components/home/Capabilities";
import { DemoCard, DemoShowcase } from "@/components/home/DemoCallout";
import { GetInvolved } from "@/components/home/GetInvolved";
import { HeroSearch } from "@/components/home/HeroSearch";
import {
  ArrowLabel,
  ProductCard,
  RoleColumn,
  SectionHeader,
  StepCard,
  type RoleLink,
} from "@/components/home/HomeCards";
import { HomeLink, type HomeTarget } from "@/components/home/HomeLink";
import { PlatformBanner } from "@/components/home/PlatformBanner";
import { RotatingHeadline } from "@/components/home/RotatingHeadline";
import { ShowcaseBand } from "@/components/home/ShowcaseBand";
import { TitleBanner } from "@/components/home/TitleBanner";
import { ABOVE_TITLE } from "@/components/home/titles/looks";
import { TopoBackground } from "@/components/home/TopoBackground";
import { VideoGuides } from "@/components/home/VideoGuides";
import { PwaInstallPrompt } from "@/components/shell/PwaInstallPrompt";
import { ShelfIndicator } from "@/components/shell/ShelfIndicator";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { Eyebrow } from "@/components/ui/eyebrow";
import { PAGE_FRAME, SHELF_SCROLL } from "@/lib/pageFrame";
import { useLocalizedSplat } from "@/lib/useLocalizedSplat";
import { asLocale, useHead, useSeoStrings } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { videoGuidesShown } from "@/lib/videoGuides";

export const Route = createFileRoute("/$locale/")({
  component: HomePage,
});

/*
 * Every link below targets an existing page (English slugs; localized at
 * render). Content and URLs are owned by Outline: if a page is renamed the
 * reader redirects by its Outline urlId, so these keep working.
 */

const DEV_DOCS_SHOWN = !HIDDEN_SECTIONS.includes("dev");

// The demo has its own callout in the hero (DemoCallout), not a link here.
const POPULAR: { key: string; target: HomeTarget }[] = [
  {
    key: "intro",
    target: { splat: "deploy-app/introduction-d1XzfzOkpz" },
  },
  {
    key: "installAtak",
    target: { splat: "guides/tak-guide/download-the-app-bJC3Opax4P" },
  },
  {
    key: "atakFeatures",
    target: {
      splat: "guides/tak-guide/basic-view-tools-and-toolbar-juXbYsGMih",
    },
  },
];

const STEPS: { key: string; icon: LucideIcon; target: HomeTarget }[] = [
  {
    key: "join",
    icon: LogIn,
    target: { splat: "deploy-app/joining-a-deploy-app-p9htrbBL4S" },
  },
  {
    key: "apps",
    icon: AppWindow,
    target: { splat: "deploy-app/using-applications-CsobZMZ45Q" },
  },
  {
    key: "invite",
    icon: UserPlus,
    target: { splat: "deploy-app/adding-users-GhHcn1knBJ" },
  },
];

// A product without a logo shows its icon in a tile instead.
const PRODUCTS: {
  key: string;
  logo?: string;
  icon: LucideIcon;
  target: HomeTarget;
}[] = [
  {
    key: "tak",
    logo: "/images/taklogo.webp",
    icon: MapIcon,
    target: { splat: "guides/tak-guide" },
  },
  {
    key: "mtx",
    logo: "/images/mtxlogo.svg",
    icon: Clapperboard,
    target: { splat: "guides/mtx-guide" },
  },
  {
    key: "matrix",
    logo: "/images/matrixlogo.svg",
    icon: MessagesSquare,
    target: { splat: "guides/matrix-guide" },
  },
  {
    key: "cryptpad",
    logo: "/images/cryptpadlogo.svg",
    icon: FileLock2,
    target: { splat: "guides/cryptpad-guide" },
  },
];

interface Role {
  key: string;
  icon: LucideIcon;
  links: { key: string; target: HomeTarget }[];
  all: HomeTarget;
  /** Hidden along with its section. */
  dev?: boolean;
}

const ROLES: Role[] = [
  {
    key: "soldiers",
    icon: User,
    links: [
      {
        key: "join",
        target: { splat: "deploy-app/joining-a-deploy-app-p9htrbBL4S" },
      },
      {
        key: "atak",
        target: { splat: "guides/tak-guide/download-the-app-bJC3Opax4P" },
      },
      {
        key: "element",
        target: {
          splat:
            "guides/matrix-guide/set-up-element-mobile-tagios-tagandroid-QacQsNprmb",
        },
      },
    ],
    all: { to: "/$locale/guides" },
  },
  {
    key: "admins",
    icon: ShieldCheck,
    links: [
      {
        key: "firstLogin",
        target: { splat: "deploy-app/first-login-qwmPnmJsrF" },
      },
      {
        key: "addUsers",
        target: { splat: "deploy-app/adding-users-GhHcn1knBJ" },
      },
      {
        key: "manageUsers",
        target: { splat: "deploy-app/managing-users-V110s1QF2l" },
      },
    ],
    all: { to: "/$locale/deploy-app" },
  },
  {
    key: "power",
    icon: Zap,
    links: [
      {
        key: "whatIsTak",
        target: { splat: "wikis/tak/what-is-tak-o1gM2motGE" },
      },
      {
        key: "plugins",
        target: { splat: "wikis/tak/plugin-list-cr2xfMYu9V" },
      },
      {
        key: "streaming",
        target: {
          // The suffix is Outline's page id, not a credential.
          splat: "wikis/mtx/stream-publishing-and-watching-eZsoEzNcMs", // pragma: allowlist secret
        },
      },
    ],
    all: { to: "/$locale/advanced" },
  },
  {
    key: "operators",
    icon: Server,
    dev: true,
    links: [
      {
        key: "quickstart",
        target: { splat: "operate/operator-quickstart-iQzhtjCDTg" },
      },
      {
        key: "k8s",
        target: { splat: "operate/deploy-on-kubernetes-S5cwJYQzPu" },
      },
      {
        key: "day2",
        target: { splat: "operate/day-2-operations-kubernetes-lDjKap3DpF" },
      },
    ],
    all: { splat: "operate" },
  },
  {
    key: "developers",
    icon: Code2,
    dev: true,
    links: [
      {
        key: "architecture",
        target: {
          splat: "introduction/architecture-orientation-H9Vndl9nba",
        },
      },
      {
        key: "integration",
        target: {
          splat: "build-an-integration/integration-overview-unDmuW0qFc",
        },
      },
      { key: "api", target: { to: "/$locale/dev/api" } },
    ],
    all: { to: "/$locale/dev" },
  },
];

const VISIBLE_ROLES = ROLES.filter((r) => DEV_DOCS_SHOWN || !r.dev);

/** Home sections share the frame and the 88px (56px mobile) rhythm. */
function HomeSection({
  id,
  className,
  children,
}: {
  id: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn(PAGE_FRAME, "mt-14 md:mt-22", className)}
    >
      {children}
    </section>
  );
}

function HomePage() {
  const { t } = useTranslation();
  const { locale } = Route.useParams();
  const seo = useSeoStrings();
  useHead(homeHead(asLocale(locale), seo));
  // The colours a title banner meets: the platform banner's and the band's.
  const surface = "var(--od-surface)";
  const band = "color-mix(in srgb, var(--od-hero-from) 25%, black)";
  const localize = useLocalizedSplat(locale);
  const loc = (target: HomeTarget): HomeTarget =>
    "splat" in target ? { splat: localize(target.splat) } : target;

  return (
    <div className={SHELF_SCROLL}>
      <section className="od-hero relative isolate shrink-0 overflow-hidden border-b border-border">
        <TopoBackground className="od-hero-art -z-10" />
        <div
          className={cn(
            PAGE_FRAME,
            "pt-8 pb-14 md:pt-24 md:pb-24 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-12",
          )}
        >
          <div className="min-w-0">
            <ShelfIndicator className="-ml-1 mb-4 md:hidden" />
            <Eyebrow>{t("home.eyebrow")}</Eyebrow>
            <RotatingHeadline className="mt-4 max-w-[13em] md:mt-5" />
            <p className="mt-5 max-w-[34rem] text-pretty text-base leading-relaxed text-muted-foreground md:mt-6 md:text-[19px]">
              {t("home.subtitle")}
            </p>
            <div className="mt-8 md:mt-10">
              <HeroSearch locale={locale} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <span className="text-subtle">{t("home.popular")}</span>
              {POPULAR.map((p) => (
                <HomeLink
                  key={p.key}
                  locale={locale}
                  target={loc(p.target)}
                  className="inline-flex items-center gap-0.5 border-b border-border py-0.5 text-muted-foreground transition-colors duration-150 hover:border-foreground hover:text-foreground"
                >
                  {t(`home.popularLinks.${p.key}`)}
                </HomeLink>
              ))}
            </div>
            <DemoCard className="mt-8 lg:hidden" />
          </div>
          <DemoShowcase className="hidden lg:block" />
        </div>
        <p className="od-hero-updated absolute right-6 bottom-5 hidden items-center gap-2 font-mono text-[11px] tracking-[0.08em] text-subtle uppercase md:flex">
          <span className="size-1.5 rounded-full bg-success" aria-hidden />
          {t("home.updated", { date: __BUILD_DATE__ })}
        </p>
      </section>

      <TitleBanner id="home-title-what" name="what" under={surface} />
      <PlatformBanner id="home-platform" />

      <TitleBanner id="home-title-can" name="can" over={surface} under={band} />
      <ShowcaseBand id="home-capabilities">
        <Capabilities id="home-capabilities" />
      </ShowcaseBand>

      {videoGuidesShown(locale) && (
        <>
          <TitleBanner id="home-title-videos" name="videos" over={band} />
          <HomeSection id="home-videos" className={ABOVE_TITLE}>
            <VideoGuides id="home-videos" locale={locale} />
          </HomeSection>
        </>
      )}

      <TitleBanner id="home-title-guides" name="guides" />
      <HomeSection id="home-start">
        <SectionHeader
          id="home-start"
          eyebrow={t("home.start.eyebrow")}
          title={t("home.start.title")}
          action={
            <HomeLink
              locale={locale}
              target={{ to: "/$locale/deploy-app" }}
              className="group py-1"
            >
              <ArrowLabel className="text-muted-foreground group-hover:text-foreground">
                {t("home.start.all")}
              </ArrowLabel>
            </HomeLink>
          }
        />
        <ol className="grid gap-3 md:grid-cols-3 md:gap-4">
          {STEPS.map((s) => (
            <li key={s.key}>
              <StepCard
                locale={locale}
                target={loc(s.target)}
                icon={s.icon}
                title={t(`home.start.${s.key}.title`)}
                description={t(`home.start.${s.key}.desc`)}
                cta={t("home.start.cta")}
              />
            </li>
          ))}
        </ol>
      </HomeSection>

      <HomeSection id="home-apps">
        <SectionHeader
          id="home-apps"
          eyebrow={t("home.apps.eyebrow")}
          title={t("home.apps.title")}
          sub={t("home.apps.sub")}
          action={
            <HomeLink
              locale={locale}
              target={{ to: "/$locale/guides" }}
              className="group py-1"
            >
              <ArrowLabel className="text-muted-foreground group-hover:text-foreground">
                {t("home.apps.all")}
              </ArrowLabel>
            </HomeLink>
          }
        />
        <ul className="grid gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4 lg:gap-4">
          {PRODUCTS.map((p) => (
            <li key={p.key}>
              <ProductCard
                locale={locale}
                target={p.target}
                eyebrow={t("home.apps.cardEyebrow")}
                title={t(`home.apps.${p.key}.title`)}
                description={t(`home.apps.${p.key}.desc`)}
                logo={p.logo}
                icon={p.icon}
                cta={t("home.apps.cta")}
              />
            </li>
          ))}
        </ul>
      </HomeSection>

      <HomeSection id="home-roles" className={ABOVE_TITLE}>
        <SectionHeader
          id="home-roles"
          eyebrow={t("home.roles.eyebrow")}
          title={t("home.roles.title")}
        />
        <div
          className={cn(
            "grid gap-3 md:grid-cols-3 md:gap-x-6 md:gap-y-10 md:border-t md:border-border md:pt-8",
            VISIBLE_ROLES.length > 3 ? "lg:grid-cols-4" : "lg:grid-cols-3",
          )}
        >
          {VISIBLE_ROLES.map((role) => {
            const links: RoleLink[] = role.links.map((l) => ({
              label: t(`home.roles.${role.key}.${l.key}`),
              target: loc(l.target),
            }));
            return (
              <RoleColumn
                key={role.key}
                locale={locale}
                icon={role.icon}
                title={t(`home.roles.${role.key}.title`)}
                links={links}
                all={{
                  label: t(`home.roles.${role.key}.all`),
                  target: role.all,
                }}
              />
            );
          })}
        </div>
      </HomeSection>

      <TitleBanner id="home-title-involve" name="involve" />
      <HomeSection id="home-involve" className="pb-14 md:pb-22">
        <GetInvolved id="home-involve" />
      </HomeSection>

      {/* Renders nothing unless this browser can install the site. */}
      <div
        className={cn(
          PAGE_FRAME,
          "-mt-6 mb-14 empty:hidden md:-mt-10 md:mb-22",
        )}
      >
        <PwaInstallPrompt variant="card" />
      </div>

      <SiteFooter agentExample={t("agentNote.exampleHome")} />
    </div>
  );
}
