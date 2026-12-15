// The one picture slot (style bible 10): plate(id) fills every picture slot in the game. A figure with a fixed CSS
// aspect-ratio holds the slot's drawn cut inline, and, only when the manifest (assets/plates/manifest.json) lists a
// file for that id, an <img> over it. Art therefore lands by adding a file and a manifest line, with no code change;
// an empty manifest makes no requests. No text is ever set over a picture: names sit on a band beside or under it.
// Pure string functions; the client loads the manifest once at boot (ui/kit/plate.js) and hands it to setPlateManifest.
import { esc } from './util.js';
import { cut } from './cuts.js';

let BY_ID = new Map();
let BASE = 'assets/';
const RATIOS = { '16:9': '16 / 9', '4:3': '4 / 3', '3:2': '3 / 2', '1:1': '1 / 1', '2:1': '2 / 1', '3:1': '3 / 1', '4:1': '4 / 1', '5:1': '5 / 1', '6:1': '6 / 1', '3:4': '3 / 4', '4:5': '4 / 5' };
const FAMILIES = new Set(['plate', 'wire', 'ink']);

let LIVE = null;
/**
 * The live art resolver (ui/kit/liveart.js): (kind, slots) → {key, url|null}. A slot asked with live: {kind, slots}
 * uses the url when the resolver knows one; without a resolver the option is ignored.
 */
export function setLiveResolver(fn) { LIVE = typeof fn === 'function' ? fn : null; }
const LIVE_URL = /^\/allpol\/api\/v1\/art\/[0-9a-f]{32}$/;

/** Hand the manifest's entries to the slot function (an array of {id, family, aspect, cut, alt, file, ...}). */
export function setPlateManifest(list, opts = {}) {
  BY_ID = new Map((Array.isArray(list) ? list : []).filter((e) => e && typeof e.id === 'string').map((e) => [e.id, e]));
  if (opts.base != null) BASE = String(opts.base);
}
// pictures that failed to load this session (a 404, a broken file, a live url that went away): never asked again
const FAILED = new Set();
/** Record a picture src that failed, so the next render draws the cut instead of asking again. */
export function markPlateFailed(src) { if (src) FAILED.add(String(src)); }
/** Forget the failures (tests only). */
export function resetPlateFailures() { FAILED.clear(); }
/** The manifest entry for an id, or null. */
export const plateInfo = (id) => BY_ID.get(id) || null;

const url = (f) => (/^(https?:|\/|data:)/.test(f) ? f : BASE + f);
const widthOf = (f, fallback) => { const m = /-(\d{3,4})\.\w+$/.exec(String(f || '')); return m ? Number(m[1]) : fallback; };

/**
 * plate(id, { ratio, alt, treatment, party, sizes, live, cut, className, eager }) → html. eager: the first picture of a
 * screen (title, hero, board banner, office band, stage heads) loads at once with high priority; every other is lazy.
 * ratio: '2:1' | '3:2' | '16:9' | '4:5' | '3:1' …, default the manifest's aspect (else 3:2).
 * treatment: 'plate' | 'wire' | 'ink' | 'duotone', default the manifest's family; 'duotone' takes the party tint
 * from `party` (a colour) through --pl-tint. live: {kind, slots} for the live art route (or its url), used before
 * the manifest file when known; the figure then carries data-live so a picture that arrives later can fade in.
 */
export function plate(id, opts = {}) {
  let liveUrl = null, liveKey = '';
  if (typeof opts.live === 'string' && LIVE_URL.test(opts.live)) liveUrl = opts.live;
  else if (opts.live && typeof opts.live === 'object' && LIVE) {
    let r = null;
    try { r = LIVE(opts.live.kind, opts.live.slots); } catch { r = null; }
    liveKey = r?.key || '';
    if (typeof r?.url === 'string' && LIVE_URL.test(r.url)) liveUrl = r.url;
  }
  if (liveUrl && FAILED.has(liveUrl)) liveUrl = null;
  const e = plateInfo(id);
  const fam = FAMILIES.has(e?.family) ? e.family : 'plate';
  const treat = ['plate', 'wire', 'ink', 'duotone'].includes(opts.treatment) ? opts.treatment : fam;
  const aspect = opts.ratio || e?.aspect || '3:2';
  const ratio = RATIOS[aspect] || '3 / 2';
  const alt = opts.alt ?? e?.alt ?? '';
  const ground = treat === 'wire' ? 'newsprint' : treat === 'ink' ? 'cartoon' : undefined;
  const [ra, rb] = (RATIOS[aspect] || '3 / 2').split(' / ').map(Number);
  const drawn = cut(opts.cut || e?.cut || 'hill', { ground, ratio: ra / rb, label: alt || undefined, decorative: Boolean((e?.file && !FAILED.has(url(e.file))) || liveUrl) });
  let img = '';
  const fileSrc = e?.file && !FAILED.has(url(e.file)) ? url(e.file) : null;
  const src = liveUrl || fileSrc;
  if (src) {
    const w = Number(e?.w) || 1600, h = Number(e?.h) || Math.round(w / (Number(aspect.split(':')[0]) / Number(aspect.split(':')[1]) || 1.5));
    const fx = Array.isArray(e?.focal) ? e.focal : [0.5, 0.5];
    const f01 = (v) => (Number.isFinite(Number(v)) && v !== null ? Math.min(1, Math.max(0, Number(v))) : 0.5);
    const pos = `${Math.round(f01(fx[0]) * 100)}% ${Math.round(f01(fx[1]) * 100)}%`;
    const set = !liveUrl && e?.file2 ? ` srcset="${esc(url(e.file2))} ${widthOf(e.file2, Math.round(w / 2))}w, ${esc(url(e.file))} ${widthOf(e.file, w)}w" sizes="${esc(opts.sizes || '(max-width: 640px) 100vw, 800px')}"` : '';
    img = `<img class="pl-img" src="${esc(src)}"${set} width="${w}" height="${h}" ${opts.eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'} decoding="async" alt="${esc(alt)}" style="object-position:${pos}">`;
  }
  const tint = treat === 'duotone' && opts.party ? `;--pl-tint:${esc(opts.party)}` : '';
  const cls = `pl pl--${treat}${opts.className ? ` ${esc(opts.className)}` : ''}`;
  return `<figure class="${cls}" style="aspect-ratio:${ratio}${tint}" data-plate="${esc(id)}"${liveKey ? ` data-live="${esc(liveKey)}"` : ''}>${drawn}${img}</figure>`;
}
