// Faces for every person (ARCH §9.2–9.4): a drawn poster portrait, always. No photographs ship with the game.
import { esc, hash, attrs, facePx as sizePx, PARTY, initials, uid } from './util.js';
import { renderCaricature, normalizeLook, randomLook, MOOD_TO_EXPRESSION, EXPRESSIONS, FRAMES, silhouette } from './caricature.js';
import { REAL_LOOKS, FICTIONAL_LOOKS, SIG_MARKS } from './looks.js';
import { personKind } from '../engine/ids.js';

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

/** The rendering a face gets: opts.frame wins; a newspaper is a cut; under 56 px a sig; else the colour poster. */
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

/** Photos were retired: the game draws everyone. These stay as stubs so older callers keep working. */
export function portraitCredit() { return null; }
export function hasPhoto() { return false; }
export function portraitInfo() { return null; }
export function portraitCount() { return 0; }

/**
 * face(who, {size, frame, expression, caption}) -> html. Always the drawn portrait.
 * frame is either a rendering ('poster' | 'cut' | 'sig', style bible 11) or a container ('round' | 'card' | 'news' |
 * 'tv' | 'polaroid' | 'none'); with a container the rendering follows renderFor(): a newspaper gets the cut, a face
 * under 56 px the sig, anything larger the colour poster.
 */
export function face(who, opts = {}) {
  const size = opts.size || 'md';
  const px = sizePx(size);
  const frame = opts.frame || 'round';
  const render = renderFor(px, opts);
  const w = who || { id: 'anon', name: 'The notice board' };
  const label = labelOf(w);
  const paperish = render === 'cut' || frame === 'news';
  const bg = paperish ? 'paper' : frame === 'none' ? (opts.background === undefined ? null : opts.background) : (opts.background === undefined ? (w.party || 'night') : opts.background);
  const inner = caricature(w, { size: px, expression: opts.expression, context: opts.context, background: bg, frame: render, title: false, label: label || false, idPrefix: uid('f') });
  const cap = opts.caption ? `<figcaption class="ap-face-cap"><span class="ap-face-name">${esc(w.name || '')}</span>${w.party && PARTY[w.party] ? `<span class="ap-ptag ap-ptag--${esc(w.party)}">${esc(PARTY[w.party].name)}</span>` : ''}${w.role ? `<span class="ap-face-role">${esc(w.role)}</span>` : ''}</figcaption>` : '';
  const cls = `ap-face ap-face--${esc(typeof size === 'number' ? 'px' : size)} ap-frame--${esc(frame)} ap-render--${render}${w.party ? ' ap-party--' + esc(w.party) : ''}`;
  return `<figure${attrs({ class: cls, 'data-person': w.id || null, style: `--ap-face:${px}px` })}><span class="ap-face-img">${inner}</span>${cap}</figure>`;
}

/** A row of small faces ("who's around"). */
export function faceStack(people, opts = {}) {
  const max = opts.max || 6;
  const shown = (people || []).slice(0, max);
  const more = (people || []).length - shown.length;
  // a face under 56 px always has a name beside it (style bible 11), unless the caller already sets the names
  const names = opts.names === false ? '' : `<span class="ap-stack-names">${esc(shown.map((p) => (p && p.name) || '').filter(Boolean).join(', '))}</span>`;
  return `<span class="ap-stack">${shown.map((p) => face(p, { size: opts.size || 'xs', frame: 'round' })).join('')}${more > 0 ? `<span class="ap-stack-more">+${more}</span>` : ''}${names}</span>`;
}

/** Fallback monogram (used only when a face cannot be drawn, e.g. no who at all). */
export function monogram(name, party) {
  return `<span class="ap-mono ap-party--${esc(party || 'OTH')}">${esc(initials(name))}</span>`;
}

export { hash };
