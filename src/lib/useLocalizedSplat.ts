import { useEffect, useState } from "react";
import {
  DEFAULT_LOCALE,
  normalizeLocale,
  type TranslationsFile,
} from "@shared/content-schema";
import { loadTranslations } from "@/lib/content/loader";

/**
 * Hand-picked links (home page) are written as English reader splats, e.g.
 * "deploy-app/joining-a-deploy-app-p9htrbBL4S". Page slugs differ per
 * locale, so map each to the reader's locale through the synced
 * translations map. Until that loads, or when a page is untranslated, the
 * English splat is returned (the reader then serves it with a fallback
 * banner). Book splats ("guides/tak-guide") are the same in every locale.
 */
export function useLocalizedSplat(locale: string): (enSplat: string) => string {
  const target = normalizeLocale(locale) ?? DEFAULT_LOCALE;
  const [map, setMap] = useState<TranslationsFile | null>(null);

  useEffect(() => {
    if (target === DEFAULT_LOCALE) return;
    let live = true;
    loadTranslations(DEFAULT_LOCALE)
      .then((t) => live && setMap(t))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [target]);

  return (enSplat) => {
    if (target === DEFAULT_LOCALE || !map) return enSplat;
    const slug = enSplat.split("/").pop() ?? "";
    const path = map[slug]?.[target];
    const prefix = `/${target}/`;
    return path?.startsWith(prefix) ? path.slice(prefix.length) : enSplat;
  };
}
