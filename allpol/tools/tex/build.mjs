// Make the nine material tiles and their records (style bible 2, section 4).
//
//   node tools/tex/build.mjs [--masters DIR] [--out DIR] [--review] [--check]
//
// Runs tools/tex/textures.py into a scratch directory (or reads PNG masters from --masters), encodes each tile as AVIF
// (quality 50, lowered only if a tile is over its cap) with one WebP fallback, measures what the encoder left, and
// writes assets/tex/<id>.avif, <id>.webp and assets/tex/items/<id>.json. It stops, writing nothing, if a tile breaks
// a rule: a paper tile darker than 3 per cent under white (4 for newsprint) or with no texture left, the leather off
// its token, the brass outside the range its letters were tested on, a visible seam, a file over its cap.
// --check measures the committed files against the same rules and writes nothing (used by tests/art/pictures.test.js).
// The five old 256 px tiles (bond, canary, manila, newsprint, pink: tools/art/grain.mjs) are left alone; their
// records are written here so every file in assets/tex/ has one.
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALLPOL, ORIGINAL, pretty } from '../credits/lib.mjs';

const require = createRequire(new URL('../../../package.json', import.meta.url));
const HERE = path.dirname(fileURLToPath(import.meta.url));

/** id → what it is, its size, its cap in bytes (each file), and the rule it must keep. */
export const TILES = {
  'paper-fine': { q: 94, qw: 96, title: 'Fine paper fibre (bond, pink, canary and carbon stocks)', px: 512, cap: 12000, paper: 0.03 },
  'paper-newsprint': { q: 94, qw: 96, title: 'Coarse newsprint with flecks (newspapers, the telex roll)', px: 512, cap: 12000, paper: 0.04 },
  'paper-card': { q: 94, qw: 96, title: 'Index card stock (card tabs, seat cards, the seating plan)', px: 512, cap: 12000, paper: 0.03 },
  'paper-kraft': { q: 94, qw: 96, title: 'Manila and kraft fibre (dossiers, folders, envelopes)', px: 512, cap: 12000, paper: 0.03 },
  'paper-carbon': { q: 94, qw: 96, title: 'Carbon-copy tissue', px: 512, cap: 12000, paper: 0.03 },
  'leather-green': { q: 58, title: 'Green desk leather', px: 512, cap: 40000, avg: '#1E3A2B' },
  'wood-walnut': { q: 58, title: 'Walnut (the edge band on wide screens)', px: 512, cap: 40000 },
  'metal-brass': { q: 78, qw: 90, title: 'Brushed brass (the one plate a screen may have)', px: 512, cap: 40000, ink: '#1F1606', minContrast: 5.5 },
  'film-grain': { title: 'Film grain (the live layer over stage plates)', px: 256, cap: 12000, mean: 127.5 },
};
export const TILES_MAX_TOTAL = 400000;
export const OLD_TILES = { bond: 'Bond paper grain', canary: 'Canary paper grain', manila: 'Manila paper grain', newsprint: 'Newsprint grain', pink: 'Pink slip paper grain' };

