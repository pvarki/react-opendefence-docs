import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Command as CommandPrimitive } from "cmdk";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CornerDownLeft,
  Download,
  FileText,
  LayoutGrid,
  LoaderCircle,
  LogIn,
  Map as MapIcon,
  Search,
  SearchX,
  type LucideIcon,
} from "lucide-react";
import {
  DEFAULT_LOCALE,
  normalizeLocale,
  type LocaleManifest,
} from "@shared/content-schema";
import {
  Command,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { Button } from "@/components/ui/button";
import { loadManifest } from "@/lib/content/loader";
import { HOTKEY_LABEL, OPEN_SEARCH_EVENT } from "@/lib/openSearch";
import { searchDocs, type SearchHit } from "@/lib/search/pagefind-client";
import { SHELF_LABEL_KEYS, SHELF_STOPS } from "@/lib/shelfNav";
import { useLocalizedSplat } from "@/lib/useLocalizedSplat";
import { cn } from "@/lib/utils";

// Product names are not translated.
const SUGGESTIONS = ["ATAK", "iTAK", "Matrix", "MediaMTX", "CryptPad"];

/** Hand-picked pages for the empty palette (English splats, localized). */
const QUICK_LINKS: { labelKey: string; splat: string; icon: LucideIcon }[] = [
  {
    labelKey: "home.popularLinks.intro",
    splat: "deploy-app/introduction-d1XzfzOkpz",
    icon: BookOpen,
  },
  {
    labelKey: "home.start.join.title",
    splat: "deploy-app/joining-a-deploy-app-p9htrbBL4S",
    icon: LogIn,
  },
  {
    labelKey: "home.popularLinks.installAtak",
    splat: "guides/tak-guide/download-the-app-bJC3Opax4P",
    icon: Download,
  },
  {
    labelKey: "home.popularLinks.offlineMaps",
    splat: "guides/tak-guide/downloading-maps-for-offline-use-AhUMNQ8mmS",
    icon: MapIcon,
  },
];

/** Small mono uppercase group headings, like the site's eyebrows. */
const GROUP =
  "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:tracking-[0.14em] [&_[cmdk-group-heading]]:text-subtle [&_[cmdk-group-heading]]:uppercase";

const ITEM =
  "group/item gap-3 rounded-lg px-3 py-2.5 data-[selected=true]:bg-surface-2";

/** Icon tile at the start of a row; lights up on the selected row. */
function ItemIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors group-data-[selected=true]/item:border-primary/40 group-data-[selected=true]/item:text-primary">
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

/** ↵ on the selected row: Enter opens it. */
function EnterHint() {
  return (
    <CornerDownLeft
      className="ml-auto size-4 shrink-0 text-subtle opacity-0 transition-opacity group-data-[selected=true]/item:opacity-100"
      aria-hidden
    />
  );
}

/** Hits grouped by book, in the order pagefind ranked their best page. */
function groupByBook(hits: SearchHit[]): [string, SearchHit[]][] {
  const groups = new Map<string, SearchHit[]>();
  for (const hit of hits) {
    const list = groups.get(hit.collection);
    if (list) list.push(hit);
    else groups.set(hit.collection, [hit]);
  }
  return [...groups];
}

/** Desktop search: header button + command palette over pagefind. */
export function CommandMenu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const params = useParams({ strict: false });
  const locale = normalizeLocale(params.locale ?? "") ?? DEFAULT_LOCALE;
  const localize = useLocalizedSplat(locale);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [manifest, setManifest] = useState<LocaleManifest | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
    };
  }, []);

  // Book labels for the result groups.
  useEffect(() => {
    if (!open) return;
    let live = true;
    loadManifest(locale)
      .then((m) => live && setManifest(m))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [open, locale]);

  const bookLabel = useMemo(() => {
    const labels = new Map(
      manifest?.collections.map((c) => [c.slug, c.label]) ?? [],
    );
    return (slug: string) => labels.get(slug) ?? slug;
  }, [manifest]);

  const onQuery = useCallback((value: string) => {
    setQuery(value);
    latest.current = value;
    clearTimeout(debounce.current);
    if (value.trim().length < 2) {
      setHits([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    debounce.current = setTimeout(() => {
      void searchDocs(value)
        .then((found) => {
          // A slower, older query must not overwrite a newer one.
          if (latest.current === value) setHits(found);
        })
        .finally(() => {
          if (latest.current === value) setSearching(false);
        });
    }, 150);
  }, []);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) onQuery("");
  };

  const go = (to: string, search?: Record<string, string>) => {
    onOpenChange(false);
    void navigate({ to, params: { locale }, search });
  };

  const hasQuery = query.trim().length >= 2;
  const groups = groupByBook(hits);

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="hidden justify-start gap-2 rounded-lg bg-surface font-normal text-muted-foreground hover:bg-surface-2 md:flex lg:w-52 xl:w-64"
        onClick={() => setOpen(true)}
      >
        <Search className="size-4" />
        <span className="sr-only lg:not-sr-only">
          {t("search.placeholder")}
        </span>
        <Kbd className="ml-auto hidden lg:inline-flex">{HOTKEY_LABEL}</Kbd>
      </Button>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showCloseButton={false}
          overlayClassName="bg-black/60 backdrop-blur-[3px]"
          className="top-[12vh] translate-y-0 gap-0 overflow-hidden rounded-2xl border-border bg-surface p-0 shadow-2xl shadow-black/60 sm:max-w-2xl"
        >
          <DialogTitle className="sr-only">{t("nav.search")}</DialogTitle>
          <DialogDescription className="sr-only" />
          {/* Filtering is pagefind's job — cmdk must not re-filter results. */}
          <Command shouldFilter={false} loop className="bg-transparent">
            <div className="flex h-15 items-center gap-3 border-b border-border px-5">
              {searching ? (
                <LoaderCircle
                  className="size-5 shrink-0 animate-spin text-primary"
                  aria-hidden
                />
              ) : (
                <Search className="size-5 shrink-0 text-primary" aria-hidden />
              )}
              <CommandPrimitive.Input
                ref={inputRef}
                value={query}
                onValueChange={onQuery}
                placeholder={t("search.placeholder")}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                // iPad Safari zooms into inputs under 16px.
                className="h-full min-w-0 flex-1 bg-transparent text-[max(16px,1.0625rem)] text-foreground outline-none placeholder:text-subtle"
              />
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={t("search.hintClose")}
              >
                <Kbd className="pointer-events-auto h-6 cursor-pointer px-1.5 font-mono text-[11px] uppercase">
                  Esc
                </Kbd>
              </button>
            </div>

            <CommandList className="max-h-[min(60vh,28rem)] scroll-py-2 p-2">
              {!hasQuery && (
                <>
                  <div className="px-3 pt-2 pb-3">
                    <p className="pb-2 font-mono text-[11px] font-semibold tracking-[0.14em] text-eyebrow uppercase">
                      {t("search.suggested")}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {SUGGESTIONS.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => {
                            onQuery(term);
                            // The chip is about to go, and focus with it.
                            inputRef.current?.focus();
                          }}
                          className="rounded-full border border-border bg-background px-3 py-1 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                  <CommandGroup heading={t("search.jumpTo")} className={GROUP}>
                    {QUICK_LINKS.map((link) => (
                      <CommandItem
                        key={link.splat}
                        value={`page:${link.splat}`}
                        className={ITEM}
                        onSelect={() =>
                          go(`/${locale}/${localize(link.splat)}`)
                        }
                      >
                        <ItemIcon icon={link.icon} />
                        <span className="truncate font-medium">
                          {t(link.labelKey)}
                        </span>
                        <EnterHint />
                      </CommandItem>
                    ))}
                  </CommandGroup>
                  <CommandGroup
                    heading={t("search.sections")}
                    className={GROUP}
                  >
                    {SHELF_STOPS.filter((s) => s.path).map((stop) => (
                      <CommandItem
                        key={stop.id}
                        value={`shelf:${stop.id}`}
                        className={ITEM}
                        onSelect={() => go(`/$locale/${stop.path}`)}
                      >
                        <ItemIcon icon={LayoutGrid} />
                        <span className="truncate font-medium">
                          {t(SHELF_LABEL_KEYS[stop.id])}
                        </span>
                        <EnterHint />
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {hasQuery && !searching && hits.length === 0 && (
                <div className="flex flex-col items-center px-6 py-12 text-center">
                  <SearchX className="size-8 text-subtle" aria-hidden />
                  <p className="mt-3 text-sm font-medium text-foreground">
                    {t("search.noResultsFor", { query: query.trim() })}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t("search.noResultsHint")}
                  </p>
                </div>
              )}

              {hasQuery &&
                groups.map(([book, bookHits]) => (
                  <CommandGroup
                    key={book}
                    heading={bookLabel(book)}
                    className={GROUP}
                  >
                    {bookHits.map((hit) => (
                      <CommandItem
                        key={hit.url}
                        value={hit.url}
                        className={cn(ITEM, "items-start")}
                        onSelect={() => go(hit.to, hit.search)}
                      >
                        <ItemIcon icon={FileText} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-foreground">
                            {hit.title}
                          </p>
                          <p
                            className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-muted-foreground [&_mark]:rounded-[3px] [&_mark]:bg-primary/15 [&_mark]:font-medium [&_mark]:text-primary"
                            dangerouslySetInnerHTML={{ __html: hit.excerpt }}
                          />
                        </div>
                        <EnterHint />
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ))}
            </CommandList>

            <div className="flex items-center gap-4 border-t border-border bg-background/40 px-5 py-2.5 text-xs text-subtle">
              <span className="flex items-center gap-1.5">
                <Kbd className="h-5 bg-surface-2">
                  <ArrowUp aria-hidden />
                </Kbd>
                <Kbd className="h-5 bg-surface-2">
                  <ArrowDown aria-hidden />
                </Kbd>
                {t("search.hintNavigate")}
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd className="h-5 bg-surface-2">
                  <CornerDownLeft aria-hidden />
                </Kbd>
                {t("search.hintOpen")}
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd className="h-5 bg-surface-2 font-mono text-[10px] uppercase">
                  Esc
                </Kbd>
                {t("search.hintClose")}
              </span>
            </div>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
