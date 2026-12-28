// People on a screen (style bible 2, section 7): a typed card tab, a name object, or a print the game holds.
// face() draws nobody. The look functions below (lookFor, caricature) are the old builder's and go with it in V5.
import { esc, hash, attrs, facePx as sizePx, PARTY, initials, uid } from './util.js';
import { renderCaricature, normalizeLook, randomLook, MOOD_TO_EXPRESSION, EXPRESSIONS, FRAMES, silhouette } from './caricature.js';
import { REAL_LOOKS, FICTIONAL_LOOKS, SIG_MARKS } from './looks.js';
import { personKind } from '../engine/ids.js';
import { portraitFor, printCredit } from './people.js';

// Where assets live, as a path (never an origin, so output carries no http: URL). Derived from this module's URL.
let ASSET_BASE = (() => {
  try {
    const u = new URL('../assets/', import.meta.url);
    return u.protocol === 'file:' ? '../assets/' : u.pathname;
  } catch { return '../assets/'; }
})();
/** Override where `assets/` is served from (e.g. '/allpol/assets/'). */
export function setAssetBase(path) { ASSET_BASE = String(path).replace(/\/?$/, '/'); }
export const assetUrl = (rel) => ASSET_BASE + rel;

let GAME_YEAR = 1979;
/** Faces age with the game: set the current in-game year (default 1979). */
export function setGameYear(y) { GAME_YEAR = Number(y) || 1979; }

const lookCache = new Map();

/**
 * Deterministic LOOK for a person: seeded from id, gender and birth year, then data lookHints,
 * then ART's hand-tuned entry (real people) — the player's own `look` wins outright.
 */
export function lookFor(who) {
  if (!who) return normalizeLook({});
  const id = who.id || who.name || 'anon';
  const kind = who.kind || personKind(id);
  const real = !!(who.real || kind === 'real');
  const key = id + '|' + (who.gender || '') + '|' + (who.born || '') + '|' + GAME_YEAR + '|' + (who.look ? JSON.stringify(who.look) : '') + '|' + (who.lookHints ? JSON.stringify(who.lookHints) : '');
  if (lookCache.has(key)) return lookCache.get(key);
  let look;
  if (who.look && (kind === 'player' || !real)) {
    look = normalizeLook(who.look, { real: false });
  } else {
    const tuned = real ? REAL_LOOKS[id] : FICTIONAL_LOOKS[id];
    const born = who.born || (tuned && tuned.born) || 1935;
    const base = randomLook(id, { gender: who.gender || (tuned && tuned.gender) || '?', born, real, plain: real });
    const merged = { ...base, ...(who.lookHints || {}), ...(tuned ? stripMeta(tuned) : {}) };
    merged.age = Math.max(25, Math.min(90, GAME_YEAR - born));
    if (tuned && tuned.ageAdjust) merged.age += tuned.ageAdjust;
    look = normalizeLook(merged, { real });
  }
  if (lookCache.size > 2000) lookCache.clear();
  lookCache.set(key, look);
  return look;
}
function stripMeta(t) {
  const { note, photoChecked, born, gender, ageAdjust, ...rest } = t;
  void note; void photoChecked; void born; void gender; void ageAdjust;
  return rest;
}

/** The face a context calls for (style bible 11): on the floor they shout; winners and the much-applauded are pleased; defeat is grim. */
export const CONTEXT_EXPRESSION = { floor: 'shout', stage: 'shout', heckle: 'shout', applauded: 'grin', winner: 'grin', won: 'grin', defeat: 'frown', concession: 'frown', lost: 'frown' };
export function expressionFor(who, opts = {}) {
  if (opts.expression && EXPRESSIONS.includes(opts.expression)) return opts.expression;
  if (opts.context && CONTEXT_EXPRESSION[opts.context]) return CONTEXT_EXPRESSION[opts.context];
  if (who && who.expression && EXPRESSIONS.includes(who.expression)) return who.expression;
  if (who && who.mood && MOOD_TO_EXPRESSION[who.mood]) return MOOD_TO_EXPRESSION[who.mood];
  return 'neutral';
}

