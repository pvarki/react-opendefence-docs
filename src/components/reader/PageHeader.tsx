import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Check, ChevronRight, Copy } from "lucide-react";
import type { ManifestPage, PageDoc } from "@shared/content-schema";
import { Button } from "@/components/ui/button";
import { pageMarkdown } from "@/lib/pageMarkdown";
import { GUIDE_BLEED } from "@/lib/pageFrame";
import { cn } from "@/lib/utils";

const CAN_COPY = typeof navigator !== "undefined" && !!navigator.clipboard;

/**
 * A page's head: where it sits in the book (book › chapter), the title with
 * a "Copy page" action, and the page's short description when it has one.
 * The trail and the action are for wide screens; phones keep the first
 * screen for the guide itself.
 */
export function PageHeader({
  locale,
  page,
  bookLabel,
  trail,
  description,
  doc,
  compact,
  current,
}: {
  locale: string;
  page: ManifestPage;
  bookLabel: string;
  /** Chapters between the book and the page. */
  trail: string[];
  description?: string;
  doc?: PageDoc;
  /** A step guide: a tighter head, so the deck gets the screen. */
  compact: boolean;
  /**
   * The page on screen. Its neighbours stay rendered in the swiper; one <h1>
   * per document, so theirs is plain text.
   */
  current: boolean;
}) {
  const { t } = useTranslation();
  const Title = current ? "h1" : "p";

  return (
    // A guide's head spans the deck below it, edge to edge.
    <header
      className={cn(compact ? cn("mb-3 md:mb-5", GUIDE_BLEED) : "mb-4 md:mb-8")}
    >
      <nav
        aria-label={t("nav.breadcrumb")}
        className="mb-2 hidden min-w-0 items-center gap-1.5 text-sm md:flex"
      >
        <Link
          to="/$locale/$"
          params={{ locale, _splat: page.collection }}
          className={cn(
            "shrink-0 font-medium transition-colors",
            trail.length
              ? "text-muted-foreground hover:text-foreground"
              : "text-primary hover:text-primary/80",
          )}
        >
          {bookLabel}
        </Link>
        {trail.map((part, i) => (
          <span
            key={`${i}:${part}`}
            className="flex min-w-0 items-center gap-1.5"
          >
            <ChevronRight
              className="size-3.5 shrink-0 text-subtle"
              aria-hidden
            />
            <span
              className={cn(
                "truncate font-medium",
                i === trail.length - 1
                  ? "text-primary"
                  : "text-muted-foreground",
              )}
            >
              {part}
            </span>
          </span>
        ))}
      </nav>
      <div className="flex items-start justify-between gap-4">
        <Title
          className={cn(
            "min-w-0 font-semibold tracking-[-0.025em] text-balance text-foreground",
            compact
              ? "text-xl leading-snug md:text-[28px] md:leading-tight"
              : "text-2xl leading-tight md:text-[34px]",
          )}
        >
          {page.title}
        </Title>
        {CAN_COPY && <CopyPageButton doc={doc} />}
      </div>
      {description && (
        <p
          className={cn(
            "mt-1.5 max-w-2xl text-pretty text-muted-foreground md:mt-2",
            compact ? "text-sm md:text-base" : "text-base md:text-lg",
          )}
        >
          {description}
        </p>
      )}
    </header>
  );
}

function CopyPageButton({ doc }: { doc?: PageDoc }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = () => {
    if (!doc) return;
    const markdown = pageMarkdown(doc, {
      origin: window.location.origin,
      url: window.location.href.split(/[?#]/)[0],
    });
    void navigator.clipboard.writeText(markdown).then(() => setCopied(true));
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={copy}
      disabled={!doc}
      title={t("reader.copyPageHint")}
      className="mt-0.5 hidden rounded-lg text-muted-foreground hover:text-foreground md:inline-flex"
    >
      {copied ? <Check className="text-success" /> : <Copy />}
      <span aria-live="polite">
        {copied ? t("reader.copied") : t("reader.copyPage")}
      </span>
    </Button>
  );
}
