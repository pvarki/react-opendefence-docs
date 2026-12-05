import { useSyncExternalStore } from "react";
import {
  offlineCacheName,
  offlineManifestPath,
  type OfflineAsset,
  type OfflineManifest,
} from "@shared/offline";
import { BASE, withBase } from "@/lib/base";

/**
 * "Use offline": downloads every image and file a locale's guides use into
 * the service worker's caches, so the installed app works with no
 * connection. Page JSON, the app and search are precached already; these
 * are cached only as they are viewed, until synced here.
 *
 * One sync at a time, for the whole app: the banner, the dialog and the
 * settings menu all read this store.
 */

export interface OfflineStatus {
  locale: string;
  version: string;
  totalFiles: number;
  totalBytes: number;
  missing: OfflineAsset[];
  missingBytes: number;
}

/** All but "idle" name the language being synced. */
export type SyncState =
  | { phase: "idle" }
  | { phase: "checking"; locale: string }
  | {
      phase: "syncing";
      locale: string;
      doneFiles: number;
      totalFiles: number;
      doneBytes: number;
      totalBytes: number;
      startedAt: number;
    }
  | { phase: "done"; locale: string; at: number }
  /** Some files did not download (the connection dropped, say). */
  | { phase: "failed"; locale: string; failed: number };

interface Store {
  status: OfflineStatus | null;
  sync: SyncState;
}

let store: Store = { status: null, sync: { phase: "idle" } };
const listeners = new Set<() => void>();
let controller: AbortController | null = null;

function set(next: Partial<Store>) {
  store = { ...store, ...next };
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The store as a page in `locale` sees it. Another language's sync shows as
 * running while it runs (there is one at a time), without its numbers; how
 * it ended and what it left are not this language's.
 */
export function useOfflineSync(locale: string): Store {
  const { status, sync } = useSyncExternalStore(
    subscribe,
    () => store,
    () => store,
  );
  const mine = sync.phase === "idle" || sync.locale === locale;
  const running = sync.phase === "checking" || sync.phase === "syncing";
  return {
    status: status?.locale === locale && (mine || !running) ? status : null,
    sync: mine || running ? sync : { phase: "idle" },
  };
}

export function offlineSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "caches" in window &&
    "serviceWorker" in navigator
  );
}

const absolute = (url: string) =>
  new URL(withBase(url), window.location.origin).href;

async function loadManifest(locale: string): Promise<OfflineManifest | null> {
  try {
    const res = await fetch(withBase(offlineManifestPath(locale)));
    // The dev server has none: it is written by the build.
    if (!res.ok) return null;
    return (await res.json()) as OfflineManifest;
  } catch {
    return null;
  }
}

/** The cached URLs of every cache the manifest's files go to. */
async function cachedUrls(assets: OfflineAsset[]): Promise<Set<string>> {
  const names = new Set(assets.map((a) => offlineCacheName(a.url)!));
  const have = new Set<string>();
  for (const name of names) {
    const cache = await caches.open(name);
    for (const req of await cache.keys()) have.add(req.url);
  }
  return have;
}

async function statusOf(
  locale: string,
  manifest: OfflineManifest,
): Promise<OfflineStatus> {
  const have = await cachedUrls(manifest.assets);
  const missing = manifest.assets.filter((a) => !have.has(absolute(a.url)));
  return {
    locale,
    version: manifest.version,
    totalFiles: manifest.assets.length,
    totalBytes: manifest.bytes,
    missing,
    missingBytes: missing.reduce((sum, a) => sum + a.bytes, 0),
  };
}

/** What of `locale` is on this device; null where offline use is not possible. */
export async function checkOffline(
  locale: string,
): Promise<OfflineStatus | null> {
  if (!offlineSupported()) return null;
  const manifest = await loadManifest(locale);
  if (!manifest) return null;
  let status: OfflineStatus;
  try {
    status = await statusOf(locale, manifest);
  } catch {
    return null; // Cache Storage itself failed
  }
  // A running sync's progress counts on from the status it started with.
  const syncing = store.sync.phase !== "idle" && store.sync.locale === locale;
  if (!controller || !syncing) set({ status });
  return status;
}

/** Content images of the locale no longer used: left by older content. */
async function prune(locale: string, manifest: OfflineManifest) {
  const keep = new Set(manifest.assets.map((a) => absolute(a.url)));
  const prefix = `${BASE}content/images/${locale}/`;
  const cache = await caches.open("content-images");
  for (const req of await cache.keys()) {
    if (new URL(req.url).pathname.startsWith(prefix) && !keep.has(req.url)) {
      await cache.delete(req);
    }
  }
}

