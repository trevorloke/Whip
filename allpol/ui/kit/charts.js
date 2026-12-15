// Charts drawn at their real pixel width (style bible 4: nothing under 12px). A screen asks chartSlot(id, draw) for
// a placeholder holding the chart drawn at a guessed width; mountCharts(root) measures each [data-chart] slot and
// redraws it at the width it really has, and again whenever that width changes (a ResizeObserver), so an SVG label
// set at 12px is 12px on screen at 390 and at 1280.
const draws = new Map();
const seen = new WeakMap();
let ro = null;

/** chartSlot(id, draw(width) → html, { guess }) → the placeholder, drawn once at `guess` pixels wide. */
export function chartSlot(id, draw, { guess = 360 } = {}) {
  draws.set(id, draw);
  let html = '';
  try { html = draw(guess); } catch (e) { console.error(e); }
  return `<div class="ch-slot" data-chart="${String(id).replace(/[^\w-]/g, '')}">${html}</div>`;
}
function redraw(el) {
  const draw = draws.get(el.dataset.chart);
  if (!draw) return;
  const w = Math.floor(el.clientWidth);
  if (!w || Math.abs((seen.get(el) || 0) - w) < 4) return;
  seen.set(el, w);
  try { el.innerHTML = draw(w); } catch (e) { console.error(e); }
}
/** Measure and redraw every chart slot under root, and keep them at their width. */
export function mountCharts(root = document) {
  const els = [...root.querySelectorAll('[data-chart]')];
  if (!els.length) return;
  if (!ro && typeof ResizeObserver === 'function') ro = new ResizeObserver((entries) => { for (const e of entries) redraw(e.target); });
  for (const el of els) { redraw(el); ro?.observe(el); }
}