/**
 * caricature(who|look, {size, expression, background, mode, frame: 'poster'|'cut'|'sig'}) -> svg
 * With no frame the rendering follows the size: the sig under 56 px, the colour poster from there up.
 */
export function caricature(whoOrLook, opts = {}) {
  const isLook = whoOrLook && whoOrLook.v === 1 && 'skin' in whoOrLook && !('id' in whoOrLook);
  const who = isLook ? null : whoOrLook;
  const label = opts.label === false ? null : (who ? labelOf(who) : opts.label || null);
  const px = sizePx(opts.size || 'md');
  const frame = FRAMES.includes(opts.frame) ? opts.frame : opts.mode === 'ink' ? 'poster' : px < 56 ? 'sig' : 'poster';
  if (who && who.silhouette) return silhouette({ px, frame, label });
  const look = isLook ? whoOrLook : lookFor(whoOrLook);
  const bg = opts.background === undefined ? (who && who.party) || null : opts.background;
  return renderCaricature(look, {
    size: opts.size || 'md', expression: isLook ? (opts.expression || 'neutral') : expressionFor(who, opts),
    background: bg, mode: opts.mode, bust: opts.bust, real: !!(who && (who.real || personKind(who.id) === 'real')),
    label, title: opts.title, idPrefix: opts.idPrefix, frame, mark: frame === 'sig' && who ? SIG_MARKS[who.id] || null : null,
  });
}

/** The old builder's rendering rule (kept for it until V5): a newspaper is a cut; under 56 px a sig; else the poster. */
export function renderFor(px, opts = {}) {
  if (FRAMES.includes(opts.frame)) return opts.frame;
  if (opts.frame === 'news' || opts.ink) return 'cut';
  return px < 56 ? 'sig' : 'poster';
}

export function labelOf(who) {
  if (!who) return '';
  const party = who.party && PARTY[who.party] ? ` (${PARTY[who.party].name})` : '';
  return (who.name || 'The notice board') + party + (who.role ? ', ' + who.role : '');
}

/** The print a person's file holds, in the older callers' words (art/people.js decides). */
export function portraitInfo(who) { return portraitFor(who); }
export function hasPhoto(who) { return !!portraitFor(who); }
export function portraitCredit(who) { return printCredit(portraitFor(who)) || null; }
export function portraitCount() { return 0; }

const ANON = { id: 'anon', name: 'The notice board' };
const edgeOf = (w) => (w.party && PARTY[w.party] && !w.press ? PARTY[w.party].color : '#6B665C');
const sizeCls = (size) => `ap-face--${esc(typeof size === 'number' ? 'px' : size)}`;
const partyCls = (w) => (w.party && !w.press ? ' ap-party--' + esc(w.party) : '');
const figAttrs = (w, size, px, cls, more = {}) => attrs({ class: `ap-face ${cls} ${sizeCls(size)}${partyCls(w)}`, 'data-person': w.id || null, style: `--ap-face:${px}px;--ap-edge:${edgeOf(w)}`, ...more });