const hex2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** Decode a file and measure it: size, mean colour, extremes, deviation, and how hard the tile's edges meet. */
export async function measure(sharp, buf) {
  const { data, info } = await sharp(buf).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels: ch } = info;
  const L = new Float64Array(w * h);
  const sum = [0, 0, 0];
  let min = 255, max = 0;
  for (let i = 0; i < w * h; i++) {
    const r = data[i * ch], g = data[i * ch + (ch > 1 ? 1 : 0)], b = data[i * ch + (ch > 2 ? 2 : 0)];
    sum[0] += r; sum[1] += g; sum[2] += b;
    const l = (r + g + b) / 3; L[i] = l;
    const lo = Math.min(r, g, b), hi = Math.max(r, g, b);
    if (lo < min) min = lo; if (hi > max) max = hi;
  }
  const mean = sum.map((s) => s / (w * h));
  const m = (mean[0] + mean[1] + mean[2]) / 3;
  let v = 0; for (let i = 0; i < L.length; i++) v += (L[i] - m) ** 2;
  // the seam: the step from the last column to the first (and the last row to the first) against the largest steps
  // between neighbouring columns (rows) inside the tile (their 98th percentile). Under 1 the wrap is no rougher than
  // the tile itself; a visible seam is well over 1.5.
  const colStep = (a, b) => { let s = 0; for (let y = 0; y < h; y++) s += Math.abs(L[y * w + a] - L[y * w + b]); return s / h; };
  const rowStep = (a, b) => { let s = 0; for (let x = 0; x < w; x++) s += Math.abs(L[a * w + x] - L[b * w + x]); return s / w; };
  const high = (list) => list.sort((p, q) => p - q)[Math.floor(list.length * 0.98)];
  const across = colStep(w - 1, 0), down = rowStep(h - 1, 0);
  const inside = high(Array.from({ length: w - 1 }, (_, x) => colStep(x, x + 1)));
  const insideDown = high(Array.from({ length: h - 1 }, (_, y) => rowStep(y, y + 1)));
  // the darkest tenth of a per cent (for the brass contrast), as an average colour
  const order = Array.from(L.keys()).sort((a, b) => L[a] - L[b]).slice(0, Math.max(1, Math.round(w * h * 0.001)));
  const dark = [0, 0, 0];
  for (const i of order) { dark[0] += data[i * ch]; dark[1] += data[i * ch + (ch > 1 ? 1 : 0)]; dark[2] += data[i * ch + (ch > 2 ? 2 : 0)]; }
  return { w, h, mean, avg: `#${mean.map(hex2).join('')}`, min, max, sd: Math.sqrt(v / L.length), seam: Math.max(across / Math.max(inside, 0.05), down / Math.max(insideDown, 0.05)), seamStep: Math.max(across - inside, down - insideDown), dark: dark.map((d) => d / order.length) };
}

/** What a measured tile gets wrong, as sentences. */
export function faults(id, t, m, bytes) {
  const p = [];
  if (m.w !== t.px || m.h !== t.px) p.push(`${id}: is ${m.w}x${m.h}, not ${t.px}x${t.px}`);
  if (bytes > t.cap) p.push(`${id}: ${bytes} bytes, over its cap of ${t.cap}`);
  // a seam shows when the wrap is both clearly rougher than the tile's own roughest steps and more than a grey level
  // bigger (an encoder smooths inside a tile but not across its edge, which alone is a fraction of a level)
  if (m.seam > 1.5 && m.seamStep > 1) p.push(`${id}: the edges do not meet (the wrap is ${m.seam.toFixed(2)} times the tile's roughest step, ${m.seamStep.toFixed(2)} grey levels more)`);
  if (t.paper) {
    const floor = Math.ceil(255 * (1 - t.paper));
    if (m.min < floor) p.push(`${id}: darkest value ${m.min}, under ${floor} (${t.paper * 100} per cent under white)`);
    if (m.sd < 0.45) p.push(`${id}: no texture left after encoding (deviation ${m.sd.toFixed(2)})`);
    if (Math.max(...m.mean) - Math.min(...m.mean) > 1) p.push(`${id}: a paper tile is neutral grey`);
  }
  if (t.avg) { const want = rgbOf(t.avg); if (want.some((c, i) => Math.abs(c - m.mean[i]) > 2.5)) p.push(`${id}: average ${m.avg} is off the token ${t.avg}`); }
  if (t.ink) { const c = contrast(rgbOf(t.ink), m.dark); if (c < t.minContrast) p.push(`${id}: cut letters ${t.ink} on its darkest part are ${c.toFixed(2)} to 1, under ${t.minContrast}`); }
  if (t.mean !== undefined && Math.abs((m.mean[0] + m.mean[1] + m.mean[2]) / 3 - t.mean) > 2) p.push(`${id}: mean ${m.mean[0].toFixed(1)} is not mid grey`);
  return p;
}

