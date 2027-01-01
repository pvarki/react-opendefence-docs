# docs.opendefence.fi

Documentation site for Deploy App and the OpenDefence stack. Content is
authored in [Outline](https://pvarki.getoutline.com), synced into this repo as
structured JSON, and served as an installable, offline-capable PWA with
book-like swipe navigation.

Built with React 19, Vite, Tailwind CSS v4, TanStack Router and Embla.
Deployed to GitHub Pages (docs.opendefence.fi) and published as an nginx
Docker image for air-gapped Deploy App stacks.

## Who is this for?

1. **Deploy App users** (soldiers, any rank) — guides for using Deploy App and
   integrated products (TAK, MTX, Matrix, CryptPad) in the field.
2. **Developers & operators** — stack internals, integration guides, API
   reference, deployment runbooks.
3. **Guide authors** — write docs in Outline; the site syncs and publishes
   them automatically. See the "Writing docs" pages on the site itself.

## Development

Requirements: Node 22+, pnpm 10+ (`corepack enable`).

```bash
pnpm install
pnpm dev          # http://localhost:5173 (fixture content is committed)
pnpm build        # production build (vite build + typecheck)
pnpm preview      # serve the production build
pnpm test         # unit tests (vitest)
pnpm lint         # eslint
```

Install the git hooks once per clone (pre-commit framework, org config):

```bash
uvx pre-commit install --install-hooks
```

## Content sync

Content lives under `public/content/` (committed, generated — do not edit by
hand; edit in Outline instead). The sync pipeline needs an Outline **admin**
API key:

```bash
export OUTLINE_API_KEY=...
export OUTLINE_API_BASE=https://pvarki.getoutline.com/api
pnpm sync         # incremental sync + translations + api specs + validation
pnpm sync:force   # full re-download
```

In CI, `scheduled-sync.yml` runs weekly (Saturday night) and opens a PR on
branch `docs/outline-sync` with a validation report; merging it deploys.

Collections are registered in [config/collections.ts](config/collections.ts).

### Capability books

The two books on the Capabilities shelf, `capabilities/c2` and
`capabilities/uav`, live in this repository, not in Outline. Each job is one page
with one slideset. The pages are built from:

- `src/lib/capabilities.ts`: the chapters, the jobs and the guide each job links to.
- `src/lib/capabilityStories/<locale>.json`: the story of each job, slide by
  slide. English is the source. fi and sv hold the same jobs and slide ids.
- `src/lib/capabilityShots.json`: the pictures a shoot delivered, by slide id. A
  job shows one diagram until a shoot has answered for every slide of its story.
- `src/locales/*.json`: every other word.

After you change any of those, run:

```bash
pnpm build:capability-books
```

It rewrites the books' pages, sidebars and entries in `manifest.json` and
`translations.json` for en, fi and sv, and the drawings in
`public/images/capabilities/diagrams/`. It touches nothing else. A test fails
when the files on disk differ from what the command would write. Do not edit
the files by hand.

Every slide has a picture: a phone or desk screenshot, or a diagram from
`scripts/lib/capability-diagrams.ts`. The job's full guide is a button, the
`link` of the last slide. A slide's `tap` draws the ring, and its `clip` plays a
short silent video over the picture.

#### Import a shoot

A shoot is a folder with `shots.json`, the pictures it names (PNG, 1080x2340 for
a phone or 1440x900 for a desk) and its clips (MP4, no sound, 600 KiB at most).

```bash
pnpm import:capability-shots <folder> --dry-run   # show what would change
pnpm import:capability-shots <folder>
pnpm build:capability-books
```

The import converts each picture to WebP into `public/images/capabilities/story/`,
copies the clips to `public/videos/capabilities/story/` and writes
`capabilityShots.json` with each tap as a fraction of the picture. A corrected
title and text, or a slide the stories lack, goes into the English stories. It
prints every change. If any entry is refused (a wrong size, a tap outside the
picture, a clip with sound), it writes nothing. `--root <dir>` imports into a
copy of the data files.

A slide with `file: null` could not be shot: the page drops it and its text joins
the slide before. A slide that only a diagram can show has `drawn` in the stories.
A corrected or added slide needs its fi and sv words in the same change, or the
stories test fails.

The weekly sync skips these books because their entries in
`config/collections.ts` say `source: "repo"`. To move a book to Outline, write
its pages there, give its entry the real collection id and remove
`source: "repo"`, then run `pnpm sync:outline` and delete the old files here.

## Architecture

```
config/            collection registry + external doc links
scripts/           Outline sync pipeline (tsx; no app imports)
shared/            zod content schemas shared by scripts/ and src/
public/content/    generated content JSON + images (committed)
public/api-specs/  fetched OpenAPI specs for the Scalar reference (committed)
src/routes/        TanStack Router file-based routes
src/components/    ui/ (vendored shadcn) shell/ reader/ slides/ blocks/ search/
```

Versioning and changelog are managed by release-please (conventional
commits); the Docker image is published by
[config-ci-library](https://github.com/pvarki/config-ci-library) `publish-image`
on each release.
