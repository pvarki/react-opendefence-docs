# Write a step guide

Most field guides are the same shape: do this, then this, then this,
with a screenshot per step. The site has a format for exactly that.

Write one line — `META: slides` — near the top of your document.
Then write each step as an `##` heading with one screenshot and a
short caption. That's the whole format.

## The rules

1. Put `META: slides` on its own line, anywhere before the first `##`.
2. Each `## Heading` = one step.
3. The **first image** in a step = that step's screenshot.
4. The remaining text in the step = the caption.
5. Text before the first `##` (minus the marker line) stays on the
   page as a normal intro.

## A complete example: Install ATAK

This is the whole document, as you'd type it in Outline.
(In Outline you paste screenshots directly — they become the images.)

```
# Install ATAK

META: slides

This guide installs ATAK on your Android phone and connects it to
your unit's TAK server. Takes about five minutes.

## Open Deploy App

[screenshot: Deploy App home screen]

Open Deploy App in your phone's browser. Log in if asked.

## Download the ATAK package

[screenshot: TAK tab with download button]

Go to the **TAK** tab. Tap **Download ATAK**.

## Install the APK

[screenshot: Android install prompt]

Open the downloaded file. Allow installs from your browser if
Android asks. Tap **Install**.

## Import your data package

[screenshot: ATAK import screen]

Open ATAK. Go to **Settings → Import** and pick the data package
you downloaded from Deploy App. ATAK connects automatically.
```

That's it. In Outline it just reads as a normal step-by-step doc —
which is the point. It previews fine right where you write it.

## How it renders on the site

- **Desktop:** a slide deck. One step per slide, image plus caption,
  arrow keys to move.
- **Mobile:** the same deck, one step at a time. The screenshot is above the
  caption. Swipe or tap the arrow to move.

You write it once; the site picks the right layout.

## One image per step

Each step gets exactly one screenshot. If a step needs two images,
that's two steps. Split it. Steps with no image are fine too and show as
text only. Nothing warns about a forgotten screenshot, so check each step
yourself.

## Extra lines in a step

A step can carry a tap circle, a guide button and a clip. A page can
carry a map credit. Give each line its own paragraph: press Enter
after it, not Shift+Enter. The site removes the line from the caption.

The tap circle and the clip show only in the guides on the
Capabilities shelf. In other guides they are removed and nothing is
shown.

### Tap circle

Where the reader taps on the screenshot, counted from
the left edge, then from the top:

```
## Open the map menu
META: tap: 27.9% 36.2%
```

### Guide button

A button under the caption that opens another page:

```
## Add your team
META: guide: [Full guide: Managing Users](link to the page)
```

A link to a hidden page gives no button. You can write several lines,
first choice first. The first one whose page is published wins. A
guide line that is not written like this gives no button and no
warning.

### Map credit

Shown under the steps. Write it before the first `##`:

```
META: slides
META: credit: <credit text>
```

### Clip

A link to an `.mp4` file uploaded to the page plays in place
of the screenshot. The step must have a screenshot. It stays as the
clip's still picture:

```
[screenshot pasted here]
[clip](link to the uploaded mp4)
```

Keep it short and small, about 600 KB. It plays without sound. A file over
25 MB is left out, and the sync log names it.

### Pictures in a capability guide

The site makes each picture's alt text from the step's title and caption.
You do not need to write any for a new picture. Older pictures have a slide
id there. Leave it as it is.

If a `META:` line shows up in a caption on the site, it is mistyped.
Validation warns about it (`mistyped-marker`).

## Converting a legacy slideshow

Old guides used a code fence with `[picN]` references and a separate
"Pictures" list. It still works, but every sync flags it
(`legacy-slideset-format`). Convert when you touch one. New guides:
always use `META: slides`.

Before (legacy):

````
```markdown
# Step one
[pic1]
Do the thing
---
# Step two
[pic2]
Do the next thing
```

Pictures:
* pic1![](/api/attachments/...)
* pic2![](/api/attachments/...)
````

After (canonical):

```
META: slides

## Step one
[screenshot pasted here]
Do the thing

## Step two
[screenshot pasted here]
Do the next thing
```

Delete the fence, turn each `#` slide title into a `##` heading,
move each picture from the Pictures list up into its step, then
delete the Pictures list. Done.
