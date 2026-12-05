// Faces for every person (ARCH §9.2–9.4): caricature always, licensed photo in Photos mode where one exists.
import { esc, hash, attrs, sizePx, PARTY, initials, uid } from './util.js';
import { renderCaricature, normalizeLook, randomLook, MOOD_TO_EXPRESSION, EXPRESSIONS } from './caricature.js';
import { REAL_LOOKS, FICTIONAL_LOOKS } from './looks.js';
import { PORTRAITS } from './portrait-index.js';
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

export function expressionFor(who, opts = {}) {
  if (opts.expression && EXPRESSIONS.includes(opts.expression)) return opts.expression;
  if (who && who.expression && EXPRESSIONS.includes(who.expression)) return who.expression;
  if (who && who.mood && MOOD_TO_EXPRESSION[who.mood]) return MOOD_TO_EXPRESSION[who.mood];
  return 'neutral';
}

/** caricature(who|look, {size, expression, background, mode}) -> svg */
export function caricature(whoOrLook, opts = {}) {
  const isLook = whoOrLook && whoOrLook.v === 1 && 'skin' in whoOrLook && !('id' in whoOrLook);
  const look = isLook ? whoOrLook : lookFor(whoOrLook);
  const who = isLook ? null : whoOrLook;
  const bg = opts.background === undefined ? (who && who.party) || null : opts.background;
  return renderCaricature(look, {
    size: opts.size || 'md', expression: isLook ? (opts.expression || 'neutral') : expressionFor(who, opts),
    background: bg, mode: opts.mode, bust: opts.bust, real: !!(who && (who.real || personKind(who.id) === 'real')),
    label: opts.label === false ? null : (who ? labelOf(who) : opts.label || null), title: opts.title, idPrefix: opts.idPrefix,
  });
}

export function labelOf(who) {
  if (!who) return '';
  const tag = who.party && PARTY[who.party] ? ` (${PARTY[who.party].tag})` : '';
  return (who.name || 'Unknown') + tag + (who.role ? ', ' + who.role : '');
}

/** Credit for a licensed photo, or null. */
export function portraitCredit(npcId) {
  const p = PORTRAITS[npcId];
  return p ? { credit: p.credit, licence: p.licence, sourceUrl: p.sourceUrl, author: p.author, title: p.title } : null;
}
/** A photo is used in Photos mode only when it is a period photo (taken 1968–1990) or its date is unknown:
 *  a 2025 photo of someone who is 31 in 1979 would mislead. Gallery and credits can still list the others. */
function usablePhoto(npcId) { const p = PORTRAITS[npcId]; return p && p.period !== false ? p : null; }
export function hasPhoto(npcId) { return !!usablePhoto(npcId); }
/** Raw index entry (any period), for credits pages and the gallery. */
export function portraitInfo(npcId) { return PORTRAITS[npcId] || null; }
export function portraitCount() { return Object.keys(PORTRAITS).filter((k) => usablePhoto(k)).length; }

/**
 * face(who, {size, mode: 'photo'|'caricature', frame: 'round'|'card'|'news'|'tv'|'polaroid'|'none',
 *            expression, caption, credit}) -> html
 * Photo mode falls back to the caricature when no licensed photo exists. Newspaper frames use pen-and-ink.
 */
export function face(who, opts = {}) {
  const size = opts.size || 'md';
  const px = sizePx(size);
  const frame = opts.frame || 'round';
  const mode = opts.mode === 'photo' ? 'photo' : 'caricature';
  const w = who || { id: 'anon', name: 'Unknown' };
  const photo = mode === 'photo' ? usablePhoto(w.id) : null;
  const label = labelOf(w);
  const ink = frame === 'news' || opts.ink;
  let inner;
  if (photo) {
    inner = `<img class="ap-photo" src="${esc(assetUrl('portraits/' + photo.file))}" alt="${esc(label)}" width="${px}" height="${Math.round(px * 1.25)}" loading="lazy" decoding="async" title="${esc(photo.credit)}">`;
  } else {
    const bg = frame === 'news' ? 'paper' : frame === 'none' ? (opts.background === undefined ? null : opts.background) : (opts.background === undefined ? (w.party || 'night') : opts.background);
    inner = caricature(w, { size: px, expression: opts.expression, background: bg, mode: ink ? 'ink' : 'color', title: false, label: label || false, idPrefix: uid('f') });
  }
  const credit = photo && opts.credit !== false
    ? `<button type="button" class="ap-credit" aria-label="Photo credit for ${esc(w.name || '')}">i</button><span class="ap-credit-text" role="tooltip">${esc(photo.credit)}${photo.title ? ' — ' + esc(photo.title.replace(/^File:/, '')) : ''}</span>`
    : '';
  const cap = opts.caption ? `<figcaption class="ap-face-cap"><span class="ap-face-name">${esc(w.name || '')}</span>${w.party ? `<span class="ap-ptag ap-ptag--${esc(w.party)}">${esc(PARTY[w.party] ? PARTY[w.party].tag : w.party)}</span>` : ''}${w.role ? `<span class="ap-face-role">${esc(w.role)}</span>` : ''}</figcaption>` : '';
  const cls = `ap-face ap-face--${esc(typeof size === 'number' ? 'px' : size)} ap-frame--${esc(frame)}${photo ? ' ap-face--photo' : ''}${w.party ? ' ap-party--' + esc(w.party) : ''}`;
  return `<figure${attrs({ class: cls, 'data-person': w.id || null, style: `--ap-face:${px}px` })}><span class="ap-face-img">${inner}</span>${credit}${cap}</figure>`;
}

/** A row of small faces ("who's around"). */
export function faceStack(people, opts = {}) {
  const max = opts.max || 6;
  const shown = (people || []).slice(0, max);
  const more = (people || []).length - shown.length;
  return `<span class="ap-stack">${shown.map((p) => face(p, { size: opts.size || 'xs', mode: opts.mode, frame: 'round' })).join('')}${more > 0 ? `<span class="ap-stack-more">+${more}</span>` : ''}</span>`;
}

/** Fallback monogram (used only when a face cannot be drawn, e.g. no who at all). */
export function monogram(name, party) {
  return `<span class="ap-mono ap-party--${esc(party || 'OTH')}">${esc(initials(name))}</span>`;
}

export { hash };