type WakeLock = { release(): Promise<void> };

async function keepAwake(): Promise<WakeLock | null> {
  const nav = navigator as {
    wakeLock?: { request(type: "screen"): Promise<WakeLock> };
  };
  try {
    return (await nav.wakeLock?.request("screen")) ?? null;
  } catch {
    return null;
  }
}

const CONCURRENCY = 6;

/** Downloads what is missing of `locale`. Resolves when it stops. */
export async function startOfflineSync(locale: string): Promise<void> {
  if (controller || !offlineSupported()) return;
  controller = new AbortController();
  const { signal } = controller;
  set({ sync: { phase: "checking", locale } });
  /** The sync is over: a retry or a reset may follow from here on. */
  const end = (sync: SyncState) => {
    controller = null;
    set({ sync });
  };

  const manifest = await loadManifest(locale);
  if (!manifest) return end({ phase: "failed", locale, failed: 0 });
  // Ask the browser not to evict it under storage pressure.
  void navigator.storage?.persist?.().catch(() => false);
  const wakeLock = await keepAwake();

  try {
    const status = await statusOf(locale, manifest);
    const { missing } = status;
    const progress = {
      phase: "syncing" as const,
      locale,
      doneFiles: 0,
      totalFiles: missing.length,
      doneBytes: 0,
      totalBytes: status.missingBytes,
      startedAt: Date.now(),
    };
    set({ status, sync: { ...progress } });

    const download = async (asset: OfflineAsset): Promise<boolean> => {
      const url = absolute(asset.url);
      try {
        const res = await fetch(url, { signal });
        if (!res.ok) return false;
        const cache = await caches.open(offlineCacheName(asset.url)!);
        await cache.put(url, res);
        return true;
      } catch {
        return false;
      }
    };

    const failed: OfflineAsset[] = [];
    const queue = [...missing];
    await Promise.all(
      Array.from({ length: CONCURRENCY }, async () => {
        for (let asset = queue.shift(); asset; asset = queue.shift()) {
          if (signal.aborted) return;
          // One retry: a dropped request mid-sync is common on field links.
          const ok = (await download(asset)) || (await download(asset));
          if (!ok) {
            failed.push(asset);
            continue;
          }
          progress.doneFiles += 1;
          progress.doneBytes += asset.bytes;
          set({ sync: { ...progress } });
        }
      }),
    );

    if (signal.aborted) {
      end({ phase: "idle" });
    } else if (failed.length) {
      end({ phase: "failed", locale, failed: failed.length });
    } else {
      await prune(locale, manifest).catch(() => {});
      end({ phase: "done", locale, at: Date.now() });
    }
    const after = await statusOf(locale, manifest);
    // Not over another language's status, checked since this sync began.
    if (!store.status || store.status.locale === locale) set({ status: after });
  } catch {
    // Cache Storage itself failed (quota, a blocked store): not left spinning.
    end({ phase: "failed", locale, failed: 0 });
  } finally {
    void wakeLock?.release().catch(() => {});
  }
}

/** Stops a sync; what it downloaded so far stays. */
export function cancelOfflineSync(): void {
  controller?.abort();
}

/** Back to the start screen after a finished or failed sync. */
export function resetOfflineSync(): void {
  if (!controller) set({ sync: { phase: "idle" } });
}

// --- Banner dismissal: per locale and content version, so new content asks again.

const DISMISSED_KEY = "od-offline-dismissed";

export function offlineBannerDismissed(status: OfflineStatus): boolean {
  try {
    return (
      localStorage.getItem(DISMISSED_KEY) ===
      `${status.locale}:${status.version}`
    );
  } catch {
    return false;
  }
}

export function dismissOfflineBanner(status: OfflineStatus): void {
  try {
    localStorage.setItem(DISMISSED_KEY, `${status.locale}:${status.version}`);
  } catch {
    // storage blocked: the banner just comes back next time
  }
}

// --- Opening the dialog from anywhere (banner, settings menu).

export const OPEN_OFFLINE_EVENT = "od:open-offline";

export function openOfflineSync(): void {
  window.dispatchEvent(new Event(OPEN_OFFLINE_EVENT));
}

/** For tests: back to a fresh store. */
export function _resetOfflineStore(): void {
  controller?.abort();
  controller = null;
  store = { status: null, sync: { phase: "idle" } };
}
