import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { sceneAt, type Capability, type Demo } from "@/lib/capabilities";

/** What `useDemo` hands to `<DemoVideo>` and to whatever shows the scene. */
export interface DemoControl {
  /** Goes on the `<video>`; `<DemoVideo>` does it. Null until it is drawn. */
  videoRef: RefObject<HTMLVideoElement | null>;
  /** The scene on show (`capability.demo.scenes[sceneIndex]`), 0 without a demo. */
  sceneIndex: number;
  /** How far into the scene on show the video is, 0 to 1. */
  progress: number;
  playing: boolean;
  /** Play or pause. A pause the reader asks for stays until they play again. */
  toggle: () => void;
  /** Jump to the start of scene `index`. Playing or not stays as it was. */
  seek: (index: number) => void;
}

interface Shown {
  /** The capability these belong to: another capability starts at 0. */
  key: string;
  sceneIndex: number;
  progress: number;
  playing: boolean;
}

/**
 * How far `time` is into scene `index`, 0 to 1: the scene ends where the next
 * one starts, the last one at the video's end (`duration`, NaN until the
 * video has loaded). Rounded to a half percent, so that a tiny move of the
 * clock does not draw again.
 */
export function sceneProgress(
  demo: Demo,
  index: number,
  time: number,
  duration: number,
): number {
  const start = demo.scenes[index]?.at;
  if (start === undefined) return 0;
  const end = demo.scenes[index + 1]?.at ?? duration;
  if (!Number.isFinite(end) || end <= start) return 0;
  const share = Math.min(1, Math.max(0, (time - start) / (end - start)));
  return Math.round(share * 200) / 200;
}

const reducedMotion = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

const saveData = () =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    ?.saveData === true;

const mayStartByItself = () => !reducedMotion() && !saveData();

/**
 * The state of a capability's demo video: which scene is on show (from the
 * video's own clock), whether it plays, and the two things a reader can do.
 * One hook for each `<DemoVideo>`; a capability without a demo gives scene 0
 * and does nothing.
 */
export function useDemo(capability: Capability): DemoControl {
  const videoRef = useRef<HTMLVideoElement>(null);
  const userPaused = useRef(false);
  const { key, demo } = capability;
  const [shown, setShown] = useState<Shown>({
    key,
    sceneIndex: 0,
    progress: 0,
    playing: false,
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!demo || !video) return;
    userPaused.current = false;
    const sync = () => {
      const sceneIndex = sceneAt(demo, video.currentTime);
      const next = {
        key,
        sceneIndex,
        progress: sceneProgress(
          demo,
          sceneIndex,
          video.currentTime,
          video.duration,
        ),
        playing: !video.paused && !video.ended,
      };
      setShown((prev) =>
        prev.key === next.key &&
        prev.sceneIndex === next.sceneIndex &&
        prev.progress === next.progress &&
        prev.playing === next.playing
          ? prev
          : next,
      );
    };
    const events = [
      "timeupdate",
      "seeked",
      "loadedmetadata",
      "play",
      "pause",
      "ended",
    ];
    events.forEach((e) => video.addEventListener(e, sync));
    sync();

    // Play by itself while at least half of the video is in view, and pause
    // when it leaves. Never with reduced motion or Data Saver on.
    let watch: IntersectionObserver | undefined;
    if (typeof IntersectionObserver === "function") {
      watch = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            if (!userPaused.current && mayStartByItself()) {
              video.play().catch(() => {});
            }
          } else {
            video.pause();
          }
        },
        { threshold: [0, 0.5] },
      );
      watch.observe(video);
    }
    return () => {
      events.forEach((e) => video.removeEventListener(e, sync));
      watch?.disconnect();
    };
  }, [key, demo]);

  const toggle = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      userPaused.current = false;
      video.play().catch(() => {});
    } else {
      userPaused.current = true;
      video.pause();
    }
  }, []);

  const seek = useCallback(
    (index: number) => {
      const video = videoRef.current;
      const scene = demo?.scenes[index];
      if (!video || !scene) return;
      video.currentTime = scene.at;
      setShown({
        key,
        sceneIndex: index,
        progress: 0,
        playing: !video.paused,
      });
    },
    [key, demo],
  );

  const own = shown.key === key;
  return {
    videoRef,
    sceneIndex: own ? shown.sceneIndex : 0,
    progress: own ? shown.progress : 0,
    playing: own && shown.playing,
    toggle,
    seek,
  };
}
