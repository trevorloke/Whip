// Cuts (style bible 8 and 10): small two-colour letterpress drawings of real places, made in code. One recipe for
// every cut: a spot-tint ground, a two-band dot-screen sky, the place drawn in ink and paper-white with one dot-tint
// shadow, a 1px keyline. The drawing sits on a 300×200 board with its subject in the middle (x 70–230, y 25–175), so
// the same cut fills a 2:1 banner, a 3:2 card, a 4:5 cover or a 28px square by slicing. Pure string functions; no
// text is ever drawn. Grounds: a spot tint (paper stock), 'newsprint' (wire slots: greys only) and 'cartoon' (ink on
// white). Every cut is a stock artefact: ink on light paper in both looks.
import { esc } from './util.js';

export const CUT_INK = '#1B1A17';
export const CUT_PAPER = '#FBF8EF';
/** The spot tints of the style bible (ink only on them). */
export const TINTS = { blue: '#9DB7DE', red: '#E8A59C', green: '#A9C9B0', ochre: '#E5C777' };
const GROUNDS = { newsprint: '#E9E2CF', cartoon: '#FFFFFF' };
/** The four dot screens: radius on a 7px grid turned 45 degrees. */
export const DOTS = [1, 1.7, 2.5, 3.3];

let seq = 0;
/** The four dot patterns as shared <defs>, ids prefixed with `uid`. */
export function dotDefs(uid, color = CUT_INK) {
  return `<defs>${DOTS.map((r, i) => `<pattern id="${uid}d${i + 1}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="3.5" cy="3.5" r="${r}" fill="${color}"/></pattern>`).join('')}</defs>`;
}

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

// ------------------------------------------------------------------------------------------------ the recipe
// Drawing helpers: every place is made from these, in ink (I), paper (W), the tint (T) and the shadow screen (S).
const n = (v) => (Math.round(v * 10) / 10).toString();
const R = (x, y, w, h, f) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${f}"/>`;
const Pa = (d, f) => `<path d="${d}" fill="${f}"/>`;
const L = (d, c, w = 2) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="square"/>`;
const C = (cx, cy, r, f) => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${f}"/>`;
/** A grid of windows. */
function Wn(x, y, cols, rows, dx, dy, w, h, f, arch = false) {
  let s = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const X = x + c * dx, Y = y + r * dy;
    s += arch ? `<path d="M${n(X)},${n(Y + h)} V${n(Y + w / 2)} A${n(w / 2)},${n(w / 2)} 0 0 1 ${n(X + w)},${n(Y + w / 2)} V${n(Y + h)}Z" fill="${f}"/>` : R(X, Y, w, h, f);
  }
  return s;
}
/** A row of small figures seen from behind (heads and shoulders only, no faces). */
function crowd(x0, x1, y, k, f, step = 9) {
  let s = '';
  for (let x = x0, i = 0; x < x1; x += step, i++) {
    const h = 10 + ((i * 7) % 5);
    s += C(x, y - h - 4, 3.2, f) + Pa(`M${n(x - 4.5)},${n(y)} V${n(y - h + 2)} Q${n(x)},${n(y - h - 2)} ${n(x + 4.5)},${n(y - h + 2)} V${n(y)}Z`, f);
  }
  return s;
}
/** A conifer. */
const tree = (x, y, h, f) => Pa(`M${n(x)},${n(y - h)} L${n(x + h * 0.28)},${n(y)} H${n(x - h * 0.28)}Z`, f);
/** A round deciduous tree. */
const bush = (x, y, r, f) => C(x, y - r, r, f) + R(x - 1.5, y - r * 0.4, 3, r * 0.4, f);

/** The Centre Block, wings out to ±w around the tower at x, foot at y. */
function centreBlock(k, x = 150, y = 150, w = 112, opts = {}) {
  const { I, W, S, T } = k;
  let s = '';
  // the long front, its mansard roof and pavilions
  s += R(x - w, y - 40, w * 2, 40, I);
  s += Pa(`M${x - w},${y - 40} L${x - w + 6},${y - 50} H${x + w - 6} L${x + w},${y - 40}Z`, opts.roof || I);
  for (const px of [x - w, x - w * 0.55, x + w * 0.55 - 16, x + w - 16]) s += R(px, y - 54, 16, 54, I) + Pa(`M${px},${y - 54} L${px + 8},${y - 66} L${px + 16},${y - 54}Z`, opts.roof || I);
  // the shade of the east wing goes under its windows, so both wings' windows read the same
  s += R(x + 4, y - 40, w - 4, 40, S);
  s += Wn(x - w + 22, y - 34, Math.floor((w - 40) / 10), 2, 10, 16, 4, 10, opts.lit || W, true);
  s += Wn(x + 22, y - 34, Math.floor((w - 40) / 10), 2, 10, 16, 4, 10, opts.lit || W, true);
  s += `<g transform="translate(${x},${y}) scale(${opts.scale || 0.84})">${towerGroup({ ink: I, paper: opts.lit || W, roof: opts.copper || W, flag: opts.flag || W, shade: S })}</g>`;
  return s;
}

