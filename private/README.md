# private/

Plaintext card content. **Everything here except this README and `card.example.json` is git-ignored — never commit it.**

## Workflow
1. Copy `card.example.json` to `card.json` and edit the text.
2. Put photos in `photos/` and list them (in order) under `"photos"` in `card.json`. If you omit `"photos"`, every image in `photos/` is used, sorted by filename.
3. From the repo root run `npm run encrypt` and enter the password.
   (Non-interactive: `CARD_PASSWORD='...' npm run encrypt`.)
4. Commit **only** `public/card.enc` and deploy.

The script resizes photos to 1600px wide and encrypts everything into `public/card.enc`.
Use a long passphrase: the ciphertext stays in git history forever, so the password is the only protection.
