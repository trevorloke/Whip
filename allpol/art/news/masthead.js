// Mastheads for the eleven period styles (ARCH §4.4, §9.6), plus original period-style nameplates for the real
// 1979 papers the game covers. Every nameplate here is our own drawing in a period manner: no outlet's logo,
// lettering or emblem is copied.
import { esc } from '../util.js';

export const MASTHEAD_STYLES = ['broadsheet_classic', 'broadsheet_modern', 'tabloid', 'french_daily', 'weekly_local', 'hebdo_local', 'wire_telex', 'monthly_magazine', 'union_weekly', 'tv_bulletin', 'radio_open_line'];

const DOW_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * '1979-10-20' -> 'Saturday 20 October 1979' (Canadian style). Pure: parses the ISO date itself. English only (owner rule): a
 * French-language paper keeps its nameplate and motto, and its dateline is set in English like everything else.
 */
export function longDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return String(iso || '');
  const y = +m[1], mo = +m[2] - 1, d = +m[3];
  // Zeller-style day of week (Gregorian)
  const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  const yy = mo < 2 ? y - 1 : y;
  const dow = (yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) + t[mo] + d) % 7;
  return `${DOW_EN[dow]} ${d} ${MON_EN[mo]} ${y}`;
}
export function shortDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return String(iso || '');
  return `${+m[3]} ${MON_EN[+m[2] - 1]} ${m[1]}`;
}


// ---- nameplates for real papers -------------------------------------------------------------------------
// Small ornaments, drawn for AllPol. 40x40 boxes, currentColor unless a colour is part of the idea.
const ORN = {
  maple: '<path d="M20 3L22.5 10L27 7.5L26 15L33 12L30.5 19L37 21L29 25L31 30L22.5 28L21.5 36H18.5L17.5 28L9 30L11 25L3 21L9.5 19L7 12L14 15L13 7.5L17.5 10Z" fill="#c8202f"/>',
  star: '<path d="M20 3 L24.5 15 L37 15.5 L27 23.5 L30.5 36 L20 28.5 L9.5 36 L13 23.5 L3 15.5 L15.5 15 Z" fill="#c8202f" stroke="currentColor" stroke-width="1.2"/>',
  tower: '<path d="M16 38V14L20 6L24 14V38Z" fill="currentColor"/><rect x="17.5" y="17" width="5" height="5" fill="#f3ecda"/><path d="M10 38V28H30V38" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 6V1" stroke="currentColor" stroke-width="1.4"/>',
  liftlock: '<path d="M3 34H37M6 34V16H17V34M23 34V10H34V34" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M6 24H17M23 18H34" stroke="currentColor" stroke-width="1.4"/><path d="M4 16L11.5 9L19 16M21 10L28.5 3L36 10" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  derrick: '<path d="M14 38L20 4L26 38M15.5 30H24.5M16.8 22H23.2M18 14H22M15.5 30L23.2 22M16.8 22L22 14" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 38H32" stroke="currentColor" stroke-width="2.4"/>',
  anchor: '<circle cx="20" cy="7" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 10.5V36M12 16H28M7 26Q9 36 20 36Q31 36 33 26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M4 28L7 24L10 28M30 28L33 24L36 28" fill="none" stroke="currentColor" stroke-width="2"/>',
  wheat: '<path d="M20 38V8M20 38L12 14M20 38L28 14" stroke="currentColor" stroke-width="1.6" fill="none"/>' + [8, 13, 18, 23].map((y) => `<ellipse cx="17.5" cy="${y}" rx="2" ry="3.6" transform="rotate(-25 17.5 ${y})" fill="#c9a23a" stroke="currentColor" stroke-width="0.6"/><ellipse cx="22.5" cy="${y}" rx="2" ry="3.6" transform="rotate(25 22.5 ${y})" fill="#c9a23a" stroke="currentColor" stroke-width="0.6"/>`).join(''),
  mountains: '<circle cx="27" cy="16" r="7" fill="#f08a1c"/><path d="M1 36L13 14L20 25L26 18L39 36Z" fill="currentColor"/><path d="M13 14L10 20L13 18L16 20Z" fill="#f3ecda"/>',
  fleuron: '<path d="M20 30C10 30 6 22 10 16C13 12 18 14 18 18C18 21 15 22 14 20M20 30C30 30 34 22 30 16C27 12 22 14 22 18C22 21 25 22 26 20M20 30V36M16 8Q20 2 24 8Q20 13 16 8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
};
const orn = (k, cls = '') => `<svg class="ap-np-orn${cls ? ' ' + cls : ''}" viewBox="0 0 40 40" aria-hidden="true">${ORN[k]}</svg>`;

