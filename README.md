# Holiday Card 2026

## Structure
React webapp with Vite build tooling (React 19, Vite, Tailwind 4, TypeScript, motion).

- `src/App.tsx` – page shell ("Coming Soon" splash behind the password box)
- `src/components/PasswordGate.tsx` – password box; fetches and decrypts `card.enc`; unlock state lives in sessionStorage
- `src/components/Card.tsx` – flip card, rendered from decrypted content
- `src/lib/crypto.ts` – browser-side AES-GCM decryption
- `scripts/encrypt.mjs` – builds `public/card.enc`
- `private/` – **git-ignored** plaintext content (message, names, photos); see `private/README.md`

## How content is protected
The repo is public, but the card's text and photos are not. They are encrypted with the password into `public/card.enc` (AES-256-GCM, PBKDF2) and decrypted in the browser after the password is entered. No plaintext photos are ever committed or hosted. Use a long passphrase: the ciphertext lives in git history, so the password is the only protection.

## Updating the card
1. Edit `private/card.json` and add photos to `private/photos/`.
2. `npm run encrypt` (prompts for the password).
3. Commit `public/card.enc` and push.

## Hosting
CICD build/deploy and hosting using Cloudflare (build command `npm run build`, output `dist`). Target domain: 2026.nickmasson.com

## Setup
Install dependencies with `npm install`

## Run
Run locally with `npm run dev`