function python() {
  for (const py of [process.env.PYTHON, 'python3', 'python3.12'].filter(Boolean)) {
    const r = spawnSync(py, ['-c', 'import numpy, PIL'], { encoding: 'utf8' });
    if (r.status === 0) return py;
  }
  return null;
}

const ladder = (from, to) => { const out = []; for (let q = from; q >= to; q -= 4) out.push(q); return out; };

async function encodeTile(sharp, png, t, grey) {
  const src = () => (grey ? sharp(png).toColourspace('b-w') : sharp(png));
  let avif = null, webp = null;
  // the highest quality on the tile's ladder that fits its cap: a paper tile's texture is two or three grey levels
  // deep and quality 50 flattens it, so papers and brass start high; the others start at the plan's quality 50
  let qa = null, qw = null;
  for (const q of ladder(t.q || 50, 26)) { avif = await src().avif({ quality: q, effort: 9, chromaSubsampling: '4:4:4' }).toBuffer(); qa = q; if (avif.length <= t.cap) break; }
  // WebP rings a level or two past the darkest value, so a paper tile's fallback is drawn in a fifth towards white first
  const srcW = () => (t.paper ? src().linear(0.8, 51) : src());
  for (const q of ladder(t.qw || 82, 8)) { webp = await srcW().webp({ quality: q, effort: 6, smartSubsample: true }).toBuffer(); qw = q; if (webp.length <= t.cap) break; }
  return { avif, webp, qa, qw };
}

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const today = () => new Date().toISOString().slice(0, 10);

/** Write a record, keeping its "made" date when the files are the same bytes as before (so a second run changes nothing). */
function writeRecord(file, rec) {
  let made = today();
  if (existsSync(file)) { try { const old = JSON.parse(readFileSync(file, 'utf8')); if (JSON.stringify(old.files) === JSON.stringify(rec.files) && old.made) made = old.made; } catch { /* rewritten */ } }
  writeFileSync(file, pretty({ ...rec, made }));
}

