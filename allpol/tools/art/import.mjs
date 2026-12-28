// Put a reviewed picture into a picture slot, with its credit, and check the library (style bible 2, section 6).
//
//   node tools/art/import.mjs <source> --id <slot id> [--crop x,y,w,h] [--focal fx,fy] [options]
//   node tools/art/import.mjs check
//
// Import: the source (a graded photograph, a render, a treated print: anything sharp reads) is cropped to the slot's
// shape, resized to each width the slot needs, and written as
//     assets/gen/<id>-<width>.<hash8>.avif            (one per width)
//     assets/gen/<id>-<width>.<hash8>.webp            (one fallback)
//     assets/gen/<id>-<width>x<height>.<hash8>.avif   (the 4:5 phone crop, with --tall-crop or --tall-focal)
// where <hash8> is the first eight hex digits of the SHA-256 of the file's own bytes, so a replaced picture gets a
// new name. Each file is brought under its byte cap by lowering the quality; if it cannot be, nothing is written.
// The record assets/gen/items/<id>.json is written beside them and assets/gen/index.json is rebuilt.
// Nothing is upscaled: a width the crop cannot fill is left out and said so.
//
//   --crop x,y,w,h       the part of the source to use, in pixels (or fractions when every number is at most 1)
//   --focal fx,fy        where the subject is, as fractions of the source (default the centre of the crop). The crop
//                        is trimmed to the slot's shape around it, and its place in the finished picture is recorded
//                        for object-position.
//   --tall-crop, --tall-focal   the same for the 4:5 phone crop of slots that have one (--tall-size 780x975 and
//                        --tall-cap for a slot the plan does not list)
//   --tall-source file   the phone's picture is a picture of its own (another camera on the same scene), whole, at --tall-size
//   --aspect a:b  --widths 1920,1280,640  --caps 140000,70000,24000  --quality 42  --webp 1280|none
//                        default: what design/realism/assets.json lists for the id
//   --grey               one channel (file prints, halftones)
//   --exact              no resize: each source is already baked at its final size (halftones are never rescaled);
//                        several sources may be given, one per width
//   --format png         a PNG instead of AVIF (the favicon)
//   --screen x,y,w,h     fractions: the television's screen in the plate, for the pull-back
//   --back file --front file   the same picture in two layers (a render): what is behind, and what stands before it with an
//                        alpha channel. Cut and sized as the picture is, at 1280 px (--layer-cap bytes each), so the
//                        stage can move them a few pixels apart; laid together they are the picture.
//   --frame-of <slot> --frame <name>   another frame of a slot that has a picture (the same desk by lamplight). It has
//                        a record and a credit of its own; the index lists it under the slot, in "frames".
//   --season, --hour     tags the director chooses a plate by
//   --subjects a,b       the story subjects a newspaper picture can illustrate (issue ids and topics, lower case)
//   --credit file.json   the credit fields as tools/art/commons_import.py writes them; or give them one by one:
//   --title --author --source --licence --licence-name --licence-url --licence-of-our-file --date --changes
//   --how archival|rendered|generated|procedural   --tool name   --reviewed-by "A. Name" (twice for a generated picture)
//   --model --model-licence --checkpoint-sha256 --prompt-hash --seed    (a generated picture)
//   --includes file.json                     outside work inside ours (the photograph behind a rendered window)
//   --set gen|portraits  --assets <dir>      where it goes (default assets/gen)
//
// The licence must be one of the six values (tools/credits/lib.mjs). An outside work states the licence of our
// adapted file; for a share-alike source that is the same licence, and the importer fills it in.
// A record is "reviewed" only when --reviewed-by names who looked at it; the index lists reviewed pictures only.
//
// Check fails on: a record the credits would refuse; a listed file that is missing, will not decode, is the wrong
// size, over its cap or whose name does not carry the hash of its bytes; a file in the directory that no record
// lists; an index that is not what build-index.mjs writes; an id in the index that is in neither the slot list nor
// the plan; missing alt text; a library over its cap; an id used in code that is not in the slot list.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALLPOL, LICENCES, OUTSIDE, SHARE_ALIKE, GENERATED, ORIGINAL, licenceClass, problems as recordProblems, fileNames, pretty } from '../credits/lib.mjs';
import { ASKED_LATER, HELD, buildIndex, indexOf, indexText } from './build-index.mjs';

