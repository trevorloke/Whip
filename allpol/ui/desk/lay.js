// Where things lie on the desk, and the light that falls on them. The stage is 1280 by 800 units, seen from straight
// above, and is scaled as a whole: a print is the same print on every wide screen. From 1152 pixels down there is no
// stage: the same things lie one under another on a page that scrolls (ui/styles/desk.css, "the desk from above").
// Reads and writes the page; holds no state of the game.

export const STAGE = Object.freeze({ w: 1280, h: 800, least: 0.9 });
/** Wide enough for the stage. Under it the smallest type of the stage would be smaller than 12 pixels. */
export const isStage = (win = globalThis) => win.innerWidth >= STAGE.w * STAGE.least;

// uneven on purpose: nobody lays photographs out with a ruler
const DROP = [6, 42, 0, 18, 48, 8], TURN = [-1.7, 1.2, -0.5, 1, -1.3, 0.7];
/**
 * seats(sides) → [{ x, y, r, w }]: where each of the people lies. sides: 'work' or 'home' for each, work first. Work
 * lies on the left, home on the right, and there is leather between them. Fewer people have more room, and wider slips.
 */
export function seats(sides) {
  const n = sides.length, from = 204, to = 1116, both = new Set(sides).size > 1, gap = both ? 28 : 0;
  if (!n) return [];
  const p = Math.min(212, (to - from - gap) / n), start = from + (to - from - gap - p * n) / 2;
  return sides.map((s, i) => ({ x: Math.round(start + i * p + (s === 'home' && both ? gap : 0)), y: DROP[i % 6], r: TURN[i % 6], w: Math.round(Math.min(188, p - 4)) }));
}

/** The stage's scale for a window, the room it leaves, and how much of the picture is seen. */
export function scaleFor(w, h, least = STAGE.least) {
  const s = Math.max(least, Math.min(w / STAGE.w, h / STAGE.h));
  return { s, w: w / s, h: Math.max(STAGE.h, h / s) };
}

const px = (v) => Number.parseFloat(v) || 0;
/** The place of an element inside `top`, without the turns and lifts that lie on it. */
function placeIn(el, top) {
  let x = 0, y = 0;
  for (let e = el; e && e !== top; e = e.offsetParent) { x += e.offsetLeft + (e === el ? 0 : e.clientLeft); y += e.offsetTop + (e === el ? 0 : e.clientTop); }
  return { x, y };
}

/**
 * lay(root): scale the stage to the window and give every sheet the piece of light that falls where it lies. Call it
 * after anything on the desk has moved, and when the window changes. Cheap: it reads once and then writes.
 */
export function lay(root, win = globalThis) {
  const view = root?.querySelector?.('.dk-view'), stage = view?.querySelector('.dk-stage');
  if (!stage) return null;
  const wide = isStage(win), w = view.clientWidth || win.innerWidth;
  let fit = null;
  if (wide) {
    fit = scaleFor(w, win.innerHeight);
    const pic = px(win.getComputedStyle(stage).getPropertyValue('--dk-w')) || STAGE.w;
    stage.style.setProperty('--s', fit.s.toFixed(5));
    stage.style.setProperty('--view-w', `${Math.ceil(fit.w)}px`);
    stage.style.setProperty('--view-h', `${Math.ceil(fit.h)}px`);
    stage.style.setProperty('--pic-w', `${Math.round(Math.min(pic, Math.max(STAGE.w, fit.w)))}px`);
    stage.classList.toggle('is-past', fit.w > pic + 1);
    // a long morning page may ask for more height than the window has: the view follows the sheet, and the page scrolls
    const foot = Math.max(0, ...[...stage.querySelectorAll(':scope > .dk-am-lay')].map((el) => el.offsetTop + el.offsetHeight));
    view.style.height = `${Math.floor(Math.max(fit.h, foot) * fit.s)}px`;
  } else {
    for (const k of ['--s', '--view-w', '--view-h', '--pic-w']) stage.style.removeProperty(k);
    stage.classList.remove('is-past');
    view.style.height = '';
  }
  // on a phone the picture is pushed up a little, so that the lamp takes less of the first screen
  const lift = wide ? 0 : px(win.getComputedStyle(stage).getPropertyValue('--lift'));
  const all = [...stage.querySelectorAll('.dk-sheet')];
  // under the end of the picture the paper keeps the light of its last hand's breadth
  const end = wide || !all.length ? Infinity : px(win.getComputedStyle(all[0]).backgroundSize.split(',').pop().trim().split(' ')[1]) || Infinity;
  const at = all.map((el) => {
    const over = !wide && el.closest('.dk-over');
    if (over) { const r = el.getBoundingClientRect(); return [el, r.left, r.top + 120]; }
    const p = placeIn(el, stage);
    return [el, p.x, Math.min(p.y - lift, end - el.offsetHeight - 4)];
  });
  for (const [el, x, y] of at) { el.style.setProperty('--x', `${Math.round(x)}px`); el.style.setProperty('--y', `${Math.round(y)}px`); }
  return fit;
}
