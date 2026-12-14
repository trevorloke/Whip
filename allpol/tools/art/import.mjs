// Import reviewed pictures into the picture slots (style bible 10), and check the library.
//
//   node tools/art/import.mjs <folder> [--focal x,y] [--ids a,b] [--tool name]   import <id>.<png|jpg|jpeg|webp> files
//   node tools/art/import.mjs check                                              check the manifest and assets/gen/
//
// Import: each file named after a slot id (Canva exports or generate.mjs output) is cropped to the slot's aspect
// around --focal or the manifest's focal point, never upscaled, and written as WebP at the slot's two widths under
// the byte budget (greyscale and levels for WIRE, a hard threshold for INK). The manifest entry gets the files, the
// size, the average colour, the tool, the date and the SHA-256 of the slot's prompt, and stays reviewed:false: a
// person flips it to true after looking at the picture at full size (no letter-like mark, numeral, logo, readable
// face or likeness of a known person).
//
// Check fails on: a listed file that is missing, the wrong size or over budget; missing alt text; a file not yet
// reviewed; a library over 8 MB; an id used in code that is not in the manifest; a picture whose slot no code uses.
// Options for tests: --assets <dir> (default allpol/assets), --manifest <file> (default assets/plates/manifest.json),
// --code <dir> (default allpol/, scanned for plate ids).
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../../../package.json', import.meta.url));
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ALLPOL = path.resolve(HERE, '../..');
export const LIBRARY_MAX = 8 * 1024 * 1024;

/** Output widths and byte budgets per family and aspect: [[large, bytes], [small, bytes]]. */
export function targets(family, aspect) {
  if (family === 'wire') return [[1200, 70 * 1024], [600, 25 * 1024]];
  if (family === 'ink') return [[1200, 50 * 1024], [600, 20 * 1024]];
  if (aspect === '3:2') return [[1500, 150 * 1024], [750, 50 * 1024]];
  if (aspect === '4:5' || aspect === '3:4') return [[1200, 150 * 1024], [640, 50 * 1024]];
  return [[1600, 150 * 1024], [800, 50 * 1024]];   // 2:1, 16:9 and the rest
}
export const ratioOf = (aspect) => { const [a, b] = String(aspect).split(':').map(Number); return a > 0 && b > 0 ? a / b : 1.5; };

/** The largest crop of `ratio` inside w×h, centred on the focal point as far as the edges allow. */
export function cropBox(w, h, ratio, focal = [0.5, 0.5]) {
  let cw = w, ch = Math.round(w / ratio);
  if (ch > h) { ch = h; cw = Math.round(h * ratio); }
  const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : 0.5);
  const fx = Math.min(1, Math.max(0, num(focal[0]))), fy = Math.min(1, Math.max(0, num(focal[1])));
  const left = Math.min(w - cw, Math.max(0, Math.round(fx * w - cw / 2)));
  const top = Math.min(h - ch, Math.max(0, Math.round(fy * h - ch / 2)));
  return { left, top, width: cw, height: ch };
}

function parseArgs(argv) {
  const o = { mode: 'import', dir: null, focal: null, ids: null, tool: 'import', assets: path.join(ALLPOL, 'assets'), manifest: null, code: ALLPOL };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--focal') o.focal = String(argv[++i]).split(',').map(Number);
    else if (a === '--ids') o.ids = String(argv[++i]).split(',').filter(Boolean);
    else if (a === '--tool') o.tool = argv[++i];
    else if (a === '--assets') o.assets = path.resolve(argv[++i]);
    else if (a === '--manifest') o.manifest = path.resolve(argv[++i]);
    else if (a === '--code') o.code = path.resolve(argv[++i]);
    else rest.push(a);
  }
  if (rest[0] === 'check') o.mode = 'check'; else o.dir = rest[0] || null;
  if (!o.manifest) o.manifest = path.join(o.assets, 'plates', 'manifest.json');
  return o;
}
const readManifest = (f) => JSON.parse(readFileSync(f, 'utf8'));
const writeManifest = (f, list) => writeFileSync(f, '[\n' + list.map((m) => JSON.stringify(m)).join(',\n') + '\n]\n');
const prompts = () => { try { return JSON.parse(readFileSync(path.join(HERE, 'prompts.json'), 'utf8')); } catch { return []; } };
const hex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

/** Encode one size under its byte budget (lowering the quality as needed). */
async function encode(sharp, input, box, width, family, budget) {
  for (const q of [82, 74, 66, 58, 50, 42, 34]) {
    let img = sharp(input).extract(box).resize({ width, withoutEnlargement: true });
    if (family === 'wire') img = img.grayscale().normalise();
    if (family === 'ink') img = img.grayscale().threshold(150);
    const buf = await img.webp({ quality: q, effort: 5 }).toBuffer();
    if (buf.length <= budget) return buf;
  }
  return null;
}

