/**
 * The offline manifest: every file a locale's guides need beyond what the
 * service worker precaches (page JSON, the app shell, search). Written at
 * build time to /content/offline/<locale>.json, read by the app's
 * "use offline" sync (src/lib/pwa/offlineSync.ts).
 */

export interface OfflineAsset {
  /** Root-absolute, without the deployment base: "/content/images/…". */
  url: string;
  bytes: number;
}

export interface OfflineManifest {
  /** Changes whenever the set of files does (their names are hashed). */
  version: string;
  bytes: number;
  assets: OfflineAsset[];
}

export const offlineManifestPath = (locale: string) =>
  `/content/offline/${locale}.json`;

/**
 * The service-worker cache each kind of file lives in: the runtime caches of
 * vite.config.ts. The sync writes to the same caches, so the service worker
 * serves what it downloaded.
 */
export const OFFLINE_CACHES = [
  { prefix: "/content/images/", cache: "content-images" },
  { prefix: "/images/", cache: "content-images" },
  { prefix: "/content/files/", cache: "content-files" },
  { prefix: "/api-specs/", cache: "api-specs" },
  { prefix: "/release-docs/", cache: "release-docs" },
] as const;

export function offlineCacheName(url: string): string | undefined {
  return OFFLINE_CACHES.find((c) => url.startsWith(c.prefix))?.cache;
}
