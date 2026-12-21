// Builds/refreshes private/card.json from the folder structure of private/photos.
//
//   private/photos/
//     01-trips/                      <- folder with sub-folders = a chapter with several sections
//       01-labyrinth-canyon-canoe-trip/
//       02-the-tetons/
//     02-outdoors/                   <- folder with files = a chapter with one section
//     05-coda/
//
// Folder order = page order (use a numeric prefix). Titles come from folder names.
// Photos and videos inside a folder are ordered by capture date, unless every filename
// starts with a number ("01-", "02-", ...), in which case that order is used.
//
//   npm run scaffold
//
// Re-running is safe: text you wrote (title, kicker, story, quote, layout, captions) and
// any manual photo order are kept. New files are appended, missing files are dropped.

import {existsSync} from 'node:fs';
import {copyFile, readFile, readdir, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import exifReader from 'exif-reader';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const photosDir = path.join(root, 'private', 'photos');
const cardPath = path.join(root, 'private', 'card.json');
const MEDIA_RE = /\.(jpe?g|png|webp|mp4|mov|m4v)$/i;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const natural = (a, b) => a.localeCompare(b, undefined, {numeric: true});
const slug = name =>
  name
    .replace(/^\d+[-_ ]*/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const titleOf = name =>
  slug(name)
    .split('-')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

async function captureDate(abs) {
  const name = path.basename(abs);
  const m = name.match(/PXL_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})/);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
  try {
    const meta = await sharp(abs).metadata();
    if (meta.exif) {
      const ex = exifReader(meta.exif);
      const d = ex?.Photo?.DateTimeOriginal ?? ex?.Image?.DateTime;
      if (d instanceof Date && !Number.isNaN(d.getTime())) return d;
    }
  } catch {
    /* not an image, or no EXIF */
  }
  return (await stat(abs)).mtime;
}

function rangeLabel(dates) {
  if (!dates.length) return '';
  const ts = dates.map(d => d.getTime()).sort((a, b) => a - b);
  const a = new Date(ts[0]);
  const b = new Date(ts[ts.length - 1]);
  const [ay, am, by, bm] = [a.getUTCFullYear(), a.getUTCMonth(), b.getUTCFullYear(), b.getUTCMonth()];
  if (ay === by && am === bm) return `${MONTHS[am]} ${ay}`;
  if (ay === by) return `${MONTHS[am]} – ${MONTHS[bm]} ${ay}`;
  return `${MONTHS[am]} ${ay} – ${MONTHS[bm]} ${by}`;
}

function defaultLayout(id, count) {
  if (id === 'coda' || count <= 4) return 'closing';
  if (count >= 24) return 'tight';
  return 'feature';
}

async function listDir(dir) {
  const entries = (await readdir(dir, {withFileTypes: true})).filter(e => !e.name.startsWith('.'));
  return {
    dirs: entries.filter(e => e.isDirectory()).map(e => e.name).sort(natural),
    files: entries.filter(e => e.isFile() && MEDIA_RE.test(e.name)).map(e => e.name).sort(natural),
    other: entries.filter(e => e.isFile() && !MEDIA_RE.test(e.name)).map(e => e.name),
  };
}

async function buildSection(dirName, relDir, prev, captions, notes) {
  const dirAbs = path.join(photosDir, relDir);
  const {files, other} = await listDir(dirAbs);
  if (other.length) notes.push(`unsupported files ignored in ${relDir}: ${other.join(', ')}`);

  const info = new Map();
  for (const name of files) {
    info.set(name, {name, rel: path.posix.join(relDir.split(path.sep).join('/'), name), date: await captureDate(path.join(dirAbs, name))});
  }

  const ordered = [];
  const left = new Map(info);
  for (const it of prev?.items ?? []) {
    const base = path.posix.basename(it.file);
    if (left.has(base)) {
      ordered.push({file: left.get(base).rel, caption: it.caption ?? '', ...(it.hero ? {hero: true} : {}), ...(it.group ? {group: it.group} : {}), ...(it.loop ? {loop: true} : {})});
      left.delete(base);
    }
  }
  const rest = [...left.values()];
  if (rest.length && rest.every(f => /^\d+[-_]/.test(f.name))) rest.sort((a, b) => natural(a.name, b.name));
  else rest.sort((a, b) => a.date - b.date || natural(a.name, b.name));
  for (const f of rest) ordered.push({file: f.rel, caption: captions.get(f.name) ?? ''});

  const id = slug(dirName);
  const title = prev?.title ?? titleOf(dirName);
  const section = {
    id,
    title,
    ...(prev?.nav ? {nav: prev.nav} : {}),
    kicker: prev?.kicker ?? rangeLabel([...info.values()].map(f => f.date)),
    story: prev?.story ?? `A few words about ${title.toLowerCase()} go here.`,
    quote: prev?.quote ?? '',
    layout: prev?.layout ?? defaultLayout(id, ordered.length),
    ...(prev?.groups ? {groups: prev.groups} : {}),
    items: ordered,
  };
  return section;
}

