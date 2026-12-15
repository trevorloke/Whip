// The Big Board in the game: the pieces of art/board.js fed from the game's state (party names as the game knows
// them, each party's leader as a person), and the count-up that plays once per event (style bible 9).
import { st, art, who } from '../core.js';
import { partyName } from '../bridge.js';
import { once } from './motion.js';

/** Full names of the parties in `keys`, as the game names them (the four of 1979 and any founded in play). */
export function partyNames(keys) {
  const out = {};
  for (const k of keys || []) { if (!k || k === 'vacant') continue; try { const n = partyName(st(), k, 'long'); if (n) out[k] = n; } catch { /* unknown party */ } }
  return out;
}
/** Each party's leader as a person, for the faces on the board. */
export function partyLeaders() {
  const out = {};
  for (const [k, p] of Object.entries(st().parties || {})) if (p?.leaderId) { try { const w = who(p.leaderId); if (w) out[k] = w; } catch { /* no such person */ } }
  return out;
}
/** seatBoard for the game: names, leaders and the player's party filled in. */
export function houseBoard(seats, { prev = null, vote = null, expressions = {}, total = 282, majority = 142 } = {}) {
  return art.seatBoard({ seats, prev, vote, total, majority, leaders: partyLeaders(), names: partyNames(Object.keys({ ...(seats || {}), ...(prev || {}) })), mine: st().player?.party || null, expressions });
}

// ------------------------------------------------------------------------------------------------ count-up
const played = new Set();
const reduced = () => { try { return document.documentElement.classList.contains('is-reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };
/**
 * countUp(root, key) → every .sb-num[data-count] under root whose text is its plain value counts up to it from
 * data-from (default 0) over about a second. Played once per key in a session; reduced motion shows the value.
 */
export function countUp(root, key, { ms = 1100 } = {}) {
  if (!root || !key || played.has(key)) return;
  played.add(key);
  if (reduced() || typeof requestAnimationFrame !== 'function' || !once(`count:${key}`)) return;
  const els = [...root.querySelectorAll('.sb-num[data-count]')].filter((el) => el.textContent.trim() === String(el.dataset.count) && Number.isFinite(+el.dataset.count));
  if (!els.length) return;
  // only numbers that changed count up; an unchanged number is simply shown
  const items = els.map((el) => ({ el, to: +el.dataset.count, from: Number.isFinite(+el.dataset.from) ? +el.dataset.from : 0, places: +el.dataset.places || 0 })).filter((it) => it.from !== it.to);
  if (!items.length) return;
  const t0 = performance.now();
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const tick = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    for (const it of items) it.el.textContent = (it.from + (it.to - it.from) * ease(t)).toFixed(it.places);
    if (t < 1) requestAnimationFrame(tick);
  };
  for (const it of items) it.el.textContent = it.from.toFixed(it.places);
  requestAnimationFrame(tick);
}

// ------------------------------------------------------------------------------------------------ the noise meter
const swung = new Set();
/**
 * swingNoise(root) → the one noise meter of a Question Period strip (.pr-qp-stage) swings from data-from to
 * data-heat with anim setHeckle, once per data-qpstep in a session; reduced motion sets it directly.
 */
export function swingNoise(root) {
  const qs = root?.querySelector?.('.pr-qp-stage');
  if (!qs) return null;
  const dialEl = qs.querySelector('.ap-meter--dial');
  if (dialEl && !swung.has(qs.dataset.qpstep)) {
    swung.add(qs.dataset.qpstep);
    const nd = dialEl.querySelector('.ap-needle');
    if (nd) { nd.setAttribute('transform', `rotate(${(-120 + 2.4 * (+qs.dataset.from || 0)).toFixed(1)})`); nd.style.removeProperty('--a'); }
    art.setHeckle(dialEl, +qs.dataset.heat || 0);
  }
  return qs;
}

// ------------------------------------------------------------------------------------------------ a party's head
/**
 * partyHead(party, {kicker, title, sub}) → a page head in the party's own colour (its fill, with the text colour made
 * for that fill) and its real logo on a white square; a party founded in play gets the tokens registerParty gave it.
 */
export function partyHead(party, { kicker = '', title = '', sub = '', extra = '' } = {}) {
  const k = String(party || 'OTH').replace(/[^\w-]/g, '');
  return `<header class="ui-pagehead pr-partyhead" data-party="${k}" style="--pf:var(--party-${k}-fill, var(--p-ink));--po:var(--party-${k}-on, var(--p-paper))"><span class="pr-partyhead-logo">${art.emblem(k, { size: 48 })}</span><div><p class="ui-kicker">${kicker}</p><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}${extra}</div></header>`;
}