const require = createRequire(new URL('../../../package.json', import.meta.url));
// Pictures (gen and portraits). This guards the size of the repository and of a deploy, and nothing a player waits for:
// what a screen may fetch has limits of its own (the caps of each slot, and "later" in design/realism/batches.json).
export const PICTURES_MAX = 30 * 1000 * 1000;
export const LIBRARY_MAX = PICTURES_MAX;
const LAYER_WIDTH = 1280;                          // the one width a picture's two layers are delivered at
// a portrait's id is a person's id or a library id, so it may carry underscores (fic_murray_fennimore-512.<hash8>.avif)
const HASHED = /^([a-z0-9]+(?:[-_][a-z0-9]+)*)-(\d+)(?:x(\d+))?\.([0-9a-f]{8})\.(avif|webp|png)$/;

export const ratioOf = (aspect) => { const [a, b] = String(aspect).split(':').map(Number); return a > 0 && b > 0 ? a / b : 1.5; };
export const hash8 = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 8);
const hex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
const nums = (s) => String(s).split(',').map(Number);
const NAMES = { avif: 'AVIF', webp: 'WebP', png: 'PNG' };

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

/**
 * The box to cut from a W×H source: inside `crop` (pixels, or fractions when all four are at most 1; default the whole
 * source), trimmed to `ratio` around the focal point (fractions of the source; default the centre of the crop).
 * Returns the box and where the focal point falls inside it (fractions), for object-position.
 */
export function cutBox(W, H, ratio, crop = null, focal = null) {
  let c = { left: 0, top: 0, width: W, height: H };
  if (crop) {
    const frac = crop.every((v) => v >= 0 && v <= 1);
    const [x, y, w, h] = frac ? [crop[0] * W, crop[1] * H, crop[2] * W, crop[3] * H] : crop;
    c = { left: Math.max(0, Math.round(x)), top: Math.max(0, Math.round(y)), width: Math.round(w), height: Math.round(h) };
    c.width = Math.min(c.width, W - c.left); c.height = Math.min(c.height, H - c.top);
    if (!(c.width > 0 && c.height > 0)) throw new Error('the crop lies outside the picture');
  }
  const f = focal ? [focal[0] * W, focal[1] * H] : [c.left + c.width / 2, c.top + c.height / 2];
  const inner = cropBox(c.width, c.height, ratio, [(f[0] - c.left) / c.width, (f[1] - c.top) / c.height]);
  const box = { left: c.left + inner.left, top: c.top + inner.top, width: inner.width, height: inner.height };
  const r3 = (v) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
  return { box, focal: [r3((f[0] - box.left) / box.width), r3((f[1] - box.top) / box.height)] };
}

/** What the plan (design/realism/assets.json) says a slot needs: shape, widths, caps, quality, the WebP width, the phone crop. */
export function planFor(id, planFile = path.join(ALLPOL, 'design', 'realism', 'assets.json')) {
  let plan;
  try { plan = JSON.parse(readFileSync(planFile, 'utf8')); } catch { return null; }
  // a pool (wire-pool, tube-stills) lists its members by id: each takes the pool's shape, sizes and caps
  const p = (plan.pictures || []).find((x) => x.id === id) || (plan.pictures || []).find((x) => (x.pictures || []).some((m) => m.id === id));
  if (!p) return null;
  const out = { aspect: (String(p.ratio).match(/\d+:\d+/) || [null])[0], widths: [], caps: {}, tall: null, quality: 42, webp: null, grey: false, exact: false, format: 'avif' };
  const cap = (k) => (typeof p.max_bytes === 'number' ? p.max_bytes : p.max_bytes && p.max_bytes[k]);
  for (const s of p.pixel_sizes || []) {
    const m = /^(\d+)x(\d+)/.exec(s);
    if (!m) continue;
    const [w, h] = [Number(m[1]), Number(m[2])];
    if (/phone crop/.test(s)) out.tall = { w, h, cap: cap(`${w}x${h}`) || cap(String(w)) || null };
    else { out.widths.push(w); out.caps[w] = cap(String(w)) || null; }
  }
  const f = String(p.format || '');
  const q = /q(\d+)/.exec(f); if (q) out.quality = Number(q[1]);
  const wp = /WebP (\d+)/.exec(f); if (wp) out.webp = Number(wp[1]);
  if (/1-channel/.test(f)) out.grey = true;
  if (/baked/.test(f)) out.exact = true;
  if (/^PNG/.test(f)) out.format = 'png';
  return out;
}

