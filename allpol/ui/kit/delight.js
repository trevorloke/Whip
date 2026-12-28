// Delight: the four big moments, the commission a new member is handed, stamps that slam down, a satisfying "Hear,
// hear!", page entrances. Every effect is decoration only (never blocks a click: overlays have pointer-events: none
// and remove themselves) and respects prefers-reduced-motion and the Settings › Motion choice (art's reduced()).
import { reduced, esc, stamp } from '../../art/index.js';
import { BIG_MOMENTS, once, motionReduced } from './motion.js';
import { toast } from '../core.js';
import * as stage from './stage.js';

const doc = () => globalThis.document;
/**
 * The big moment (style bible 9), kept for four: o.moment is 'sworn' (sworn in), 'declared' (an election declared),
 * 'leader' (a leadership won) or 'fallen' (a government falling). The page itself shows it (the commission, the board,
 * the winner's card, the stamp); this says it once per event (o.key) to the light and the sound through the stage's
 * seam, and hands the player one typed slip with the news. Anything else returns false.
 */
const SAID = { sworn: 'sworn', declared: 'declared', leader: 'leader', fallen: 'government-falls' };
export function bigMoment(word, o = {}) {
  if (!doc()?.body || !BIG_MOMENTS.includes(o.moment)) return false;
  if (o.key && !once(`moment:${o.key}`)) return false;
  stage.moment(SAID[o.moment], o.detail || {});
  if (word) toast(`<b>${esc(word)}</b>${o.sub ? ` ${esc(o.sub)}` : ''}`, { kind: 'milestone', ms: 5200 });
  return true;
}
/**
 * The paper a new member is handed at the Table: the Clerk's certificate of the oath, typed on the House's own bond
 * and stamped with the day. o: { name, riding, prov, date, party }. Styles: ui/styles/oath.css.
 */
export function commission(o = {}) {
  return `<article class="ot-paper m-lift" aria-labelledby="ot-name"><p class="ot-house">House of Commons<span>Canada</span></p>
  <p class="ot-office">Office of the Clerk · Centre Block, Ottawa</p>
  <p class="ot-line">I certify that</p><h2 class="ot-name m-typed" id="ot-name">${esc(o.name)}</h2>
  <p class="ot-text m-typed">returned as the Member for the electoral district of <b>${esc(o.riding)}</b>${o.prov ? `, ${esc(o.prov)}` : ''}, has this day before me taken and subscribed the oath of allegiance required by law, and may take a seat and vote in the House of Commons.</p>
  <div class="ot-foot"><p class="ot-sign"><span class="m-typed">${esc(o.date)}</span><i>The Clerk of the House</i></p>${stamp('Sworn', { tone: '#1D3F8F', sub: o.date, size: 128, angle: -7 })}</div></article>`;
}
/** A little pop of words and confetti from an element (Hear, hear!). */
export function cheer(fromEl, word = 'Hear, hear!') {
  const d = doc();
  if (!d?.body || !fromEl) return;
  const r = fromEl.getBoundingClientRect?.() || { left: 0, top: 0, width: 0 };
  const el = d.createElement('div');
  el.className = `ui-cheer${reduced() ? ' is-still' : ''}`;
  el.setAttribute('aria-hidden', 'true');
  el.style.left = `${Math.round(r.left + r.width / 2)}px`;
  el.style.top = `${Math.round(r.top + (globalThis.scrollY || 0))}px`;
  const bits = reduced() ? '' : Array.from({ length: 10 }, (_, i) => `<i style="--a:${i * 36}deg;--c:${['#cf2a2f', '#e9b23a', '#2b5fb4', '#2f8a4c', '#ef8b1d'][i % 5]}"></i>`).join('');
  el.innerHTML = `<b>${esc(word)}</b>${bits}`;
  d.body.appendChild(el);
  setTimeout(() => el.remove(), reduced() ? 700 : 1100);
}
/** Stamps and grade boxes marked data-stamp-in slam down as they scroll into view (once each). */
export function stampsIn(root) {
  const els = [...(root?.querySelectorAll?.('[data-stamp-in]') || [])];
  if (!els.length || reduced()) return;
  const go = (el) => { el.classList.add('is-stamped'); };
  if (typeof IntersectionObserver !== 'function') { els.forEach(go); return; }
  const io = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) { go(e.target); io.unobserve(e.target); } }, { threshold: 0.4 });
  els.forEach((el) => { el.classList.add('is-armed'); io.observe(el); });
  setTimeout(() => { els.forEach(go); io.disconnect(); }, 2500); // never leave a stamp unseen
}
/** The page entrance after each render: a 160 ms fade of main only (nothing when motion is reduced). */
export function enter(main) {
  if (!main || reduced() || motionReduced()) return;
  main.classList.remove('ui-enter');
  void main.offsetWidth;
  main.classList.add('ui-enter');
}
