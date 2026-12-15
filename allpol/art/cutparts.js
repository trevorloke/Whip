// The drawing helpers every cut is made from (art/cuts.js, art/cutwide.js, art/cutplaces.js): rectangles, paths,
// lines, circles, window grids, crowds seen from behind and trees, as SVG strings in the caller's colours. Pure
// string functions; numbers are rounded to one decimal so the markup stays small.

export const CUT_INK = '#1B1A17';
export const CUT_PAPER = '#FBF8EF';

export const n = (v) => (Math.round(v * 10) / 10).toString();
export const R = (x, y, w, h, f) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${f}"/>`;
export const Pa = (d, f) => `<path d="${d}" fill="${f}"/>`;
export const L = (d, c, w = 2) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="square"/>`;
export const C = (cx, cy, r, f) => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${f}"/>`;
/** A grid of windows (arched when `arch`). */
export function Wn(x, y, cols, rows, dx, dy, w, h, f, arch = false) {
  let s = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const X = x + c * dx, Y = y + r * dy;
    s += arch ? `<path d="M${n(X)},${n(Y + h)} V${n(Y + w / 2)} A${n(w / 2)},${n(w / 2)} 0 0 1 ${n(X + w)},${n(Y + w / 2)} V${n(Y + h)}Z" fill="${f}"/>` : R(X, Y, w, h, f);
  }
  return s;
}
/** A row of small figures seen from behind (heads and shoulders only, no faces). */
export function crowd(x0, x1, y, k, f, step = 9) {
  let s = '';
  for (let x = x0, i = 0; x < x1; x += step, i++) {
    const h = 10 + ((i * 7) % 5);
    s += C(x, y - h - 4, 3.2, f) + Pa(`M${n(x - 4.5)},${n(y)} V${n(y - h + 2)} Q${n(x)},${n(y - h - 2)} ${n(x + 4.5)},${n(y - h + 2)} V${n(y)}Z`, f);
  }
  return s;
}
/** A conifer. */
export const tree = (x, y, h, f) => Pa(`M${n(x)},${n(y - h)} L${n(x + h * 0.28)},${n(y)} H${n(x - h * 0.28)}Z`, f);
/** A round deciduous tree. */
export const bush = (x, y, r, f) => C(x, y - r, r, f) + R(x - 1.5, y - r * 0.4, 3, r * 0.4, f);
/** A small stable pseudo-random number in [0, 1) from an integer (the same drawing on every machine). */
export const rnd = (i) => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

// ------------------------------------------------------------------------------------------------ the Peace Tower
/**
 * The Peace Tower, centred on x = 0 with its foot at y = 0, drawn upward, 1 unit = 1 px at scale 1 (about 150 tall).
 * Returns { body, roof, light, face, flag, shadow } path data so each caller fills them in its own two colours:
 * body = the shaft, turrets and belfry; roof = the copper roof; light = windows and the belfry openings;
 * face = the clock dial; flag = the flag on its pole; shadow = the right-hand face in shade.
 */
export function peaceTower() {
  const body = 'M-13,0 V-88 H-15 V-96 H-13 V-108 L-15,-108 L-15,-114 L15,-114 L15,-108 L13,-108 V-96 H15 V-88 H13 V0 Z'
    + ' M-17,-114 L-17,-118 L-14,-124 L-11,-118 L-11,-114 Z M11,-114 L11,-118 L14,-124 L17,-118 L17,-114 Z';
  const roof = 'M-12,-114 L-2,-146 H2 L12,-114 Z';
  const light = 'M-8,-80 h5 v14 h-5Z M3,-80 h5 v14 h-5Z M-8,-56 h5 v12 h-5Z M3,-56 h5 v12 h-5Z M-8,-34 h5 v12 h-5Z M3,-34 h5 v12 h-5Z M-6,-12 a6,6 0 0 1 12,0 v12 h-12Z';
  const face = 'M0,-107 m-6,0 a6,6 0 1 0 12,0 a6,6 0 1 0 -12,0Z';
  const hands = 'M0,-107 V-111 M0,-107 L3,-105';
  const flag = 'M-0.6,-146 V-158 H0.6 V-146Z M0.6,-158 H10 V-152 H0.6Z';
  const shadow = 'M4,0 V-88 H13 V0Z M0,-146 H2 L12,-114 H0Z';
  return { body, roof, light, face, hands, flag, shadow };
}

/** The tower as one SVG group in two inks: `ink` for the stone, `paper` for windows and dial, `roof` for the copper. */
export function towerGroup({ ink = CUT_INK, paper = CUT_PAPER, roof = null, flag = null, shade = null } = {}) {
  const t = peaceTower();
  return `<g><path d="${t.body}" fill="${ink}"/>${shade ? `<path d="${t.shadow}" fill="${shade}"/>` : ''}<path d="${t.roof}" fill="${roof || ink}"/><path d="${t.light}" fill="${paper}"/><path d="${t.face}" fill="${paper}"/><path d="${t.hands}" stroke="${ink}" stroke-width="1.2" fill="none"/><path d="${t.flag}" fill="${flag || ink}"/></g>`;
}