function parseArgs(argv) {
  const o = { mode: 'import', sources: [], assets: path.join(ALLPOL, 'assets'), set: 'gen', manifest: null, code: ALLPOL, plan: undefined, reviewedBy: [], credit: {} };
  const flag = { '--grey': 'grey', '--exact': 'exact', '--no-index': 'noIndex' };
  const credit = { '--title': 'title', '--author': 'author', '--source': 'source', '--licence': 'licence', '--licence-name': 'licence_name', '--licence-url': 'licence_url', '--licence-of-our-file': 'licence_of_our_file', '--date': 'date', '--changes': 'changes', '--how': 'how', '--tool': 'tool', '--model': 'model', '--model-licence': 'model_licence', '--checkpoint-sha256': 'checkpoint_sha256', '--prompt-hash': 'prompt_hash' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (flag[a]) o[flag[a]] = true;
    else if (credit[a]) o.credit[credit[a]] = argv[++i];
    else if (a === '--id') o.id = argv[++i];
    else if (a === '--crop') o.crop = nums(argv[++i]);
    else if (a === '--focal') o.focal = nums(argv[++i]);
    else if (a === '--tall-crop') o.tallCrop = nums(argv[++i]);
    else if (a === '--tall-focal') o.tallFocal = nums(argv[++i]);
    else if (a === '--tall-source') o.tallSource = argv[++i];
    else if (a === '--tall-size') o.tallSize = String(argv[++i]).split('x').map(Number);
    else if (a === '--tall-cap') o.tallCap = Number(argv[++i]);
    else if (a === '--aspect') o.aspect = argv[++i];
    else if (a === '--widths') o.widths = nums(argv[++i]);
    else if (a === '--caps') o.caps = nums(argv[++i]);
    else if (a === '--quality') o.quality = Number(argv[++i]);
    else if (a === '--webp') { const v = argv[++i]; o.webp = v === 'none' ? 0 : Number(v); }
    else if (a === '--format') o.format = argv[++i];
    else if (a === '--screen') o.screen = nums(argv[++i]);
    else if (a === '--back') o.back = argv[++i];
    else if (a === '--front') o.front = argv[++i];
    else if (a === '--layer-cap') o.layerCap = Number(argv[++i]);
    else if (a === '--frame-of') o.frameOf = argv[++i];
    else if (a === '--frame') o.frame = argv[++i];
    else if (a === '--season') o.season = argv[++i];
    else if (a === '--hour') o.hour = argv[++i];
    else if (a === '--subjects') o.subjects = String(argv[++i]).split(',').map((v) => v.trim()).filter(Boolean);
    else if (a === '--seed') o.credit.seed = Number(argv[++i]);
    else if (a === '--reviewed-by') o.reviewedBy.push(...String(argv[++i]).split(';').map((s) => s.trim()).filter(Boolean));
    else if (a === '--credit') o.creditFile = path.resolve(argv[++i]);
    else if (a === '--includes') o.includesFile = path.resolve(argv[++i]);
    else if (a === '--set') o.set = argv[++i];
    else if (a === '--assets') o.assets = path.resolve(argv[++i]);
    else if (a === '--manifest') o.manifest = path.resolve(argv[++i]);
    else if (a === '--code') o.code = path.resolve(argv[++i]);
    else if (a === '--plan') o.plan = path.resolve(argv[++i]);
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else o.sources.push(a);
  }
  if (o.sources[0] === 'check') { o.mode = 'check'; o.sources.shift(); }
  if (!o.manifest) o.manifest = path.join(o.assets, 'plates', 'manifest.json');
  return o;
}

export function readManifest(f) {
  try { const m = JSON.parse(readFileSync(f, 'utf8')); return Array.isArray(m) ? m : Array.isArray(m.slots) ? m.slots : []; } catch { return []; }
}

// How hard the encoder works, 0 to 9. Every delivered picture is made at 6. The tests of this tool check its rules and
// not how its pictures look, so they ask for 0 (ART_EFFORT): a tenth of the time, for a larger or a coarser file.
const EFFORT = /^[0-9]$/.test(process.env.ART_EFFORT || '') ? Number(process.env.ART_EFFORT) : 6;