/** Real-paper nameplates: key -> { names (lower-case matches), html(name) }. */
const NAMEPLATES = {
  globe: { names: ['the globe and mail', 'globe and mail'], html: () => `<span class="ap-np-rule"></span><span>The Globe and Mail</span><span class="ap-np-rule"></span><small class="ap-np-ribbon">${orn('maple')} Published in Toronto · since 1844 ${orn('maple')}</small>` },
  star: { names: ['the toronto star', 'toronto star'], html: () => `<small>The</small><span>Toronto</span>${orn('star')}<span>Star</span>` },
  tsun: { names: ['toronto sun', 'the toronto sun'], html: () => `<span class="ap-np-band"><b>The Toronto Sun</b><small>Seven mornings a week</small></span>` },
  lapresse: { names: ['la presse'], html: () => `<span>La Presse</span>` },
  ledevoir: { names: ['le devoir'], html: () => `<span>Le Devoir</span><span class="ap-np-ribbon">Think straight, write true</span>` },
  ocitizen: { names: ['the ottawa citizen', 'ottawa citizen'], html: () => `<span>The Ottawa</span>${orn('tower')}<span>Citizen</span>` },
  ptbo: { names: ['the peterborough examiner', 'peterborough examiner'], html: () => `<small>The Peterborough</small>${orn('liftlock')}<span>Examiner</span>` },
  calherald: { names: ['calgary herald', 'the calgary herald'], html: () => `<span>Calgary</span>${orn('derrick')}<span>Herald</span>` },
  chronicle: { names: ['the chronicle-herald', 'chronicle-herald', 'the halifax chronicle-herald', 'halifax chronicle-herald'], html: () => `<small>The</small><span>Chronicle</span>${orn('anchor')}<span>Herald</span>` },
  gazette: { names: ['the gazette', 'the montreal gazette', 'montreal gazette'], html: () => `${orn('fleuron')}<span>The Gazette</span>${orn('fleuron', 'ap-np-flip')}` },
  wfp: { names: ['winnipeg free press', 'the winnipeg free press'], html: () => `<span>Winnipeg</span>${orn('wheat')}<span>Free Press</span>` },
  vsun: { names: ['the vancouver sun', 'vancouver sun'], html: () => `<small>The</small><span>Vancouver</span>${orn('mountains')}<span>Sun</span>` },
  macleans: { names: ["maclean's", 'macleans'], html: () => `<span class="ap-np-box"><b>Maclean’s</b><small>Canada’s newsmagazine</small></span>` },
};
export const NAMEPLATE_KEYS = Object.keys(NAMEPLATES);

/** The nameplate key for an outlet (by id such as 'O-globe' or 'globe', else by name), or null. */
export function nameplateKey(o) {
  if (!o) return null;
  const id = String(o.id || '').replace(/^O-/, '').toLowerCase();
  if (NAMEPLATES[id]) return id;
  const nm = String(o.name || '').trim().toLowerCase().replace(/[’]/g, "'");
  for (const [k, v] of Object.entries(NAMEPLATES)) if (v.names.includes(nm)) return k;
  return null;
}

// ---- fitting the nameplate to its column -----------------------------------------------------------------
// A nameplate is sized from its own measure so it fills the column at card, thumb, 390 and desktop widths and never
// breaks inside a word (batch 5). Two numbers per plate, in ems of its own face, measured in Chromium and kept here:
// em, the plate set on one line, and word, its widest unbreakable piece (a word, or a word and its ornament).
// The CSS (ui/styles/papers.css) applies the same rule as fitNameplate(): size = min(max, W / word, max(min, W / em)),
// so the plate runs on one line when it fits at the minimum size, wraps at a word boundary when it does not, and the
// widest word always fits whatever the width. Generic plates use the face's average advance per character (k).
const NP_FACE = {
  broadsheet_classic: { k: 0.49, max: 64, min: 26 }, broadsheet_modern: { k: 0.58, max: 56, min: 24 }, tabloid: { k: 0.52, max: 72, min: 28 },
  french_daily: { k: 0.53, max: 58, min: 26 }, weekly_local: { k: 0.57, max: 42, min: 22 }, hebdo_local: { k: 0.57, max: 42, min: 22 },
  monthly_magazine: { k: 0.87, max: 48, min: 22 }, union_weekly: { k: 0.5, max: 46, min: 22 },
};
// measured in Chromium at 100px (one line, then the widest unbreakable piece), with 4 per cent to spare; the browser
// check in tests/ui/papers.test.mjs sets every plate at 190, 390 and 760 and fails on any overflow
const NP_REAL = {
  globe: { em: 11.8, word: 2.85, max: 52 }, star: { em: 9.0, word: 4.35, max: 56 }, tsun: { em: 5.5, word: 3.4, max: 64 },
  lapresse: { em: 4.25, word: 2.8, max: 64 }, ledevoir: { em: 7.45, word: 5.3, max: 54 }, ocitizen: { em: 11.1, word: 3.75, max: 52 },
  ptbo: { em: 10.7, word: 5.2, max: 52 }, calherald: { em: 11.75, word: 5.6, max: 54 }, chronicle: { em: 10.1, word: 4.5, max: 52 },
  gazette: { em: 7.0, word: 3.3, max: 58 }, wfp: { em: 15.0, word: 6.35, max: 50 }, vsun: { em: 10.3, word: 5.6, max: 54 }, macleans: { em: 7.2, word: 7.2, max: 56 },
};
const npStyle = (style) => NP_FACE[style] || NP_FACE.broadsheet_modern;
/** The measure of a nameplate: { em, word, max, min } in ems of its face (see above). */
export function nameplateMeasure(outlet) {
  const o = outlet || {};
  const key = nameplateKey(o);
  if (key) return { min: 22, ...NP_REAL[key] };
  const f = npStyle(MASTHEAD_STYLES.includes(o.mastheadStyle) ? o.mastheadStyle : 'broadsheet_modern');
  const name = String(o.name || 'The Paper').trim();
  const kk = f.k;
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length));
  return { em: +(name.length * kk).toFixed(2), word: +(longest * kk * 1.06).toFixed(2), max: f.max, min: f.min };
}
/**
 * fitNameplate(outlet, widthPx, { min, max }) -> { size, lines }: the size the CSS will set at that column width and
 * the lines the plate falls into (whole words only). Pure: the unit test runs every nameplate at 190, 390 and 760.
 */
