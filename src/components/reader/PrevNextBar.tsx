import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { PagePosition } from "@/lib/content/neighbors";
import { cn } from "@/lib/utils";

const CARD =
  "group flex min-w-0 flex-col gap-1 rounded-xl border border-border px-4 py-3.5 transition-colors duration-150 hover:border-primary/50 hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/**
 * Always-rendered link navigation. Swiping is an enhancement; these real
 * links are the accessibility and no-gesture baseline.
 */
export function PrevNextBar({
  locale,
  position,
  nextBook,
}: {
  locale: string;
  position: PagePosition;
  /** On a book's last page: the book to read next, in the "next" slot. */
  nextBook?: { label: string; href: string };
}) {
  const { t } = useTranslation();
  const { prev, next } = position;
  if (!prev && !next && !nextBook) return null;

  return (
    <nav className="mt-4 grid gap-3 sm:grid-cols-2">
      {prev ? (
        <Link
          to="/$locale/$"
          params={{ locale, _splat: `${prev.collection}/${prev.slug}` }}
          className={CARD}
          aria-label={`${t("reader.previousPage")}: ${prev.title}`}
        >
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ArrowLeft
              className="size-3.5 transition-transform duration-150 group-hover:-translate-x-0.5"
              aria-hidden
            />
            {t("reader.previous")}
          </span>
          <span className="truncate text-[15px] font-medium text-foreground group-hover:text-primary">
            {prev.title}
          </span>
        </Link>
      ) : (
        <span className="hidden sm:block" />
      )}
      {next && (
        <Link
          to="/$locale/$"
          params={{ locale, _splat: `${next.collection}/${next.slug}` }}
          className={cn(CARD, "items-end text-right")}
          aria-label={`${t("reader.nextPage")}: ${next.title}`}
        >
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {t("reader.next")}
            <ArrowRight
              className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden
            />
          </span>
          <span className="max-w-full truncate text-[15px] font-medium text-foreground group-hover:text-primary">
            {next.title}
          </span>
        </Link>
      )}
      {!next && nextBook && (
        // Named by the book alone: the "up next" line is decoration.
        <Link to={nextBook.href} className={cn(CARD, "items-end text-right")}>
          <span
            aria-hidden
            className="flex items-center gap-1.5 text-xs text-muted-foreground"
          >
            {t("reader.upNext")}
            <ArrowRight
              className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden
            />
          </span>
          <span className="max-w-full truncate text-[15px] font-medium text-foreground group-hover:text-primary">
            {nextBook.label}
          </span>
        </Link>
      )}
    </nav>
  );
}