/** Encode one size under its byte cap (lowering the quality as needed). Returns { buf, quality } or null. */
async function encode(sharp, make, type, cap, quality) {
  if (type === 'png') { const buf = await make().png({ compressionLevel: 9, palette: true }).toBuffer(); return !cap || buf.length <= cap ? { buf, quality: null } : null; }
  const start = type === 'webp' ? Math.min(90, quality + 34) : quality;
  for (let q = start; q >= (type === 'webp' ? 30 : 20); q -= 4) {
    const buf = type === 'webp' ? await make().webp({ quality: q, effort: Math.min(6, EFFORT) }).toBuffer() : await make().avif({ quality: q, effort: EFFORT, chromaSubsampling: q >= 60 ? '4:4:4' : '4:2:0' }).toBuffer();
    if (!cap || buf.length <= cap) return { buf, quality: q };
  }
  return null;
}

/** The credit fields of a record, from --credit, --includes and the single options. Throws with every problem at once. */
function creditFor(o) {
  const c = {};
  if (o.creditFile) Object.assign(c, JSON.parse(readFileSync(o.creditFile, 'utf8')));
  Object.assign(c, o.credit);
  if (o.includesFile) { const inc = JSON.parse(readFileSync(o.includesFile, 'utf8')); c.includes = Array.isArray(inc) ? inc : [inc]; }
  // a source's own name for its licence ("CC BY-SA 3.0") may be given as --licence: the class is worked out from it
  if (c.licence && !LICENCES.includes(c.licence)) { const cls = licenceClass(c.licence); if (cls) { c.licence_name = c.licence_name || c.licence; c.licence = cls; } }
  if (!c.how) c.how = OUTSIDE.includes(c.licence) ? 'archival' : c.licence === GENERATED ? 'generated' : 'rendered';
  if (OUTSIDE.includes(c.licence)) {
    if (!c.licence_name) c.licence_name = c.licence === 'public domain' ? 'Public domain' : c.licence;
    // our adapted file is offered under the source's own terms: we add no restriction (share-alike requires exactly this)
    if (!c.licence_of_our_file || c.licence === SHARE_ALIKE) c.licence_of_our_file = c.licence_name;
  } else if (c.licence === ORIGINAL || c.licence === GENERATED) {
    c.licence_name = c.licence_name || c.licence;
    c.author = c.author || 'AllPol project';
  }
  return c;
}

