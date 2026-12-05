import { describe, expect, it } from "vitest";
import en from "@/locales/en.json";
import fi from "@/locales/fi.json";
import sv from "@/locales/sv.json";
import {
  VIDEO_GUIDES,
  formatDuration,
  nextPublished,
  playerStateOf,
  playlistFor,
  posterPath,
  videoGuidesShown,
  videoLang,
  videoSource,
} from "./videoGuides";

describe("video guides", () => {
  it("asks for the reader's language: Finnish, Swedish, else English", () => {
    expect(videoLang("fi")).toBe("fi");
    expect(videoLang("en")).toBe("en");
    expect(videoLang("sv")).toBe("sv");
    expect(videoLang("de")).toBe("en");
  });

  it("formats a length as m:ss", () => {
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(180.7)).toBe("3:01");
    expect(formatDuration(30)).toBe("0:30");
  });

  it("plays the reader's cut, else the English one", () => {
    const v = {
      key: "x",
      file: "x",
      seconds: { en: 1 },
      youtube: { en: "enId", fi: "", sv: "" },
    };
    const withCuts = { ...v, youtube: { en: "enId", fi: "fiId", sv: "svId" } };
    expect(videoSource(v, "fi")).toEqual({ lang: "en", id: "enId" });
    expect(videoSource(v, "sv")).toEqual({ lang: "en", id: "enId" });
    expect(videoSource(withCuts, "fi")).toEqual({ lang: "fi", id: "fiId" });
    expect(videoSource(withCuts, "sv")).toEqual({ lang: "sv", id: "svId" });
    expect(videoSource(withCuts, "en")).toEqual({ lang: "en", id: "enId" });
    expect(
      videoSource({ ...v, youtube: { en: "", fi: "", sv: "" } }, "fi"),
    ).toEqual({ lang: "fi", id: "" });
  });

  it("shows English posters for a language without its own", () => {
    const v = VIDEO_GUIDES[0];
    expect(posterPath(v, "fi")).toBe(`/images/video-guides/fi/${v.file}.webp`);
    expect(posterPath(v, "sv")).toBe(`/images/video-guides/en/${v.file}.webp`);
  });

  it("every video has an English cut on YouTube, and a playlist", () => {
    for (const v of VIDEO_GUIDES) {
      expect(v.youtube.en, v.key).toMatch(/^[A-Za-z0-9_-]{11}$/);
    }
    for (const locale of ["en", "fi", "sv"]) {
      expect(playlistFor(locale), locale).toMatch(/^PL[A-Za-z0-9_-]+$/);
    }
    expect(playlistFor("fi")).not.toBe(playlistFor("en"));
    expect(playlistFor("sv")).not.toBe(playlistFor("en"));
    expect(playlistFor("de")).toBe(playlistFor("en"));
  });

  it("shows on the live site once a video is on YouTube", () => {
    for (const locale of ["en", "fi", "sv"]) {
      expect(videoGuidesShown(locale, false)).toBe(true);
    }
  });

  it("moves on to the next video, and stops after the last", () => {
    expect(nextPublished(0, "en")).toBe(1);
    expect(nextPublished(VIDEO_GUIDES.length - 1, "en")).toBeUndefined();
  });

  it("reads the player state from YouTube's messages", () => {
    expect(playerStateOf('{"event":"onStateChange","info":0}')).toBe(0);
    expect(
      playerStateOf({ event: "infoDelivery", info: { playerState: 1 } }),
    ).toBe(1);
    expect(playerStateOf('{"event":"infoDelivery","info":{}}')).toBeUndefined();
    expect(playerStateOf("not json")).toBeUndefined();
    expect(playerStateOf(null)).toBeUndefined();
  });

  it("has a title in every language, and a docs label where it links docs", () => {
    for (const locale of [en, fi, sv]) {
      const items = locale.home.videos.items as Record<
        string,
        { title: string; docs?: string }
      >;
      for (const v of VIDEO_GUIDES) {
        expect(items[v.key]?.title, v.key).toBeTruthy();
        expect(Boolean(items[v.key]?.docs), v.key).toBe(Boolean(v.docs));
      }
    }
  });
});