/** The typed card tab: initials in Courier Prime on card stock with a 4 px party edge. Every list uses it. */
// A tab never reads as a party's letter code (the game never shows one): a name whose initials spell a code takes
// the first and last words' letters instead ("PC Canada Fund" is PF), or the surname's second letter ("PCa").
const LETTER_CODES = new Set(['PC', 'SC', 'RC', 'BQ', 'LIB', 'NDP', 'IND', 'OTH']);
export function tabInitials(name) {
  const ini = initials(name);
  if (!LETTER_CODES.has(ini)) return ini;
  const words = String(name || '').split(/[\s-]+/).filter(Boolean);
  const last = words[words.length - 1] || '';
  const ends = ((words[0] || '?')[0] + (last[0] || '')).toUpperCase();
  if (words.length > 2 && !LETTER_CODES.has(ends)) return ends;
  return ini + (last[1] || '').toLowerCase();
}
function tab(w, size, px, named) {
  const ini = `<span class="ap-tab-in" aria-hidden="true">${esc(tabInitials(w.name || ''))}</span>`;
  if (named) return `<figure${figAttrs(w, size, px, 'ap-tab ap-tab--named')}>${ini}<figcaption class="ap-tab-name">${esc(w.name || '')}</figcaption></figure>`;
  return `<figure${figAttrs(w, size, px, 'ap-tab', { role: 'img', 'aria-label': labelOf(w) })}>${ini}</figure>`;
}
/** The name object: a typed seat card (name, then office or party). */
const seat = (w, hidden = false) => {
  const line = w.role || (w.press ? (typeof w.press === 'string' ? w.press : 'Press Gallery') : w.party && PARTY[w.party] ? PARTY[w.party].name : '');
  return `<span class="ap-seat"${hidden ? ' hidden' : ''}><span class="ap-seat-name">${esc(w.name || '')}</span>${line ? `<span class="ap-seat-line">${esc(line)}</span>` : ''}</span>`;
};
function printed(w, size, px, p, opts) {
  const credit = opts.credit ? printCredit(p) : '';
  const img = `<img class="ap-print" src="${esc(p.src)}" srcset="${esc(p.srcset)}" sizes="${px}px" width="${p.w}" height="${p.h}" alt="${esc(p.alt)}" loading="lazy" decoding="async" style="background-color:${esc(p.avg)}">`;
  return `<figure${figAttrs(w, size, px, 'ap-printed', { 'data-print': p.id })}>${img}${seat(w, true)}${credit ? `<figcaption class="ap-print-credit">Photograph: ${esc(credit)}</figcaption>` : ''}</figure>`;
}

/**
 * face(who, {size, name, print, frame, credit}) -> html. A person is a typed tab, a name object or a print the game
 * holds (style bible 2, section 7); nothing here draws anybody.
 *   under 96 px      the typed card tab alone; {name: true} adds the name for a caller that prints none
 *   96 px and over   the name object, a typed seat card; {name: false} (the caller prints the name) gives the tab
 *   {print: true}    at 96 px and over, the print the person's file holds, when it holds one (art/people.js); a
 *                    failed image falls back to the name object (ui/kit/plate.js)
 *   {frame: 'news'}  a newspaper cut: the print, or nothing at all (a person without a print gets no head shot)
 */
export function face(who, opts = {}) {
  const size = opts.size || 'md';
  const px = sizePx(size);
  const w = who || ANON;
  const news = opts.frame === 'news';
  const p = px >= 96 && (news || opts.print) ? portraitFor(w) : null;
  if (p) return printed(w, size, px, p, opts);
  if (news) return '';
  if (px < 96 || opts.name === false) return tab(w, size, px, opts.name === true || opts.caption === true);
  return `<figure${figAttrs(w, size, px, 'ap-named')}>${seat(w)}</figure>`;
}

/** printOf(who, {size, credit}) -> the print a person's file holds (at 96 px and over), or '' when it holds none. */
export function printOf(who, opts = {}) {
  const size = opts.size || 'lg';
  const px = Math.max(96, sizePx(size));
  const p = who ? portraitFor(who) : null;
  return p ? printed(who, size, px, p, opts) : '';
}

/** A row of card tabs ("who's around"). {names: false} when the caller already sets the names. */
export function faceStack(people, opts = {}) {
  const max = opts.max || 6;
  const shown = (people || []).slice(0, max);
  const more = (people || []).length - shown.length;
  const names = opts.names === false ? '' : `<span class="ap-stack-names">${esc(shown.map((x) => (x && x.name) || '').filter(Boolean).join(', '))}</span>`;
  const sz = Math.min(56, sizePx(opts.size || 'xs'));
  return `<span class="ap-stack">${shown.map((x) => face(x, { size: sz })).join('')}${more > 0 ? `<span class="ap-stack-more">+${more}</span>` : ''}${names}</span>`;
}

/** Fallback monogram (used only when a face cannot be drawn, e.g. no who at all). */
export function monogram(name, party) {
  return `<span class="ap-mono ap-party--${esc(party || 'OTH')}">${esc(initials(name))}</span>`;
}

export { hash };
