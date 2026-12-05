import type { HomeTarget } from "@/components/home/HomeLink";

/**
 * The intro video series on the home page (made in the odl videos project,
 * videos/out/<file>.mp4 and videos/out/fi/<file>.mp4).
 *
 * To publish a video: paste its YouTube id (the part after "watch?v=") into
 * `youtube` under its language. Each video plays in the reader's language
 * when that cut is on YouTube, else in English (with a note saying so); with
 * no id at all it is listed but can't be played. Without any id the section
 * stays hidden on the live site.
 *
 * Posters are the videos' title frames, self-hosted in
 * public/images/video-guides/<lang>/<file>.webp, so nothing is fetched from
 * YouTube until someone presses play. A language without posters (see
 * POSTER_LANGS) shows the English ones.
 */

/** Languages a video can have a cut in. Other locales get the English. */
export type VideoLang = "en" | "fi" | "sv";

export function videoLang(locale: string): VideoLang {
  return locale === "fi" || locale === "sv" ? locale : "en";
}

/** Languages with posters in public/images/video-guides/. */
export const POSTER_LANGS: readonly VideoLang[] = ["en", "fi"];

/**
 * Each locale's YouTube playlist, for the "Open on YouTube" link. Unlisted:
 * reachable by link, not by search. A locale without one links the English.
 * The fi and sv playlists hold English videos until their own cuts are
 * uploaded; a video plays in Finnish or Swedish once its `youtube.fi` or
 * `youtube.sv` id is set.
 */
export const VIDEO_PLAYLIST: Record<string, string> = {
  en: "PLSrClgfI_Ozo",
  fi: "PLDQEnSoBvtbg",
  sv: "PLESdnker9kuY",
};

/** The playlist to link for a locale: its own, else the English one. */
export function playlistFor(locale: string): string {
  return VIDEO_PLAYLIST[locale] || VIDEO_PLAYLIST.en;
}

export interface VideoGuide {
  /** Key under home.videos.items in the locale files. */
  key: string;
  /** File name in videos/out/ and public/images/video-guides/<lang>/. */
  file: string;
  /** YouTube id of each cut; "" while it is not on YouTube. */
  youtube: Record<VideoLang, string>;
  /** Length of each cut, in seconds; a missing one shows the English. */
  seconds: { en: number } & Partial<Record<VideoLang, number>>;
  /** Docs to read next; the button label is home.videos.items.<key>.docs. */
  docs?: HomeTarget;
}

export const VIDEO_GUIDES: VideoGuide[] = [
  {
    key: "intro",
    file: "01-intro",
    youtube: { en: "o5v1Xk61Ht4", fi: "", sv: "" },
    seconds: { en: 65, fi: 78 },
    docs: { splat: "deploy-app/introduction-d1XzfzOkpz" },
  },
  {
    key: "firstAdmin",
    file: "02-first-admin",
    youtube: { en: "-E7dNYVz9N8", fi: "", sv: "" },
    seconds: { en: 64, fi: 75 },
    docs: { splat: "deploy-app/first-login-qwmPnmJsrF" },
  },
  {
    key: "invite",
    file: "03-invite",
    youtube: { en: "mnqjaSm--kY", fi: "", sv: "" },
    seconds: { en: 92, fi: 111 },
    docs: { splat: "deploy-app/adding-users-GhHcn1knBJ" },
  },
  {
    key: "users",
    file: "04-users",
    youtube: { en: "By4jYl5b-no", fi: "", sv: "" },
    seconds: { en: 30, fi: 32 },
    docs: { splat: "deploy-app/managing-users-V110s1QF2l" },
  },
  {
    key: "tak",
    file: "05-tak",
    youtube: { en: "tJmBO5MxLEA", fi: "", sv: "" },
    seconds: { en: 181, fi: 213 },
    docs: { splat: "guides/tak-guide" },
  },
  {
    key: "matrix",
    file: "06-matrix",
    youtube: { en: "9Tr49bssXVs", fi: "", sv: "" },
    seconds: { en: 100, fi: 118 },
    docs: { splat: "guides/matrix-guide" },
  },
  {
    key: "mtx",
    file: "07-video",
    youtube: { en: "w86affCApzM", fi: "", sv: "" },
    seconds: { en: 56, fi: 67 },
    docs: { splat: "guides/mtx-guide" },
  },
  {
    key: "cryptpad",
    file: "09-cryptpad",
    youtube: { en: "fK3CBLsuiqs", fi: "", sv: "" },
    seconds: { en: 39, fi: 45 },
    docs: { splat: "guides/cryptpad-guide" },
  },
];

/**
 * The cut a reader gets: their language's if it is on YouTube, else the
 * English one. `id` is empty when neither is. `lang` also picks the poster
 * and the length shown.
 */
export function videoSource(
  v: VideoGuide,
  locale: string,
): { lang: VideoLang; id: string } {
  const lang = videoLang(locale);
  if (v.youtube[lang]) return { lang, id: v.youtube[lang] };
  if (v.youtube.en) return { lang: "en", id: v.youtube.en };
  return { lang, id: "" };
}

/** The poster for a video in a cut's language. */
export function posterPath(v: VideoGuide, lang: VideoLang): string {
  const l = POSTER_LANGS.includes(lang) ? lang : "en";
  return `/images/video-guides/${l}/${v.file}.webp`;
}

/** Length of a video in a cut's language, in seconds. */
export function videoSeconds(v: VideoGuide, lang: VideoLang): number {
  return v.seconds[lang] ?? v.seconds.en;
}

/** Whether the home page shows the section for this locale. */
export function videoGuidesShown(locale: string, dev = import.meta.env.DEV) {
  return dev || VIDEO_GUIDES.some((v) => videoSource(v, locale).id);
}

/** "3:01" */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The next video after `index` that can be played, or undefined. */
export function nextPublished(
  index: number,
  locale: string,
): number | undefined {
  for (let i = index + 1; i < VIDEO_GUIDES.length; i++) {
    if (videoSource(VIDEO_GUIDES[i], locale).id) return i;
  }
  return undefined;
}

/** The player state a YouTube IFrame API message reports, if any. */
export function playerStateOf(raw: unknown): number | undefined {
  let data: unknown = raw;
  if (typeof raw === "string") {
    try {
      data = JSON.parse(raw);
    } catch {
      return undefined;
    }
  }
  if (!data || typeof data !== "object") return undefined;
  const { event, info } = data as { event?: unknown; info?: unknown };
  if (event === "onStateChange" && typeof info === "number") return info;
  if (event === "infoDelivery" && info && typeof info === "object") {
    const state = (info as { playerState?: unknown }).playerState;
    if (typeof state === "number") return state;
  }
  return undefined;
}