/** Import one picture. Returns the record written. */
export async function importPicture(o, log = console.log) {
  const sharp = require('sharp');
  if (!o.id || !(o.set === 'portraits' ? /^[a-z0-9]+([-_][a-z0-9]+)*$/ : /^[a-z0-9]+(-[a-z0-9]+)*$/).test(o.id)) throw new Error('give the slot id with --id (lower-case letters, digits and hyphens; a portrait id may carry underscores)');
  if (!o.sources.length) throw new Error('give the source file');
  if (!o.frameOf !== !o.frame) throw new Error('--frame-of and --frame go together');
  if (o.frameOf && o.id !== `${o.frameOf}-${o.frame}`) throw new Error(`a frame's id is its slot's id and its own name: ${o.frameOf}-${o.frame}`);
  if (!o.back !== !o.front) throw new Error('--back and --front go together');
  const slotId = o.frameOf || o.id;
  const plan = (o.plan === null ? null : planFor(slotId, o.plan)) || {};
  const slot = readManifest(o.manifest).find((e) => e.id === slotId);
  const aspect = o.aspect || plan.aspect || (slot && slot.aspect);
  if (!aspect) throw new Error(`${o.id}: no shape known for this slot; give --aspect a:b`);
  const ratio = ratioOf(aspect);
  const format = o.format || plan.format || 'avif';
  const grey = o.grey || plan.grey || false;
  const exact = o.exact || plan.exact || false;
  const quality = o.quality || plan.quality || 42;
  let widths = (o.widths || plan.widths || []).slice().sort((a, b) => b - a);
  const capOf = (w) => (o.caps ? o.caps[(o.widths || plan.widths || []).indexOf(w)] : plan.caps && plan.caps[w]) || null;
  const webpW = o.webp !== undefined ? o.webp : plan.webp || 0;
  const credit = creditFor(o);
  const outDir = path.join(o.assets, o.set);
  const recFile = path.join(outDir, 'items', `${o.id}.json`);

  const made = [];   // { name-less: type, w, h, cap, buf, quality, crop }
  let main = null, tall = null, avgBuf = null;
  const prep = (input, box, width) => { let s = sharp(input); if (box) s = s.extract(box); if (width) s = s.resize({ width, withoutEnlargement: true }); return grey ? s.toColourspace('b-w') : s.toColourspace('srgb'); };

  if (exact) {
    // every source is a finished bake: its width must be one the slot lists, its shape the slot's; nothing is resized
    for (const src of o.sources) {
      const input = readFileSync(src);
      const m = await sharp(input).metadata();
      if (widths.length && !widths.includes(m.width)) throw new Error(`${path.basename(src)} is ${m.width} px wide; the slot takes ${widths.join(', ')} (a baked picture is never resized)`);
      if (Math.abs(m.width / m.height - ratio) > 0.02) throw new Error(`${path.basename(src)} is ${m.width}x${m.height}, not ${aspect}`);
      const e = await encode(sharp, () => prep(input, null, null), format, capOf(m.width), quality);
      if (!e) throw new Error(`${o.id}: ${m.width} px cannot be brought under ${capOf(m.width)} bytes`);
      made.push({ type: format, w: m.width, h: m.height, cap: capOf(m.width), ...e });
      if (!main || m.width > main.w) { main = { w: m.width, h: m.height, focal: o.focal || [0.5, 0.5] }; avgBuf = e.buf; }
    }
  } else {
    if (o.sources.length !== 1) throw new Error('one source at a time (several only with --exact)');
    const tallPlan = o.tallSize ? { w: o.tallSize[0], h: o.tallSize[1], cap: o.tallCap || null } : plan.tall;
    if ((o.tallCrop || o.tallFocal || o.tallSource) && !tallPlan) throw new Error(`${o.id}: this slot has no phone crop in the plan; give --tall-size 780x975`);
    if (!widths.length) throw new Error(`${o.id}: no widths known for this slot; give --widths`);
    let input = readFileSync(o.sources[0]);
    let m = await sharp(input).metadata();
    // a camera's sideways frame is turned upright once, losslessly, before anything is measured
    if (m.orientation && m.orientation !== 1) { input = await sharp(input).rotate().png({ compressionLevel: 1 }).toBuffer(); m = await sharp(input).metadata(); }
    const { box, focal } = cutBox(m.width, m.height, ratio, o.crop, o.focal);
    const fits = widths.filter((w) => w <= box.width);
    for (const w of widths) if (!fits.includes(w)) log(`${o.id}: the crop is ${box.width} px wide, so no ${w} px file is made (nothing is upscaled)`);
    if (!fits.length) throw new Error(`${o.id}: the crop is ${box.width} px wide, narrower than every width the slot takes (${widths.join(', ')})`);
    for (const w of fits) {
      const e = await encode(sharp, () => prep(input, box, w), format, capOf(w), quality);
      if (!e) throw new Error(`${o.id}: ${w} px cannot be brought under ${capOf(w)} bytes`);
      const h = (await sharp(e.buf).metadata()).height;
      made.push({ type: format, w, h, cap: capOf(w), ...e });
      if (w === fits[0]) { main = { w, h, focal, box }; avgBuf = e.buf; }
    }
    if (webpW && format === 'avif') {
      const asked = o.webp > 0 && o.webp < Math.max(...fits);                // a fallback asked for by name may have a width of its own
      const w = fits.includes(webpW) || asked ? webpW : fits.filter((x) => x <= webpW)[0] || fits[fits.length - 1];
      const wCap = capOf(w) || (asked ? capOf(Math.max(...fits)) : null);
      const e = await encode(sharp, () => prep(input, box, w), 'webp', wCap ? Math.round(wCap * 1.6) : null, quality);
      if (!e) throw new Error(`${o.id}: the WebP fallback at ${w} px cannot be brought under its cap`);
      made.push({ type: 'webp', w, h: (await sharp(e.buf).metadata()).height, cap: wCap ? Math.round(wCap * 1.6) : null, ...e });
    }
    if (tallPlan && (o.tallCrop || o.tallFocal || o.tallSource)) {
      const from = o.tallSource ? readFileSync(o.tallSource) : input, fm = o.tallSource ? await sharp(from).metadata() : m;
      const t = cutBox(fm.width, fm.height, tallPlan.w / tallPlan.h, o.tallCrop, o.tallFocal || (o.tallSource ? null : o.focal));
      if (t.box.width < tallPlan.w) log(`${o.id}: the phone crop is ${t.box.width} px wide, under ${tallPlan.w}: made at its own size (nothing is upscaled)`);
      const w = Math.min(tallPlan.w, t.box.width);
      const e = await encode(sharp, () => prep(from, t.box, w), format, tallPlan.cap, quality);
      if (!e) throw new Error(`${o.id}: the phone crop cannot be brought under ${tallPlan.cap} bytes`);
      const h = (await sharp(e.buf).metadata()).height;
      made.push({ type: format, w, h, cap: tallPlan.cap, crop: 'tall', ...e });
      tall = { w, h, focal: t.focal, box: t.box };
    }
    if (o.back) {
      const w = fits.includes(LAYER_WIDTH) ? LAYER_WIDTH : fits[0];
      const cap = o.layerCap || capOf(w);
      for (const layer of ['back', 'front']) {
        const src = readFileSync(o[layer]);
        const lm = await sharp(src).metadata();
        if (lm.width !== m.width || lm.height !== m.height) throw new Error(`${o.id}: the ${layer} layer is ${lm.width}x${lm.height}, the picture ${m.width}x${m.height}`);
        if ((layer === 'front') !== !!lm.hasAlpha) throw new Error(`${o.id}: the front layer has an alpha channel and the back layer has none`);
        const e = await encode(sharp, () => prep(src, box, w), format, cap, quality);
        if (!e) throw new Error(`${o.id}: the ${layer} layer cannot be brought under ${cap} bytes`);
        made.push({ type: format, layer, w, h: (await sharp(e.buf).metadata()).height, cap, ...e });
      }
    }
  }

  const st = await sharp(avgBuf).toColourspace('srgb').stats();
  const avg = `#${hex(st.channels[0].mean)}${hex((st.channels[1] || st.channels[0]).mean)}${hex((st.channels[2] || st.channels[0]).mean)}`;
  const files = made.map((f) => ({
    file: `${o.id}-${f.layer ? `${f.layer}-` : ''}${f.crop === 'tall' ? `${f.w}x${f.h}` : f.w}.${hash8(f.buf)}.${f.type}`,
    type: f.type, ...(f.crop ? { crop: f.crop } : {}), ...(f.layer ? { layer: f.layer } : {}), w: f.w, h: f.h, bytes: f.buf.length, cap: f.cap, quality: f.quality,
  }));
  const did = [];
  if (main && main.box) did.push(`cropped to ${aspect} (${main.box.width}x${main.box.height} at ${main.box.left},${main.box.top})`);
  if (tall) did.push(o.tallSource ? `a second picture for phones, ${tall.w}x${tall.h}, by its own camera` : `a second ${tall.w}x${tall.h} crop for phones`);
  if (made.some((f) => f.layer)) did.push('the same picture in two layers, back and front');
  if (grey) did.push('converted to one channel');
  did.push(exact ? `encoded as ${NAMES[format]} at its baked size` : `resized to ${[...new Set(made.filter((f) => !f.crop && !f.layer).map((f) => f.w))].join(' and ')} px wide and encoded as ${[...new Set(made.map((f) => NAMES[f.type]))].join(' and ')}`);
  const ours = did.join('; ');
  const changes = [credit.changes, ours.charAt(0).toUpperCase() + ours.slice(1) + '.'].filter(Boolean).join(' ');
  const reviewedBy = [...new Set([...(Array.isArray(credit.reviewed_by) ? credit.reviewed_by : []), ...o.reviewedBy])];
  const rec = {
    id: o.id, ...(o.frameOf ? { frame_of: o.frameOf, frame: o.frame } : {}), kind: o.set === 'portraits' ? 'portrait' : 'picture', title: credit.title || (slot && slot.alt) || o.id,
    ...(o.subjects?.length ? { subjects: o.subjects } : {}),      // the stories a newspaper picture can illustrate
    ...(o.extra && typeof o.extra === 'object' ? o.extra : {}),   // a portrait's attributes (tools/art/portraits.mjs)
    files, w: main.w, h: main.h, focal: main.focal, avg,
    ...(tall ? { tall: { w: tall.w, h: tall.h, focal: tall.focal } } : {}),
    ...(o.screen ? { screen: o.screen } : {}),
    season: o.season || credit.season || null, hour: o.hour || credit.hour || null,
    how: credit.how, tool: [...new Set([credit.tool, 'tools/art/import.mjs'].filter(Boolean))].join(', '), made: new Date().toISOString().slice(0, 10),
    author: credit.author, source: credit.source, date: credit.date || null,
    licence: credit.licence, licence_name: credit.licence_name, licence_url: credit.licence_url || null,
    ...(credit.licence_of_our_file ? { licence_of_our_file: credit.licence_of_our_file } : {}),
    changes,
    ...(credit.includes ? { includes: credit.includes } : {}),
    ...(credit.made_with ? { made_with: credit.made_with } : {}),
    ...(credit.how === 'generated' || credit.licence === GENERATED ? { model: credit.model, model_licence: credit.model_licence, checkpoint_sha256: credit.checkpoint_sha256, prompt_hash: credit.prompt_hash, seed: credit.seed } : {}),
    reviewed: reviewedBy.length > 0, reviewed_by: reviewedBy,
  };
  const bad = recordProblems(rec);
  if (bad.length) throw new Error(bad.join('\n'));

  mkdirSync(path.join(outDir, 'items'), { recursive: true });
  // a replaced picture: the files of the earlier record go, unless the new one has the same bytes under the same name
  if (existsSync(recFile)) {
    try { for (const f of fileNames(JSON.parse(readFileSync(recFile, 'utf8')))) if (!files.some((n) => n.file === f) && existsSync(path.join(outDir, f))) unlinkSync(path.join(outDir, f)); } catch { /* an unreadable old record is replaced */ }
  }
  made.forEach((f, i) => writeFileSync(path.join(outDir, files[i].file), f.buf));
  writeFileSync(recFile, pretty(rec));
  for (const f of files) log(`${f.file}  ${f.w}x${f.h}  ${f.bytes} bytes${f.cap ? ` (cap ${f.cap})` : ''}`);
  if (!rec.reviewed) log(`${o.id}: not reviewed yet (no --reviewed-by): it stays out of the index until someone has looked at it`);
  if (o.set === 'gen' && !o.noIndex) buildIndex({ assets: o.assets });
  log('now run: node tools/credits/build.mjs');
  return rec;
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

const whole = new Map();
/** A picture's metadata, once its bytes have been decoded to the last row. The same bytes are decoded once in a run. */
export async function decoded(buf) {
  const key = createHash('sha256').update(buf).digest('hex');
  if (!whole.has(key)) {
    const sharp = require('sharp'), meta = await sharp(buf).metadata();
    await sharp(buf).raw().toBuffer();
    whole.set(key, meta);
  }
  return whole.get(key);
}

/**
 * Every delivered file of one asset directory against its records: exists, decodes, right size, under cap, hashed name.
 * hashed: true (every name must carry the hash of its bytes: pictures and portraits), false (fixed names, as the tiles
 * have), or 'loose' (a name that carries a hash must carry the right one).
 */
export async function checkFiles(assets, set, { hashed = true } = {}) {
  const problems = [];
  const dir = path.join(assets, set), items = path.join(dir, 'items');
  const listed = new Set();
  let total = 0, count = 0;
  for (const f of existsSync(items) ? readdirSync(items).filter((n) => n.endsWith('.json')).sort() : []) {
    const rec = JSON.parse(readFileSync(path.join(items, f), 'utf8'));
    if (rec.id !== f.replace(/\.json$/, '')) problems.push(`${set}/items/${f}: the id inside is ${JSON.stringify(rec.id)}`);
    for (const e of Array.isArray(rec.files) ? rec.files : []) {
      const name = typeof e === 'string' ? e : e.file;
      listed.add(name);
      const file = path.join(dir, name);
      if (!existsSync(file)) { problems.push(`${rec.id}: ${name} is missing`); continue; }
      const buf = readFileSync(file);
      total += buf.length; count++;
      let meta = null;
      try { meta = await decoded(buf); } catch (err) { problems.push(`${rec.id}: ${name} does not decode (${err.message})`); continue; }
      if (typeof e === 'object') {
        if (e.w && e.h && (meta.width !== e.w || meta.height !== e.h)) problems.push(`${rec.id}: ${name} is ${meta.width}x${meta.height}, the record says ${e.w}x${e.h}`);
        if (e.bytes && e.bytes !== buf.length) problems.push(`${rec.id}: ${name} is ${buf.length} bytes, the record says ${e.bytes}`);
        if (e.cap && buf.length > e.cap) problems.push(`${rec.id}: ${name} is ${buf.length} bytes, over its cap of ${e.cap}`);
      }
      if (hashed) {
        const m = HASHED.exec(name);
        if (!m) { if (hashed === true) problems.push(`${rec.id}: ${name} does not carry a content hash (<id>-<width>.<hash8>.<type>)`); }
        else {
          if (m[1] !== (typeof e === 'object' && e.layer ? `${rec.id}-${e.layer}` : rec.id)) problems.push(`${rec.id}: ${name} is named for another id`);
          if (m[4] !== hash8(buf)) problems.push(`${rec.id}: ${name} does not carry the hash of its own bytes (${hash8(buf)})`);
          if (Number(m[2]) !== meta.width) problems.push(`${rec.id}: ${name} is ${meta.width} px wide, not the ${m[2]} in its name`);
        }
      }
    }
  }
  for (const f of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []) {
    if (f.isFile() && f.name !== 'index.json' && !listed.has(f.name)) problems.push(`${set}/${f.name}: no record lists this file`);
  }
  return { problems, total, count };
}

export async function check(o) {
  const problems = [];
  const assets = o.assets || path.join(ALLPOL, 'assets');
  const manifestFile = o.manifest || path.join(assets, 'plates', 'manifest.json');
  const list = readManifest(manifestFile);
  const ids = new Set(list.map((e) => e.id));
  for (const e of list) if (!e.alt || String(e.alt).trim().length < 6) problems.push(`${e.id}: no alt text`);
  // records
  const items = path.join(assets, 'gen', 'items');
  const recs = existsSync(items) ? readdirSync(items).filter((n) => n.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(path.join(items, f), 'utf8'))) : [];
  for (const r of recs) problems.push(...recordProblems(r));
  for (const r of recs) if (!r.reviewed) problems.push(`${r.id}: has files but is not reviewed`);
  for (const r of recs) if (r.frame_of && !recs.some((x) => x.id === r.frame_of && !x.frame_of)) problems.push(`${r.id}: is a frame of ${r.frame_of}, which has no picture of its own`);
  // files
  const gen = await checkFiles(assets, 'gen');
  problems.push(...gen.problems);
  const por = existsSync(path.join(assets, 'portraits', 'items')) ? await checkFiles(assets, 'portraits') : { problems: [], total: 0, count: 0 };
  problems.push(...por.problems);
  const total = gen.total + por.total;
  if (total > PICTURES_MAX) problems.push(`the picture library is ${total} bytes, over ${PICTURES_MAX}`);
  // the index is the generator's output, and names only slots that exist
  const indexFile = path.join(assets, 'gen', 'index.json');
  const want = indexText(indexOf(assets));
  if (!existsSync(indexFile)) problems.push('assets/gen/index.json is missing: run node tools/art/build-index.mjs');
  else if (readFileSync(indexFile, 'utf8') !== want) problems.push('assets/gen/index.json is not what tools/art/build-index.mjs writes: run it');
  const planIds = new Set(ASKED_LATER);
  try { for (const p of JSON.parse(readFileSync(o.plan || path.join(ALLPOL, 'design', 'realism', 'assets.json'), 'utf8')).pictures || []) for (const q of [p, ...(p.pictures || [])]) planIds.add(q.id); } catch { /* no plan: the slot list alone decides */ }
  // asked for after the plan: held out of the index until the slot list names them (build-index.mjs)
  const waiting = recs.filter((r) => ASKED_LATER.includes(r.id) && !ids.has(r.id)).map((r) => r.id);
  for (const id of Object.keys(indexOf(assets).files)) {
    if (ids.has(id)) continue;
    if (waiting.includes(id)) continue;
    if (planIds.has(id)) waiting.push(id); else problems.push(`${id}: has a picture but is in neither the slot list nor the plan`);
  }
  const used = idsInCode(o.code || ALLPOL);
  for (const id of used) if (!ids.has(id)) problems.push(`code asks for a slot that is not in the manifest: ${id}`);
  return { problems, total, files: gen.count + por.count, used: [...used], waiting, held: recs.filter((r) => HELD.includes(r.id)).map((r) => r.id) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const o = parseArgs(process.argv.slice(2));
    if (o.mode === 'check') {
      const r = await check(o);
      for (const p of r.problems) console.log(p);
      if (r.waiting.length) console.log(`in the plan but not yet in the slot list (the picture waits for its slot): ${r.waiting.join(', ')}`);
      if (r.held.length) console.log(`finished and held out of the index for another chain (HELD in tools/art/build-index.mjs says why): ${r.held.join(', ')}`);
      console.log(r.problems.length ? `${r.problems.length} problem(s)` : `the picture library is in order (${r.files} files, ${r.total} bytes, ${r.used.length} slot ids in code)`);
      process.exit(r.problems.length ? 1 : 0);
    } else if (!o.sources.length) {
      console.error('usage: node tools/art/import.mjs <source> --id <slot id> [--crop x,y,w,h] [--focal fx,fy] ... | check');
      process.exit(2);
    } else await importPicture(o);
  } catch (e) { console.error(e.message); process.exit(1); }
}
