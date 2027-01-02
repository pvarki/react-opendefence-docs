# Style and translations

Readers are soldiers in a hurry, often on a phone, sometimes offline.
Write for them.

## Style basics

- **Short pages.** One task per page. If a page scrolls forever,
  split it into chapters.
- **Lead with the action.** First sentence tells the reader what
  they'll get done. Background goes last, or nowhere.
- **Screenshots over prose.** One good screenshot beats three
  paragraphs. Use the [step guide format](02-write-a-step-guide.md)
  for anything procedural.
- **Short sentences.** Commands, not essays. "Tap **Install**."
- **Bold UI labels.** Write button and menu names exactly as they
  appear on screen: **Download ATAK**, **Settings → Import**.

## Linking translations

Each language version is its own document under its locale root
(`en`, `fi`, `sv`). Link them with a Translations list at the top of
the document, right under the title:

```
* Translations:
  * fi: [Asenna ATAK](https://pvarki.getoutline.com/doc/asenna-atak-aB3dE9fG)
  * sv: [Installera ATAK](https://pvarki.getoutline.com/doc/installera-atak-xY7zQ2wK)
```

Each bullet is `locale: link-to-the-doc`. In Outline, just type the
locale code and paste the document's link — Outline turns it into a
link for you. The list itself is stripped from the published page;
the site uses it to power the language switcher, so readers can flip
between languages on the same page.

Without a link to the chosen language, the switcher goes to the
English version instead, and without that, the reader stays on the
same page. A banner then says which language the page is shown in.
A link to a hidden page counts as no link. Validation lists pages
without a link as `missing-translation`.

Maintain the list in every variant (the English doc links fi and sv,
the Finnish doc links en and sv, and so on). Use `sv` for Swedish —
the old `se` code still works, but don't start new docs with it.

The step guide lines (`META: tap:`, `META: guide:`, `META: credit:`,
see [Write a step guide](02-write-a-step-guide.md#extra-lines-in-a-step))
are written the same way in every language. A guide button must point
to a page in the same language as the page it is on.

## The under-development marker

Drafting in the open is fine. Add this exact phrase anywhere in the
body and the page shows with an "Under construction" banner, still in
the reading order and search:

```
(This tab is under development)
```

Don't translate it: the marker is the same English phrase in fi and
sv docs, in any letter case. Other wordings and translations are not
recognised, and validation reports them as `marker-variant`. Delete
the line when the page is ready. The same marker on a chapter,
platform or language root covers every page under it, see
[Start here](01-start-here.md#a-whole-chapter-platform-or-book).

The hide marker `(This tab should not be shown)` works the same way:
one English phrase in every language. A translated copy hides
nothing. See [Start here](01-start-here.md#not-meant-for-readers-hide-it).

## Images

- **Paste screenshots directly into Outline.** No upload service, no
  URLs to manage. The pipeline converts every image to WebP and
  serves it from the site itself — so images work offline and in
  air-gapped deployments.
- **One image per step** in step guides. Two images means two steps.
- **Crop to what matters.** A full 4K desktop screenshot of one
  button is unreadable on a phone. Crop close.
- **Portrait phone screenshots are fine** — most readers are on
  phones anyway.
- Skip decorative images. Every image should show the reader where
  to click or what they should see.

## PDF attachments

Upload a PDF (a manual, a quick start guide) into the Outline page as
an attachment. The sync copies it to the site, and the link opens it
from docs.opendefence.fi. Only PDFs linked from a visible page are
published: a hidden page's attachments stay in Outline. A file larger
than 25 MB is left out, and the sync log says which one. The same
file attached to the en, fi and sv pages is stored once. The 25 MB limit
also applies to [clips](02-write-a-step-guide.md#clip).

## Naming: it's "Deploy App"

The product is called **Deploy App**. You'll find the old names
RASENMAEHER and pvarki in legacy content and in technical
identifiers — leave the identifiers alone, but in prose always write
Deploy App. Fix old names when you're editing a page anyway.

- Yes: "Open Deploy App and go to the TAK tab."
- No: "Open RASENMAEHER..."
