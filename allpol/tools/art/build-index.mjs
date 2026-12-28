// Build assets/gen/index.json from the records in assets/gen/items/ (the pictures seam, style bible 2, section 6.3).
//
//   node tools/art/build-index.mjs [--assets <dir>] [--check]
//
// The index is what the game reads: ui/kit/plate.js lays it over the slot list (assets/plates/manifest.json) by id.
// It is generated, never edited by hand and never merged: after a rebase conflict, run this again.
// One entry per slot id that has a reviewed picture:
//
//   "<id>": {
//     "files": { "640": "<id>-640.<hash8>.avif", "1280": "...", "1920": "..." },   the main crop, by width, in assets/gen/
//     "webp":  { "1280": "<id>-1280.<hash8>.webp" },                               the one fallback (absent when none)
//     "w": 1920, "h": 1080,            the largest main file
//     "focal": [0.33, 0.4],            where the subject is in the picture (fractions), for object-position
//     "avg": "#6f8fb0",                the average colour
//     "tall": { "files": { "780": "<id>-780x975.<hash8>.avif" }, "w": 780, "h": 975, "focal": [0.5, 0.4] },   the 4:5 phone crop (absent when none)
//     "season": "summer", "hour": "day",                                           tags, or null
//     "screen": [x, y, w, h],          fractions: the television's screen in the plate (absent when none)
//     "subjects": ["fisheries"],     the stories a newspaper picture can illustrate (newspaper pictures only)
//     "layers": { "w": 1280, "h": 720, "back": "<id>-back-1280.<hash8>.avif", "front": "<id>-front-1280.<hash8>.avif" },
//                                      the same picture in two layers, for a few pixels of parallax (absent when none):
//                                      the front has an alpha channel, and laid on the back it is the picture
//     "frames": { "<name>": { ... } }  other frames of the same slot (the desk by lamplight), each an entry like this one
//     "credit": { "author", "source", "licence", "licence_of_our_file" }
//   }
// What was changed in each picture is in its record and in assets/credits.json, which the Credits page prints. It is not
// here: this file is fetched with the title page, no screen reads that text from it, and it was two fifths of the file.
//
// Ids and widths are sorted, so the same records always give the same bytes. A record that nobody has reviewed
// ("reviewed": false) is left out: a picture reaches the game only after someone has looked at it.
// --check writes nothing and exits 1 when the file on disk differs from what would be written.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALLPOL } from '../credits/lib.mjs';
import { MORE_SLOTS } from '../../art/plates.js';

/**
 * Pictures the lead asked for after the plan was written. Each is recorded, checked and credited, and stays out of the
 * index until the slot list names its id: then run this script again and the game has it.
 */
export const ASKED_LATER = Object.freeze(['hill-spring', 'hill-winter-day', 'title-hill-spring',
  // the player's desk from straight above, the light on paper there, and the loose things (ui/kit/deskset.js)
  'desk-above', 'desk-paper', 'desk-telephone', 'desk-keys', 'desk-cup', 'desk-folder', 'desk-diary', 'desk-plate', 'desk-plate-cracked', 'desk-plate-gone', 'desk-print-back', 'desk-drawer', 'desk-newspaper', 'desk-tag']);
/**
 * Finished pictures that wait for a change in another chain's file: name the id here, and say above it what it waits
 * for. When that has landed, take the id out and run this script. Nothing waits today.
 */
export const HELD = Object.freeze([]);
function slotIds(assets) {
  try {
    const m = JSON.parse(readFileSync(path.join(assets, 'plates', 'manifest.json'), 'utf8'));
    return new Set([...(Array.isArray(m) ? m : m.slots || []), ...MORE_SLOTS].map((e) => e.id));
  } catch { return new Set(MORE_SLOTS.map((e) => e.id)); }
}

/** The index as text: one slot a line, so it is small to fetch at boot and still reads in a diff. */
export const indexText = (index) => {
  const ids = Object.keys(index.files);
  return ids.length ? `{"v":${index.v},"files":{\n${ids.map((id) => `${JSON.stringify(id)}:${JSON.stringify(index.files[id])}`).join(',\n')}\n}}\n` : `{"v":${index.v},"files":{}}\n`;
};

/** The index for an assets directory, as an object. */
export function indexOf(assets = path.join(ALLPOL, 'assets')) {
  const items = path.join(assets, 'gen', 'items');
  const files = {}, frames = [], slots = slotIds(assets);
  const names = existsSync(items) ? readdirSync(items).filter((n) => n.endsWith('.json')).sort() : [];
  for (const n of names) {
    const r = JSON.parse(readFileSync(path.join(items, n), 'utf8'));
    if (!r.reviewed || !r.id || HELD.includes(r.id) || (ASKED_LATER.includes(r.id) && !slots.has(r.id))) continue;
    const list = (Array.isArray(r.files) ? r.files : []).filter((f) => f && typeof f === 'object');
    const byWidth = (pick) => Object.fromEntries(list.filter(pick).sort((a, b) => a.w - b.w).map((f) => [String(f.w), f.file]));
    const main = byWidth((f) => f.type !== 'webp' && !f.crop && !f.layer);
    if (!Object.keys(main).length) continue;
    const webp = byWidth((f) => f.type === 'webp' && !f.crop && !f.layer);
    const tall = byWidth((f) => f.type !== 'webp' && f.crop === 'tall');
    const e = { files: main };
    if (Object.keys(webp).length) e.webp = webp;
    e.w = r.w; e.h = r.h; e.focal = r.focal || [0.5, 0.5]; e.avg = r.avg || null;
    if (Object.keys(tall).length && r.tall) e.tall = { files: tall, w: r.tall.w, h: r.tall.h, focal: r.tall.focal || [0.5, 0.5] };
    e.season = r.season || null; e.hour = r.hour || null;
    if (Array.isArray(r.screen)) e.screen = r.screen;
    if (Array.isArray(r.subjects)) e.subjects = r.subjects;
    const back = list.find((f) => f.layer === 'back'), front = list.find((f) => f.layer === 'front');
    if (back && front) e.layers = { w: back.w, h: back.h, back: back.file, front: front.file };
    e.credit = { author: r.author, source: r.source, licence: r.licence_name || r.licence, licence_of_our_file: r.licence_of_our_file || null };
    if (r.frame_of) frames.push([r, e]); else files[r.id] = e;
  }
  for (const [r, e] of frames) if (files[r.frame_of]) (files[r.frame_of].frames ||= {})[r.frame] = e;
  return { v: 1, files };
}

export function buildIndex({ assets = path.join(ALLPOL, 'assets'), check = false } = {}) {
  const file = path.join(assets, 'gen', 'index.json');
  const want = indexText(indexOf(assets));
  const have = existsSync(file) ? readFileSync(file, 'utf8') : null;
  if (check) return { same: have === want, count: Object.keys(JSON.parse(want).files).length };
  if (have !== want) { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, want); }
  return { same: have === want, count: Object.keys(JSON.parse(want).files).length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = process.argv.slice(2);
  const assets = a.includes('--assets') ? path.resolve(a[a.indexOf('--assets') + 1]) : undefined;
  const r = buildIndex({ assets, check: a.includes('--check') });
  if (a.includes('--check')) { console.log(r.same ? `assets/gen/index.json is up to date (${r.count} pictures)` : 'assets/gen/index.json is out of date: run node tools/art/build-index.mjs'); process.exit(r.same ? 0 : 1); }
  console.log(`assets/gen/index.json: ${r.count} picture${r.count === 1 ? '' : 's'}${r.same ? ' (unchanged)' : ''}`);
}