export function fitNameplate(outlet, width, opts = {}) {
  const m = nameplateMeasure(outlet);
  const max = opts.max || m.max, min = opts.min || m.min;
  const size = Math.min(max, width / m.word, Math.max(min, width / m.em));
  const words = String((outlet && outlet.name) || 'The Paper').trim().split(/\s+/);
  const per = m.em / Math.max(1, words.join(' ').length); // ems per character on this plate
  const lines = [];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if (cur && (cur.length + 1 + w.length) * per * size <= width + 0.5) lines[lines.length - 1] = `${cur} ${w}`; else lines.push(w);
  }
  return { size: +size.toFixed(2), lines, wordPx: +(m.word * size).toFixed(2) };
}
const npVars = (outlet, ink) => { const m = nameplateMeasure(outlet); return `--np-em:${m.em};--np-word:${m.word};--np-max:${m.max}px;--np-min:${m.min}px${ink ? `;--np-ink:url(#${ink})` : ''}`; };
// a faint spread of ink at the edges of a big nameplate (applied by CSS at 28px and up only)
let inkSeq = 0;
const inkFilter = (id) => `<svg class="ap-np-defs" width="0" height="0" aria-hidden="true" focusable="false"><filter id="${id}" x="-2%" y="-5%" width="104%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="1" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.1" xChannelSelector="R" yChannelSelector="G" result="d"/><feMorphology in="d" operator="dilate" radius=".25"/></filter></svg>`;

/** masthead(outletRef, { date, dateLine, edition, price, weather, volume }) -> html */
function baseMasthead(outlet, opts = {}) {
  const o = outlet || {};
  const style = MASTHEAD_STYLES.includes(o.mastheadStyle) ? o.mastheadStyle : 'broadsheet_modern';
  const lang = o.lang || 'en';
  const dl = opts.dateLine || longDate(opts.date, lang);
  const ed = opts.edition ? `<span class="ap-mh-ed">${esc(opts.edition)}</span>` : '';
  const price = `<span class="ap-mh-price">${esc(opts.price || (style === 'weekly_local' || style === 'hebdo_local' ? '15¢' : '25¢'))}</span>`;
  // a hyphenated word (Whig-Standard) is one word: it never breaks at its hyphen
  const name = esc(o.name || 'The Paper').replace(/\S+-\S+/g, (w) => `<span class="ap-np-word">${w}</span>`);
  const fit = ` style="${npVars(o)}"`;
  const motto = o.motto ? `<span class="ap-mh-motto">${esc(o.motto)}</span>` : '';
  const city = o.city ? esc(o.city) : '';
  const vol = opts.volume ? `<span>${esc(opts.volume)}</span>` : '';
  switch (style) {
    case 'broadsheet_classic':
      return `<header class="ap-mh ap-mh--${style}"><div class="ap-mh-ears"><span class="ap-mh-ear">${esc(opts.weather || 'Weather: cool, clearing')}</span><span class="ap-mh-ear ap-mh-ear--r">${ed}${price}</span></div><h1 class="ap-mh-name"${fit}>${name}</h1><div class="ap-mh-rule">${motto}<span>${esc(dl)}</span>${vol}${city ? `<span>${city}</span>` : ''}</div></header>`;
    case 'tabloid':
      return `<header class="ap-mh ap-mh--${style}"><h1 class="ap-mh-name"${fit}>${name}</h1><div class="ap-mh-strip"><span>${esc(dl)}</span>${ed}${price}</div></header>`;
    case 'french_daily':
      return `<header class="ap-mh ap-mh--${style}"><div class="ap-mh-ears"><span class="ap-mh-ear">${city}</span><span class="ap-mh-ear ap-mh-ear--r">${price}</span></div><h1 class="ap-mh-name"${fit}>${name}</h1><div class="ap-mh-rule">${motto}<span>${city ? city + ', ' : ''}${esc(dl)}</span>${ed}</div></header>`;
    case 'weekly_local': case 'hebdo_local':
      return `<header class="ap-mh ap-mh--${style}"><div class="ap-mh-name-row"><svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><path d="M20 4 L34 16 V36 H6 V16 Z" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="16" y="24" width="8" height="12" fill="currentColor"/><path d="M20 4 V0" stroke="currentColor" stroke-width="2"/></svg><h1 class="ap-mh-name"${fit}>${name}</h1></div><div class="ap-mh-rule">${motto}<span>${esc(dl)}</span>${price}</div></header>`;
    case 'wire_telex':
      return `<header class="ap-mh ap-mh--${style}"><span class="ap-mh-name">${esc(String(o.name || 'The Paper').toUpperCase())}</span><span>${esc(String(opts.date || '').replace(/-/g, ''))} ${city.toUpperCase()}</span></header>`;
    case 'monthly_magazine':
      return `<header class="ap-mh ap-mh--${style}"><h1 class="ap-mh-name"${fit}>${name}</h1><div class="ap-mh-strip"><span>${esc(dl.replace(/^\w+, /, ''))}</span>${price}</div></header>`;
    case 'union_weekly':
      return `<header class="ap-mh ap-mh--${style}"><svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><circle cx="20" cy="20" r="11" fill="none" stroke="currentColor" stroke-width="5" stroke-dasharray="4.3 2.6"/><circle cx="20" cy="20" r="4" fill="currentColor"/></svg><h1 class="ap-mh-name"${fit}>${name}</h1><div class="ap-mh-strip">${motto}<span>${esc(dl)}</span></div></header>`;
    case 'tv_bulletin': case 'radio_open_line':
      return `<header class="ap-mh ap-mh--${style}"><span class="ap-mh-name">${esc(o.name || 'The Paper')}</span>${motto}</header>`;
    default:
      return `<header class="ap-mh ap-mh--broadsheet_modern"><div class="ap-mh-ears"><span class="ap-mh-ear">${esc(opts.weather || '')}</span><span class="ap-mh-ear ap-mh-ear--r">${ed}${price}</span></div><h1 class="ap-mh-name"${fit}>${name}</h1><div class="ap-mh-rule">${motto}<span>${esc(dl)}</span>${city ? `<span>${city}</span>` : ''}</div></header>`;
  }
}

/**
 * nameplateThumb(outlet) -> html: the paper's own drawn nameplate, small, for a picker on the rack (a real paper's
 * period-style plate where one is drawn; otherwise its name set in its masthead style's face). Pure.
 */
export function nameplateThumb(outlet) {
  const o = outlet || {};
  const key = nameplateKey(o);
  const name = esc(o.name || '');
  if (key) return `<span class="np-thumb-plate ap-np ap-np--${key}" aria-hidden="true">${NAMEPLATES[key].html(name)}</span>`;
  const style = MASTHEAD_STYLES.includes(o.mastheadStyle) ? o.mastheadStyle : 'broadsheet_modern';
  return `<span class="np-thumb-plate np-thumb-gen np-thumb-gen--${style}" aria-hidden="true">${name}</span>`;
}

export function masthead(outlet, opts = {}) {
  // one filter per masthead, with its own id (two copies of one id would let a hidden copy blank the visible one)
  const ink = `ap-np-ink-${(++inkSeq).toString(36)}`;
  const html = baseMasthead(outlet, opts).replace(/<\/header>$/, `${inkFilter(ink)}</header>`).replace(/(<h1 class="ap-mh-name" style="[^"]*)"/, `$1;--np-ink:url(#${ink})"`);
  const key = nameplateKey(outlet);
  if (!key) return html;
  const name = esc((outlet && outlet.name) || '');
  const plate = `<h1 class="ap-mh-name ap-np ap-np--${key}" aria-label="${name}" style="${npVars(outlet, ink)}">${NAMEPLATES[key].html(name)}</h1>`;
  return html.replace(/^<header class="([^"]*)"/, `<header class="$1 ap-mh--real" data-nameplate="${key}"`)
    .replace(/<h1 class="ap-mh-name"[^>]*>[\s\S]*?<\/h1>/, plate);
}