export async function build({ masters = null, out = path.join(ALLPOL, 'assets', 'tex'), log = console.log, review = false } = {}) {
  const sharp = require('sharp');
  if (!masters) {
    const py = python();
    if (!py) throw new Error('python3 with numpy and Pillow is needed to make the tiles (see SETUP.md), or pass --masters DIR');
    masters = mkdtempSync(path.join(tmpdir(), 'tex-masters-'));
    const r = spawnSync(py, [path.join(HERE, 'textures.py'), masters], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error('textures.py failed: ' + (r.stderr || r.stdout));
  }
  const made = {}, bad = [];
  let total = 0;
  for (const [id, t] of Object.entries(TILES)) {
    const png = readFileSync(path.join(masters, `${id}.png`));
    const grey = !!t.paper || t.mean !== undefined;
    const { avif, webp, qa, qw } = await encodeTile(sharp, png, t, grey);
    const ma = await measure(sharp, avif), mw = await measure(sharp, webp);
    bad.push(...faults(`${id}.avif`, t, ma, avif.length), ...faults(`${id}.webp`, t, mw, webp.length));
    made[id] = { avif, webp, ma, mw, qa, qw };
    total += avif.length + webp.length;
    log(`${id}: avif q${qa} ${avif.length}, webp q${qw} ${webp.length} bytes; ${ma.avg}, darkest ${ma.min}, deviation ${ma.sd.toFixed(2)}, seam ${ma.seam.toFixed(2)}`);
  }
  if (total > TILES_MAX_TOTAL) bad.push(`the nine tiles are ${total} bytes together, over ${TILES_MAX_TOTAL}`);
  // --review writes the files anyway, for looking at what failed, but never into the repository
  if (bad.length && !(review && path.resolve(out) !== path.join(ALLPOL, 'assets', 'tex'))) throw new Error(bad.join('\n'));
  for (const b of bad) log('FAULT ' + b);
  mkdirSync(path.join(out, 'items'), { recursive: true });
  for (const [id, t] of Object.entries(TILES)) {
    const { avif, webp, ma, qa, qw } = made[id];
    writeFileSync(path.join(out, `${id}.avif`), avif);
    writeFileSync(path.join(out, `${id}.webp`), webp);
    writeRecord(path.join(out, 'items', `${id}.json`), {
      id, kind: 'texture', title: t.title,
      files: [
        { file: `${id}.avif`, type: 'avif', quality: qa, w: t.px, h: t.px, bytes: avif.length, cap: t.cap, sha256: sha(avif) },
        { file: `${id}.webp`, type: 'webp', quality: qw, w: t.px, h: t.px, bytes: webp.length, cap: t.cap, sha256: sha(webp) },
      ],
      w: t.px, h: t.px, avg: ma.avg, tileable: true,
      how: 'procedural', tool: 'tools/tex/textures.py, tools/tex/build.mjs',
      author: 'AllPol project', source: 'tools/tex/textures.py', licence: ORIGINAL, licence_name: ORIGINAL,
      changes: 'None: made from noise by the script; no outside image', reviewed: true,
    });
  }
  for (const [id, title] of Object.entries(OLD_TILES)) {
    const f = path.join(out, `${id}.webp`);
    if (!existsSync(f)) continue;
    const buf = readFileSync(f);
    writeRecord(path.join(out, 'items', `${id}.json`), {
      id, kind: 'texture', title: `${title} (the older 256 px tile, kept until its last use is removed)`,
      files: [{ file: `${id}.webp`, type: 'webp', w: 256, h: 256, bytes: buf.length, cap: 8192, sha256: sha(buf) }],
      w: 256, h: 256, tileable: true,
      how: 'procedural', tool: 'tools/art/grain.mjs',
      author: 'AllPol project', source: 'tools/art/grain.mjs', licence: ORIGINAL, licence_name: ORIGINAL,
      changes: 'None: made from noise by the script; no outside image', reviewed: true,
    });
  }
  log(`nine tiles, ${total} bytes together (cap ${TILES_MAX_TOTAL})`);
  return { total };
}

/** Measure the committed tiles against the rules. Returns { problems, total, measured }. */
export async function check(dir = path.join(ALLPOL, 'assets', 'tex')) {
  const sharp = require('sharp');
  const out = [], measured = {};
  let total = 0;
  for (const [id, t] of Object.entries(TILES)) {
    for (const ext of ['avif', 'webp']) {
      const f = path.join(dir, `${id}.${ext}`);
      if (!existsSync(f)) { out.push(`${id}.${ext} is missing`); continue; }
      const buf = readFileSync(f);
      total += statSync(f).size;
      const m = await measure(sharp, buf);
      measured[`${id}.${ext}`] = { ...m, bytes: buf.length };
      out.push(...faults(`${id}.${ext}`, t, m, buf.length));
    }
  }
  if (total > TILES_MAX_TOTAL) out.push(`the nine tiles are ${total} bytes together, over ${TILES_MAX_TOTAL}`);
  return { problems: out, total, measured };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = process.argv.slice(2);
  const opt = (k) => (a.includes(k) ? a[a.indexOf(k) + 1] : null);
  try {
    if (a.includes('--check')) {
      const r = await check(opt('--out') ? path.resolve(opt('--out')) : undefined);
      for (const p of r.problems) console.log(p);
      console.log(r.problems.length ? `${r.problems.length} problem(s)` : `the nine tiles are in order (${r.total} bytes)`);
      process.exit(r.problems.length ? 1 : 0);
    }
    await build({ masters: opt('--masters') ? path.resolve(opt('--masters')) : null, out: opt('--out') ? path.resolve(opt('--out')) : undefined, review: a.includes('--review') });
  } catch (e) { console.error(e.message); process.exit(1); }
}
