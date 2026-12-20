// Fetches freely licensed photographs from Wikimedia Commons for catalogue entries,
// stores them in MEDIA_DIR and records the photographer + licence as the photo credit.
//
//   node scripts/fetch-photos.js --list ktm-390-duke "KTM 390 Duke 2024"   # show candidates
//   node scripts/fetch-photos.js --set ktm-390-duke "File:Example.jpg"     # download + attach (MEDIA_DIR)
//   ... --set ktm-390-duke "File:Example.jpg" --public                     # bundle in client/public/images/bikes
//
// Only CC0 / public domain / CC BY / CC BY-SA images are accepted.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pool } from '../src/db.js';
import { config } from '../src/config.js';

const API = 'https://commons.wikimedia.org/w/api.php';
// Wikimedia asks automated clients to identify themselves; set WIKIMEDIA_CONTACT to a URL or email.
const UA = `VantaRegistry/1.0 (catalogue photo import${process.env.WIKIMEDIA_CONTACT ? `; ${process.env.WIKIMEDIA_CONTACT}` : ''})`;
const OK_LICENSE = /^(cc0|public domain|pd|cc by(-sa)? \d(\.\d)?)/i;
const strip = (h = '') => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** GET with polite retries: Commons answers 429 when requests come too quickly. */
async function get(url) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.status !== 429 && r.status < 500) return r;
    const wait = Math.min(Number(r.headers.get('retry-after')) * 1000 || 2000 * 2 ** attempt, 120_000);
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
  const d = await api({ action: 'query', titles, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '2000' });
  return Object.values(d.query?.pages ?? {}).map((p) => {
    const ii = p.imageinfo?.[0];
    if (!ii) return null;
    const m = ii.extmetadata ?? {};
    return {
      title: p.title, width: ii.width, height: ii.height, mime: ii.mime, original: ii.url, thumb: ii.thumburl, page: ii.descriptionurl,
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

// Repo-bundled photos (shipped with the frontend and served by the CDN) live here; see --public.
const PUBLIC_DIR = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'client', 'public', 'images', 'bikes');

async function set(slug, title, toPublic) {
  const [img] = await info(title);
  if (!img) throw new Error('File not found');
  if (!OK_LICENSE.test(img.license)) throw new Error(`Licence not allowed: ${img.license}`);
  // Prefer Wikimedia's pre-sized rendition (thumb host); fall back to the original file.
  const r = await get(img.thumb || img.original);
  if (!r.ok) throw new Error(`Download failed ${r.status}`);
  const raw = Buffer.from(await r.arrayBuffer());
  const dir = toPublic ? PUBLIC_DIR : config.mediaDir;
  await fs.mkdir(dir, { recursive: true });
  const name = toPublic ? `${slug}.jpg` : `image-${crypto.randomUUID()}.jpg`;
  const url = toPublic ? `/images/bikes/${name}` : `/api/media/${name}`;
  const out = path.join(dir, name);
  // Web-optimise: 2000 px wide, progressive JPEG, metadata stripped (requires ImageMagick).
  const tmp = `${out}.src`;
  await fs.writeFile(tmp, raw);
  execFileSync('convert', [tmp, '-auto-orient', '-resize', '2000x2000>', '-strip', '-interlace', 'Plane', '-sampling-factor', '4:2:0', '-quality', '82', out]);
  await fs.rm(tmp);
  await fs.chmod(out, 0o644);
  const buf = await fs.readFile(out);
  const credit = `${img.artist || 'Unknown'} / Wikimedia Commons, ${img.license}`.slice(0, 300);
  if (toPublic) {
    // credits.json is read by the seed script so fresh databases get the bundled photos and credits.
    const file = path.join(PUBLIC_DIR, 'credits.json');
    const credits = JSON.parse(await fs.readFile(file, 'utf8').catch(() => '{}'));
    credits[slug] = { url, credit, source: img.page, title: img.title };
    await fs.writeFile(file, JSON.stringify(credits, null, 2) + '\n');
  }
  const res = await pool.query(`UPDATE motorcycle_models SET image_url=$1, image_credit=$2, updated_at=now() WHERE slug=$3 RETURNING image_url`, [url, credit, slug]);
  if (!res.rowCount) throw new Error(`No catalogue entry with slug ${slug}`);
  console.log(`[photo] ${slug} ← ${img.title} (${(buf.length / 1024).toFixed(0)} KB) — ${credit}\n        source: ${img.page}`);
}

const [mode, slug, arg] = process.argv.slice(2);
try {
  if (mode === '--list') {
    for (const c of await list(arg || slug)) console.log(`${c.title}\n   ${c.width}x${c.height} · ${c.license} · ${c.artist}\n   ${c.page}`);
  } else if (mode === '--set') await set(slug, arg, process.argv.includes('--public'));
  else if (mode === '--bundle') {
    // Downloads every photo listed in catalogue-photos.json into client/public/images/bikes.
    const map = JSON.parse(await fs.readFile(new URL('./catalogue-photos.json', import.meta.url), 'utf8'));
    for (const [s, title] of Object.entries(map)) { await set(s, title, true); await sleep(3000) }
  }
  else if (mode === '--category') {
    // Browse a Commons category (does not depend on the search engine).
    const d = await api({ action: 'query', list: 'categorymembers', cmtitle: slug.startsWith('Category:') ? slug : `Category:${slug}`, cmtype: 'file', cmlimit: '50' });
    const titles = (d.query?.categorymembers ?? []).map((m) => m.title)
    for (let i = 0; i < titles.length; i += 25) {
      for (const c of await info(titles.slice(i, i + 25).join('|'))) {
        if (/jpeg|png/.test(c.mime) && OK_LICENSE.test(c.license) && c.width >= 1400 && c.width > c.height) console.log(`${c.title}\n   ${c.width}x${c.height} · ${c.license} · ${c.artist}`);
      }
    }
  } else console.log('Usage: --bundle | --list <slug> "<search>" | --category "<Category name>" | --set <slug> "File:Name.jpg" [--public]');
} finally {
  await pool.end();
}
