// Encrypts the gallery in private/ into public/ for hosting.
//
//   npm run encrypt                         (prompts for the password)
//   CARD_PASSWORD=... npm run encrypt       (non-interactive)
//
// Output (all ciphertext - safe to commit):
//   public/card.enc       encrypted manifest: text, layout, media ids/sizes/blur previews
//   public/p/<id>.enc     encrypted full-size (1600px), metadata-stripped JPEG   (photo, or video poster)
//   public/p/<id>.t.enc   encrypted 800px thumbnail of the same                   (used by grids)
//   public/p/<id>.v.enc   encrypted 720p H.264 MP4                                (videos only)
//
// Videos need ffmpeg (set FFMPEG=/path/to/ffmpeg if it is not on your PATH). Without a working
// ffmpeg, videos are skipped with a warning and everything else still builds.
//
// Formats (must match src/lib/crypto.ts):
//   card.enc  "HC2" | salt(16) | iv(12) | AES-256-GCM(ciphertext+tag)
//   p/*.enc            iv(12) | AES-256-GCM(ciphertext+tag)
// Keys: PBKDF2-SHA256, 600k iterations, 64 bytes -> [0..32) AES key, [32..64) HMAC key.
//
// Output is deterministic for unchanged media (IV and id derive from a keyed hash of the content,
// and the salt is kept in private/.salt), so re-running does not rewrite unchanged files and git
// history does not bloat.

import {spawnSync} from 'node:child_process';
import {createCipheriv, createHash, createHmac, pbkdf2Sync, randomBytes} from 'node:crypto';
import {existsSync} from 'node:fs';
import {copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, unlink, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const privateDir = path.join(root, 'private');
const photosDir = path.join(privateDir, 'photos');
const cacheDir = path.join(privateDir, '.cache');
const saltFile = path.join(privateDir, '.salt');
const outManifest = path.join(root, 'public', 'card.enc');
const outMedia = path.join(root, 'public', 'p');

const MAGIC = Buffer.from('HC2');
const ITERATIONS = 600_000;
const MAX_SIDE = 1600;
const QUALITY = 75;
const THUMB_SIDE = 800; // smaller copy used by grids (phones download this, not the full size)
const THUMB_QUALITY = 70;
const IMAGE_SETTINGS = `v2-${MAX_SIDE}-${QUALITY}-t${THUMB_SIDE}-${THUMB_QUALITY}`;
const VIDEO_SETTINGS = 'v1-720-crf28-2M-30fps';
const MAX_ENC_BYTES = 24 * 1024 * 1024; // Cloudflare Pages rejects files over 25 MiB
const VIDEO_RE = /\.(mp4|mov|m4v)$/i;
const IMAGE_RE = /\.(jpe?g|png|webp)$/i;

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

async function getSalt() {
  if (existsSync(saltFile)) return Buffer.from((await readFile(saltFile, 'utf8')).trim(), 'hex');
  const salt = randomBytes(16);
  await writeFile(saltFile, salt.toString('hex') + '\n');
  return salt;
}

// ---- ffmpeg ---------------------------------------------------------------
let ffmpegPath;
function ffmpeg() {
  if (ffmpegPath !== undefined) return ffmpegPath;
  ffmpegPath = null;
  for (const c of [process.env.FFMPEG, 'ffmpeg', '/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg'].filter(Boolean)) {
    const r = spawnSync(c, ['-version'], {encoding: 'utf8'});
    if (r.status === 0) {
      ffmpegPath = c;
      break;
    }
  }
  return ffmpegPath;
}
function run(cmd, args) {
  const r = spawnSync(cmd, args, {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024});
  if (r.status !== 0) throw new Error(`${path.basename(cmd)} failed: ${(r.stderr || '').split('\n').slice(-6).join('\n')}`);
  return r.stdout;
}
function probeDuration(file) {
  const ff = ffmpeg();
  const probe = ff.includes('/') ? path.join(path.dirname(ff), 'ffprobe') : 'ffprobe';
  const r = spawnSync(probe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], {encoding: 'utf8'});
  const d = parseFloat(r.stdout);
  return Number.isFinite(d) ? Math.round(d) : null;
}

