import { memo, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { pageHead, pageVariant } from "@shared/seo";
import { bookDescription } from "@/lib/bookDescription";
import { useHead, useSeoStrings } from "@/lib/seo";
import type {
  LocaleManifest,
  ManifestPage,
  PageDoc,
} from "@shared/content-schema";
import { readerBreadcrumb, type PagePosition } from "@/lib/content/neighbors";
import { loadPage, peekPage } from "@/lib/content/loader";
import { splitIntro } from "@/lib/pageIntro";
import { GUIDE_BLEED } from "@/lib/pageFrame";
import { cn } from "@/lib/utils";
import { BlockRenderer } from "@/components/blocks/BlockRenderer";
import { UnderConstructionBanner } from "@/components/reader/UnderConstructionBanner";
import { OnThisPage } from "@/components/reader/OnThisPage";
import { PageHeader } from "@/components/reader/PageHeader";
import { PrevNextBar } from "@/components/reader/PrevNextBar";
import { PageFooter } from "@/components/reader/PageFooter";
import {
  PaneContext,
  type DeckState,
  type SlideParam,
} from "@/components/reader/paneContext";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { Skeleton } from "@/components/ui/skeleton";
import { useScrollMemory } from "@/components/reader/useScrollMemory";

function usePageDoc(
  page: ManifestPage,
  isCurrent: boolean,
): PageDoc | undefined {
  // Usually loaded already (the swiper preloads neighbors): no skeleton frame.
  const [doc, setDoc] = useState(() => peekPage(page.path));

  // Panes are keyed by slug, so page.path is stable for this instance's
  // lifetime — no stale-doc reset needed before the (usually cached) load.
  // Runs again when the pane becomes the current one: turning to a page
  // whose load failed retries it.
  useEffect(() => {
    let cancelled = false;
    loadPage(page.path)
      .then((loaded) => {
        if (!cancelled) setDoc(loaded);
      })
      .catch(() => {
        // Pane stays on skeleton; navigation remains possible throughout.
      });
    return () => {
      cancelled = true;
    };
  }, [page.path, isCurrent]);

  return doc;
}

interface PagePaneProps {
  locale: string;
  manifest: LocaleManifest;
  position: PagePosition;
  isCurrent: boolean;
  slide?: SlideParam;
  /** A slideset of this page walks on into the neighbouring page. */
  onStep: (from: PagePosition, dir: 1 | -1, cut: boolean) => void;
  /** Set on a book's last page: the book to read next. */
  nextBook?: { label: string; href: string };
  /** The page's book holds step guides: how to lay out before the doc is in. */
  likelyGuide?: boolean;
}

/**
 * One page of the PageSwiper: owns its vertical scroll (the horizontal track
 * never scrolls vertically) and remembers its scroll position per slug.
 *
 * Very wide screens add a rail beside the page: a guide's steps, or an article's
 * headings.
 */
export const PagePane = memo(function PagePane({
  locale,
  manifest,
  position,
  isCurrent,
  slide,
  onStep,
  nextBook,
  likelyGuide = false,
}: PagePaneProps) {
  const { t } = useTranslation();
  const { page } = position;
  const doc = usePageDoc(page, isCurrent);
  const scrollRef = useScrollMemory(
    `${locale}:${page.collection}:${page.slug}`,
    !!doc,
  );
  const [deck, setDeck] = useState<DeckState>();
  const pane = useMemo(
    () => ({
      locale,
      position,
      isCurrent,
      slide,
      step: (dir: 1 | -1, cut: boolean) => onStep(position, dir, cut),
      reportDeck: setDeck,
    }),
    [locale, position, isCurrent, slide, onStep],
  );

  const book = manifest.collections.find((c) => c.slug === page.collection);
  const bookLabel = book?.label ?? page.collection;
  const seo = useSeoStrings();
  useHead(
    isCurrent && doc
      ? pageHead(
          seo,
          doc,
          {
            label: bookLabel,
            description: book && bookDescription(t, book),
          },
          book && pageVariant(page, book),
        )
      : undefined,
  );
  const trail = useMemo(
    () => readerBreadcrumb(manifest, page).slice(0, -1),
    [manifest, page],
  );
  const { description, body } = useMemo(
    () => (doc ? splitIntro(doc.blocks) : { body: [] }),
    [doc],
  );

  // A step guide: title, intro and slideset share the first screen, the
  // slideset taking whatever height is left of it.
  const deckAt = body.findIndex((b) => b.type === "slideset");
  const isGuide = doc ? deckAt !== -1 : likelyGuide;
  const deckBlock = body[deckAt];
  const steps =
    deckBlock?.type === "slideset"
      ? deckBlock.slides.map(
          (s, i) => s.title ?? t("reader.stepN", { n: i + 1 }),
        )
      : undefined;
  const hasRail =
    !!doc && ((steps?.length ?? 0) > 1 || doc.headings.length > 1);

  return (
    <PaneContext value={pane}>
      <div
        ref={scrollRef}
        data-page-scroll
        tabIndex={-1}
        // A size container: 100cqh is one screen of this pane.
        className="h-full overflow-y-auto overscroll-y-contain px-4 outline-none [container-type:size] md:px-8"
      >
        <div className="mx-auto flex max-w-336 gap-10 2xl:gap-14">
          {/* The column is the inline-size container slidesets widen into
              (cqi), so a deck never runs under the rail. */}
          <div className="@container min-w-0 flex-1">
            <article className="mx-auto max-w-3xl pb-2 md:pb-8">
              <div
                className={cn(
                  "pt-2",
                  // At least one screen: what cannot fit makes the column
                  // grow and the page scroll. Nothing but the slideset gives way.
                  isGuide
                    ? "flex min-h-[100cqh] flex-col *:shrink-0 md:pt-6"
                    : "md:pt-10",
                )}
              >
                <PageHeader
                  locale={locale}
                  page={page}
                  bookLabel={bookLabel}
                  trail={trail}
                  description={description}
                  doc={doc}
                  compact={isGuide}
                  current={isCurrent}
                />
                {(page.underDevelopment || doc?.underDevelopment) && (
                  <UnderConstructionBanner size={isGuide ? "line" : "full"} />
                )}
                {doc ? (
                  <BlockRenderer
                    blocks={isGuide ? body.slice(0, deckAt + 1) : body}
                  />
                ) : isGuide ? (
                  <Skeleton
                    className="mt-1 mb-2 min-h-80 flex-1 rounded-xl"
                    aria-busy="true"
                  />
                ) : (
                  <div className="space-y-3" aria-busy="true">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                    <Skeleton className="h-48 w-full" />
                    <Skeleton className="h-4 w-2/3" />
                  </div>
                )}
              </div>
              {doc && isGuide && (
                <BlockRenderer
                  blocks={body.slice(deckAt + 1)}
                  bindSlideParam={false}
                />
              )}
              {/* The page's end, as wide as a guide's deck above it. */}
              <div className={cn(isGuide && GUIDE_BLEED)}>
                <PageFooter
                  collection={page.collection}
                  title={page.title}
                  docId={page.id}
                  updatedAt={doc?.updatedAt ?? page.updatedAt}
                />
                <PrevNextBar
                  locale={locale}
                  position={position}
                  nextBook={nextBook}
                />
                <SiteFooter compact />
              </div>
            </article>
          </div>
          {hasRail && (
            <div className="hidden w-56 shrink-0 2xl:block">
              <OnThisPage
                steps={steps}
                deck={deck}
                headings={doc.headings}
                scrollRef={scrollRef}
                className={cn(
                  "sticky top-0 max-h-[100cqh] overflow-y-auto pb-8",
                  isGuide ? "pt-8" : "pt-12",
                )}
              />
            </div>
          )}
        </div>
      </div>
    </PaneContext>
  );
});
