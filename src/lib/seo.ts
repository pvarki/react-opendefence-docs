import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  DEFAULT_LOCALE,
  normalizeLocale,
  type Locale,
} from "@shared/content-schema";
import {
  SITE_NAME,
  headElements,
  type HeadSpec,
  type SeoStrings,
} from "@shared/seo";
import { withBase } from "@/lib/base";

/** Marks the elements this module owns (the build's prerendered ones too). */
const ATTR = "data-seo";

function clearHead() {
  for (const el of document.head.querySelectorAll(`[${ATTR}]`)) el.remove();
}

/** Replaces the page's managed <head> elements with `spec`'s. */
export function applyHead(spec: HeadSpec) {
  clearHead();
  // The cover from wherever the app is served (its static HTML names the
  // production one, for bots).
  const asset = (path: string) =>
    new URL(withBase(path), window.location.origin).href;
  for (const { tag, attrs, text } of headElements(spec, asset)) {
    if (tag === "title") {
      document.title = text ?? SITE_NAME;
      continue;
    }
    const el = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs))
      el.setAttribute(name, value);
    if (text) el.textContent = text;
    el.setAttribute(ATTR, "");
    document.head.append(el);
  }
}

/**
 * Keeps <head> (title, description, canonical, hreflang, Open Graph, JSON-LD)
 * in step with the route. `undefined` leaves it alone — a page that is not
 * the current one, or whose data is still loading. Unmounting resets it, so
 * a route without its own head never shows the previous route's.
 */
export function useHead(spec: HeadSpec | undefined) {
  // By value: callers build a fresh object every render.
  const key = spec && JSON.stringify(spec);
  useEffect(() => {
    if (!key) return;
    applyHead(JSON.parse(key) as HeadSpec);
    return () => {
      clearHead();
      document.title = SITE_NAME;
    };
  }, [key]);
}

/** The localized strings every head needs. */
export function useSeoStrings(): SeoStrings {
  const { t } = useTranslation();
  return {
    homeTitle: t("seo.homeTitle"),
    homeDescription: t("seo.homeDescription"),
    imageAlt: t("seo.imageAlt"),
    home: t("nav.home"),
  };
}

/** A route's `$locale` param, already validated by the locale route. */
export function asLocale(param: string): Locale {
  return normalizeLocale(param) ?? DEFAULT_LOCALE;
}
