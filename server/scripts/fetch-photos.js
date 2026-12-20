// Fetches freely licensed photographs from Wikimedia Commons for catalogue entries,
// stores them in MEDIA_DIR and records the photographer + licence as the photo credit.
//
//   node scripts/fetch-photos.js --list ktm-390-duke "KTM 390 Duke 2024"   # show candidates
//   node scripts/fetch-photos.js --set ktm-390-duke "File:Example.jpg"     # download + attach
//
// Only CC0 / public domain / CC BY / CC BY-SA images are accepted.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pool } from '../src/db.js';
import { config } from '../src/config.js';

const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'VantaRegistry/1.0 (catalogue photo import)';
const OK_LICENSE = /^(cc0|public domain|pd|cc by(-sa)? \d(\.\d)?)/i;
const strip = (h = '') => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** GET with polite retries: Commons answers 429 when requests come too quickly. */
async function get(url) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.status !== 429 && r.status < 500) return r;
    const wait = Number(r.headers.get('retry-after')) * 1000 || 2000 * 2 ** attempt;
    console.warn(`[photo] ${r.status}, retrying in ${Math.round(wait / 1000)}s`);
    await sleep(wait);
  }
  throw new Error(`Request kept failing: ${url}`);
}

async function api(params) {
  const r = await get(`${API}?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`);
  if (!r.ok) throw new Error(`Commons API ${r.status}`);
  return r.json();
}

async function info(titles) {
  const d = await api({ action: 'query', titles, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata' });
  return Object.values(d.query?.pages ?? {}).map((p) => {
    const ii = p.imageinfo?.[0];
    if (!ii) return null;
    const m = ii.extmetadata ?? {};
    return {
      title: p.title, width: ii.width, height: ii.height, mime: ii.mime, original: ii.url, page: ii.descriptionurl,
      license: strip(m.LicenseShortName?.value), artist: strip(m.Artist?.value), description: strip(m.ImageDescription?.value).slice(0, 120),
    };
  }).filter(Boolean);
}

async function list(query) {
  const d = await api({ action: 'query', list: 'search', srsearch: `${query} filetype:bitmap`, srnamespace: '6', srlimit: '25' });
  if (!d.query) throw new Error(`Commons search failed: ${JSON.stringify(d.error ?? d).slice(0, 300)}`);
  const titles = d.query.search.map((s) => s.title);
  if (!titles.length) return [];
  const all = await info(titles.join('|'));
  return all.filter((x) => /jpeg|png/.test(x.mime) && OK_LICENSE.test(x.license) && x.width >= 1400 && x.width > x.height);
}

async function set(slug, title) {
  const [img] = await info(title);
  if (!img) throw new Error('File not found');
  if (!OK_LICENSE.test(img.license)) throw new Error(`Licence not allowed: ${img.license}`);
  const r = await get(img.original);
  if (!r.ok) throw new Error(`Download failed ${r.status}`);
  const raw = Buffer.from(await r.arrayBuffer());
  await fs.mkdir(config.mediaDir, { recursive: true });
  const name = `image-${crypto.randomUUID()}.jpg`;
  const out = path.join(config.mediaDir, name);
  // Web-optimise: 2000 px wide, progressive JPEG, metadata stripped (requires ImageMagick).
  const tmp = `${out}.src`;
  await fs.writeFile(tmp, raw);
  execFileSync('convert', [tmp, '-auto-orient', '-resize', '2000x2000>', '-strip', '-interlace', 'Plane', '-sampling-factor', '4:2:0', '-quality', '82', out]);
  await fs.rm(tmp);
  await fs.chmod(out, 0o644);
  const buf = await fs.readFile(out);
  const credit = `${img.artist || 'Unknown'} / Wikimedia Commons, ${img.license}`.slice(0, 300);
  const res = await pool.query(`UPDATE motorcycle_models SET image_url=$1, image_credit=$2, updated_at=now() WHERE slug=$3 RETURNING image_url`, [`/api/media/${name}`, credit, slug]);
  if (!res.rowCount) throw new Error(`No catalogue entry with slug ${slug}`);
  console.log(`[photo] ${slug} ← ${img.title} (${(buf.length / 1024).toFixed(0)} KB) — ${credit}\n        source: ${img.page}`);
}

const [mode, slug, arg] = process.argv.slice(2);
try {
  if (mode === '--list') {
    for (const c of await list(arg || slug)) console.log(`${c.title}\n   ${c.width}x${c.height} · ${c.license} · ${c.artist}\n   ${c.page}`);
  } else if (mode === '--set') await set(slug, arg);
  else console.log('Usage: --list <slug> "<search>" | --set <slug> "File:Name.jpg"');
} finally {
  await pool.end();
}