async function main() {
  const existing = existsSync(cardPath) ? JSON.parse(await readFile(cardPath, 'utf8')) : {};
  if (existing.seasons && !existing.chapters) {
    await copyFile(cardPath, path.join(root, 'private', 'card.seasons.json.bak'));
    console.log('Migrating old season-based card.json (backup: private/card.seasons.json.bak)');
  }

  const prevSections = new Map();
  const prevChapters = new Map();
  const captions = new Map();
  for (const ch of existing.chapters ?? []) {
    prevChapters.set(ch.id, ch);
    for (const s of ch.sections ?? []) {
      prevSections.set(s.id, s);
      for (const it of s.items ?? []) if (it.caption) captions.set(path.posix.basename(it.file), it.caption);
    }
  }

  const notes = [];
  const top = await listDir(photosDir);
  if (top.files.length) notes.push(`${top.files.length} file(s) loose at the top level of private/photos are ignored: move them into a folder`);

  const chapters = [];
  for (const dirName of top.dirs) {
    const {dirs, files} = await listDir(path.join(photosDir, dirName));
    const cid = slug(dirName);
    const prevCh = prevChapters.get(cid);
    const sections = [];
    if (files.length) sections.push(await buildSection(dirName, dirName, prevSections.get(cid), captions, notes));
    for (const sub of dirs) {
      const sid = slug(sub);
      sections.push(await buildSection(sub, path.join(dirName, sub), prevSections.get(sid), captions, notes));
    }
    if (!sections.length) {
      notes.push(`empty folder skipped: ${dirName}`);
      continue;
    }
    chapters.push({
      id: cid,
      title: prevCh?.title ?? titleOf(dirName),
      story: prevCh?.story ?? (sections.length > 1 ? `A few words about ${titleOf(dirName).toLowerCase()} go here.` : ''),
      sections,
    });
  }

  const card = {
    year: existing.year ?? '2026',
    title: existing.title ?? 'Oswald/Masson',
    subtitle: existing.subtitle && !/season by season/i.test(existing.subtitle) ? existing.subtitle : 'Our year, in photos',
    chapters,
    // The greeting card shown before the gallery. "photo" (optional) is a path under private/photos.
    card: {
      title: existing.card?.title ?? 'Happy Holidays',
      message: existing.card?.message ?? existing.closing?.message ?? 'Wishing you warmth, joy, and good company this season.',
      family: existing.card?.family ?? existing.closing?.family ?? 'Oswald/Masson',
      members: existing.card?.members ?? existing.closing?.members ?? '',
      photo: existing.card?.photo ?? '',
    },
    closing: {
      message: existing.closing?.message ?? 'Wishing you warmth, joy, and good company this season.',
      family: existing.closing?.family ?? 'Oswald/Masson',
      members: existing.closing?.members ?? '',
    },
  };

  await writeFile(cardPath, JSON.stringify(card, null, 2) + '\n');
  console.log('Wrote private/card.json');
  for (const ch of chapters) {
    for (const s of ch.sections) {
      const v = s.items.filter(i => /\.(mp4|mov|m4v)$/i.test(i.file)).length;
      const label = chapters.find(c => c.sections.length > 1 && c.sections.includes(s)) ? `${ch.title} / ${s.title}` : s.title;
      console.log(`  ${label.padEnd(44)} ${String(s.items.length - v).padStart(3)} photos ${v ? `+ ${v} video(s)` : ''}  [${s.layout}]`);
    }
  }
  for (const n of notes) console.log(`  note: ${n}`);
}

main().catch(err => {
  console.error(err.message);
  process.exit(1);
});
