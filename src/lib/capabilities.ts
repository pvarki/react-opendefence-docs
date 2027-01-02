import {
  Crosshair,
  Drone,
  FileLock2,
  Map as MapIcon,
  MessagesSquare,
  Monitor,
  Route,
  UserCog,
  Video,
  type LucideIcon,
} from "lucide-react";

/** `building` parts carry the site's Under construction label. */
export type Status = "live" | "building";

export interface Point {
  key: string;
  status: Status;
}

/** A chapter groups points in the job list, under one name and one icon. */
export interface Chapter {
  key: string;
  icon: LucideIcon;
  points: Point[];
}

/**
 * One stretch of the demo video. `point` is `<chapter>.<point>` of the
 * capability, `at` the second the scene starts. The scene's caption is that
 * point's title and text.
 */
export interface DemoScene {
  point: string;
  at: number;
}

/**
 * A capability's demo video: one phone screen, no text in it (the captions are
 * the points'). `video` and `poster` are site-root paths. A real screen
 * recording of the same shape replaces the file with no change to the page.
 */
export interface Demo {
  video: string;
  poster: string;
  width: number;
  height: number;
  scenes: DemoScene[];
}

export type CapabilityKey = "c2" | "uav";

export interface Capability {
  key: CapabilityKey;
  icon: LucideIcon;
  chapters: Chapter[];
  /** Without it the stage shows the capability's drawing and the Under construction chip. */
  demo?: Demo;
}

export const CAPABILITIES: Capability[] = [
  {
    key: "c2",
    icon: MapIcon,
    demo: {
      video: "/videos/capabilities/c2.mp4",
      poster: "/videos/capabilities/c2.webp",
      width: 540,
      height: 1170,
      scenes: [
        { point: "map.team", at: 0 },
        { point: "map.mark", at: 8 },
        { point: "picture.inbox", at: 17 },
        { point: "picture.layers", at: 26 },
        { point: "comms.chat", at: 34 },
        { point: "comms.voice", at: 43 },
        { point: "files.share", at: 52 },
      ],
    },
    chapters: [
      {
        key: "map",
        icon: MapIcon,
        points: [
          {
            key: "team",
            status: "live",
          },
          {
            key: "mark",
            status: "live",
          },
        ],
      },
      {
        key: "picture",
        icon: Crosshair,
        points: [
          {
            key: "inbox",
            status: "live",
          },
          {
            key: "layers",
            status: "live",
          },
          {
            key: "desk",
            status: "building",
          },
          {
            key: "know",
            status: "building",
          },
        ],
      },
      {
        key: "comms",
        icon: MessagesSquare,
        points: [
          {
            key: "ways",
            status: "live",
          },
          {
            key: "chat",
            status: "live",
          },
          {
            key: "voice",
            status: "live",
          },
        ],
      },
      {
        key: "video",
        icon: Video,
        points: [
          {
            key: "send",
            status: "live",
          },
          {
            key: "uas",
            status: "live",
          },
          {
            key: "browser",
            status: "live",
          },
          {
            key: "atak",
            status: "live",
          },
        ],
      },
      {
        key: "files",
        icon: FileLock2,
        points: [
          {
            key: "files",
            status: "live",
          },
          {
            key: "share",
            status: "live",
          },
        ],
      },
      {
        key: "manage",
        icon: UserCog,
        points: [
          {
            key: "users",
            status: "live",
          },
          {
            key: "server",
            status: "live",
          },
          {
            key: "next",
            status: "building",
          },
        ],
      },
    ],
  },
  {
    key: "uav",
    icon: Drone,
    demo: {
      video: "/videos/capabilities/uav.mp4",
      poster: "/videos/capabilities/uav.webp",
      width: 540,
      height: 1170,
      scenes: [
        { point: "request.ask", at: 0 },
        { point: "request.assign", at: 10 },
        { point: "request.quota", at: 19 },
        { point: "plan.corridors", at: 28 },
        { point: "plan.drones", at: 37 },
        { point: "plan.plan", at: 46 },
        { point: "fly.watch", at: 55 },
        { point: "fly.report", at: 64 },
      ],
    },
    chapters: [
      {
        key: "request",
        icon: Crosshair,
        points: [
          {
            key: "ask",
            status: "live",
          },
          {
            key: "assign",
            status: "live",
          },
          {
            key: "quota",
            status: "live",
          },
        ],
      },
      {
        key: "plan",
        icon: Route,
        points: [
          {
            key: "corridors",
            status: "live",
          },
          {
            key: "drones",
            status: "live",
          },
          {
            key: "plan",
            status: "live",
          },
        ],
      },
      {
        key: "fly",
        icon: Drone,
        points: [
          {
            key: "watch",
            status: "live",
          },
          {
            key: "report",
            status: "live",
          },
        ],
      },
      {
        key: "browser",
        icon: Monitor,
        points: [
          {
            key: "browser",
            status: "building",
          },
          {
            key: "desk",
            status: "building",
          },
        ],
      },
    ],
  },
];

/**
 * The icons of each capability's drawing, in order. Their labels are
 * `home.capabilities.art.<key>` in the locale files.
 */
export const ART_KEYS: Record<Capability["key"], string[]> = {
  c2: ["map", "chat", "voice", "video", "files", "users"],
  uav: ["ask", "assign", "plan", "fly", "report"],
};

/** The capability with this key, or undefined. */
export const capabilityByKey = (key: string) =>
  CAPABILITIES.find((c) => c.key === key);

/** The chapter and the point a demo scene shows, or undefined if the data has no such point. */
export const scenePoint = (cap: Capability, scene: DemoScene) => {
  const [chapterKey, pointKey] = scene.point.split(".");
  const chapter = cap.chapters.find((c) => c.key === chapterKey);
  const point = chapter?.points.find((p) => p.key === pointKey);
  return chapter && point ? { chapter, point } : undefined;
};

/** The scene on show `time` seconds into the demo: the last one that has started. */
export const sceneAt = (demo: Demo, time: number): number => {
  let index = 0;
  demo.scenes.forEach((scene, i) => {
    if (scene.at <= time) index = i;
  });
  return index;
};
