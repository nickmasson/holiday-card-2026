# private/

Plaintext gallery content. **Everything here except this README and `card.example.json` is git-ignored - never commit it.**

## Folder structure = page structure
```
photos/
  01-trips/                         folder containing sub-folders = a chapter with several sections
    01-labyrinth-canyon-canoe-trip/
    02-the-tetons/
  02-outdoors/                      folder containing files = a chapter with one section
  03-workshop/
  04-in-town/
  05-coda/
```
- Folder order is page order (use a numeric prefix); titles come from the folder names.
- Photos (JPEG/PNG/WebP) and videos (MP4/MOV) go in the folders. Inside a folder they are ordered by
  capture date, unless every filename starts with a number (`01-`, `02-`, ...).
- Loose files at the top level of `photos/` are ignored (the scaffold tells you).

## Workflow
1. Arrange photos in folders (Finder is fine).
2. `npm run scaffold` builds or refreshes `card.json` from the folders. It is safe to re-run: your text,
   captions, layouts, hero choices and manual photo order are kept; new files are appended; missing files dropped.
3. Edit `card.json`: per section `title`, `nav` (short label for the nav bar), `kicker` (e.g. dates), `story`,
   `quote`, and `layout` (`feature` | `mosaic` | `tight` | `strip` | `closing`); per chapter `story` (shown when a
   chapter has several sections); per photo `caption`, and `"hero": true` to choose the wide feature photo.
   Reorder items by moving them in the list.
4. `npm run encrypt` (prompts for the password, or `CARD_PASSWORD=...`). Photos are resized (1600px longest side,
   metadata/GPS stripped) and encrypted into `public/card.enc` (text + layout) and `public/p/` (per photo a full-size
   `<id>.enc` and an 800px `<id>.t.enc`; per video also `<id>.v.enc`).
5. Commit `public/card.enc` and `public/p/` only, push.

## Captions and "moments"
- **Caption** (any photo): set `"caption"` on the photo. A few words show in the bottom-right corner with an
  ellipsis; hovering (desktop) or tapping the corner text (phone) shows the whole caption along the bottom of
  the photo on a darkened copy of the image. A caption of three words or fewer is shown whole in the corner.
- **Moment** (a few related photos, e.g. a little storyline): give the photos the same `"group": "some-id"`, keep
  them next to each other in the list, and add the id to the section's `"groups"` with an optional `"title"` (small
  gold label) and `"caption"` (shown under the photos). They render together in one light sand-colored card with a
  gold timeline thread, tiled in even rows with no gaps.
  Works in the feature/mosaic/tight layouts (not strip/closing). `npm run scaffold` keeps both.

## The greeting card
After the password, visitors see a card: tap to open, read the message on the back, then scroll and the card
zooms into the gallery. Its text is the `card` object in `card.json`: `title` (front), `message` (back, blank line = new
paragraph), `family`, `members`, and an optional `photo` (file name of a photo from your folders, shown on the back).

## Videos
Videos are converted to 720p H.264 (about 2 Mbps), encrypted, and only downloaded when someone taps them.
This needs a working `ffmpeg` (`brew install ffmpeg`, or `FFMPEG=/path/to/ffmpeg npm run encrypt`). Without
one, videos are skipped with a warning. A compressed video must stay under ~24 MB (Cloudflare Pages limit): trim long clips.

## Notes
Re-running is cheap: processed media is cached in `.cache/`, and unchanged media produces identical ciphertext so
git history does not grow. The salt lives in `.salt` (keep it so output stays stable).
Use a long passphrase: ciphertext stays in git history forever, so the password is the only protection.