// ------------------------------------------------------------------------------------------------ the places
// Each returns the inner drawing for the 300×200 board. k = { I ink, W paper, T tint, S shadow url, D1 light screen }.
const PLACES = {
  hill: (k) => centreBlock(k, 150, 160) + R(0, 160, 300, 40, k.W) + Pa('M0,170 Q80,162 150,172 T300,168 V200 H0Z', k.T) + bush(30, 160, 14, k.I) + bush(272, 160, 12, k.I),
  corridor: (k) => R(40, 20, 220, 150, k.W) + Pa('M40,20 L110,70 V140 L40,170Z', k.S) + Pa('M260,20 L190,70 V140 L260,170Z', k.I) + Pa('M110,70 H190 V140 H110Z', k.T) + Pa('M130,140 V96 A20,20 0 0 1 170,96 V140Z', k.I) + Wn(52, 50, 3, 1, 18, 0, 8, 30, k.T, true) + L('M40,170 L110,140 M260,170 L190,140', k.I, 2),
  chamber: (k) => R(20, 30, 260, 140, k.T) + Pa('M150,40 L134,62 H166Z', k.I) + R(136, 62, 28, 30, k.I) + R(142, 70, 16, 22, k.W)
    + [0, 1, 2, 3].map((i) => Pa(`M${30 + i * 8},${108 + i * 16} L${120 - i * 4},${100 + i * 8} V${106 + i * 8} L${30 + i * 8},${116 + i * 16}Z`, k.I) + Pa(`M${270 - i * 8},${108 + i * 16} L${180 + i * 4},${100 + i * 8} V${106 + i * 8} L${270 - i * 8},${116 + i * 16}Z`, k.I)).join('')
    + Pa('M120,100 L180,100 L210,170 H90Z', k.W) + Wn(40, 40, 3, 1, 24, 0, 10, 40, k.W, true) + Wn(212, 40, 3, 1, 24, 0, 10, 40, k.W, true) + R(150, 30, 130, 140, k.S),
  'red-chamber': (k) => R(20, 30, 260, 140, k.T) + R(20, 30, 260, 20, k.I) + Wn(28, 34, 13, 1, 20, 0, 12, 12, k.W) + Pa('M150,58 L128,80 H172Z', k.I) + R(132, 80, 36, 40, k.I) + R(140, 88, 20, 32, k.W) + R(36, 66, 40, 30, k.I) + R(224, 66, 40, 30, k.I)
    + [0, 1, 2].map((i) => R(26 + i * 10, 120 + i * 16, 90 - i * 6, 8, k.I) + R(184 + i * 4, 120 + i * 16, 90 - i * 6, 8, k.I)).join('') + R(150, 30, 130, 140, k.S),
  'oak-door': (k) => R(30, 25, 240, 150, k.W) + Wn(30, 25, 12, 8, 20, 18, 19, 17, k.T) + Pa('M108,170 V80 A42,42 0 0 1 192,80 V170Z', k.I) + Pa('M116,166 V84 A34,34 0 0 1 146,50.5 V166Z M154,166 V50.5 A34,34 0 0 1 184,84 V166Z', k.S) + C(146, 118, 3, k.W) + C(154, 118, 3, k.W) + R(108, 166, 84, 4, k.T) + R(210, 140, 50, 8, k.I) + R(214, 148, 4, 22, k.I) + R(252, 148, 4, 22, k.I),
  'mansard-block': (k) => R(40, 80, 220, 72, k.I) + Pa('M34,80 L52,44 H248 L266,80Z', k.T) + Wn(64, 52, 9, 1, 20, 0, 8, 14, k.I, true) + Wn(52, 90, 10, 3, 20, 18, 8, 11, k.W) + Pa('M138,152 V128 A12,12 0 0 1 162,128 V152Z', k.W) + R(150, 80, 110, 72, k.S) + R(0, 152, 300, 48, k.W) + L('M0,164 H300', k.I, 2),
  street: (k) => Pa('M0,60 H90 V150 H0Z', k.I) + Pa('M0,44 L45,30 L90,44Z', k.T) + Wn(10, 70, 4, 3, 20, 22, 8, 12, k.W) + Pa('M210,56 H300 V150 H210Z', k.I) + Pa('M210,56 L255,40 L300,56Z', k.T) + Wn(220, 66, 4, 3, 20, 22, 8, 12, k.W) + R(210, 56, 90, 94, k.S)
    + Pa('M90,150 L130,100 H170 L210,150Z', k.W) + R(146, 104, 8, 6, k.I) + Pa('M104,142 h26 v-8 l-4,-6 h-18 l-4,6Z', k.I) + C(110, 143, 3, k.I) + C(126, 143, 3, k.I) + R(98, 90, 2, 60, k.I) + C(99, 88, 4, k.I) + R(200, 90, 2, 60, k.I) + C(201, 88, 4, k.I) + R(0, 150, 300, 50, k.T),
  'press-desks': (k) => R(20, 30, 260, 70, k.T) + Wn(120, 36, 1, 1, 0, 0, 60, 56, k.W, true) + [0, 1, 2].map((i) => R(30 + i * 90, 112, 74, 10, k.I) + R(34 + i * 90, 122, 4, 38, k.I) + R(96 + i * 90, 122, 4, 38, k.I) + R(46 + i * 90, 98, 28, 14, k.W) + R(48 + i * 90, 100, 24, 4, k.I) + L(`M${80 + i * 90},70 V88`, k.I, 1.5) + Pa(`M${70 + i * 90},98 L${80 + i * 90},86 L${90 + i * 90},98Z`, k.I)).join('') + R(150, 100, 150, 70, k.S) + R(0, 160, 300, 40, k.W),
  'lamp-street': (k) => Pa('M0,50 H120 V150 H0Z', k.I) + Wn(10, 60, 5, 3, 22, 26, 10, 16, k.T) + Pa('M180,40 H300 V150 H180Z', k.I) + Wn(190, 50, 5, 4, 22, 24, 10, 14, k.T) + R(180, 40, 120, 110, k.S) + Pa('M120,150 L140,90 H160 L180,150Z', k.W)
    + [70, 150, 230].map((x) => R(x - 1.5, 96, 3, 58, k.I) + Pa(`M${x - 7},96 h14 l-3,-12 h-8Z`, k.I) + R(x - 3, 86, 6, 8, k.W)).join('') + R(0, 150, 300, 50, k.W) + L('M0,152 H300', k.I, 2),
  booth: (k) => R(20, 30, 260, 140, k.T) + Pa('M40,170 V60 Q40,40 60,40 H110 V170Z', k.I) + Pa('M190,170 V40 H240 Q260,40 260,60 V170Z', k.I) + R(110, 112, 80, 8, k.W) + R(146, 120, 8, 50, k.I) + Pa('M126,112 h12 v-10 h-12Z M162,112 h12 v-10 h-12Z', k.W) + L('M138,106 q5,0 5,4 M174,106 q5,0 5,4', k.W, 1.5) + Pa('M146,60 h8 l8,24 h-24Z', k.W) + R(149, 84, 2, 28, k.I) + R(190, 40, 70, 130, k.S),
  bank: (k) => R(60, 60, 180, 12, k.I) + Pa('M54,60 L150,26 L246,60Z', k.I) + Pa('M78,56 L150,34 L222,56Z', k.T) + [0, 1, 2, 3, 4, 5].map((i) => R(72 + i * 30, 74, 10, 58, k.I)).join('') + R(60, 132, 180, 6, k.I) + R(50, 138, 200, 6, k.I) + R(40, 144, 220, 6, k.I) + R(150, 60, 90, 90, k.S) + R(0, 150, 300, 50, k.W),
  court: (k) => R(50, 90, 200, 60, k.I) + Pa('M44,90 L64,46 H236 L256,90Z', k.T) + Pa('M120,46 L150,14 L180,46Z', k.T) + Wn(70, 96, 8, 2, 22, 24, 9, 16, k.W) + R(138, 120, 24, 30, k.W) + R(40, 150, 220, 6, k.I) + R(24, 20, 2, 130, k.I) + R(272, 20, 2, 130, k.I) + R(26, 20, 14, 9, k.I) + R(274, 20, 14, 9, k.I) + R(150, 46, 100, 104, k.S) + R(0, 156, 300, 44, k.W),
  terminal: (k) => R(20, 110, 200, 40, k.I) + R(20, 104, 200, 6, k.T) + Wn(28, 116, 9, 1, 21, 0, 16, 20, k.W) + R(236, 60, 14, 90, k.I) + Pa('M226,60 H260 L254,44 H232Z', k.T) + R(230, 48, 26, 8, k.W) + R(0, 150, 300, 50, k.W) + Pa('M60,140 h130 q14,0 14,-8 h-130Z', k.I) + Pa('M110,138 l40,-14 h12 l-30,14Z M180,132 l10,-26 h8 l-4,26Z', k.I) + Wn(78, 132, 10, 1, 10, 0, 4, 3, k.W) + R(20, 110, 200, 40, k.S),
  gate: (k) => R(0, 150, 300, 50, k.W) + Pa('M150,150 L120,200 H180Z', k.T) + R(90, 56, 20, 94, k.I) + R(190, 56, 20, 94, k.I) + Pa('M86,56 h28 l-4,-10 h-20Z M186,56 h28 l-4,-10 h-20Z', k.I) + C(100, 40, 6, k.I) + C(200, 40, 6, k.I)
    + Array.from({ length: 9 }, (_, i) => R(112 + i * 9.5, 70, 2, 80, k.I)).join('') + L('M110,72 Q150,52 190,72 M110,98 H190', k.I, 2.5) + R(130, 120, 40, 2, k.I) + Pa('M240,120 h40 v-22 l-20,-12 l-20,12Z', k.T) + R(200, 56, 10, 94, k.S) + bush(40, 150, 18, k.I) + bush(270, 150, 14, k.I),
  'ballot-boxes': (k) => R(20, 30, 260, 92, k.T) + Wn(40, 40, 4, 1, 64, 0, 28, 50, k.W) + R(30, 122, 240, 8, k.I) + R(40, 130, 4, 40, k.I) + R(256, 130, 4, 40, k.I) + [0, 1, 2, 3, 4].map((i) => R(48 + i * 44, 90, 34, 32, k.W) + R(48 + i * 44, 90, 34, 32, 'none') + L(`M${48 + i * 44},90 h34 v32 h-34Z`, k.I, 2) + R(58 + i * 44, 94, 14, 2, k.I)).join('') + R(150, 90, 120, 32, k.S),
  bar: (k) => R(20, 30, 260, 140, k.T) + R(40, 40, 220, 4, k.I) + R(40, 66, 220, 4, k.I) + Wn(46, 46, 14, 1, 15, 0, 6, 20, k.I) + Wn(50, 54, 7, 1, 30, 0, 4, 12, k.W) + R(30, 108, 240, 10, k.I) + R(40, 118, 220, 52, k.I) + [0, 1, 2, 3, 4].map((i) => C(70 + i * 40, 128, 8, k.W) + R(68 + i * 40, 136, 4, 34, k.W)).join('') + R(150, 108, 120, 62, k.S),
  'station-hall': (k) => R(20, 26, 260, 144, k.W) + Wn(40, 40, 3, 1, 84, 0, 52, 90, k.T, true) + [0, 1, 2, 3].map((i) => R(30 + i * 80, 26, 16, 144, k.I) + R(26 + i * 80, 26, 24, 8, k.I)).join('') + Wn(30, 26, 16, 1, 16, 0, 12, 6, k.T) + R(80, 140, 140, 6, k.I) + R(86, 146, 4, 24, k.I) + R(210, 146, 4, 24, k.I) + R(150, 26, 130, 144, k.S),
  rotunda: (k) => R(20, 30, 260, 140, k.T) + Pa('M60,170 V90 A90,60 0 0 1 240,90 V170Z', k.I) + R(140, 22, 20, 18, k.I) + Pa('M140,22 L150,10 L160,22Z', k.I) + Wn(72, 96, 8, 3, 20, 24, 12, 18, k.W) + Pa('M140,170 v-26 a10,10 0 0 1 20,0 v26Z', k.W) + C(150, 136, 6, k.W) + Pa('M60,90 A90,60 0 0 1 150,30 V170 H60Z', 'none') + Pa('M150,30 A90,60 0 0 1 240,90 V170 H150Z', k.S),
  'office-desk': (k) => R(20, 30, 260, 140, k.T) + Pa('M190,30 h60 v90 h-60Z', k.W) + Pa('M196,120 V60 A24,24 0 0 1 244,60 V120Z', k.T) + Pa('M206,120 l8,-36 l8,20 l8,-30 l8,46Z', k.I) + R(30, 112, 160, 10, k.I) + R(36, 122, 40, 48, k.I) + R(160, 122, 6, 48, k.I) + R(52, 84, 4, 28, k.I) + Pa('M40,84 h28 l-6,-14 h-16Z', k.I) + R(96, 96, 44, 16, k.W) + L('M96,104 h44', k.I, 1.5) + Pa('M146,112 h26 l-4,-10 h-18Z', k.I) + R(36, 122, 40, 48, k.S),
  storefront: (k) => R(30, 40, 240, 110, k.I) + R(30, 40, 240, 16, k.T) + R(44, 66, 130, 70, k.W) + R(190, 66, 40, 84, k.T) + C(224, 110, 2.5, k.I) + R(52, 74, 114, 14, k.T) + R(60, 110, 40, 4, k.I) + R(64, 114, 3, 22, k.I) + R(94, 114, 3, 22, k.I) + R(240, 40, 30, 110, k.S) + R(0, 150, 300, 50, k.W) + Pa('M60,170 h80 q12,0 12,-10 l-14,-10 h-60 l-12,10Z', k.I) + C(80, 172, 6, k.I) + C(126, 172, 6, k.I) + Wn(80, 154, 3, 1, 18, 0, 12, 6, k.W),
  'phone-table': (k) => R(20, 30, 260, 140, k.T) + R(180, 40, 80, 56, k.W) + [[196, 54], [224, 70], [240, 50], [210, 82]].map(([x, y]) => C(x, y, 3, k.I)).join('') + R(30, 112, 240, 8, k.I) + R(40, 120, 4, 50, k.I) + R(256, 120, 4, 50, k.I) + [0, 1, 2, 3].map((i) => Pa(`M${50 + i * 54},112 v-6 h24 v6Z`, k.I) + Pa(`M${50 + i * 54},104 q12,-10 24,0Z`, k.I)).join('') + R(44, 140, 30, 30, k.W) + L('M44,140 h30 v30 h-30Z', k.I, 2) + R(150, 112, 120, 58, k.S),
  fireplace: (k) => R(20, 30, 260, 140, k.T) + Wn(200, 44, 2, 1, 30, 0, 22, 70, k.W, true) + R(70, 60, 100, 10, k.I) + R(76, 70, 88, 100, k.I) + Pa('M96,170 V110 A24,24 0 0 1 144,110 V170Z', k.W) + Pa('M108,170 q12,-30 24,0Z', k.T) + R(84, 40, 72, 20, k.W) + L('M84,40 h72 v20 h-72Z', k.I, 2) + Pa('M196,170 v-40 q0,-14 16,-14 h20 q16,0 16,14 v40Z', k.I) + R(120, 60, 50, 110, k.S),
  horseshoe: (k) => R(20, 30, 260, 140, k.T) + R(120, 44, 60, 40, k.W) + R(144, 50, 12, 28, k.T) + R(140, 84, 20, 20, k.I) + Pa('M50,170 V120 A100,46 0 0 1 250,120 V170 H226 V124 A76,30 0 0 0 74,124 V170Z', k.I) + Wn(70, 108, 9, 1, 19, 0, 3, 8, k.W) + R(150, 84, 130, 86, k.S),
  legislature: (k) => R(40, 100, 220, 50, k.I) + Pa('M110,100 V80 H190 V100Z', k.I) + Pa('M116,80 A34,40 0 0 1 184,80Z', k.T) + R(146, 32, 8, 10, k.I) + Pa('M146,32 L150,24 L154,32Z', k.I) + Wn(54, 108, 10, 2, 20, 18, 8, 11, k.W, true) + Pa('M126,150 v-30 h48 v30Z', k.W) + Wn(132, 122, 4, 1, 10, 0, 4, 26, k.I) + R(150, 80, 110, 70, k.S) + R(0, 150, 300, 50, k.W) + Pa('M150,150 Q120,176 60,200 H240 Q180,176 150,150Z', k.T),
  'stacking-chairs': (k) => R(20, 30, 260, 140, k.T) + R(90, 44, 120, 30, k.W) + R(30, 104, 240, 10, k.I) + R(128, 78, 44, 26, k.I) + [0, 1, 2].map((r) => Array.from({ length: 7 }, (_, i) => { const x = 44 + i * 32 + r * 6, y = 134 + r * 14; return Pa(`M${x},${y} v-24 h12 v12 h-9 v3 h14 v9 h-3 v-6 h-11 v6Z`, k.I); }).join('')).join('') + R(150, 104, 130, 66, k.S),
  boardroom: (k) => R(20, 30, 260, 140, k.W) + Wn(30, 36, 6, 1, 42, 0, 38, 80, k.T) + Pa('M40,116 V70 H64 V116 H76 V48 H100 V116 H116 V84 H140 V116 H160 V40 H180 V116 H196 V76 H220 V116 H236 V60 H258 V116Z', k.I) + Wn(30, 36, 6, 1, 42, 0, 2, 80, k.W) + Pa('M60,140 L110,118 H190 L240,140Z', k.I) + [0, 1, 2].map((i) => R(78 + i * 50, 140, 14, 30, k.I) + R(82 + i * 50, 106, 6, 12, k.I)).join('') + R(150, 116, 90, 24, k.S),
  wharf: (k) => R(0, 120, 300, 80, k.T) + Pa('M0,120 V96 L40,84 L100,92 L160,70 L230,90 L300,80 V120Z', k.I) + [[40, 92], [86, 96], [176, 82], [216, 92]].map(([x, y]) => R(x, y - 16, 22, 16, k.W) + Pa(`M${x - 2},${y - 16} l13,-10 l13,10Z`, k.I) + R(x + 8, y - 10, 5, 6, k.I)).join('') + R(126, 66, 10, 18, k.W) + Pa('M126,66 l5,-14 l5,14Z', k.W)
    + R(20, 140, 180, 8, k.W) + Wn(24, 148, 9, 1, 20, 0, 3, 20, k.I) + Pa('M210,150 h60 l-8,12 h-46Z', k.I) + R(232, 128, 3, 22, k.I) + R(236, 140, 14, 10, k.W) + L('M0,176 q20,-4 40,0 t40,0 t40,0 t40,0 t40,0 t40,0 t40,0 t40,0', k.W, 2) + R(0, 150, 300, 50, k.S),
  spire: (k) => R(0, 150, 300, 50, k.W) + Pa('M0,166 H300 V200 H0Z', k.T) + R(130, 78, 40, 72, k.I) + Pa('M130,78 L150,62 L170,78Z', k.I) + R(144, 44, 12, 18, k.I) + Pa('M144,44 L150,8 L156,44Z', k.T) + R(149, 2, 2, 8, k.I) + Pa('M140,150 v-20 a10,10 0 0 1 20,0 v20Z', k.W) + C(150, 98, 7, k.W)
    + [[40, 118], [210, 122], [248, 116]].map(([x, y]) => R(x, y, 34, 32, k.I) + Pa(`M${x - 3},${y} L${x + 17},${y - 18} L${x + 37},${y}Z`, k.I) + R(x + 6, y + 8, 6, 8, k.W) + R(x + 22, y + 8, 6, 8, k.W)).join('') + R(150, 62, 20, 88, k.S),
  'town-hall': (k) => R(0, 70, 90, 80, k.I) + Wn(10, 80, 4, 2, 20, 26, 9, 14, k.W) + R(210, 76, 90, 74, k.I) + Wn(220, 86, 4, 2, 20, 26, 9, 14, k.W) + R(100, 80, 100, 70, k.I) + R(136, 34, 28, 46, k.I) + Pa('M132,34 L150,10 L168,34Z', k.T) + C(150, 48, 8, k.W) + L('M150,48 v-5 M150,48 l4,2', k.I, 1.5) + Wn(110, 90, 4, 2, 24, 26, 10, 16, k.W, true) + R(140, 126, 20, 24, k.W) + R(150, 34, 14, 46, k.S) + R(0, 150, 300, 50, k.W) + bush(96, 150, 12, k.T) + bush(206, 150, 12, k.T),
  streetcar: (k) => Pa('M146,150 V40 H152 V150Z M140,62 h18 v-8 h-18Z', k.I) + C(149, 52, 9, k.I) + R(148, 18, 2, 26, k.I) + Pa('M0,150 V90 H40 V70 H70 V150Z M230,150 V60 H262 V84 H300 V150Z', k.T) + Wn(234, 66, 3, 4, 9, 18, 5, 10, k.W) + R(0, 150, 300, 50, k.W) + L('M0,26 H300', k.I, 1.5)
    + Pa('M60,156 V108 Q60,100 68,100 H232 Q240,100 240,108 V156Z', k.I) + R(60, 128, 180, 10, k.T) + Wn(72, 108, 8, 1, 20, 0, 14, 14, k.W) + L('M150,100 L170,26', k.I, 2) + C(90, 160, 6, k.I) + C(210, 160, 6, k.I) + L('M0,170 H300 M0,178 H300', k.I, 1.5),
  elevator: (k) => R(0, 150, 300, 50, k.T) + L('M0,160 H300 M0,166 H300', k.I, 2) + [[70, 54], [130, 40], [190, 60]].map(([x, y]) => R(x, y, 40, 150 - y, k.I) + Pa(`M${x - 4},${y} L${x + 20},${y - 18} L${x + 44},${y}Z`, k.I) + R(x + 12, y - 30, 16, 14, k.I) + Pa(`M${x + 10},${y - 30} L${x + 20},${y - 38} L${x + 30},${y - 30}Z`, k.I) + R(x + 16, y + 12, 8, 10, k.W) + R(x + 20, y, 20, 150 - y, k.S)).join('') + R(0, 150, 300, 6, k.W) + Wn(0, 178, 15, 1, 20, 0, 12, 3, k.W),
  pumpjack: (k) => Pa('M0,150 L40,120 L70,132 L110,104 L150,126 L200,96 L250,122 L300,108 V150Z', k.W) + R(0, 150, 300, 50, k.T) + Wn(0, 160, 30, 2, 10, 14, 6, 3, k.I)
    + [[120, 1], [220, 0.7]].map(([x, s]) => `<g transform="translate(${x},150) scale(${s})">${Pa('M-30,0 L-6,-60 H6 L30,0 H22 L0,-52 L-22,0Z', k.I)}${Pa('M-56,-66 L44,-56 L44,-48 L-56,-58Z', k.I)}${Pa('M-60,-72 q-14,10 0,26 h6 v-26Z', k.I)}${R(40, -50, 4, 50, k.I)}${C(30, -20, 12, k.I)}${R(-70, -4, 26, 4, k.I)}</g>`).join(''),
  port: (k) => Pa('M0,110 L40,60 L80,90 L130,40 L180,86 L220,56 L300,104 V120 H0Z', k.I) + Pa('M130,40 L118,56 L130,52 L142,58Z M40,60 L32,72 L44,68Z', k.W) + R(0, 120, 300, 80, k.T) + Pa('M40,134 h120 l-10,14 h-104Z', k.I) + R(70, 116, 30, 18, k.I) + R(78, 108, 8, 8, k.I) + Wn(74, 120, 3, 1, 8, 0, 4, 4, k.W) + R(120, 118, 4, 16, k.I) + R(130, 118, 4, 16, k.I) + Pa('M200,150 h40 l-6,8 h-30Z', k.I) + R(214, 140, 12, 10, k.I) + L('M0,168 q25,-4 50,0 t50,0 t50,0 t50,0 t50,0 t50,0', k.W, 2) + R(0, 120, 300, 80, k.S),
  'bush-plane': (k) => Pa('M0,120 Q60,90 120,104 T240,96 T300,108 V124 H0Z', k.I) + Array.from({ length: 14 }, (_, i) => tree(8 + i * 22, 122, 20 + (i % 3) * 6, k.I)).join('') + R(0, 124, 300, 76, k.T) + R(180, 150, 100, 6, k.W) + Wn(186, 156, 5, 1, 20, 0, 4, 12, k.I)
    + Pa('M70,140 h86 l14,-8 h6 l-4,10 h-110 l-8,-4Z', k.I) + Pa('M90,130 h60 l4,-6 h-60Z', k.W) + R(96, 118, 70, 5, k.I) + R(150, 124, 3, 10, k.I) + R(104, 132, 10, 8, k.W) + Pa('M72,156 h92 l-4,5 h-84Z', k.I) + L('M90,142 v14 M146,142 v14', k.I, 2) + L('M0,180 q30,-4 60,0 t60,0 t60,0 t60,0 t60,0', k.W, 2),
  'tally-board': (k) => R(20, 30, 260, 140, k.I) + R(40, 40, 220, 90, k.W) + [0, 1, 2, 3, 4].map((i) => R(56 + i * 40, 128 - [70, 52, 30, 16, 8][i], 26, [70, 52, 30, 16, 8][i], i % 2 ? k.T : k.I)).join('') + L('M48,128 H252', k.I, 2) + R(60, 140, 180, 30, k.T) + Pa('M60,140 h180 v6 h-180Z', k.W) + C(26, 50, 4, k.T) + C(274, 50, 4, k.T) + R(150, 140, 90, 30, k.S),
  arena: (k) => R(20, 26, 260, 144, k.I) + Pa('M20,26 Q150,0 280,26 V40 H20Z', k.I) + Wn(30, 30, 6, 1, 44, 0, 24, 30, k.T) + Pa('M20,100 L70,70 H230 L280,100 V120 H20Z', k.T) + R(100, 84, 100, 24, k.W) + R(116, 70, 68, 14, k.I) + C(150, 60, 10, k.W) + crowd(26, 282, 170, k, k.W, 10) + crowd(30, 280, 150, k, k.S, 12) + L('M60,40 v28 M120,40 v24 M180,40 v24 M240,40 v28', k.W, 1.5),
  ballroom: (k) => R(20, 26, 260, 144, k.T) + [70, 150, 230].map((x) => L(`M${x},26 v12`, k.I, 1.5) + Pa(`M${x - 16},48 L${x},38 L${x + 16},48 l-6,8 h-20Z`, k.I) + Wn(x - 14, 56, 5, 1, 7, 0, 2, 6, k.I)).join('') + R(90, 86, 120, 34, k.W) + R(140, 92, 20, 26, k.I) + R(70, 120, 160, 12, k.I)
    + [[40, 70], [64, 52], [240, 64], [262, 90], [110, 64], [196, 78]].map(([x, y]) => C(x, y, 9, k.W) + L(`M${x},${y + 9} q4,10 0,20`, k.I, 1)).join('') + crowd(26, 282, 170, k, k.I, 11),
  'dispatch-box': (k) => R(20, 30, 260, 140, k.T) + C(230, 66, 26, k.W) + C(230, 66, 18, k.T) + R(20, 116, 260, 54, k.I) + Pa('M60,116 V82 Q60,74 68,74 H148 Q156,74 156,82 V116Z', k.W) + L('M60,90 H156', k.I, 2) + Pa('M96,74 v-8 h24 v8', 'none') + L('M96,74 v-8 h24 v8', k.W, 4) + R(176, 98, 70, 18, k.W) + L('M176,104 h70 M176,110 h70', k.I, 1) + R(256, 86, 14, 30, k.W) + Pa('M196,94 q10,-8 20,0 h-4 q-6,-4 -12,0Z', k.I) + R(150, 116, 130, 54, k.S),
  bus: (k) => R(0, 150, 300, 50, k.T) + L('M0,176 H120 M180,176 H300', k.W, 3) + Wn(10, 100, 6, 1, 52, 0, 2, 52, k.I) + L('M0,104 Q26,110 52,104 T104,104 T156,104 T208,104 T260,104 T312,104', k.I, 1)
    + Pa('M50,156 V108 Q50,96 62,96 H232 Q250,96 254,112 L258,130 V156Z', k.I) + R(56, 130, 196, 14, k.W) + Wn(64, 104, 7, 1, 24, 0, 18, 16, k.W) + R(238, 104, 12, 22, k.T) + C(84, 158, 11, k.I) + C(84, 158, 4, k.W) + C(220, 158, 11, k.I) + C(220, 158, 4, k.W) + bush(24, 150, 16, k.I) + bush(280, 150, 12, k.I),
  lecterns: (k) => R(20, 26, 260, 144, k.I) + C(150, 60, 50, k.T) + Pa('M20,120 H280 V170 H20Z', k.T) + [80, 150, 220].map((x) => Pa(`M${x - 22},150 L${x - 16},104 H${x + 16} L${x + 22},150Z`, k.W) + R(x - 18, 100, 36, 6, k.W) + L(`M${x},100 l-4,-14`, k.W, 1.5) + R(x - 16, 112, 32, 4, k.I)).join('') + R(150, 120, 130, 50, k.S),
  'bell-door': (k) => R(20, 26, 260, 144, k.W) + Wn(20, 26, 13, 8, 20, 18, 19, 17, k.T) + Pa('M110,170 V84 A40,40 0 0 1 190,84 V170Z', k.I) + Pa('M118,166 V88 A32,32 0 0 1 182,88 V166Z', k.S) + R(149, 92, 2, 74, k.W) + Pa('M226,60 q0,-14 12,-14 q12,0 12,14 v12 h4 v4 h-32 v-4 h4Z', k.I) + C(238, 80, 3, k.I) + R(236, 40, 4, 6, k.I) + crowd(40, 90, 170, k, k.I, 12),
  'printing-press': (k) => R(20, 26, 260, 144, k.T) + Wn(40, 34, 5, 1, 48, 0, 30, 34, k.W) + R(40, 92, 180, 66, k.I) + C(90, 122, 22, k.W) + C(90, 122, 14, k.I) + C(160, 122, 22, k.W) + C(160, 122, 14, k.I) + Pa('M90,100 H160 V108 H90Z M90,136 H160 V144 H90Z', k.W) + R(220, 130, 60, 8, k.I) + [0, 1, 2].map((i) => R(228 + i * 16, 116, 12, 14, k.W)).join('') + C(250, 160, 10, k.I) + C(250, 160, 4, k.W) + R(150, 92, 70, 66, k.S) + R(20, 158, 260, 12, k.I),
  'anchor-desk': (k, o = {}) => {
    const dress = o.dress || 'national';
    const back = dress === 'private' ? Wn(20, 30, 1, 6, 0, 16, 260, 8, k.T) : dress === 'telejournal' ? Pa('M20,30 L120,30 L60,130 H20Z M180,30 H280 V130 H240Z', k.T) + R(200, 50, 50, 36, k.W) : C(150, 76, 50, k.T) + L('M100,76 H200 M150,26 V126 M112,52 H188 M112,100 H188', k.W, 2) + `<ellipse cx="150" cy="76" rx="22" ry="50" fill="none" stroke="${k.W}" stroke-width="2"/>`;
    const desk = dress === 'telejournal' ? Pa('M60,170 V138 A90,24 0 0 1 240,138 V170Z', k.W) : dress === 'private' ? Pa('M40,170 L70,128 H230 L260,170Z', k.W) : Pa('M50,170 V140 Q150,112 250,140 V170Z', k.W);
    return R(20, 26, 260, 144, k.I) + back + desk + L(dress === 'telejournal' ? 'M60,140 A90,24 0 0 1 240,140' : 'M50,141 Q150,113 250,141', k.I, 2) + R(150, 130, 110, 40, k.S);
  },
  dome: (k) => R(0, 150, 300, 50, k.T) + R(70, 112, 160, 38, k.W) + Wn(78, 118, 13, 1, 12, 0, 6, 24, k.I) + R(104, 96, 92, 16, k.W) + Pa('M108,96 A42,46 0 0 1 192,96Z', k.W) + R(144, 38, 12, 14, k.W) + Pa('M140,38 L150,26 L160,38Z', k.W) + R(149, 18, 2, 10, k.I) + Wn(110, 98, 8, 1, 11, 0, 4, 12, k.I) + Pa('M150,50 A42,46 0 0 1 192,96 H150Z', k.S) + R(150, 112, 80, 38, k.S) + bush(36, 150, 18, k.I) + bush(266, 150, 16, k.I) + L('M150,150 V200', k.W, 6),
  'jet-wing': (k) => R(0, 124, 300, 76, k.W) + Pa('M0,128 q20,-10 40,0 q16,-12 36,0 q20,-10 40,0 q18,-12 40,0 q20,-10 40,0 q18,-10 40,0 q20,-12 40,0 q14,-8 24,0 V200 H0Z', k.T) + C(236, 60, 16, k.W) + Pa('M20,132 L250,104 L262,108 L60,160 L20,158Z', k.I) + Pa('M30,146 L200,118 L60,154Z', k.S) + Pa('M96,140 h44 q10,0 10,8 h-54Z', k.I) + R(240, 96, 4, 12, k.I),
  'gas-pump': (k) => R(0, 150, 300, 50, k.W) + Pa('M40,60 H260 V70 H40Z', k.I) + R(48, 70, 6, 80, k.I) + R(246, 70, 6, 80, k.I) + [110, 180].map((x) => R(x - 18, 84, 36, 66, k.I) + R(x - 12, 92, 24, 20, k.W) + L(`M${x},102 l6,-6`, k.I, 1.5) + C(x, 74, 10, k.T) + L(`M${x + 18},110 q14,10 6,40`, k.I, 3) + R(x - 22, 148, 44, 4, k.I)).join('') + R(150, 84, 50, 66, k.S) + Pa('M0,180 L120,168 H300 V200 H0Z', k.T),
  puzzle: (k) => {
    const piece = (x, y, w, h, f) => Pa(`M${x},${y} h${w * 0.4} a${w * 0.1},${w * 0.1} 0 0 1 ${w * 0.2},0 h${w * 0.4} v${h * 0.4} a${h * 0.1},${h * 0.1} 0 0 0 0,${h * 0.2} v${h * 0.4} h${-w} Z`, f);
    return R(20, 26, 260, 144, k.W) + '<g transform="translate(150,110) scale(.72) translate(-156,-110)">' + piece(50, 70, 50, 50, k.I) + piece(100, 70, 50, 50, k.T) + piece(162, 54, 50, 50, k.I) + Pa('M166,110 h50 v6 h-50Z', k.S) + piece(212, 70, 50, 50, k.T) + piece(50, 120, 50, 40, k.T) + piece(100, 120, 50, 40, k.I) + piece(150, 120, 50, 40, k.T) + piece(200, 120, 62, 40, k.I) + L('M50,70 h212 v90 h-212Z', k.I, 1.5) + '</g>';
  },
  'voter-queue': (k) => R(150, 56, 150, 94, k.I) + Pa('M146,56 L224,30 L304,56Z', k.I) + Wn(164, 70, 6, 2, 22, 30, 12, 18, k.W) + R(170, 120, 24, 30, k.T) + R(204, 120, 30, 12, k.W) + R(0, 150, 300, 50, k.W) + crowd(20, 170, 156, k, k.I, 14) + bush(40, 120, 26, k.T) + R(150, 56, 150, 94, k.S),
  ledger: (k) => R(20, 26, 260, 144, k.T) + Pa('M50,60 L150,70 L250,60 V150 L150,160 L50,150Z', k.W) + L('M150,70 V160', k.I, 2) + Array.from({ length: 7 }, (_, i) => L(`M60,${82 + i * 10} L140,${88 + i * 10} M160,${88 + i * 10} L240,${82 + i * 10}`, k.I, 1)).join('') + L('M100,70 V150', k.T, 2) + L('M200,70 V150', k.T, 2) + Pa('M50,150 L150,160 L250,150 V156 L150,166 L50,156Z', k.I) + R(150, 70, 100, 90, k.S),
  // the organiser's ground: a street of lawn signs, a house behind, the clipboard of the canvass in front (no lettering)
  'lawn-sign': (k) => R(20, 26, 260, 144, k.T) + R(20, 128, 260, 42, k.S) + L('M20,128 H280', k.I, 2) + Pa('M150,128 V82 L190,54 L230,82 V128Z', k.I) + R(178, 92, 24, 20, k.W) + R(196, 108, 12, 20, k.W)
    + [40, 96].map((x) => R(x - 2, 80, 48, 34, k.I) + R(x, 82, 44, 30, k.W) + R(x + 6, 92, 32, 8, k.I) + R(x + 20, 114, 4, 30, k.I)).join('')
    + R(234, 100, 44, 58, k.I) + R(238, 110, 36, 44, k.W) + R(248, 96, 16, 8, k.I) + L('M244,122 H268 M244,132 H268 M244,142 H258', k.I, 2),
  // the lobbyist's lunch: a table for two under a hanging lamp, two chairs drawn back
  'lunch-table': (k) => R(20, 26, 260, 144, k.T) + R(20, 150, 260, 20, k.I) + L('M150,26 V48', k.I, 2) + Pa('M132,62 L150,46 L168,62Z', k.I) + R(138, 62, 24, 4, k.W)
    + Pa('M78,108 L66,146 H234 L222,108Z', k.W) + L('M78,108 L66,146 H234 L222,108Z', k.I, 2) + R(146, 146, 8, 6, k.I)
    + C(112, 104, 10, k.I) + C(112, 104, 6, k.W) + C(188, 104, 10, k.I) + C(188, 104, 6, k.W) + Pa('M146,82 h8 l-2,14 h-4Z', k.I) + R(149, 96, 2, 10, k.I)
    + R(34, 70, 14, 80, k.I) + R(34, 110, 34, 8, k.I) + R(60, 118, 6, 32, k.I) + R(252, 70, 14, 80, k.I) + R(232, 110, 34, 8, k.I) + R(234, 118, 6, 32, k.I),
  typewriter: (k) => R(20, 26, 260, 144, k.T) + R(200, 26, 4, 100, k.I) + Wn(208, 30, 1, 8, 0, 12, 70, 6, k.W) + Pa('M70,150 L84,96 H216 L230,150Z', k.I) + R(96, 60, 108, 30, k.W) + R(88, 86, 124, 10, k.I) + C(84, 91, 6, k.I) + C(216, 91, 6, k.I) + Wn(96, 110, 9, 3, 12, 11, 7, 6, k.W) + R(30, 150, 240, 20, k.I) + C(254, 140, 10, k.W) + R(150, 96, 80, 54, k.S),
};
// the hill in its four moods: the same drawing, a different spot and sky
const HILL_MOODS = { day: 'blue', dusk: 'red', winter: 'blue', night: 'blue' };
const ANCHORS = { national: 'blue', private: 'red', telejournal: 'green' };
// each cut's own spot tint
const TINT_OF = {
  hill: 'blue', corridor: 'ochre', chamber: 'green', 'red-chamber': 'red', 'oak-door': 'ochre', 'mansard-block': 'green', street: 'blue', 'press-desks': 'ochre', 'lamp-street': 'ochre',
  booth: 'red', bank: 'green', court: 'green', terminal: 'blue', gate: 'green', 'ballot-boxes': 'blue', bar: 'ochre', 'station-hall': 'ochre', rotunda: 'ochre', 'office-desk': 'green',
  'lawn-sign': 'green', 'lunch-table': 'red', storefront: 'red', 'phone-table': 'red', fireplace: 'red', horseshoe: 'blue', legislature: 'green', 'stacking-chairs': 'ochre', boardroom: 'blue', wharf: 'blue', spire: 'green',
  'town-hall': 'red', streetcar: 'red', elevator: 'ochre', pumpjack: 'ochre', port: 'blue', 'bush-plane': 'blue', 'tally-board': 'red', arena: 'red', ballroom: 'ochre',
  'dispatch-box': 'green', bus: 'green', lecterns: 'blue', 'bell-door': 'green', 'printing-press': 'ochre', 'anchor-desk': 'blue', dome: 'green', 'jet-wing': 'blue', 'gas-pump': 'red',
  puzzle: 'red', 'voter-queue': 'ochre', ledger: 'green', typewriter: 'ochre',
};
// what each cut shows, for its aria-label
const LABEL = {
  hill: 'Parliament Hill: the Centre Block and the Peace Tower', corridor: 'A stone corridor in the Centre Block', chamber: 'The green chamber of the House of Commons', 'red-chamber': 'The red chamber of the Senate',
  'oak-door': 'A carved oak door in a stone corridor', 'mansard-block': 'A sandstone office block with a copper mansard roof', street: 'Wellington Street', 'press-desks': 'Typewriters on the press gallery desks',
  'lamp-street': 'Sparks Street under its lamps', booth: 'A restaurant booth set for two', bank: 'A classical bank front', court: 'The courthouse on the bluff', terminal: 'An airport terminal and an airliner',
  gate: 'Iron gates and a long drive', 'ballot-boxes': 'Ballot boxes on a long table', bar: 'A club bar', 'station-hall': 'The hall of the old railway station', rotunda: 'The round library hall',
  'office-desk': 'A member\'s desk by a tall window', storefront: 'A storefront office on a main street', 'phone-table': 'A campaign office of telephones', fireplace: 'A panelled office with a fireplace',
  horseshoe: 'A council chamber\'s horseshoe of desks', legislature: 'A provincial legislature under its dome', 'stacking-chairs': 'Folding chairs in a hall', boardroom: 'A boardroom above the city',
  wharf: 'A fishing wharf in an outport', spire: 'A village church spire by the river', 'town-hall': 'A brick town hall on a main street', streetcar: 'A streetcar on a city street', elevator: 'Grain elevators on the prairie',
  pumpjack: 'Pumpjacks in a field', port: 'A harbour under the mountains', 'bush-plane': 'A float plane on a northern lake', 'tally-board': 'A results board in a studio', arena: 'An arena set for a convention',
  ballroom: 'A hotel ballroom with balloons', 'dispatch-box': 'A briefcase and papers on a table', bus: 'A campaign bus on the highway', lecterns: 'Three lecterns in a studio', 'bell-door': 'The division bell by the chamber door',
  'printing-press': 'A rotary press', 'anchor-desk': 'A newscast studio desk', dome: 'A white capitol dome', 'jet-wing': 'An airliner wing above the clouds', 'gas-pump': 'Gasoline pumps', puzzle: 'A map of the country as puzzle pieces',
  'voter-queue': 'Voters waiting outside a school', ledger: 'An open ledger', typewriter: 'A typewriter on a desk', 'lawn-sign': 'Lawn signs on a residential street and a canvasser\'s clipboard', 'lunch-table': 'A lunch table for two under a hanging lamp',
};

