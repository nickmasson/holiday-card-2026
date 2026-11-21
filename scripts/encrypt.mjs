// Encrypts private/card.json + private/photos/* into public/card.enc.
//
//   npm run encrypt            (prompts for the password)
//   CARD_PASSWORD=... npm run encrypt   (non-interactive)
//
// File format ("HC1"): magic(3) | salt(16) | iv(12) | AES-256-GCM ciphertext+tag
// Key: PBKDF2-SHA256, 600k iterations. Must match src/lib/crypto.ts.

import {createCipheriv, pbkdf2Sync, randomBytes} from 'node:crypto';
import {existsSync} from 'node:fs';
import {readFile, readdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const privateDir = path.join(root, 'private');
const photosDir = path.join(privateDir, 'photos');
const outFile = path.join(root, 'public', 'card.enc');

const MAGIC = Buffer.from('HC1');
const ITERATIONS = 600_000;
const MAX_WIDTH = 1600;
const IMAGE_RE = /\.(jpe?g|png|webp|heic)$/i;

function ask(question, {hidden = false} = {}) {
  return new Promise(resolve => {
    const rl = readline.createInterface({input: process.stdin, output: process.stdout, terminal: true});
    if (hidden) {
      rl._writeToOutput = s => {
        if (s.includes(question)) process.stdout.write(s);
      };
    }
    rl.question(question, answer => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function getPassword() {
  if (process.env.CARD_PASSWORD) return process.env.CARD_PASSWORD;
  const pw = await ask('Card password: ', {hidden: true});
  const again = await ask('Confirm password: ', {hidden: true});
  if (pw !== again) throw new Error('Passwords did not match.');
  return pw;
}

async function loadPhotos(names) {
  if (!existsSync(photosDir)) return [];
  const files = names ?? (await readdir(photosDir)).filter(f => IMAGE_RE.test(f)).sort();
  const out = [];
  for (const name of files) {
    const buf = await sharp(path.join(photosDir, name))
      .rotate()
      .resize({width: MAX_WIDTH, withoutEnlargement: true})
      .jpeg({quality: 80})
      .toBuffer();
    console.log(`  photo: ${name} -> ${(buf.length / 1024).toFixed(0)} KB`);
    out.push(`data:image/jpeg;base64,${buf.toString('base64')}`);
  }
  return out;
}

async function main() {
  const cardPath = path.join(privateDir, 'card.json');
  if (!existsSync(cardPath)) {
    throw new Error('private/card.json not found. Copy private/card.example.json to private/card.json and edit it.');
  }
  const card = JSON.parse(await readFile(cardPath, 'utf8'));
  console.log('Preparing card content...');
  const photos = await loadPhotos(card.photos);

  const payload = {
    year: card.year ?? '2026',
    message: card.message ?? '',
    family: card.family ?? '',
    members: card.members ?? '',
    photos,
  };

  const password = await getPassword();
  if (password.length < 12) console.warn('Warning: password is short. A long passphrase is strongly recommended.');

  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = pbkdf2Sync(password, salt, ITERATIONS, 32, 'sha256');
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  await writeFile(outFile, Buffer.concat([MAGIC, salt, iv, enc, tag]));
  console.log(`Wrote ${path.relative(root, outFile)} (${((enc.length + 62) / 1024).toFixed(0)} KB, ${photos.length} photo(s)).`);
  console.log('Commit public/card.enc only. Never commit anything in private/.');
}

main().catch(err => {
  console.error(err.message);
  process.exit(1);
});
