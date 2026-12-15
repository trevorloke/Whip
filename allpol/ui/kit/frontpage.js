// Evening out a front page once it is laid out (batch 5): the lead runs to the foot of the page and the column beside
// it never leaves a blank third. The art kit (art/news/frontpage.js) places the Inside index and the poll box at the
// foot of the lead and the cartoon, columns and letters in the rail, every one of them marked .np-move. Here, with
// real heights, those pieces move to whichever column is shorter, one at a time, a move kept only when it brings the
// two feet closer; then the lead's body takes a third column, or the rail widens, if a gap is still left.
// Nothing is created or removed, and nothing moves on a one-column (phone) page.

const GAP = 100;

function heights(lead, side) {
  return [lead.getBoundingClientRect().height, side.getBoundingClientRect().height];
}

// the layouts tried, lead to rail: the house style's own first, then wider and narrower leads
const LAYOUTS = [null, [2, 1], [3, 1], [1, 1], [5, 4]];

/** Move the movable pieces between the two columns, one at a time, while that brings the feet closer. */
function settle(grid, lead, side, foot) {
  const put = (box, el) => { const after = [...box.children].find((c) => c.classList.contains('np-move') && +c.dataset.npOrder > +el.dataset.npOrder); box.insertBefore(el, after || null); };
  let [lh, sh] = heights(lead, side);
  for (let i = 0; i < 12 && Math.abs(sh - lh) > GAP / 2; i++) {
    const fromSide = sh > lh;
    const pool = fromSide ? [...side.querySelectorAll(':scope > .np-move')] : [...foot.querySelectorAll(':scope > .np-move')];
    let moved = false;
    for (const el of pool.reverse()) {
      const home = el.parentNode, next = el.nextSibling;
      put(fromSide ? foot : side, el);
      const [l2, s2] = heights(lead, side);
      if (Math.abs(s2 - l2) < Math.abs(sh - lh)) { lh = l2; sh = s2; moved = true; break; }
      home.insertBefore(el, next);
    }
    if (!moved) break;
  }
  return sh - lh;
}
function apply(grid, lead, layout, body3, picWide = false) {
  lead.classList.toggle('np-picwide', !!picWide);
  if (layout) grid.style.setProperty('--np-cols', `minmax(0, ${layout[0]}fr) minmax(0, ${layout[1]}fr)`); else grid.style.removeProperty('--np-cols');
  grid.classList.toggle('np-layout', !!layout);
  lead.classList.toggle('np-body3', !!body3);
}

/** Even out one front page. Returns the gap left (rail minus lead, px). */
export function balanceFrontPage(grid) {
  const lead = grid?.querySelector(':scope > .ap-fp-lead');
  const side = grid?.querySelector(':scope > .ap-fp-side');
  if (!lead || !side) return 0;
  apply(grid, lead, null, false, false);
  const foot = lead.querySelector('.np-foot');
  const twoCols = getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length > 1;
  if (!twoCols || !foot) return 0;
  // every movable piece keeps its place in reading order wherever it goes; each trial starts from the printed order
  const items = [...grid.querySelectorAll('.np-move')];
  items.forEach((el, i) => { if (el.dataset.npOrder == null) el.dataset.npOrder = String(i); el.dataset.npHome ||= el.parentNode === foot ? 'foot' : 'side'; });
  const reset = () => { for (const el of [...items].sort((a, b) => a.dataset.npOrder - b.dataset.npOrder)) (el.dataset.npHome === 'foot' ? foot : side).appendChild(el); };
  const wide = grid.getBoundingClientRect().width >= 700;
  let best = null;
  for (const layout of LAYOUTS) {
    for (const body3 of wide && (!layout || layout[0] >= 2 * layout[1]) ? [false, true] : [false]) {
      reset(); apply(grid, lead, layout, body3);
      const gap = settle(grid, lead, side, foot);
      if (!best || Math.abs(gap) < Math.abs(best.gap) - 8) best = { layout, body3, gap };
      if (Math.abs(gap) <= GAP / 2) break;
    }
    if (best && Math.abs(best.gap) <= GAP / 2) break;
  }
  // still a long lead beside a short rail: the picture takes a wider, shallower frame (2:1)
  if (best.gap < -GAP / 2 && lead.querySelector('.np-pic')) {
    reset(); apply(grid, lead, best.layout, best.body3, true);
    const gap = settle(grid, lead, side, foot);
    if (Math.abs(gap) < Math.abs(best.gap)) best = { ...best, gap, picWide: true };
  }
  reset(); apply(grid, lead, best.layout, best.body3, best.picWide);
  return Math.round(settle(grid, lead, side, foot));
}

let bound = false;
/** Even out every front page under root now, after the fonts arrive, and when the window is resized. */
export function balanceFrontPages(root = document) {
  const run = () => root.querySelectorAll?.('[data-fp-grid]').forEach((g) => balanceFrontPage(g));
  run();
  document.fonts?.ready?.then(run).catch(() => {});
  if (!bound && typeof window !== 'undefined') {
    bound = true;
    let t = 0;
    window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => document.querySelectorAll('[data-fp-grid]').forEach((g) => balanceFrontPage(g)), 150); });
  }
}
