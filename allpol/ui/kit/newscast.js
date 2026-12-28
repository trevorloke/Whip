// Steps a newscast (art/news/newscast.js) through its slides: Previous, Play or Pause, Next, a pip per segment, and
// the script's items. Paused by default (no autoplay); playing advances a slide every few seconds, by the length of
// its script. Arrow keys step while the set has focus. Under reduced motion slides switch with no transition.
const timers = new WeakMap();

function show(cast, i) {
  const slides = [...cast.querySelectorAll('.sb-tv-slide')];
  if (!slides.length) return;
  const n = slides.length;
  const k = ((i % n) + n) % n;
  slides.forEach((s, j) => { s.hidden = j !== k; s.classList.toggle('is-on', j === k); });
  cast.dataset.at = String(k);
  // a key that has nowhere to go says so (it keeps the focus, so it is not taken out of the page)
  for (const [act, last] of [['tv-prev', 0], ['tv-next', n - 1]]) { const b = cast.querySelector(`[data-action="${act}"]`); if (b) { if (k === last) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled'); } }
  cast.querySelectorAll('.sb-pip').forEach((p, j) => { if (j === k) p.setAttribute('aria-current', 'step'); else p.removeAttribute('aria-current'); });
  cast.querySelectorAll('.sb-script > li').forEach((li, j) => { if (j === k) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
  // replay the bars on a graphic: they grow each time the slide comes up
  const gfx = slides[k].querySelector('.ui-gfx');
  if (gfx) { gfx.classList.remove('is-growing'); void gfx.offsetWidth; gfx.classList.add('is-growing'); }
}
const at = (cast) => Number(cast.dataset.at || 0);
function stop(cast) {
  clearTimeout(timers.get(cast));
  timers.delete(cast);
  const b = cast.querySelector('.sb-tv-play');
  if (b) { b.textContent = 'Play'; b.setAttribute('aria-pressed', 'false'); }
}
function dwell(cast) {
  const li = cast.querySelectorAll('.sb-script > li')[at(cast)];
  const words = (li?.textContent || '').split(/\s+/).length;
  return Math.min(14000, Math.max(5000, words * 90));
}
function play(cast) {
  const b = cast.querySelector('.sb-tv-play');
  if (b) { b.textContent = 'Pause'; b.setAttribute('aria-pressed', 'true'); }
  const tick = () => {
    const n = cast.querySelectorAll('.sb-tv-slide').length;
    if (at(cast) >= n - 1) { stop(cast); return; }
    show(cast, at(cast) + 1);
    timers.set(cast, setTimeout(tick, dwell(cast)));
  };
  timers.set(cast, setTimeout(tick, dwell(cast)));
}

/** Wire every newscast under root. Returns nothing; every control it renders is handled here. */
export function mountNewscasts(root) {
  for (const cast of root.querySelectorAll('[data-newscast]')) {
    if (cast.dataset.ready) continue;
    cast.dataset.ready = '1';
    show(cast, 0);
    cast.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action^="tv-"]');
      if (!btn || !cast.contains(btn)) return;
      e.preventDefault();
      const a = btn.dataset.action;
      if (a === 'tv-play') { if (timers.has(cast)) stop(cast); else play(cast); return; }
      stop(cast);
      if (a === 'tv-prev') show(cast, Math.max(0, at(cast) - 1));
      else if (a === 'tv-next') show(cast, Math.min(cast.querySelectorAll('.sb-tv-slide').length - 1, at(cast) + 1));
      else if (a === 'tv-go') {
        show(cast, Number(btn.dataset.seg) || 0);
        if (btn.classList.contains('sb-script-go')) cast.querySelector('.sb-tv')?.scrollIntoView?.({ block: 'nearest' });
      }
    });
    cast.querySelector('.sb-tv')?.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      if (e.target.closest('input, textarea, select')) return;
      e.preventDefault();
      stop(cast);
      const n = cast.querySelectorAll('.sb-tv-slide').length;
      show(cast, Math.max(0, Math.min(n - 1, at(cast) + (e.key === 'ArrowRight' ? 1 : -1))));
    });
  }
}
/** Stop any newscast that is playing (on navigation). */
export function stopNewscasts(root) { for (const cast of (root || document).querySelectorAll('[data-newscast]')) stop(cast); }