export async function importFolder(o, log = console.log) {
  const sharp = require('sharp');
  const list = readManifest(o.manifest);
  const by = new Map(list.map((e) => [e.id, e]));
  const P = new Map(prompts().map((p) => [p.id, p]));
  const outDir = path.join(o.assets, 'gen');
  mkdirSync(outDir, { recursive: true });
  const files = readdirSync(o.dir).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
  const done = [];
  for (const f of files) {
    const id = f.replace(/\.(png|jpe?g|webp)$/i, '');
    if (o.ids && !o.ids.includes(id)) continue;
    const e = by.get(id);
    if (!e) { log(`${f}: no slot called ${id}, skipped`); continue; }
    const input = readFileSync(path.join(o.dir, f));
    const meta = await sharp(input).metadata();
    const focal = o.focal || e.focal || [0.5, 0.5];
    const box = cropBox(meta.width, meta.height, ratioOf(e.aspect), focal);
    const [[W, b1], [w2, b2]] = targets(e.family, e.aspect);
    // never upscale: a smaller source gives smaller files
    const big = Math.min(W, box.width), small = Math.min(w2, Math.round(big / 2));
    const a = await encode(sharp, input, box, big, e.family, b1);
    const b = await encode(sharp, input, box, small, e.family, b2);
    if (!a || !b) { log(`${f}: cannot meet the byte budget, skipped`); continue; }
    const h = Math.round(big / ratioOf(e.aspect));
    writeFileSync(path.join(outDir, `${id}-${big}.webp`), a);
    writeFileSync(path.join(outDir, `${id}-${small}.webp`), b);
    const st = await sharp(a).stats();
    const avg = `#${hex(st.channels[0].mean)}${hex((st.channels[1] || st.channels[0]).mean)}${hex((st.channels[2] || st.channels[0]).mean)}`;
    const p = P.get(id);
    Object.assign(e, { file: `gen/${id}-${big}.webp`, file2: `gen/${id}-${small}.webp`, w: big, h: (await sharp(a).metadata()).height || h, focal, avg, tool: o.tool, made: new Date().toISOString().slice(0, 10), promptHash: p ? createHash('sha256').update(p.prompt).digest('hex') : null, reviewed: false });
    done.push(id);
    log(`${id}: ${big} and ${small} px (${a.length} and ${b.length} bytes), waiting for review`);
  }
  writeManifest(o.manifest, list);
  return done;
}

/** Ids the code asks for: literal plate('id') calls, and the quoted ids in any constant whose name ends in PLATES. */
export function idsInCode(dir) {
  const out = new Set();
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) { if (!['node_modules', 'tests', 'tools', 'assets', 'data', 'map', 'sim', 'evals', 'smoke', 'design', 'build'].includes(e.name)) walk(path.join(d, e.name)); continue; }
      if (!/\.(js|mjs|html)$/.test(e.name) || e.name === 'gallery.html') continue;
      const src = readFileSync(path.join(d, e.name), 'utf8');
      for (const m of src.matchAll(/\bplate\(\s*'([a-z0-9-]+)'/g)) out.add(m[1]);
      for (const m of src.matchAll(/PLATES\s*=\s*[[{]([^\]}]*)[\]}]/g)) for (const q of m[1].matchAll(/'([a-z0-9]+(?:-[a-z0-9]+)+)'/g)) out.add(q[1]);
    }
  };
  walk(dir);
  return out;
}

export function check(o) {
  const problems = [];
  const list = readManifest(o.manifest);
  const ids = new Set(list.map((e) => e.id));
  let total = 0;
  for (const e of list) {
    if (!e.alt || String(e.alt).trim().length < 6) problems.push(`${e.id}: no alt text`);
    if (!e.file) continue;
    if (!e.reviewed) problems.push(`${e.id}: has a file but is not reviewed`);
    const [[W, b1], [w2, b2]] = targets(e.family, e.aspect);
    for (const [k, max, budget] of [['file', W, b1], ['file2', w2, b2]]) {
      const f = e[k] && path.join(o.assets, e[k]);
      if (!f || !existsSync(f)) { problems.push(`${e.id}: ${k} ${e[k] || '(none)'} is missing`); continue; }
      const size = statSync(f).size;
      if (size > budget) problems.push(`${e.id}: ${e[k]} is ${size} bytes, over ${budget}`);
      const m = /-(\d+)\.webp$/.exec(e[k]);
      if (!m || Number(m[1]) > max) problems.push(`${e.id}: ${e[k]} is not a width of at most ${max}`);
    }
    if (e.w && e.h && Math.abs(e.w / e.h - ratioOf(e.aspect)) > 0.02) problems.push(`${e.id}: ${e.w}×${e.h} is not ${e.aspect}`);
  }
  const gen = path.join(o.assets, 'gen');
  if (existsSync(gen)) for (const f of readdirSync(gen)) total += statSync(path.join(gen, f)).size;
  if (total > LIBRARY_MAX) problems.push(`the library is ${total} bytes, over ${LIBRARY_MAX}`);
  const used = idsInCode(o.code);
  for (const id of used) if (!ids.has(id)) problems.push(`code asks for a slot that is not in the manifest: ${id}`);
  for (const e of list) if (e.file && !used.has(e.id)) problems.push(`${e.id}: has a picture but no code shows it`);
  return { problems, total, used: [...used] };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const o = parseArgs(process.argv.slice(2));
  if (o.mode === 'check') {
    const r = check(o);
    for (const p of r.problems) console.log(p);
    console.log(r.problems.length ? `${r.problems.length} problem(s)` : `the picture library is in order (${r.total} bytes, ${r.used.length} slot ids in code)`);
    process.exit(r.problems.length ? 1 : 0);
  } else if (!o.dir) {
    console.error('usage: node tools/art/import.mjs <folder> | check');
    process.exit(2);
  } else importFolder(o).catch((e) => { console.error(e.message); process.exit(1); });
}
