# Holiday Card 2026

## Structure
React webapp with Vite build tooling (React 19, Vite, Tailwind 4, TypeScript, motion).
A password-protected family holiday site. After the password you see a greeting card: tap to open it, scroll to read the message, and the card then expands into a scroll-down photo gallery (themed sections with a story, photo grids, captions, "moments" of related photos, looping clips, and a full-screen viewer for photos and videos). Built mobile-first.

- `src/App.tsx` - page shell (the splash behind the password box)
- `src/components/PasswordGate.tsx` - password box; decrypts `card.enc`; unlock state lives in sessionStorage
- `src/components/Experience.tsx` - the greeting card (flip, scrolling message, zoom into the site)
- `src/components/Gallery.tsx`, `SectionNav.tsx`, `SectionView.tsx`, `LazyPhoto.tsx`, `Lightbox.tsx` - the gallery
- `src/lib/crypto.ts`, `src/lib/photoStore.ts` - browser-side decryption; media is fetched and decrypted lazily
- `scripts/scaffold.mjs`, `scripts/encrypt.mjs` - build `private/card.json` from folders, then the encrypted output
- `private/` - **git-ignored** plaintext content (text, photos, videos); see `private/README.md`

## How content is protected
The repo is public, but the text, photos and videos are not. They are encrypted with the password into `public/card.enc` (manifest and text) and `public/p/*.enc` (full-size and thumbnail files per photo, plus a file per video) using AES-256-GCM and PBKDF2, and decrypted in the browser after the password is entered. No plaintext media is ever committed or hosted. Use a long passphrase: ciphertext lives in git history (including earlier versions and photos you later removed), so the password is the only protection, and changing it later does not protect what has already been pushed.

## What goes in `private/`
`private/` holds everything that must stay off GitHub. It is git-ignored (see `.gitignore`); only its README, `card.example.json` and `photos/.gitkeep` are tracked.

| Path | What it is | Committed? |
| --- | --- | --- |
| `private/photos/` | Your originals, in folders that define the page structure (photos and videos). | No |
| `private/removed/` | Photos you took out of the site (optional; not read by any script). | No |
| `private/card.json` | All the text: titles, dates, stories, quotes, captions, layouts, photo order, closing message. Created and refreshed by `npm run scaffold`. | No |
| `private/.cache/` | Resized photos cached by `npm run encrypt` so re-runs are fast. | No |
| `private/.salt` | Random salt that keeps encrypted output stable between runs (not secret). Keep a backup: if it is lost, every encrypted file changes on the next run. | No |
| `private/card.example.json` | Template showing the `card.json` format. | Yes |
| `private/README.md` | Workflow notes for this folder. | Yes |

`.gitignore` also blocks `*.jpg`, `*.jpeg`, `*.heic`, `*.mp4`, `*.mov` and a top-level `photos/` folder anywhere in the repo, as a safety net against committing a raw photo by accident. The only things committed from your content are the encrypted files: `public/card.enc` and `public/p/*.enc`.

Before pushing, `git status` should show nothing under `private/` except the two tracked files above.

## Updating the gallery
1. Arrange photos/videos in folders under `private/photos/` (folder order and names become the page structure).
2. `npm run scaffold`, then edit `private/card.json` (titles, dates, stories, captions).
3. `npm run encrypt` (prompts for the password).
4. Commit `public/card.enc` and `public/p/`, push.

## Hosting
CICD build/deploy and hosting using Cloudflare (build command `npm run build`, output `dist`). Target domain: 2026.nickmasson.com

## Setup
Install dependencies with `npm install`. Videos need ffmpeg (`brew install ffmpeg`).

## Run
`npm run dev` serves the site at http://localhost:3000 with live reload (also reachable from a phone on the same Wi-Fi). After `npm run encrypt`, reload the page once. `npm run preview` serves the production build in `dist/` and must be restarted after each `npm run build`.
