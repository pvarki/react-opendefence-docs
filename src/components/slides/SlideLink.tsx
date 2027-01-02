import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { SlideLink as SlideLinkData } from "@shared/content-schema";
import { Button } from "@/components/ui/button";

/**
 * A slide's link as a button under its text: the site's secondary button with
 * an arrow. One line where the label fits, wrapped inside the text column where
 * it does not; never wider than that column.
 */
export function SlideLink({ link }: { link: SlideLinkData }) {
  // Sized in em: the deck's text fit and the reader's text size scale the
  // button with the words above it.
  const className =
    "mt-[0.6em] flex h-auto w-fit min-h-[2.5em] max-w-full justify-start gap-[0.5em] px-[1em] py-[0.35em] text-left text-[0.85em] leading-tight whitespace-normal no-underline hover:no-underline [&_svg:not([class*='size-'])]:size-[1.15em]";
  const label = (
    <>
      <span>{link.label}</span>
      <ArrowRight aria-hidden />
    </>
  );
  return (
    <Button asChild variant="secondary" className={className}>
      {link.href.startsWith("/") ? (
        <Link to={link.href}>{label}</Link>
      ) : (
        <a href={link.href} target="_blank" rel="noopener noreferrer">
          {label}
        </a>
      )}
    </Button>
  );
}
