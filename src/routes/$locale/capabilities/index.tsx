import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { sectionHead } from "@shared/seo";
import { ShelfOverview } from "@/components/capabilities/ShelfOverview";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { PAGE_FRAME, SHELF_SCROLL } from "@/lib/pageFrame";
import { asLocale, useHead, useSeoStrings } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/$locale/capabilities/")({
  component: CapabilitiesShelf,
});

/**
 * The Capabilities shelf: the overview (the text and a go-through of what a
 * unit can do), the credit of the map in the go-through's pictures, and the
 * footer. The capabilities' guides open from the overview's own link.
 */
function CapabilitiesShelf() {
  const { t } = useTranslation();
  const { locale } = Route.useParams();
  const seo = useSeoStrings();
  useHead(
    sectionHead(asLocale(locale), seo, {
      slug: "capabilities",
      name: t("nav.capabilities"),
      description: t("capabilities.shelf.seoDescription"),
    }),
  );

  return (
    <div className={SHELF_SCROLL}>
      <ShelfOverview />
      <div className={cn(PAGE_FRAME, "pt-2 pb-8 md:pb-10")}>
        <p
          data-cap-credit
          className="ml-auto w-fit max-w-full px-1 text-right text-[9px] leading-tight text-muted-foreground"
        >
          {t("home.capabilities.credit")}. {t("home.capabilities.creditMml")}
        </p>
      </div>
      <SiteFooter />
    </div>
  );
}
