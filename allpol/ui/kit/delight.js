// Delight: the sunburst on big moments, stamps that slam down, a satisfying "Hear, hear!", page entrances. Every
// effect is decoration only (never blocks a click: overlays have pointer-events: none and remove themselves) and
// respects prefers-reduced-motion and the Settings › Motion choice (art's reduced()).
import { reduced, esc } from '../../art/index.js';
import { burstSvg } from './scene.js';
import { MOTION, BURST_MOMENTS, once, motionReduced } from './motion.js';

const doc = () => globalThis.document;
/**
 * The big moment (style bible 9): a sunburst in two inks with a word across it, 1.2 s, pointer-events none, kept
 * for four moments only: o.moment is 'sworn' (sworn in), 'declared' (an election declared), 'leader' (a leadership
 * won) or 'fallen' (a government falling). Anything else returns null and the caller shows a toast instead, never
 * both. o.key plays it once per event in the session. Reduced motion: a still sheet for the same time.
 */
export function sunburst(word, o = {}) {
  const d = doc();
  if (!d?.body || !BURST_MOMENTS.includes(o.moment)) return null;
  if (o.key && !once(`burst:${o.key}`)) return null;
  d.querySelectorAll('.ui-burst').forEach((x) => x.remove());
  const el = d.createElement('div');
  const still = reduced() || motionReduced();
  el.className = `ui-burst ui-burst--${o.tone || 'gold'}${still ? ' is-still' : ''}`;
  el.setAttribute('aria-hidden', 'true');
  el.style.pointerEvents = 'none';
  el.innerHTML = `${burstSvg(INKS[o.tone] || INKS.gold)}<div class="ui-burst-word"><b>${esc(word)}</b>${o.sub ? `<span>${esc(o.sub)}</span>` : ''}</div>`;
  d.body.appendChild(el);
  let gone = false;
  const out = () => { if (gone) return; gone = true; el.classList.add('is-out'); d.removeEventListener('keydown', onKey); setTimeout(() => el.remove(), 300); };
  const onKey = (e) => { if (e.key === 'Escape') out(); };
  d.addEventListener('keydown', onKey);
  setTimeout(out, MOTION.burst);
  return el;
}
// two inks per tone: the party or result ink and the gold
const INKS = { red: ['#C8281E', '#F0BD4A'], green: ['#26753F', '#F0BD4A'], blue: ['#1F4AA0', '#F0BD4A'], gold: ['#F0BD4A', '#D9A62B'] };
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
