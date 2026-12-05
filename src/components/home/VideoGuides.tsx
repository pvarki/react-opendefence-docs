import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, ArrowUpRight, Play } from "lucide-react";
import { withBase } from "@/lib/base";
import { useLocalizedSplat } from "@/lib/useLocalizedSplat";
import { cn } from "@/lib/utils";
import {
  VIDEO_GUIDES,
  formatDuration,
  nextPublished,
  playerStateOf,
  playlistFor,
  posterPath,
  videoSeconds,
  videoSource,
  type VideoGuide,
} from "@/lib/videoGuides";
import { SectionHeader } from "./HomeCards";
import { HomeLink } from "./HomeLink";

const YT_ORIGIN = "https://www.youtube-nocookie.com";

const BUTTON =
  "inline-flex h-11 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:h-10";
const FILLED = "bg-cta text-cta-foreground hover:bg-cta-hover";
const ENDED = 0;

/** Poster and length follow the cut the reader gets. */
const poster = (v: VideoGuide, locale: string) =>
  withBase(posterPath(v, videoSource(v, locale).lang));
const duration = (v: VideoGuide, locale: string) =>
  formatDuration(videoSeconds(v, videoSource(v, locale).lang));

/**
 * The intro video series: a player with the list beside it (below on
 * phones). The player is a poster until someone presses play, so the page
 * makes no request to YouTube on its own. A finished video moves on to the
 * next, and the button under the player leads to the docs of the one shown.
 */