/** Every cut name, including the hill's moods (hill-day …) and the three newscast dresses (anchor-desk-national …). */
export const CUT_IDS = [...Object.keys(PLACES), ...Object.keys(HILL_MOODS).map((m) => `hill-${m}`), ...Object.keys(ANCHORS).map((d) => `anchor-desk-${d}`)];

/** Split a cut name into its place and variant ('hill-dusk' → ['hill', 'dusk']). */
function parse(name) {
  if (PLACES[name]) return [name, null];
  const m = /^(hill|anchor-desk)-(\w+)$/.exec(String(name || ''));
  if (m && (m[1] === 'hill' ? HILL_MOODS[m[2]] : ANCHORS[m[2]])) return [m[1], m[2]];
  return ['hill', null];
}
/** True when the name is a known cut (unknown names draw the hill). */
export const hasCut = (name) => Boolean(PLACES[name]) || CUT_IDS.includes(name);
export const cutLabel = (name) => { const [p, v] = parse(name); return p === 'hill' && v === 'night' ? 'Parliament Hill at night' : p === 'hill' && v === 'winter' ? 'Parliament Hill in snow' : p === 'hill' && v === 'dusk' ? 'Parliament Hill at dusk' : LABEL[p]; };

/**
 * cut(name, { ground, size, label, uid, decorative, ratio }) → an <svg> string. ratio: the slot's width over height;
 * above 1.5 the board widens to match (the place stays whole in the middle).
 * ground: a tint name ('blue' | 'red' | 'green' | 'ochre'), 'newsprint' (wire slots, greys only) or 'cartoon' (ink on
 * white); default: the cut's own tint. size: a px width and height (a square tile); without it the svg fills its box
 * (slice). decorative: aria-hidden instead of role="img".
 */
