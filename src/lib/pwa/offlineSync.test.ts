import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OfflineManifest } from "@shared/offline";
import {
  _resetOfflineStore,
  checkOffline,
  startOfflineSync,
  useOfflineSync,
} from "./offlineSync";
import { renderHook, waitFor } from "@testing-library/react";

/** A Cache Storage holding URLs only: enough for what the sync does. */
function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      keys: async () => [...store.keys()].map((url) => new Request(url)),
      put: async (url: string, res: Response) => void store.set(url, res),
      delete: async (req: Request) => store.delete(req.url),
    };
  };
  return { open, stores };
}

const ORIGIN = window.location.origin;
const MANIFEST: OfflineManifest = {
  version: "v1",
  bytes: 600,
  assets: [
    { url: "/content/images/en/a.webp", bytes: 100 },
    { url: "/content/images/en/b.webp", bytes: 200 },
    { url: "/content/files/c.pdf", bytes: 300 },
  ],
};

let cacheStorage: ReturnType<typeof fakeCaches>;
let failing: Set<string>;
/** Requests for these wait here, to look at a sync part-way. */
let held: { suffix: string; until: Promise<void> } | undefined;

beforeEach(() => {
  _resetOfflineStore();
  cacheStorage = fakeCaches();
  failing = new Set();
  held = undefined;
  vi.stubGlobal("caches", cacheStorage);
  Object.defineProperty(navigator, "serviceWorker", {
    value: {},
    configurable: true,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = String(input);
      if (url.endsWith("/content/offline/en.json")) {
        return new Response(JSON.stringify(MANIFEST));
      }
      if ([...failing].some((f) => url.endsWith(f))) {
        throw new TypeError("network");
      }
      if (held && url.endsWith(held.suffix)) await held.until;
      return new Response("x");
    }),
  );
});

afterEach(() => vi.unstubAllGlobals());

describe("offline sync", () => {
  it("knows what is missing", async () => {
    const images = await cacheStorage.open("content-images");
    await images.put(`${ORIGIN}/content/images/en/a.webp`, new Response());
    const status = await checkOffline("en");
    expect(status?.missing.map((a) => a.url)).toEqual([
      "/content/images/en/b.webp",
      "/content/files/c.pdf",
    ]);
    expect(status?.missingBytes).toBe(500);
  });

  it("downloads the missing files into the service worker's caches", async () => {
    const images = await cacheStorage.open("content-images");
    // Left by older content: pruned.
    await images.put(`${ORIGIN}/content/images/en/old.webp`, new Response());
    await startOfflineSync("en");

    const { result } = renderHook(() => useOfflineSync());
    expect(result.current.sync).toMatchObject({ phase: "done" });
    expect(result.current.status?.missing).toEqual([]);
    expect([...cacheStorage.stores.get("content-images")!.keys()]).toEqual([
      `${ORIGIN}/content/images/en/a.webp`,
      `${ORIGIN}/content/images/en/b.webp`,
    ]);
    expect([...cacheStorage.stores.get("content-files")!.keys()]).toEqual([
      `${ORIGIN}/content/files/c.pdf`,
    ]);
  });

  it("keeps the status a sync started from while it runs", async () => {
    let release = () => {};
    held = {
      suffix: "/content/files/c.pdf",
      until: new Promise((resolve) => (release = resolve)),
    };
    const { result } = renderHook(() => useOfflineSync());
    const sync = startOfflineSync("en");
    await waitFor(() =>
      expect(result.current.sync).toMatchObject({ doneBytes: 300 }),
    );

    // The dialog reopened, or the connection came back: 300 of 600, not 600.
    expect((await checkOffline("en"))?.missingBytes).toBe(300);
    expect(result.current.status?.missingBytes).toBe(600);

    release();
    await sync;
    await waitFor(() => expect(result.current.status?.missingBytes).toBe(0));
  });

  it("reports the files that did not come, and keeps the rest", async () => {
    failing.add("/content/files/c.pdf");
    await startOfflineSync("en");
    const { result } = renderHook(() => useOfflineSync());
    expect(result.current.sync).toEqual({ phase: "failed", failed: 1 });
    expect(result.current.status?.missing.map((a) => a.url)).toEqual([
      "/content/files/c.pdf",
    ]);
  });
});
