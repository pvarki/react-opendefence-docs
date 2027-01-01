import {
  Crosshair,
  Drone,
  FileLock2,
  Map as MapIcon,
  MessagesSquare,
  Monitor,
  Plus,
  Route,
  UserCog,
  Video,
  type LucideIcon,
} from "lucide-react";

/** `building` parts carry the site's Under construction label. */
export type Status = "live" | "building";

/**
 * Guide targets, English reader splats, in order of preference: a page
 * (`guides/tak-guide/<page>`) or a whole book (`guides/tak-guide`). The first
 * one that exists in the content manifest is the link. None existing (or an
 * empty list) means no link.
 */
export type GuideList = string[];

export interface Point {
  key: string;
  status: Status;
  /** The guide page this point links to. */
  guides: GuideList;
}

/** A chapter groups points in the job list, under one name and one icon. */
export interface Chapter {
  key: string;
  icon: LucideIcon;
  points: Point[];
  /** The guide book this chapter links to. */
  guides: GuideList;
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

const PLUGINS = "wikis/opendefence-plugins";
const TAK = "guides/tak-guide";
const MATRIX = "guides/matrix-guide";
const CRYPTPAD = "guides/cryptpad-guide";
const MTX = "guides/mtx-guide";
const DEPLOY = "deploy-app";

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
        guides: [`${PLUGINS}/introduction-qSkewIfx3U`, TAK],
        points: [
          {
            key: "team",
            status: "live",
            guides: [`${TAK}/blue-force-tracking-vZTVlgAzX8`],
          },
          {
            key: "mark",
            status: "live",
            guides: [
              `${PLUGINS}/mark-an-enemy-K0Yfm70eNf`,
              `${TAK}/point-dropper-markers-lsYmFrTvqH`,
            ],
          },
        ],
      },
      {
        key: "picture",
        icon: Crosshair,
        guides: [`${PLUGINS}/introduction-qSkewIfx3U`, TAK],
        points: [
          {
            key: "inbox",
            status: "live",
            guides: [`${PLUGINS}/read-your-inbox-E7dixp7sWf`],
          },
          {
            key: "layers",
            status: "live",
            guides: [`${TAK}/feeds-with-data-sync-thmayduqMx`],
          },
          {
            key: "desk",
            status: "building",
            guides: [],
          },
          {
            key: "know",
            status: "building",
            guides: [],
          },
        ],
      },
      {
        key: "comms",
        icon: MessagesSquare,
        guides: [`${PLUGINS}/introduction-75PnjTU6LV`, MATRIX],
        points: [
          {
            key: "ways",
            status: "live",
            guides: [
              `${PLUGINS}/introduction-75PnjTU6LV`,
              `${MATRIX}/messaging-in-matrix-MFNQHEi50M`,
            ],
          },
          {
            key: "chat",
            status: "live",
            guides: [
              `${PLUGINS}/chat-in-a-room-Y8iK8KbVhQ`,
              `${MATRIX}/messaging-in-matrix-MFNQHEi50M`,
            ],
          },
          {
            key: "voice",
            status: "live",
            guides: [`${PLUGINS}/join-a-net-and-talk-XxhpRIvhlN`],
          },
        ],
      },
      {
        key: "video",
        icon: Video,
        guides: [MTX],
        points: [
          {
            key: "send",
            status: "live",
            guides: [`${MTX}/deploy-app-mtx-pNYQudUcGq`],
          },
          {
            key: "uas",
            status: "live",
            guides: [`${MTX}/uas-tool-DwT6M5lj9c`],
          },
          {
            key: "browser",
            status: "live",
            guides: [`${MTX}/browser-OODFuhucDG`],
          },
          {
            key: "atak",
            status: "live",
            guides: [
              `${PLUGINS}/watch-drone-video-ZdW9in1eoq`,
              `${TAK}/play-capture-video-hWmpN6dj9t`,
            ],
          },
        ],
      },
      {
        key: "files",
        icon: FileLock2,
        guides: [CRYPTPAD],
        points: [
          {
            key: "files",
            status: "live",
            guides: [`${CRYPTPAD}/getting-started-with-cryptpad-JznoTt1R8B`],
          },
          {
            key: "share",
            status: "live",
            guides: [
              `${PLUGINS}/send-a-photo-or-a-file-8VARfQqA7e`,
              `${PLUGINS}/open-photos-videos-and-files-WLfU1ePbO7`,
            ],
          },
        ],
      },
      {
        key: "manage",
        icon: UserCog,
        guides: [DEPLOY],
        points: [
          {
            key: "users",
            status: "live",
            guides: [`${DEPLOY}/adding-users-GhHcn1knBJ`],
          },
          {
            key: "server",
            status: "live",
            guides: [`${DEPLOY}/introduction-d1XzfzOkpz`],
          },
          {
            key: "next",
            status: "building",
            guides: [`${DEPLOY}/managing-users-V110s1QF2l`],
          },
        ],
      },
      {
        key: "more",
        icon: Plus,
        guides: [DEPLOY],
        points: [
          {
            key: "platform",
            status: "live",
            guides: [`${DEPLOY}/introduction-d1XzfzOkpz`],
          },
          {
            key: "bring",
            status: "live",
            guides: [`${TAK}/what-is-tak-Vy8mUPLS87`],
          },
          {
            key: "build",
            status: "building",
            guides: [],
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
        guides: [`${PLUGINS}/introduction-j4Le2MC6ed`],
        points: [
          {
            key: "ask",
            status: "live",
            guides: [`${PLUGINS}/ask-for-a-drone-Wm8lqKzB5v`],
          },
          {
            key: "assign",
            status: "live",
            guides: [`${PLUGINS}/assign-requests-as-a-toc-CqK9kOFC6O`],
          },
          {
            key: "quota",
            status: "live",
            guides: [`${PLUGINS}/give-a-quota-KEPqdB5jT4`],
          },
        ],
      },
      {
        key: "plan",
        icon: Route,
        guides: [`${PLUGINS}/introduction-j4Le2MC6ed`],
        points: [
          {
            key: "corridors",
            status: "live",
            guides: [`${PLUGINS}/draw-a-corridor-QLkNeobJW1`],
          },
          {
            key: "drones",
            status: "live",
            guides: [`${PLUGINS}/set-up-your-drones-ppEaacOYMK`],
          },
          {
            key: "plan",
            status: "live",
            guides: [`${PLUGINS}/plan-a-mission-yVGegg7DLD`],
          },
        ],
      },
      {
        key: "fly",
        icon: Drone,
        guides: [`${PLUGINS}/introduction-j4Le2MC6ed`],
        points: [
          {
            key: "watch",
            status: "live",
            guides: [
              `${PLUGINS}/watch-drone-video-ZdW9in1eoq`,
              `${TAK}/play-capture-video-hWmpN6dj9t`,
            ],
          },
          {
            key: "report",
            status: "live",
            guides: [`${PLUGINS}/report-a-mission-qa1Hne2kxH`],
          },
        ],
      },
      {
        key: "browser",
        icon: Monitor,
        guides: [],
        points: [
          {
            key: "browser",
            status: "building",
            guides: [],
          },
          {
            key: "desk",
            status: "building",
            guides: [],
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