export function VideoGuides({ id, locale }: { id: string; locale: string }) {
  const { t } = useTranslation();
  const localize = useLocalizedSplat(locale);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const moved = useRef(false);

  const video = VIDEO_GUIDES[index];
  const { lang, id: youtubeId } = videoSource(video, locale);
  const title = t(`home.videos.items.${video.key}.title`);
  const playlist = playlistFor(locale);

  const play = (i: number) => {
    moved.current = true;
    setIndex(i);
    setPlaying(Boolean(videoSource(VIDEO_GUIDES[i], locale).id));
  };

  // When a video ends, play the next one that is on YouTube.
  useEffect(() => {
    if (!playing) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YT_ORIGIN) return;
      if (e.source !== frame.current?.contentWindow) return;
      if (playerStateOf(e.data) !== ENDED) return;
      const next = nextPublished(index, locale);
      if (next !== undefined) {
        moved.current = true;
        setIndex(next);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [playing, index, locale]);

  // Keep the current video in view in the list. Scrolls the list only, never
  // the page or the shelf around it.
  useEffect(() => {
    if (!moved.current) return;
    const ol = list.current;
    const item = ol?.children[index] as HTMLElement | undefined;
    if (!ol || !item) return;
    const left = Math.min(
      Math.max(
        ol.scrollLeft,
        item.offsetLeft + item.offsetWidth - ol.clientWidth,
      ),
      item.offsetLeft,
    );
    const top = Math.min(
      Math.max(
        ol.scrollTop,
        item.offsetTop + item.offsetHeight - ol.clientHeight,
      ),
      item.offsetTop,
    );
    ol.scrollTo({ left, top, behavior: "smooth" });
  }, [index]);

  // Built only once playing (in the browser): the prerender has no window.
  const embedSrc = () =>
    `${YT_ORIGIN}/embed/${youtubeId}?autoplay=1&rel=0&playsinline=1` +
    `&enablejsapi=1&hl=${locale}&origin=${encodeURIComponent(window.location.origin)}`;

  return (
    <>
      <SectionHeader
        id={id}
        eyebrow={t("home.videos.eyebrow")}
        title={t("home.videos.title")}
        action={
          playlist ? (
            <a
              href={`https://www.youtube.com/playlist?list=${playlist}`}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-1.5 py-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {t("home.videos.playlist")}
              <ArrowUpRight
                className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden
              />
            </a>
          ) : undefined
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-6">
        <div className="min-w-0">
          <div className="relative aspect-video overflow-hidden rounded-xl border border-border bg-code">
            {playing && youtubeId ? (
              <iframe
                ref={frame}
                key={youtubeId}
                src={embedSrc()}
                title={title}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="absolute inset-0 size-full"
                onLoad={() =>
                  frame.current?.contentWindow?.postMessage(
                    JSON.stringify({ event: "listening", id: "video-guides" }),
                    YT_ORIGIN,
                  )
                }
              />
            ) : (
              <button
                type="button"
                onClick={() => play(index)}
                disabled={!youtubeId}
                aria-label={t("home.videos.play", { title })}
                className="group absolute inset-0 size-full disabled:cursor-default"
              >
                <img
                  src={poster(video, locale)}
                  alt=""
                  className="size-full object-cover"
                />
                {/* Bottom left, clear of the poster's title and phone. On
                    phones the poster is too small for it: the Watch button
                    sits under the poster instead. */}
                <span
                  className={cn(
                    "absolute bottom-3 left-3 hidden h-10 items-center gap-2.5 rounded-full pr-4 pl-1.5 text-sm font-medium shadow-[0_8px_24px_rgb(0_0_0/0.45)] transition-colors duration-150 sm:inline-flex md:bottom-5 md:left-5 md:h-12 md:pl-2",
                    youtubeId
                      ? "bg-cta text-cta-foreground group-hover:bg-cta-hover"
                      : "bg-background/85 text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-7 items-center justify-center rounded-full md:size-8",
                      youtubeId ? "bg-cta-foreground/15" : "bg-surface-2",
                    )}
                  >
                    <Play
                      className="size-3.5 translate-x-px fill-current md:size-4"
                      aria-hidden
                    />
                  </span>
                  {youtubeId
                    ? `${t("home.videos.watch")} · ${duration(video, locale)}`
                    : t("home.videos.notYet")}
                </span>
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6">
            <div className="flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-subtle">
                  {t("home.videos.part", {
                    n: index + 1,
                    total: VIDEO_GUIDES.length,
                  })}
                  {" · "}
                  {duration(video, locale)}
                </p>
                <h3 className="mt-1 text-[17px] leading-snug font-semibold text-foreground md:text-xl">
                  {title}
                </h3>
              </div>
              {/* Phones: the poster is too small for a button on it, so
                  the play button sits beside the title. */}
              {!playing && youtubeId && (
                <button
                  type="button"
                  onClick={() => play(index)}
                  aria-label={t("home.videos.play", { title })}
                  className="flex size-12 shrink-0 items-center justify-center rounded-full bg-cta text-cta-foreground shadow-[0_8px_20px_rgb(0_0_0/0.35)] transition-colors hover:bg-cta-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:hidden"
                >
                  <Play
                    className="size-5 translate-x-px fill-current"
                    aria-hidden
                  />
                </button>
              )}
            </div>
            {video.docs && (
              <HomeLink
                locale={locale}
                target={
                  "splat" in video.docs
                    ? { splat: localize(video.docs.splat) }
                    : video.docs
                }
                className={cn("group self-start", BUTTON, FILLED)}
              >
                {t(`home.videos.items.${video.key}.docs`)}
                <ArrowRight
                  className="size-4 transition-transform duration-150 group-hover:translate-x-[3px]"
                  aria-hidden
                />
              </HomeLink>
            )}
          </div>
          {lang !== locale && (
            <p className="mt-3 text-sm text-subtle">
              {t("home.videos.inEnglish")}
            </p>
          )}
        </div>

        {/* On wide screens the list is as tall as the player column and
            scrolls; on phones it is a sideways row (its own swipe scope, so
            a swipe there scrolls the row, not the shelf). */}
        <div className="min-w-0 lg:relative">
          <ol
            ref={list}
            data-swipe-scope="videos"
            className="relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:-mx-8 md:scroll-px-8 md:px-8 lg:absolute lg:inset-0 lg:mx-0 lg:snap-none lg:scroll-px-0 lg:flex-col lg:gap-1 lg:overflow-x-hidden lg:overflow-y-auto lg:px-0 lg:pr-1 lg:pb-0 lg:[scrollbar-width:thin]"
          >
            {VIDEO_GUIDES.map((v, i) => {
              const active = i === index;
              return (
                <li key={v.key} className="shrink-0 snap-start lg:shrink">
                  <button
                    type="button"
                    onClick={() => play(i)}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "group flex w-40 flex-col gap-2 rounded-lg border p-1.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:w-full lg:flex-row lg:items-center lg:gap-3",
                      active
                        ? "border-primary/50 bg-surface-2"
                        : "border-transparent hover:bg-surface",
                    )}
                  >
                    <span className="relative block aspect-video w-full shrink-0 overflow-hidden rounded-md border border-border lg:w-28">
                      <img
                        src={poster(v, locale)}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
                      <span className="absolute right-1 bottom-1 rounded-sm bg-background/85 px-1 font-mono text-[10px] leading-4 text-foreground">
                        {duration(v, locale)}
                      </span>
                      {/* Phones: on the picture, so every card keeps its
                          shape; wide screens say it beside the title. */}
                      {active && playing && (
                        <span className="absolute bottom-1 left-1 rounded-sm bg-cta px-1.5 font-mono text-[10px] leading-4 font-semibold tracking-[0.08em] text-cta-foreground uppercase lg:hidden">
                          {t("home.videos.playing")}
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 px-0.5 lg:px-0">
                      {active && playing && (
                        <span className="hidden font-mono text-[10px] font-semibold tracking-[0.12em] text-eyebrow uppercase lg:block">
                          {t("home.videos.playing")}
                        </span>
                      )}
                      <span
                        className={cn(
                          "line-clamp-2 text-sm leading-snug",
                          active
                            ? "font-medium text-foreground"
                            : "text-muted-foreground group-hover:text-foreground",
                        )}
                      >
                        {t(`home.videos.items.${v.key}.title`)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </>
  );
}