export function cut(name, opts = {}) {
  const [place, variant] = parse(name);
  const uid = opts.uid || `pc${(++seq).toString(36)}`;
  const tintName = opts.ground && TINTS[opts.ground] ? opts.ground : place === 'hill' && variant ? HILL_MOODS[variant] : place === 'anchor-desk' && variant ? ANCHORS[variant] : TINT_OF[place] || 'blue';
  const grey = opts.ground === 'newsprint' || opts.ground === 'cartoon';
  const night = place === 'hill' && variant === 'night';
  const winter = place === 'hill' && variant === 'winter';
  const T = grey ? (opts.ground === 'newsprint' ? '#BDB6A4' : '#FFFFFF') : TINTS[tintName];
  const ground = grey ? GROUNDS[opts.ground] : T;
  const k = { I: CUT_INK, W: grey && opts.ground === 'cartoon' ? '#FFFFFF' : CUT_PAPER, T, S: `url(#${uid}d2)`, D1: `url(#${uid}d1)`, D2: `url(#${uid}d2)` };
  // the sky: two bands of dot screen over the spot (night: an ink sky with a paper moon)
  // a slot wider than 3:2 widens the board itself (sky and ground run on to the sides), so a 3:1 banner or a 4:1
  // header shows the whole place instead of a slice through its middle
  const ratio = Number(opts.ratio) > 1.5 ? Math.min(6, Number(opts.ratio)) : 1.5;
  const VW = Math.round(200 * ratio), X0 = Math.round(150 - VW / 2);
  const groundY = place === 'hill' ? 160 : 150;
  const sky = night
    ? R(X0, 0, VW, 200, CUT_INK) + R(X0, 70, VW, 80, `url(#${uid}d2p)`) + C(236, 40, 12, CUT_PAPER) + [[40, 30], [90, 18], [190, 26], [270, 70], [20, 80]].map(([x, y]) => C(x, y, 1.6, CUT_PAPER)).join('')
    : opts.ground === 'cartoon' ? '' : R(X0, 0, VW, 40, k.D2) + R(X0, 40, VW, 50, k.D1);
  let sides = ratio > 1.5 ? R(X0, groundY, VW, 200 - groundY, night ? T : k.W) + L(`M${X0},${groundY} H${X0 + VW}`, CUT_INK, 1.5) : '';
  if (sides && place === 'hill') {
    // the bank and river run on out of the frame (drawn full width below), a row of trees on the bank, more stars on a night sky
    const X1 = X0 + VW;
    for (let x = -30; x > X0 + 10; x -= 46) sides += winter ? L(`M${x},160 V140 M${x - 8},148 L${x},140 L${x + 8},146`, k.I, 2) : bush(x, 160, 10 + ((-x / 46) % 3) * 2, k.I);
    for (let x = 330; x < X1 - 10; x += 46) sides += winter ? L(`M${x},160 V140 M${x - 8},148 L${x},140 L${x + 8},146`, k.I, 2) : bush(x, 160, 10 + ((x / 46) % 3) * 2, k.I);
    if (night) for (let x = X0 + 23, i = 0; x < X1; x += 61, i++) if (x < 0 || x > 300) sides += C(x, 20 + ((i * 37) % 90), 1.6, CUT_PAPER);
  }
  let body;
  if (place === 'hill') {
    const kk = night ? { ...k, I: CUT_INK, W: T } : k;
    body = centreBlock(kk, 150, 160, 112, night ? { lit: grey ? CUT_PAPER : TINTS.ochre, copper: T, flag: CUT_PAPER } : {}) + R(X0, 160, VW, 40, night ? T : k.W) + (winter ? '' : Pa(`M${X0},170 Q80,162 150,172 T${X0 + VW},168 V200 H${X0}Z`, night ? CUT_INK : T))
      + (winter ? Pa('M0,160 Q40,150 60,160Z M240,160 Q270,148 300,158 V160Z', k.W) + L('M28,160 V138 M20,146 L28,138 L36,144 M272,160 V140 M264,148 L272,140 L280,146', k.I, 2) + [[60, 30], [120, 60], [200, 36], [250, 90], [30, 110], [280, 28]].map(([x, y]) => C(x, y, 2.2, k.W)).join('') : bush(30, 160, 14, k.I) + bush(272, 160, 12, k.I));
  } else body = PLACES[place](k, { dress: variant });
  const label = opts.label ?? cutLabel(name);
  const a11y = opts.decorative ? 'aria-hidden="true" focusable="false"' : `role="img" aria-label="${esc(label)}"`;
  const sz = opts.size ? ` width="${opts.size}" height="${opts.size}"` : '';
  const defs = dotDefs(uid).replace('</defs>', `<pattern id="${uid}d2p" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="3.5" cy="3.5" r="1.7" fill="${T}"/></pattern></defs>`);
  return `<svg class="pl-cut" viewBox="${X0} 0 ${VW} 200"${sz} preserveAspectRatio="xMidYMid slice" ${a11y} data-cut="${esc(place)}${variant ? `-${esc(variant)}` : ''}">${defs}<rect x="${X0}" width="${VW}" height="200" fill="${night ? CUT_INK : ground}"/>${sky}${sides}${body}<rect x="${X0 + 0.5}" y="0.5" width="${VW - 1}" height="199" fill="none" stroke="${CUT_INK}" stroke-width="1"/></svg>`;
}

/** A cut as a small square tile for rows (default 28px), decorative: the row's name sits beside it. */
export function cutTile(name, size = 28) {
  return `<span class="pl-tile" style="width:${size}px;height:${size}px" aria-hidden="true">${cut(name, { size, decorative: true })}</span>`;
}
