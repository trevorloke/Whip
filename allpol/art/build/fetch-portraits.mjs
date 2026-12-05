#!/usr/bin/env node
// AllPol portrait pipeline (ARCH §9.4). Dev-time only: never imported by the game.
//
//   node allpol/art/build/fetch-portraits.mjs [--cache DIR] [--limit N] [--only npc_joe_clark,...]
//
// 1. Builds the list of real people from data/npcs-core.json and data/npcs-mps.json (their `wiki` titles).
// 2. Asks en.wikipedia for each article's FREE page image (pageimages, pilicense=free), 50 titles per call;
//    falls back to the infobox `image =` in the offline research cache (src/people.json).
// 3. Checks each file's licence on Wikimedia Commons (imageinfo + extmetadata), 50 per call. Accepts only
//    files hosted on Commons whose licence is public domain, CC0, CC BY or CC BY-SA (any version).
//    Everything else is rejected: non-free, fair use, NC, ND, unknown, files local to en.wikipedia.
// 4. Downloads the 250 px thumbnail, crops a 4:5 head-and-shoulders box, resizes to 200x250,
//    re-encodes as JPEG (<= 20 KB, metadata stripped) with Python PIL.
// 5. Writes assets/portraits/<id>.jpg, assets/portraits/index.json, art/portrait-index.js, assets/CREDITS.md.
//
// Gentle by design: one request at a time, >= 1.5 s apart, maxlag=5, exponential back-off on 429/503,
// and every API response and download cached on disk so re-runs cost nothing.
// Network goes through curl (it honours the session proxy and CA settings; Node's fetch does not).

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');                 // allpol/
const UA = 'AllPolResearch/0.1 (game history research)';
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const CACHE = path.resolve(arg('--cache', process.env.ALLPOL_PORTRAIT_CACHE || path.join(ROOT, '..', '..', '..', 'allpol', 'portrait-cache')));
const RESEARCH = process.env.ALLPOL_RESEARCH || path.resolve(CACHE, '..');
const LIMIT = Number(arg('--limit', 0)) || Infinity;
const IMG_ATTEMPTS = Number(arg('--img-attempts', 4));
const NO_SEARCH = args.includes('--no-period-search');
const ONLY = arg('--only', '') ? new Set(arg('--only').split(',')) : null;
const OUT_DIR = path.join(ROOT, 'assets', 'portraits');
const PROCESS_PY = path.join(HERE, 'process-portrait.py');

fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(path.join(CACHE, 'api'), { recursive: true });
fs.mkdirSync(path.join(CACHE, 'img'), { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (s) => createHash('sha1').update(s).digest('hex');
let lastCall = 0;

async function gentle(minGap) {
  const wait = lastCall + minGap - Date.now();
  if (wait > 0) await sleep(wait);
  lastCall = Date.now();
}

function curl(url, outFile) {
  // -f: fail on HTTP errors; -w prints the status so we can back off on 429/503.
  const argv = ['-sS', '-L', '-m', '60', '-A', UA, '-o', outFile, '-w', '%{http_code}', url];
  try { return Number(execFileSync('curl', argv, { encoding: 'utf8' }).trim()); }
  catch (e) { return 0; }
}

let CACHE_ONLY = false;   // set while a period search runs under --no-period-search: use cached replies only
async function getCached(url, kind, minGap) {
  const file = path.join(CACHE, kind, sha(url) + (kind === 'img' ? '.bin' : '.json'));
  if (fs.existsSync(file) && fs.statSync(file).size > 0) {
    if (kind === 'img') return file;
    const text = fs.readFileSync(file, 'utf8');
    try { const j = JSON.parse(text); if (!j.error) return j; } catch { /* refetch */ }
  }
  if (CACHE_ONLY) return null;
  let delay = kind === 'img' ? 15000 : 5000;
  const attempts = kind === 'img' ? IMG_ATTEMPTS : 8;
  for (let attempt = 0; attempt < attempts; attempt++) {
    await gentle(minGap);
    const tmp = file + '.part';
    const code = curl(url, tmp);
    if (code === 200) {
      if (kind === 'img') { fs.renameSync(tmp, file); return file; }
      const text = fs.readFileSync(tmp, 'utf8');
      let j = null;
      try { j = JSON.parse(text); } catch { j = null; }
      if (j && !j.error) { fs.renameSync(tmp, file); return j; }
      if (j && j.error && j.error.code === 'maxlag') { /* back off */ }
      else if (!j) { console.warn('  non-JSON reply (rate limit?)', text.slice(0, 80).replace(/\s+/g, ' ')); }
      else { fs.rmSync(tmp, { force: true }); throw new Error('API error ' + JSON.stringify(j.error)); }
    } else if (code === 404) {
      fs.rmSync(tmp, { force: true });
      return null;
    }
    fs.rmSync(tmp, { force: true });
    console.warn(`  HTTP ${code} — backing off ${Math.round(delay / 1000)} s`);
    await sleep(delay);
    delay = Math.min(delay * 2, kind === 'img' ? 120000 : 300000);
  }
  if (kind === 'img') { console.warn('  skipped for now (rate limited): ' + url.slice(-60)); return null; }
  throw new Error('gave up on ' + url);
}

const chunk = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };
const stripHtml = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------- 1. people
function loadPeople() {
  const people = new Map();
  for (const f of ['npcs-core.json', 'npcs-mps.json']) {
    const p = path.join(ROOT, 'data', f);
    if (!fs.existsSync(p)) continue;
    for (const r of JSON.parse(fs.readFileSync(p, 'utf8'))) {
      if (!r.real || !r.id || !r.id.startsWith('npc_')) continue;
      const wiki = r.wiki || r.wikiTitle || r.name;
      if (!people.has(r.id)) people.set(r.id, { id: r.id, name: r.name, wiki, tier: r.tier || 'B' });
      else if (r.tier && r.tier < people.get(r.id).tier) people.get(r.id).tier = r.tier;
    }
  }
  return [...people.values()].filter((p) => !ONLY || ONLY.has(p.id)).slice(0, LIMIT);
}

function infoboxImages() {
  const out = new Map();
  const f = path.join(RESEARCH, 'src', 'people.json');
  if (!fs.existsSync(f)) return out;
  const raw = JSON.parse(fs.readFileSync(f, "utf8"));
  for (const a of (Array.isArray(raw) ? raw : Object.values(raw))) {
    const m = /\|\s*image\s*=\s*([^\n|]+\.(?:jpe?g|png|tiff?|gif))/i.exec(a.content || '');
    if (m) out.set(a.title, m[1].trim().replace(/^(File|Image):/i, ''));
  }
  return out;
}

// ---------------------------------------------------------------- 2. page images
async function pageImages(people) {
  const byTitle = new Map();
  for (const batch of chunk(people, 50)) {
    const titles = batch.map((p) => p.wiki).join('|');
    const url = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&maxlag=5'
      + '&prop=pageimages&piprop=name&pilicense=free&pilimit=50&titles=' + encodeURIComponent(titles);
    const j = await getCached(url, 'api', 1600);
    if (!j) continue;
    const alias = new Map();
    for (const n of (j.query.normalized || [])) alias.set(n.to, n.from);
    for (const r of (j.query.redirects || [])) alias.set(r.to, alias.get(r.from) || r.from);
    for (const pg of j.query.pages || []) {
      const orig = alias.get(pg.title) || pg.title;
      if (pg.pageimage) byTitle.set(orig, pg.pageimage);
    }
    process.stdout.write(`  pageimages ${byTitle.size}\n`);
  }
  return byTitle;
}

// ---------------------------------------------------------------- 3. licences
const ACCEPT = /^(pd([-\s].*)?|public domain|cc0|cc[-\s]by([-\s]sa)?([-\s][\d.]+.*)?|attribution|attribution-sharealike)$/i;
function licenceOk(meta) {
  const short = stripHtml(meta.LicenseShortName && meta.LicenseShortName.value);
  const lic = stripHtml(meta.License && meta.License.value);
  const nonFree = meta.NonFree && /true|1/i.test(String(meta.NonFree.value));
  if (nonFree) return null;
  const s = (short || lic || '').trim();
  if (!s) return null;
  if (/\b(nc|nd|non-?commercial|no ?deriv|fair ?use|non-?free)\b/i.test(s + ' ' + lic)) return null;
  const pd = /^(pd|public domain)/i.test(s) || /^pd/i.test(lic);
  const cc0 = /^cc0/i.test(s) || /^cc0/i.test(lic);
  const ccby = /^cc[-\s]by/i.test(s) || /^cc-by/i.test(lic);
  if (!(pd || cc0 || ccby || ACCEPT.test(s))) return null;
  return {
    licence: pd ? (/public domain/i.test(s) ? 'Public domain' : s.replace(/^pd/i, 'Public domain').replace(/^Public domain-?/, 'Public domain ').trim() || 'Public domain') : s,
    licenceUrl: stripHtml(meta.LicenseUrl && meta.LicenseUrl.value) || null,
    kind: pd ? 'pd' : cc0 ? 'cc0' : /sa/i.test(s) ? 'cc-by-sa' : 'cc-by',
  };
}

async function fileInfo(fileNames) {
  const info = new Map();
  const uniq = [...new Set(fileNames)];
  for (const batch of chunk(uniq, 50)) {
    const titles = batch.map((f) => 'File:' + f).join('|');
    const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&maxlag=5'
      + '&prop=imageinfo&iiprop=url|extmetadata|mime|size&iiurlwidth=250&iiextmetadatafilter='
      + encodeURIComponent('Artist|LicenseShortName|License|LicenseUrl|NonFree|DateTimeOriginal|ImageDescription|Credit|AttributionRequired|Copyrighted')
      + '&titles=' + encodeURIComponent(titles);
    const j = await getCached(url, 'api', 1600);
    const alias = new Map();
    for (const n of (j.query.normalized || [])) alias.set(n.to, n.from);
    for (const pg of j.query.pages || []) {
      const asked = (alias.get(pg.title) || pg.title).replace(/^File:/, '');
      if (pg.missing || !pg.imageinfo) { info.set(asked, { missing: true }); continue; }
      const ii = pg.imageinfo[0];
      info.set(asked, { title: pg.title, ii, repo: pg.imagerepository });
    }
    process.stdout.write(`  imageinfo ${info.size}/${uniq.length}\n`);
  }
  return info;
}

// ---------------------------------------------------------------- 4. download + process
function processImage(src, dest) {
  const out = execFileSync('python3', ['-I', PROCESS_PY, src, dest], { encoding: 'utf8' }).trim();
  return JSON.parse(out);
}

function thumbUrl(ii) {
  // The API's thumburl (any Wikimedia thumbnail host); fall back to the upload.wikimedia.org path.
  let u = ii.thumburl || ii.url;
  u = u.replace(/\?.*$/, '');
  // thumb.wikimedia.org is not reachable from every build machine; upload.wikimedia.org serves the same path.
  u = u.replace('https://thumb.wikimedia.org/', 'https://upload.wikimedia.org/');
  return u;
}

function yearOf(meta) {
  const d = stripHtml(meta.DateTimeOriginal && meta.DateTimeOriginal.value);
  const m = /\b(18|19|20)\d\d\b/.exec(d);
  return m ? Number(m[0]) : null;
}

const esc = (s) => String(s).replace(/\|/g, '\\|');

// ---------------------------------------------------------------- period photos
// The game is set in 1979: a photo of a 31-year-old MP taken in 2025 misleads. A photo is "period" when it was
// taken 1968–1990 (from the file's DateTimeOriginal, else a year in its title). For people whose free infobox
// photo is not period, search Commons for a free period photo of the same person and prefer it.
const PERIOD = [1968, 1990];
function photoYear(title, meta) {
  const y = yearOf(meta || {});
  if (y) return y;
  const m = /\b(19[2-9]\d|20[0-2]\d)\b/.exec(String(title || ''));
  return m ? Number(m[1]) : null;
}
const isPeriod = (y) => y !== null && y >= PERIOD[0] && y <= PERIOD[1];
async function periodSearch(p) {
  const surname = p.name.split(' ').slice(-1)[0];
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&maxlag=5&list=search&srnamespace=6&srlimit=25&srsearch='
    + encodeURIComponent(`"${p.name}" filetype:bitmap`);
  const j = await getCached(url, 'api', 1600);
  const titles = ((j && j.query && j.query.search) || []).map((r) => r.title.replace(/^File:/, ''))
    .filter((t) => t.toLowerCase().includes(surname.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')) || t.toLowerCase().includes(surname.toLowerCase()));
  if (!titles.length) return null;
  const info = await fileInfo(titles);
  let best = null;
  for (const t of titles) {
    const fi = info.get(t);
    if (!fi || fi.missing || !fi.ii || !/^image\/(jpeg|png|tiff)/.test(fi.ii.mime || '')) continue;
    if (fi.repo && fi.repo !== 'shared') continue;
    const lic = licenceOk(fi.ii.extmetadata || {});
    if (!lic) continue;
    const y = photoYear(fi.title, fi.ii.extmetadata);
    if (!isPeriod(y)) continue;
    // prefer cropped portraits and years close to 1979
    const score = Math.abs(y - 1979) - (/crop|portrait/i.test(t) ? 3 : 0) + (/group|with|and |meeting|cabinet|delegation/i.test(t) ? 6 : 0);
    if (!best || score < best.score) best = { f: t, fi, lic, score, y };
  }
  return best;
}

/** The fields the game reads at runtime (faces.js, the gallery); keeps art/ code under its 400 KB budget. */
const RUNTIME_FIELDS = ['file', 'name', 'title', 'author', 'licence', 'sourceUrl', 'credit', 'year', 'period'];
function runtimeEntry(e) { return Object.fromEntries(RUNTIME_FIELDS.map((k) => [k, e[k] ?? null])); }

async function main() {
  const people = loadPeople();
  console.log(`people: ${people.length}  cache: ${CACHE}`);
  const infobox = infoboxImages();
  const pi = await pageImages(people);
  const want = new Map();                     // id -> [candidate file names]
  for (const p of people) {
    const c = [];
    if (pi.get(p.wiki)) c.push(pi.get(p.wiki));
    if (infobox.get(p.wiki) && !c.includes(infobox.get(p.wiki).replace(/ /g, '_')) && !c.includes(infobox.get(p.wiki))) c.push(infobox.get(p.wiki));
    want.set(p.id, c.map((f) => f.replace(/_/g, ' ')));
  }
  const info = await fileInfo([...want.values()].flat());

  const index = {};
  const report = { found: [], none: [], rejected: [], pending: [], period: [] };
  let n = 0;
  for (const p of people) {
    let chosen = null;
    for (const f of want.get(p.id)) {
      const fi = info.get(f);
      if (!fi || fi.missing || !fi.ii) { report.rejected.push(`${p.id}: ${f} (not on Commons)`); continue; }
      if (!/^image\/(jpeg|png|tiff|gif|webp)/.test(fi.ii.mime || '')) { report.rejected.push(`${p.id}: ${f} (${fi.ii.mime})`); continue; }
      const lic = licenceOk(fi.ii.extmetadata || {});
      if (!lic) { report.rejected.push(`${p.id}: ${f} (licence ${stripHtml(fi.ii.extmetadata?.LicenseShortName?.value) || '?'})`); continue; }
      chosen = { f, fi, lic };
      break;
    }
    if (chosen && !isPeriod(photoYear(chosen.fi.title, chosen.fi.ii.extmetadata))) {
      try {
        CACHE_ONLY = NO_SEARCH;   // --no-period-search: still use searches already cached
        const alt = await periodSearch(p);
        CACHE_ONLY = false;
        if (alt) { report.period.push(`${p.id}: ${chosen.f} -> ${alt.f} (${alt.y})`); chosen = alt; }
      } catch (e) { CACHE_ONLY = false; report.rejected.push(`${p.id}: period search failed ${String(e.message).slice(0, 60)}`); }
    }
    if (!chosen) { report.none.push(p); continue; }
    const { fi, lic } = chosen;
    const meta = fi.ii.extmetadata || {};
    const img = await getCached(thumbUrl(fi.ii), 'img', 1600);
    if (!img) { report.pending.push(p); report.none.push(p); continue; }
    const dest = path.join(OUT_DIR, p.id + '.jpg');
    let dims;
    try { dims = processImage(img, dest); } catch (e) { report.rejected.push(`${p.id}: process failed ${e.message.slice(0, 80)}`); report.none.push(p); continue; }
    let author = stripHtml(meta.Artist && meta.Artist.value) || stripHtml(meta.Credit && meta.Credit.value) || 'Unknown author';
    if (author.length > 120) author = author.slice(0, 117) + '…';
    const sourceUrl = fi.ii.descriptionurl || ('https://commons.wikimedia.org/wiki/' + encodeURIComponent(fi.title.replace(/ /g, '_')));
    index[p.id] = {
      file: p.id + '.jpg', w: dims.w, h: dims.h, bytes: dims.bytes,
      name: p.name, title: fi.title, author, licence: lic.licence, licenceKind: lic.kind, licenceUrl: lic.licenceUrl,
      sourceUrl,
      credit: `Photo: ${author}, ${lic.licence}, via Wikimedia Commons`,
      year: photoYear(fi.title, meta), period: photoYear(fi.title, meta) === null ? null : isPeriod(photoYear(fi.title, meta)), conf: 'firm', tier: p.tier,
    };
    report.found.push(p);
    n++;
    if (n % 20 === 0) console.log(`  processed ${n}`);
  }

  // remove stale files that are no longer in the index
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (f.endsWith('.jpg') && !index[f.replace(/\.jpg$/, '')] && !report.pending.some((p) => p.id + '.jpg' === f)) fs.rmSync(path.join(OUT_DIR, f));
  }
  const sorted = Object.fromEntries(Object.keys(index).sort().map((k) => [k, index[k]]));
  fs.writeFileSync(path.join(OUT_DIR, 'index.json'), JSON.stringify(sorted, null, 1) + '\n');
  fs.writeFileSync(path.join(ROOT, 'art', 'portrait-index.js'),
    '// GENERATED by art/build/fetch-portraits.mjs from assets/portraits/index.json. Do not edit by hand.\n'
    + '// Licensed photos of real people (Wikimedia Commons, PD / CC0 / CC BY / CC BY-SA only). See assets/CREDITS.md.\n'
    + '// The runtime subset of each entry (the full record, with sizes and licence URLs, is in index.json).\n'
    + 'export const PORTRAITS = ' + JSON.stringify(Object.fromEntries(Object.entries(sorted).map(([id, e]) => [id, runtimeEntry(e)]))) + ';\n');

  const lines = [
    '# AllPol art credits',
    '',
    '## Original art',
    '',
    'All caricatures, party emblems, maps, the chamber plan, newspaper mastheads, editorial cartoons, badges, stamps and other illustrations in AllPol are original to the project and generated in code (`allpol/art/`). The party emblems are original badges with the party names as text; they are **not** the parties\' logos or marks and do not copy or trace them. All newspapers, networks, stations and columnists shown in the game are fictional. Poll numbers are simulated; when the game shows real 1979 polling firms\' names (a setting), the figures are still game inventions, not those firms\' results.',
    '',
    'Caricatures of real people are affectionate editorial-cartoon likenesses. They exaggerate only neutral features (head size, chin, jaw, ears, brows, hairline, glasses, smile, jowls) and never skin tone or features tied to ethnicity.',
    '',
    '## Photographs (Wikimedia Commons)',
    '',
    `${Object.keys(sorted).length} photographs of real public figures are used in the optional "Photos" face mode. Each is a free-licensed file on Wikimedia Commons (public domain, CC0, CC BY or CC BY-SA, as checked through the Commons API at build time). Changes made: cropped to a 4:5 head-and-shoulders frame, resized to 200 × 250 px, re-encoded as JPEG, metadata removed. Files under CC BY-SA are redistributed under the same licence.`,
    '',
    '| Person | File | Year | Author | Licence | Changes |',
    '|---|---|---|---|---|---|',
    ...Object.entries(sorted).map(([id, e]) => `| ${esc(e.name)} (\`${id}\`) | [${esc(e.title)}](${e.sourceUrl}) | ${e.year || 'undated'}${e.period === false ? ' (not period: Photos mode shows the caricature)' : ''} | ${esc(e.author)} | ${e.licenceUrl ? `[${esc(e.licence)}](${e.licenceUrl})` : esc(e.licence)} | cropped, resized, re-encoded |`),
    '',
  ];
  fs.writeFileSync(path.join(ROOT, 'assets', 'CREDITS.md'), lines.join('\n'));
  fs.writeFileSync(path.join(CACHE, 'report.json'), JSON.stringify({
    found: report.found.map((p) => p.id), period: report.period, pending: report.pending.map((p) => p.id), none: report.none.map((p) => `${p.id} (${p.tier}) ${p.name}`), rejected: report.rejected,
  }, null, 1));
  console.log(`done: ${report.found.length} portraits, ${report.none.length - report.pending.length} without a free photo, ${report.pending.length} still to download (re-run). Report: ${path.join(CACHE, 'report.json')}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
