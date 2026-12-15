// The animation kit (ARCH §9.2, §9.8). Works only on elements CLIENT hands in; every function respects
// prefers-reduced-motion (or the Settings override via setMotion) by jumping to the end state, and every
// async function resolves a Promise when finished. Sound-free. Never moves a number: it only shows them.

let override = null; // null = follow the OS; true = reduce; false = full motion

/** Settings override: setMotion('reduce'|'full'|'system'). */
export function setMotion(mode) { override = mode === 'reduce' ? true : mode === 'full' ? false : null; }
/** True when motion should be reduced (Settings override, else the OS preference). Safe in Node. */
export function reduced() {
  if (override !== null) return override;
  try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 16)));

/** Run a Web Animation if available; resolve on finish. Under reduced motion apply the last keyframe. */
function play(el, keyframes, opts) {
  if (!el) return Promise.resolve();
  if (reduced() || typeof el.animate !== 'function') {
    const last = keyframes[keyframes.length - 1] || {};
    for (const [k, v] of Object.entries(last)) if (k !== 'offset' && k !== 'easing') el.style[k] = v;
    return Promise.resolve();
  }
  const a = el.animate(keyframes, { fill: 'forwards', ...opts });
  return a.finished.then(() => undefined, () => undefined);
}

/** A soft pulse (new notification, unread marker). */
export function pulse(el) { return play(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out', fill: 'none' }); }
/** A short shake (a rejected action, a defeat: 2 px by default). Reduced motion: nothing. */
export function shake(el, px = 2) { if (reduced()) return Promise.resolve(); return play(el, [0, -px, px, -px, px, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 240, fill: 'none' }); }
/** Flip a card over (opportunity hand); swaps faces halfway via the `is-flipped` class. */
export async function flipCard(el) {
  if (!el) return;
  if (reduced()) { el.classList.toggle('is-flipped'); return; }
  await play(el, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(90deg)' }], { duration: 180, easing: 'ease-in', fill: 'none' });
  el.classList.toggle('is-flipped');
  await play(el, [{ transform: 'rotateY(-90deg)' }, { transform: 'rotateY(0deg)' }], { duration: 200, easing: 'ease-out', fill: 'none' });
}
/** A sheet arrives from 'top'|'bottom'|'left'|'right' (toasts, slips, dialogs): 160 ms, the default easing. */
export function slideIn(el, from = 'bottom', opts = {}) {
  const d = { top: [0, -16], bottom: [0, 16], left: [-24, 0], right: [24, 0] }[from] || [0, 16];
  return play(el, [{ opacity: 0, transform: `translate(${d[0]}px, ${d[1]}px)` }, { opacity: 1, transform: 'translate(0,0)' }], { duration: opts.ms || 160, easing: EASE });
}
/** The style bible's default easing and the stamp's thump. */
export const EASE = 'cubic-bezier(.2,.8,.2,1)';
export const THUMP = 'cubic-bezier(.3,1.5,.5,1)';

/** The spinning-newspaper drop (a fade under reduced motion). */
export function revealFrontPage(el) {
  if (!el) return Promise.resolve();
  if (reduced()) { el.style.opacity = '1'; el.style.transform = 'none'; return Promise.resolve(); }
  return play(el, [
    { opacity: 0, transform: 'scale(0.08) rotate(-720deg)' },
    { opacity: 1, transform: 'scale(1.06) rotate(-6deg)', offset: 0.78 },
    { opacity: 1, transform: 'scale(1) rotate(0deg)' },
  ], { duration: 900, easing: 'cubic-bezier(.2,.7,.2,1)' });
}

/**
 * Thump a stamp onto an element: appends the SVG string; it lands from 115 to 100 per cent in 140 ms
 * (opts.defeat adds a 2 px shake). The stamp is fully inked before and after: it is never invisible.
 */
export function stampOn(el, stampSvg, opts = {}) {
  if (!el) return Promise.resolve();
  const holder = (el.ownerDocument || document).createElement('div');
  holder.className = 'ap-stamp-holder';
  holder.innerHTML = stampSvg;
  el.appendChild(holder);
  if (reduced()) return Promise.resolve(holder);
  return play(holder, [{ transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 140, easing: THUMP })
    .then(() => (opts.defeat ? shake(el, 2) : undefined)).then(() => holder);
}

/** Count a number up (ledger lines, vote tallies). Resolves when done. */
export function countUp(el, from, to, opts = {}) {
  if (!el) return Promise.resolve();
  const fmt = opts.format || ((v) => String(Math.round(v)));
  if (reduced() || from === to) { el.textContent = fmt(to); return Promise.resolve(); }
  const ms = opts.ms || 1100;
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return new Promise((resolve) => {
    const step = () => {
      const t = Math.min(1, ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) / ms);
      const e = 1 - Math.pow(1 - t, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (t < 1) (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f) => setTimeout(f, 16))(step);
      else resolve();
    };
    step();
  });
}

/**
 * typeOut(el, textSoFar): typewriter-style streaming of GM text. Call it on every delta with the whole text so far;
 * it appends only the new part (with a blinking caret) and never re-types what is already shown.
 */
export function typeOut(el, textSoFar) {
  if (!el) return;
  const text = String(textSoFar || '');
  let span = el.querySelector(':scope > .ap-typed');
  if (!span) {
    el.textContent = '';
    span = (el.ownerDocument || document).createElement('span');
    span.className = 'ap-typed';
    el.appendChild(span);
    const caret = (el.ownerDocument || document).createElement('span');
    caret.className = 'ap-caret';
    caret.setAttribute('aria-hidden', 'true');
    el.appendChild(caret);
  }
  if (!text.startsWith(span.textContent)) span.textContent = '';
  span.textContent = text;
}
/** Remove the caret when streaming ends. */
export function typeDone(el) { const c = el && el.querySelector(':scope > .ap-caret'); if (c) c.remove(); }

/**
 * animateDivision(svgEl, division, { pace=1, onCount, signal }) -> Promise<{yeas, nays}>
 * Members rise in their places row by row: the yeas first, the Clerk's count ticking, then the nays; the result
 * banner (CARRIED / NEGATIVED) is stamped last. ≤ 8 s at pace 1; resolves at once under reduced motion or on abort (Skip).
 */
export async function animateDivision(svgEl, division, opts = {}) {
  const d = division || {};
  const result = d.result || { yeas: 0, nays: 0 };
  if (!svgEl) return result;
  const seatOf = new Map();
  svgEl.querySelectorAll('.ap-seat').forEach((g) => seatOf.set(g.getAttribute('data-mp'), g));
  const counters = { yeas: svgEl.querySelector('[data-count="yeas"]'), nays: svgEl.querySelector('[data-count="nays"]') };
  const tally = { yeas: 0, nays: 0 };
  svgEl.querySelectorAll('.ap-seat').forEach((g) => g.classList.remove('is-standing', 'is-yea', 'is-nay', 'is-counted'));
  const finish = () => {
    for (const ph of d.sequence || []) for (const row of ph.rows || []) for (const id of row) { const g = seatOf.get(id); if (g) g.classList.add('is-standing', ph.phase === 'yeas' ? 'is-yea' : 'is-nay'); }
    if (counters.yeas) counters.yeas.textContent = String(result.yeas);
    if (counters.nays) counters.nays.textContent = String(result.nays);
    banner(svgEl, d);
    return result;
  };
  if (reduced() || (opts.signal && opts.signal.aborted)) return finish();
  const rows = (d.sequence || []).reduce((a, ph) => a + (ph.rows || []).length, 0) || 1;
  const pace = opts.pace || 1;
  const per = Math.max(40, Math.min(320, (6500 / rows) / pace));
  for (const ph of d.sequence || []) {
    const key = ph.phase === 'yeas' ? 'yeas' : 'nays';
    for (const row of ph.rows || []) {
      if (opts.signal && opts.signal.aborted) return finish();
      for (const id of row) { const g = seatOf.get(id); if (g) g.classList.add('is-standing', key === 'yeas' ? 'is-yea' : 'is-nay'); }
      tally[key] += row.length;
      if (counters[key]) counters[key].textContent = String(tally[key]);
      if (opts.onCount) opts.onCount({ ...tally });
      await wait(per);
      // they sit again after being counted, as in the House
      for (const id of row) { const g = seatOf.get(id); if (g) g.classList.add('is-counted'); }
    }
    await wait(280 / pace);
  }
  await frame();
  return finish();
}

function banner(svgEl, d) {
  const g = svgEl.querySelector('.ap-division-banner');
  if (!g || !d.result) return;
  const passed = d.result.yeas > d.result.nays;
  const vb = (svgEl.getAttribute('viewBox') || '0 0 400 400').split(/\s+/).map(Number);
  const cx = vb[0] + vb[2] / 2, cy = vb[1] + vb[3] * 0.45;
  const col = passed ? '#2f7a3b' : '#b3262d';
  const word = passed ? 'CARRIED' : 'NEGATIVED';
  g.innerHTML = `<g class="ap-banner-stamp" transform="translate(${cx} ${cy}) rotate(-6)"><rect x="-110" y="-34" width="220" height="68" rx="6" fill="#f6f1e4" opacity="0.96" stroke="${col}" stroke-width="5"/><text y="6" text-anchor="middle" font-family="Archivo, 'Arial Black', sans-serif" font-weight="900" font-size="30" letter-spacing="3" fill="${col}">${word}</text><text y="24" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="10" fill="#3a2a1e">Yeas ${Number(d.result.yeas) || 0} · Nays ${Number(d.result.nays) || 0}</text></g>`;
  g.setAttribute('aria-label', `${word}: yeas ${d.result.yeas}, nays ${d.result.nays}`);
  if (!reduced()) play(g.firstElementChild, [{ opacity: 0, transform: `translate(${cx}px, ${cy}px) scale(2.2) rotate(-12deg)` }, { opacity: 1, transform: `translate(${cx}px, ${cy}px) scale(1) rotate(-6deg)` }], { duration: 360, easing: 'cubic-bezier(.3,1.4,.6,1)' });
}

/** Swing the heckle-meter needle to a new value (0–100). */
export function setHeckle(meterEl, value0to100) {
  const needle = meterEl && meterEl.querySelector('.ap-needle');
  if (!needle) return Promise.resolve();
  const v = Math.max(0, Math.min(100, Number(value0to100) || 0)) / 100;
  const a = -120 + 240 * v;
  const from = needle.style.getPropertyValue('--a') || needle.getAttribute('transform') || 'rotate(-120)';
  needle.setAttribute('transform', `rotate(${a.toFixed(1)})`);
  needle.style.setProperty('--a', `${a.toFixed(1)}deg`);
  if (reduced()) return Promise.resolve();
  const start = parseFloat(String(from).replace(/[^-\d.]/g, '')) || -120;
  return play(needle, [{ transform: `rotate(${start}deg)` }, { transform: `rotate(${a + 8}deg)`, offset: 0.7 }, { transform: `rotate(${a}deg)` }], { duration: 650, easing: 'ease-out' });
}

/** Reveal items one after another, 60 ms apart; at most 8 are staggered and the rest arrive with the eighth. */
export async function cascade(els, opts = {}) {
  const list = [...(els || [])];
  if (reduced()) { list.forEach((e) => { e.style.opacity = '1'; }); return; }
  const cap = opts.max || 8;
  for (let i = 0; i < list.length; i++) { slideIn(list[i], opts.from || 'bottom'); if (i < cap - 1) await wait(opts.gap || 60); }
}
