# How sync works

You write in Outline. A pipeline copies your work into the site repo,
checks it, and opens a pull request. Merging that PR deploys.

You never have to touch the pipeline — but knowing the rhythm helps.

## The schedule

- **Weekly:** every Saturday at 22:00 UTC (midnight in Finland).
- **On demand:** GitHub → **Actions** tab → **Scheduled Outline
  Sync** → **Run workflow**. Two optional inputs:
  - _force_sync_ — re-download everything, not just changed docs.
  - _collection_ — sync only one collection slug
    (e.g. `guides/tak-guide`).

So the worst-case wait for an Outline edit to reach the site is one
week; if it's urgent, anyone with repo access can trigger a run in
ten seconds.

## What the sync PR contains

Each run pushes to the branch `docs/outline-sync` and opens (or
updates) a PR titled "docs: sync content from Outline". It contains:

- the synced content as JSON under `public/content/`,
- converted images (WebP, served from the site itself — no calls
  back to Outline at read time),
- attached PDFs under `public/content/files/` and clips (`.mp4`)
  under `public/content/clips/`, also served from the site itself,
- refreshed API specs,
- and, as the **PR body**, the validation report.

A manifest's `generatedAt` time only changes when something else in it
changes. So when nothing in Outline or the releases changed, the run
leaves the files as they were and opens no PR.

## Reading the validation report

The report starts with a summary table (level, code, count), then
lists issues per collection. Every issue includes an
**"open in Outline"** link straight to the document that needs
fixing — click it, fix the doc, done. The fix lands on the next sync.

Levels: **error** (broken for readers, fix it), **warning** (works
but degraded), **info** (FYI).

A link to a section organizer (a doc with pages under it, e.g.
"Publish Stream") leads to the section's first visible page. If every
page in the section is hidden, the link is shown as plain text, like a
link to a hidden page.

A PR body holds about 60,000 characters. When the report is longer,
it is cut: the summary and any skipped collections or failed pages
stay whole, all
errors come first, and the rest of the issues follow until the space
runs out. A note at the end says how many were listed; the run's log
under **Actions** → **Scheduled Outline Sync** lists all of them.

The codes you'll actually see:

| Code                          | Meaning                                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------------------------- |
| `broken-internal-link`        | A link to another doc page that doesn't resolve — target moved, renamed, or isn't synced.           |
| `missing-image`               | The doc references an image that didn't make it to disk.                                            |
| `orphaned-page`               | A page file exists but isn't in any navigation — usually a doc outside the en/fi/sv locale roots.   |
| `duplicate-base-slug`         | Two docs in the same collection and locale share a title-slug — rename one.                         |
| `missing-locale-root`         | The collection has no `en`, `fi`, or `sv` root for that language — translation gap, not a breakage. |
| `legacy-slideset-format`      | A slideshow still uses the old code-fence format — convert it to `META: slides`.                    |
| `slideset-step-missing-image` | A step in an old-format slideshow expects an image but has none.                                    |
| `mistyped-marker`             | A `META:` line in a step is written wrongly and shows as text. Fix how it is written.               |
| `empty-doc`                   | The page has no content at all.                                                                     |
| `marker-variant`              | A marker in the wrong form, e.g. translated, reworded or mistyped — use the official phrase.        |
| `missing-translation`         | No working Translations link to a language the book is in — fix the link or its target.             |

(There are also `invalid-page` and `missing-page-file` errors — those
indicate pipeline trouble, not authoring mistakes. Ping a developer.)

A link in a Finnish or Swedish page that points to the English version
of a page is pointed to its Finnish or Swedish counterpart by the sync,
when a Translations block names one. The `cross-locale-link` warning
lists only the links that have no known counterpart: add the
Translations link to the target page, or link the right page in
Outline.

A few warnings come from the sync run itself, not from the report:
hidden pages that still have content, links to hidden pages, and
markers on organizer docs. Find them in the run's log under
**Actions** → **Scheduled Outline Sync** (lines marked ⚠ and the
"Warnings" list in the completion report).

If a collection can't be read at all (deleted in Outline, or the API
key has no access to it), the sync skips it and keeps its current
content on the site. The sync PR body lists it under **Skipped
collections**, right after the summary, and the run's summary page
shows a warning too. Fix the access or remove the collection from
[config/collections.ts](../../config/collections.ts).

If a single page can't be downloaded, the page keeps its current
content on the site and the sync PR body lists it under **Failed
pages**, with Outline's error message. The run's log shows the error
as soon as it happens. A permission or not-found error (4xx) is not
retried, because retrying won't change the answer. Server errors
(5xx) are retried a few times with a growing wait (about a minute in
all), and the sync then tries any still-failing pages twice more at
the end of the run. If no page could be downloaded and every failure
was a key or rights error (401/403), or at least three downloads were
tried and all of them failed, the run fails with the errors instead
of opening a PR. That almost always means the API key or the bot user
lost access. A quiet week, where nothing changed in Outline, downloads
nothing anyway, so one or two other failures there only show up under
**Failed pages**.

## Who merges, and when it deploys

A developer reviews the sync PR — mainly skimming the report for new
errors — and merges it. Merge to `main` deploys automatically to
docs.opendefence.fi (and produces the Docker image used in air-gapped
deployments).

Warnings don't block a merge. Errors usually mean someone clicks the
Outline links, fixes the docs, and re-runs the sync before merging.

## Renaming or moving a page

A page's URL ends in its Outline slug: the title plus a short id, e.g.
`takserver-groups-PQ4dCV2SYR`. Renaming a page changes the title part
on the next sync, but the id stays, so nothing breaks:

- old URLs and bookmarks redirect to the page's new URL,
- links and Translations entries in other Outline docs that still
  carry the old title keep working.

Moving a page to another book works the same way. Deleting a page and
writing it again as a new doc gives it a new id: links to the old one
break.

## TL;DR

1. Edit in Outline whenever you like.
2. Saturday night (or a manual run) packages it into a PR.
3. The PR body tells you exactly what's broken, with links.
4. Merge = live.
