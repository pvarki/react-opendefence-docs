/// <reference types="vitest/config" />
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { VitePWA } from "vite-plugin-pwa";
import { prerenderSeo } from "./scripts/seo/prerender";
import { buildOfflineManifest } from "./scripts/offline/manifest";
import { LOCALES } from "./shared/content-schema";
import { offlineManifestPath } from "./shared/offline";

// Deployment base: "/" for the real domain and local dev; the Pages deploy
// sets BASE_PATH=/react-opendefence-docs/ (project URL) until DNS exists.
const base = process.env.BASE_PATH ?? "/";
const baseRe = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Workbox tests a route's RegExp against the whole URL, origin included.
const routeRe = (pathRe: string) =>
  new RegExp(`^https?://[^/]+${baseRe}${pathRe}`);

// Build stamp shown in the page footer. Date is the build time; commit is the
// short git SHA (falls back to "dev" outside a git checkout, e.g. CI tarballs).
const buildDate = new Date().toISOString().slice(0, 10);
let buildCommit = "dev";
try {
  buildCommit = execSync("git rev-parse --short HEAD").toString().trim();
} catch {
  // not a git checkout — keep the fallback
}

export default defineConfig({
  base,
  define: {
    __BUILD_DATE__: JSON.stringify(buildDate),
    __BUILD_COMMIT__: JSON.stringify(buildCommit),
  },
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    {
      // Before the service worker is generated, so they are precached.
      name: "offline-manifests",
      apply: "build",
      generateBundle() {
        for (const locale of LOCALES) {
          this.emitFile({
            type: "asset",
            fileName: offlineManifestPath(locale).slice(1),
            source: JSON.stringify(
              buildOfflineManifest(path.resolve(__dirname, "public"), locale),
            ),
          });
        }
      },
    },
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icons/*.png", "icons/*.svg"],
      manifest: {
        name: "OpenDefence Docs",
        short_name: "OD Docs",
        description: "Documentation for Deploy App and the OpenDefence stack",
        display: "standalone",
        start_url: base,
        scope: base,
        // Both must equal --od-bg in src/theme.css.
        theme_color: "#161416",
        background_color: "#161416",
        icons: [
          {
            src: `${base}icons/icon-192.png`,
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: `${base}icons/icon-512.png`,
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: `${base}icons/icon-512-maskable.png`,
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: [
          // Not the prerendered route files (one per page): the shell only.
          "**/*.{js,css,ico,svg,woff2}",
          "index.html",
          "content/**/*.json",
          "pagefind/**/*",
          "api-specs/manifest.json",
          "release-docs/manifest.json",
        ],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [
          new RegExp(`^${baseRe}(content|api-specs|release-docs|pagefind)/`),
        ],
        cleanupOutdatedCaches: true,
        // The caches of shared/offline.ts, which the app's offline sync fills
        // up front. Content images and files have hashed names, so they never
        // go stale; the sync prunes ones no longer used (no expiry here: it
        // would evict a synced device's files in the field).
        runtimeCaching: [
          {
            urlPattern: routeRe("content/images/"),
            handler: "CacheFirst",
            options: { cacheName: "content-images" },
          },
          {
            // The site's own pictures keep their names when they change.
            urlPattern: routeRe("images/"),
            handler: "StaleWhileRevalidate",
            options: { cacheName: "site-images" },
          },
          {
            urlPattern: routeRe("content/files/"),
            handler: "CacheFirst",
            options: { cacheName: "content-files" },
          },
          {
            urlPattern: routeRe("api-specs/"),
            handler: "StaleWhileRevalidate",
            options: { cacheName: "api-specs" },
          },
          {
            urlPattern: routeRe("release-docs/"),
            handler: "StaleWhileRevalidate",
            options: { cacheName: "release-docs" },
          },
        ],
      },
    }),
    {
      // Vite blocks module imports from public/ in dev, so serve pagefind statically.
      name: "pagefind-dev-static",
      apply: "serve",
      configureServer(server) {
        const root = path.resolve(__dirname, "public", "pagefind");
        const prefix = `${base}pagefind/`;
        const types: Record<string, string> = {
          ".js": "text/javascript",
          ".css": "text/css",
          ".json": "application/json",
        };
        server.middlewares.use((req, res, next) => {
          const url = (req.url ?? "").split("?")[0];
          if (!url.startsWith(prefix)) return next();
          let file: string;
          try {
            file = path.resolve(
              root,
              decodeURIComponent(url.slice(prefix.length)),
            );
          } catch {
            file = "";
          }
          if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) {
            // No index until `pnpm build`; search just finds nothing.
            res.statusCode = 404;
            res.end();
            return;
          }
          res.setHeader(
            "Content-Type",
            types[path.extname(file)] ?? "application/octet-stream",
          );
          fs.createReadStream(file).pipe(res);
        });
      },
    },
    {
      // GitHub Pages has no SPA rewrite: copy the app shell to 404.html so deep
      // links and refreshes (e.g. /en/working-with-tak/...) resolve on first
      // load, before the service worker's navigateFallback is active.
      name: "gh-pages-spa-404",
      closeBundle() {
        const dist = path.resolve(__dirname, "dist");
        const idx = path.resolve(dist, "index.html");
        if (!fs.existsSync(idx)) return;
        fs.copyFileSync(idx, path.resolve(dist, "404.html"));
        // Then a static file per route with its own <head>, and the sitemap.
        const { files, urls } = prerenderSeo({
          dist,
          localesDir: path.resolve(__dirname, "src", "locales"),
          // Set by the PR preview workflow: the preview's own cover image.
          assetBase: process.env.PREVIEW_URL,
        });
        console.log(`seo: ${files} route files, ${urls} sitemap URLs`);
      },
    },
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@shared": path.resolve(__dirname, "shared"),
      "@config": path.resolve(__dirname, "config"),
    },
  },
  // helpcontent/ holds reference clones of other repos (own html entries,
  // uninstalled deps): keep Vite's dep scanner and watcher out of them.
  optimizeDeps: {
    entries: ["index.html"],
  },
  server: {
    watch: {
      ignored: ["**/helpcontent/**", "**/backups/**"],
    },
  },
  build: {
    rollupOptions: {
      // The pagefind bundle is generated into public/ at build time and
      // loaded at runtime — it is not part of the module graph.
      external: [/^\/pagefind\//],
    },
  },
  test: {
    environment: "happy-dom",
    include: [
      "src/**/*.test.{ts,tsx}",
      "scripts/**/*.test.ts",
      "shared/**/*.test.ts",
    ],
  },
});