// ---- image processing (resize, strip metadata incl. GPS, thumbnail, blur preview); cached ----
async function processImage(abs, cacheKey) {
  const key = createHash('sha1').update(`${cacheKey}|${IMAGE_SETTINGS}`).digest('hex');
  const jpgPath = path.join(cacheDir, `${key}.jpg`);
  const thumbPath = path.join(cacheDir, `${key}.t.jpg`);
  const metaPath = path.join(cacheDir, `${key}.json`);
  if (existsSync(jpgPath) && existsSync(thumbPath) && existsSync(metaPath)) {
    return {jpeg: await readFile(jpgPath), thumb: await readFile(thumbPath), ...JSON.parse(await readFile(metaPath, 'utf8'))};
  }
  const {data, info} = await sharp(abs)
    .rotate()
    .resize({width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true})
    .jpeg({quality: QUALITY, mozjpeg: true})
    .toBuffer({resolveWithObject: true});
  const blurBuf = await sharp(data).resize({width: 24}).jpeg({quality: 40}).toBuffer();
  const meta = {w: info.width, h: info.height, blur: `data:image/jpeg;base64,${blurBuf.toString('base64')}`};
  const thumb = await sharp(abs)
    .rotate()
    .resize({width: THUMB_SIDE, height: THUMB_SIDE, fit: 'inside', withoutEnlargement: true})
    .jpeg({quality: THUMB_QUALITY, mozjpeg: true})
    .toBuffer();
  await writeFile(jpgPath, data);
  await writeFile(thumbPath, thumb);
  await writeFile(metaPath, JSON.stringify(meta));
  return {jpeg: data, thumb, ...meta};
}

async function processPhoto(rel) {
  const abs = path.join(photosDir, rel);
  if (!existsSync(abs)) throw new Error(`Not found: private/photos/${rel}`);
  const st = await stat(abs);
  return processImage(abs, `${rel}|${st.size}|${st.mtimeMs}`);
}

// Returns null when ffmpeg is unavailable and the video is not already cached.
async function processVideo(rel, loop = false) {
  const abs = path.join(photosDir, rel);
  if (!existsSync(abs)) throw new Error(`Not found: private/photos/${rel}`);
  const st = await stat(abs);
  const key = createHash('sha1').update(`${rel}|${st.size}|${st.mtimeMs}|${VIDEO_SETTINGS}|${loop ? 'loop' : 'plain'}`).digest('hex');
  const mp4 = path.join(cacheDir, `${key}.mp4`);
  const poster = path.join(cacheDir, `${key}.poster.jpg`);
  const vmeta = path.join(cacheDir, `${key}.vmeta.json`);
  if (!existsSync(mp4) || !existsSync(poster) || !existsSync(vmeta)) {
    const ff = ffmpeg();
    if (!ff) return null;
    // Work in a local temp dir: cloud-synced folders (OneDrive/iCloud) can time out on ffmpeg's
    // read/seek/rewrite pattern, so copy the input here and only move finished files into the cache.
    const work = await mkdtemp(path.join(os.tmpdir(), 'card-video-'));
    try {
      const src = path.join(work, `in${path.extname(abs)}`);
      const tmp = path.join(work, 'out.mp4');
      const tmpPoster = path.join(work, 'poster.jpg');
      await copyFile(abs, src);
      run(ff, [
        '-y', '-loglevel', 'error', '-i', src,
        '-vf', "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)',fps=30",
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-maxrate', '2M', '-bufsize', '4M', '-pix_fmt', 'yuv420p',
        ...(loop ? ['-an'] : ['-c:a', 'aac', '-b:a', '96k']), // loop clips (gif-style) are silent
      '-movflags', '+faststart', tmp,
      ]);
      const duration = probeDuration(tmp);
      const at = String(Math.min(1, (duration ?? 2) / 2));
      run(ff, ['-y', '-loglevel', 'error', '-ss', at, '-i', tmp, '-frames:v', '1', '-q:v', '2', tmpPoster]);
      await copyFile(tmpPoster, poster);
      await writeFile(vmeta, JSON.stringify({duration}));
      await copyFile(tmp, mp4);
    } finally {
      await rm(work, {recursive: true, force: true});
    }
  }
  const video = await readFile(mp4);
  if (video.length > MAX_ENC_BYTES) {
    throw new Error(`${rel}: compressed video is ${(video.length / 1048576).toFixed(1)} MB; the limit is ~24 MB. Trim it first.`);
  }
  const {duration} = JSON.parse(await readFile(vmeta, 'utf8'));
  const img = await processImage(poster, `${key}:poster`);
  return {...img, video, duration};
}

async function main() {
  const cardPath = path.join(privateDir, 'card.json');
  if (!existsSync(cardPath)) throw new Error('private/card.json not found. Run `npm run scaffold`.');
  const card = JSON.parse(await readFile(cardPath, 'utf8'));
  if (!Array.isArray(card.chapters)) {
    throw new Error('private/card.json is in the old format (no "chapters"). Run `npm run scaffold` to migrate it.');
  }

  const password = await getPassword();
  if (password.length < 12) console.warn('Warning: password is short. A long passphrase is strongly recommended.');

  const salt = await getSalt();
  const derived = pbkdf2Sync(password, salt, ITERATIONS, 64, 'sha256');
  const aesKey = derived.subarray(0, 32);
  const macKey = derived.subarray(32, 64);
  const hmac = (label, data) => createHmac('sha256', macKey).update(label).update(data).digest();
  // Deterministic encryption: the IV is a keyed hash of the content (same media -> same ciphertext).
  const seal = buf => {
    const iv = hmac('iv:', buf).subarray(0, 12);
    const cipher = createCipheriv('aes-256-gcm', aesKey, iv);
    return Buffer.concat([iv, cipher.update(buf), cipher.final(), cipher.getAuthTag()]);
  };

  await mkdir(cacheDir, {recursive: true});
  await mkdir(outMedia, {recursive: true});

  const keep = new Set();
  const byFile = new Map();
  let total = 0;
  let written = 0;
  let photos = 0;
  let videos = 0;
  const skippedVideos = [];

  const put = async (name, buf) => {
    const enc = seal(buf);
    if (enc.length > MAX_ENC_BYTES + 64) throw new Error(`${name} is too large for Cloudflare Pages (${(enc.length / 1048576).toFixed(1)} MB).`);
    const out = path.join(outMedia, name);
    if (!existsSync(out)) {
      await writeFile(out, enc);
      written++;
    }
    keep.add(name);
    total += enc.length;
    return enc.length;
  };

  // Processes one photo/video (cached), writes its ciphertext, and returns its manifest entry
  // (null if a video had to be skipped because ffmpeg is unavailable).
  const mediaFor = async (file, loop = false) => {
    const cacheKey = `${file}|${loop}`;
    let base = byFile.get(cacheKey);
    if (base) return base;
    if (VIDEO_RE.test(file)) {
      const p = await processVideo(file, loop);
      if (!p) {
        if (!skippedVideos.includes(file)) skippedVideos.push(file);
        return null;
      }
      const id = hmac('id:', p.jpeg).toString('hex').slice(0, 16);
      await put(`${id}.enc`, p.jpeg);
      await put(`${id}.t.enc`, p.thumb);
      const bytes = await put(`${id}.v.enc`, p.video);
      base = {id, kind: 'video', w: p.w, h: p.h, blur: p.blur, duration: p.duration ?? undefined, bytes};
      videos++;
    } else if (IMAGE_RE.test(file)) {
      const p = await processPhoto(file);
      const id = hmac('id:', p.jpeg).toString('hex').slice(0, 16);
      await put(`${id}.enc`, p.jpeg); // full size (viewer, hero)
      await put(`${id}.t.enc`, p.thumb); // thumbnail (grid)
      base = {id, kind: 'photo', w: p.w, h: p.h, blur: p.blur};
      photos++;
    } else {
      throw new Error(`Unsupported file type: ${file}`);
    }
    byFile.set(cacheKey, base);
    process.stdout.write(`\r  media: ${photos + videos}`);
    return base;
  };

  const chapters = [];
  for (const ch of card.chapters) {
    const sections = [];
    for (const sec of ch.sections ?? []) {
      const items = [];
      for (const entry of sec.items ?? []) {
        const {file, caption = '', hero = false, group = '', loop = false} = typeof entry === 'string' ? {file: entry} : entry;
        const base = await mediaFor(file, !!loop);
        if (!base) continue;
        items.push({...base, ...(caption ? {caption} : {}), ...(hero ? {hero: true} : {}), ...(group ? {group} : {}), ...(loop && base.kind === 'video' ? {loop: true} : {})});
      }
      sections.push({
        id: sec.id,
        title: sec.title,
        nav: sec.nav ?? '',
        kicker: sec.kicker ?? '',
        story: sec.story ?? '',
        quote: sec.quote ?? '',
        layout: sec.layout ?? 'feature',
        ...(sec.groups ? {groups: sec.groups} : {}),
        items,
      });
    }
    chapters.push({id: ch.id, title: ch.title, story: ch.story ?? '', sections});
  }
  process.stdout.write('\n');

  // Remove ciphertext no longer referenced (e.g. media you removed or changed).
  let removed = 0;
  for (const f of await readdir(outMedia)) {
    if (f.endsWith('.enc') && !keep.has(f)) {
      await unlink(path.join(outMedia, f));
      removed++;
    }
  }

  // The greeting card (front/back shown before the gallery). Optional photo goes on the back of the card.
  const cardFace = card.card ?? {};
  let cardPhoto;
  if (cardFace.photo) {
    cardPhoto = await mediaFor(cardFace.photo);
    process.stdout.write('\n');
  }

  const manifest = {
    year: card.year ?? '2026',
    title: card.title ?? '',
    subtitle: card.subtitle ?? '',
    chapters,
    card: {
      title: cardFace.title ?? 'Happy Holidays',
      message: cardFace.message ?? '',
      ...(cardFace.signoff ? {signoff: cardFace.signoff} : {}),
      family: cardFace.family ?? '',
      members: cardFace.members ?? '',
      ...(cardPhoto && cardPhoto.kind === 'photo' ? {photo: cardPhoto} : {}),
    },
    closing: {
      message: card.closing?.message ?? '',
      ...(card.closing?.signoff ? {signoff: card.closing.signoff} : {}),
      family: card.closing?.family ?? '',
      members: card.closing?.members ?? '',
    },
  };
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', aesKey, iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(manifest), 'utf8'), cipher.final()]);
  await writeFile(outManifest, Buffer.concat([MAGIC, salt, iv, enc, cipher.getAuthTag()]));

  console.log(`Wrote public/card.enc plus ${photos} photo(s) and ${videos} video(s) in public/p/ (${(total / 1048576).toFixed(1)} MB total).`);
  console.log(`  new/changed files: ${written}, removed stale: ${removed}`);
  if (skippedVideos.length) {
    console.warn(`\nWARNING: skipped ${skippedVideos.length} video(s) because no working ffmpeg was found:`);
    for (const v of skippedVideos) console.warn(`  - ${v}`);
    console.warn('Install ffmpeg (e.g. `brew install ffmpeg`) or set FFMPEG=/path/to/ffmpeg, then re-run.');
  }
  console.log('Commit public/card.enc and public/p/ only. Never commit anything in private/.');
}

main().catch(err => {
  console.error(err.message);
  process.exit(1);
});
