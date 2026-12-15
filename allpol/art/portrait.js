// AllPol poster portraits (ARCH §9.3, "Parliament Hill Poster"). Pure: LOOK -> SVG string. Canadian modernist
// poster style: flat fields, a sun disc and band behind the sitter, a confident outline, and on every surface a
// base tone, two shades and a highlight lit from the upper left. Policy (ARCH §9.1 rule 2) as in caricature.js:
// skin from the natural palette, never shifted. Under 60 px: a tighter crop, heavier lines, fewer details.

import { esc, clamp, n, mix, lum } from './util.js';

// -- palettes
// Natural skin palette (index 0..7, light to deep). Never shifted for effect.
export const SKIN = ['#f6dcc4', '#efc7a3', '#e4b28a', '#d09a6e', '#b77e53', '#97623d', '#764a2e', '#55331f'];
export const HAIR = {
  black: '#1f1716', dark_brown: '#3d2a1f', brown: '#6b4a30', auburn: '#8e4528', blond: '#d1a75c',
  red: '#b0552b', grey: '#a19c95', white: '#ebe6dc', salt_pepper: '#6a6560',
};
export const EYE = { brown: '#6a4328', dark: '#2f1d13', hazel: '#7d6a33', green: '#4f7a4a', blue: '#4b7fb0', grey: '#7c8a94' };
export const CLOTH = {
  navy: '#26355a', brown: '#634330', grey: '#5c6069', tan: '#a98a5e', green: '#3d5c3e',
  burgundy: '#71283a', black: '#232227', cream: '#e8dcc0',
};
export const TIE = {
  maroon: '#7d2333', navy: '#1f2f5e', gold: '#c99a2e', green: '#2f5f3b', rust: '#ad5228',
  brown: '#6e4728', silver: '#9aa1aa', red: '#c4262f', paisley: '#7d3c5a', striped: '#29406e',
};
const STRIPE = { maroon: '#c7a24a', navy: '#c9b98a', gold: '#7a4a14', green: '#e2c46a', rust: '#f2c46b', brown: '#e0b56a', silver: '#3b4a6a', red: '#f3d27a', paisley: '#e9b34b', striped: '#d8d0c0' };
const INK = '#2a1c18';
const WARM_SHADE = '#5a2638', WARM_DEEP = '#2e0f1e', WARM_LIGHT = '#fff3e2';

// poster colour fields: [field, sun, band, dots]
const FIELDS = {
  PC: ['#9cc3e9', '#f3c64b', '#2f62b5', '#6f9ccc'],
  LIB: ['#ea6a4a', '#f6d8a8', '#b9262d', '#c94a32'],
  NDP: ['#f5a23a', '#fbe4a8', '#c8651a', '#d98422'],
  SC: ['#8fc79c', '#f4ead2', '#2f8a4c', '#6fae7f'],
  OTH: ['#b9c1cf', '#f3e6c6', '#6c7688', '#9aa4b6'],
  night: ['#2d3650', '#e8a93c', '#1b2134', '#3a4564'],
  paper: ['#f3e8d2', '#eadbb8', '#dcc9a0', '#e3d3b0'],
  gold: ['#f1c75a', '#fff1c9', '#c7952a', '#dcae45'],
  green: ['#3f7a52', '#f0d68a', '#24472f', '#356846'],
};

// -- small geometry helpers
/** Closed (or open) Catmull-Rom spline through points -> path data. */
export function cr(pts, closed = true) {
  const len = pts.length;
  let d = `M${n(pts[0][0])},${n(pts[0][1])}`;
  const g = (i) => (closed ? pts[(i + len) % len] : pts[Math.max(0, Math.min(len - 1, i))]);
  const last = closed ? len : len - 1;
  for (let i = 0; i < last; i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    d += `C${n(p1[0] + (p2[0] - p0[0]) / 6)},${n(p1[1] + (p2[1] - p0[1]) / 6)} ${n(p2[0] - (p3[0] - p1[0]) / 6)},${n(p2[1] - (p3[1] - p1[1]) / 6)} ${n(p2[0])},${n(p2[1])}`;
  }
  return d + (closed ? 'Z' : '');
}
const P2 = (x, y) => `${n(x)},${n(y)}`;

// face silhouettes: temple, cheek, jaw and chin half-widths and the head length
const FACE = {
  oval: { tw: 44, cw: 47, jw: 37, chw: 13, H: 126 },
  round: { tw: 46, cw: 51, jw: 44, chw: 19, H: 119 },
  long: { tw: 42, cw: 44, jw: 35, chw: 13, H: 134 },
  square: { tw: 46, cw: 49, jw: 46, chw: 22, H: 124 },
  heart: { tw: 48, cw: 48, jw: 32, chw: 10, H: 124 },
};

export const EXPR = {
  //            brow inner/outer dy, lid cover, lower-lid raise, eye height scale
  neutral: { bi: 0, bo: 0, lid: 0, low: 0, sy: 1 },
  smile: { bi: -1, bo: -1.5, lid: 0.05, low: 0.32, sy: 0.96 },
  grin: { bi: -2.5, bo: -2, lid: 0.05, low: 0.5, sy: 0.9 },
  frown: { bi: 4.5, bo: -1, lid: 0.3, low: 0.1, sy: 0.92 },
  shout: { bi: 5, bo: -3, lid: 0, low: 0.18, sy: 1.12 },
  worried: { bi: -4.5, bo: 2.5, lid: 0, low: 0, sy: 1.08 },
  smug: { bi: 0, bo: 0, lid: 0.42, low: 0.2, sy: 0.95, asym: true },
};

function geometry(L, lo, sigF = false) {
  const e = L.exaggerate;
  const sig = (k) => (L.signature === k ? e : 0);
  const f = FACE[L.face] || FACE.oval;
  const wk = 1 + 0.07 * L.headW;
  const tw = f.tw * wk;
  const cw = (f.cw + 3 * L.cheeks + 1.5 * L.cheekbones) * wk;
  const jowl = clamp(L.jowls + 0.7 * sig('jowls'), 0, 1.4);
  const jw = (f.jw + 6 * L.jaw + 9 * sig('jaw') + 3 * jowl) * wk;
  const chw = Math.max(6, f.chw + 4 * L.chin + 6 * sig('chin') + 4 * sig('jaw'));
  const H = f.H + 5 * L.chin + 10 * sig('chin') + 2 * jowl;
  const chinY = 170;
  const T = chinY - H;
  const turn = clamp(L.turn || 0, -1, 1), tilt = clamp(L.tilt || 0, -1, 1);
  const fx = 7 * turn;
  const y = (t) => T + H * t;
  const aget = clamp((L.age - 34) / 46, 0, 1);
  const eyeBase = { round: [9.6, 5.3], narrow: [10, 3.9], heavy: [9.7, 4.9], bright: [9.8, 5.8] }[L.eyes] || [9.6, 5.3];
  const big = sigF ? 1.4 : lo ? 1.12 : 1;
  return {
    e, sig, tw, cw, jw, chw, H, T, chinY, y, turn, tilt, fx, jowl, aget,
    build: clamp(L.build == null ? 0.4 : L.build, 0, 1),
    ex: tw * 0.43, ew: eyeBase[0] * big, eh: eyeBase[1] * big,
    eyeY: y(L.face === 'long' ? 0.49 : 0.5), noseY: y(0.7), mouthY: y(0.82), earY: y(0.53),
    headScale: 1 + 0.1 * e, earS: 0.86 + 0.32 * L.ears + 0.5 * sig('ears'),
  };
}

// The head outline: right and left halves; the lower face slides with the turn.
function headPts(G) {
  const { tw, cw, jw, chw, T, H, y, fx, turn, jowl } = G;
  const shift = (fy) => fx * clamp((fy - 0.3) / 0.6, 0, 1) * 0.85;
  const R = [[0, 0], [tw * 0.7, 0.03], [tw, 0.2], [tw + (cw - tw) * 0.6, 0.38], [cw, 0.52], [(cw + jw) / 2 + 1, 0.665], [jw + 1.5 * jowl, 0.79], [chw + (jw - chw) * 0.38 + jowl, 0.915], [chw, 0.975]];
  const side = (s) => R.slice(1).map(([dx, fy]) => {
    const k = fy > 0.3 ? 1 - 0.09 * turn * s : 1;
    return [100 + shift(fy) + s * dx * k, y(fy)];
  });
  const right = side(1), left = side(-1).reverse();
  return [[100, T], ...right, [100 + shift(1), T + H], ...left];
}

// -- paint context
function paint(L, mode) {
  const ink = mode === 'ink';
  const skin0 = SKIN[L.skin];
  let hair = HAIR[L.hairColor] || HAIR.brown;
  if (!['grey', 'white', 'salt_pepper'].includes(L.hairColor) && L.age > 52) hair = mix(hair, '#a7a29a', clamp((L.age - 52) / 40, 0, 0.55));
  const cloth = CLOTH[L.outfitColor] || CLOTH.navy;
  if (ink) {
    const g = (c, lift = 0) => { const v = Math.round(clamp(lum(c) * 255 + lift, 0, 255)); const h = v.toString(16).padStart(2, '0'); return '#' + h + h + h; };
    const hairG = lum(hair) > 0.62 ? '#f3f0e8' : lum(hair) > 0.36 ? '#8d8a84' : '#2b2826';
    return {
      ink: true, skin: '#fbf8f0', sh: 'HATCH', shS: '#8a857c', deep: '#4b4642', hl: '#ffffff', blush: null,
      lip: '#b9b3a8', lipDark: '#4b4642', hair: hairG, hairSh: lum(hairG) > 0.5 ? 'HATCH' : '#1a1817', hairDeep: '#111', hairHi: lum(hairG) > 0.5 ? '#fff' : '#77736d',
      brow: lum(hairG) > 0.6 ? '#6a6660' : '#2a2725', eye: '#4a4642',
      cloth: g(cloth, 20), clothSh: 'HATCH', clothDeep: '#2b2826', clothHi: g(cloth, 70),
      shirt: '#fdfbf6', tie: g(TIE[L.tieColor] || TIE.maroon), stripe: '#fdfbf6', line: '#1d1a17',
      metal: '#3a3633', lens: '#ffffff',
    };
  }
  const hairDark = lum(hair) < 0.22;
  return {
    ink: false, skin: skin0,
    sh: mix(skin0, WARM_SHADE, 0.27), shS: mix(skin0, WARM_SHADE, 0.38), deep: mix(skin0, WARM_DEEP, 0.5), hl: mix(skin0, WARM_LIGHT, 0.42),
    blush: mix(skin0, '#d4404a', L.skin >= 5 ? 0.22 : 0.34),
    lip: mix(skin0, '#a83c40', L.skin >= 5 ? 0.3 : 0.42), lipDark: mix(skin0, '#4a1420', 0.62),
    hair, hairSh: mix(hair, '#1a0f14', 0.38), hairDeep: mix(hair, '#0e0709', 0.62), hairHi: hairDark ? mix(hair, '#9fb6d6', 0.32) : mix(hair, '#fff3dc', 0.34),
    brow: lum(hair) > 0.62 ? mix(hair, '#6b6560', 0.4) : mix(hair, '#140c0a', 0.2), eye: EYE[L.eyeColor] || EYE.brown,
    cloth, clothSh: mix(cloth, '#160d1e', 0.3), clothDeep: mix(cloth, '#0d0812', 0.55), clothHi: mix(cloth, '#fff6e6', lum(cloth) > 0.6 ? 0.35 : 0.2),
    shirt: ['navy', 'black', 'burgundy'].includes(L.outfitColor) ? '#eef0f2' : '#f2ead8',
    tie: TIE[L.tieColor] || TIE.maroon, stripe: STRIPE[L.tieColor] || '#d8d0c0', line: INK,
    metal: '#b08a3e', lens: '#d6ebf2',
  };
}

// -- renderer
/**
 * drawPortrait(L, opts): L is a normalized LOOK.
 * opts: { px, expression, background: party | 'paper' | 'night' | 'gold' | 'green' | null, mode: 'color'|'ink',
 *         label, bust (false = head only), idPrefix, title, crop: bool }
 */
export function drawPortrait(L, opts) {
  const px = opts.px;
  const frame = FRAMES.includes(opts.frame) ? opts.frame : 'poster';
  const sigF = frame === 'sig';
  const cutF = frame === 'cut';
  const lo = sigF || (px < 60 && opts.detail !== 'full');
  const mode = opts.mode === 'ink' || cutF ? 'ink' : 'color';
  const expr = EXPR[opts.expression] ? opts.expression : 'neutral';
  const X = EXPR[expr];
  if (sigF && opts.mark) L = markLook(L, opts.mark);
  const P = paint(L, mode);
  const G = geometry(L, lo, sigF);
  if (sigF && opts.mark === 'ears') G.earS *= 1.25;
  const id = opts.id;
  const bust = opts.bust !== false;
  const OW = lo ? 3.4 : 2.4;            // outline weight
  const FW = lo ? 2.8 : 2;              // feature line weight
  const defs = [];
  const out = [];
  const fillOf = (c) => (c === 'HATCH' ? `url(#${id}x)` : c);
  if (cutF) defs.push(cutDots(id));
  else if (P.ink) defs.push(`<pattern id="${id}x" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><rect width="4" height="4" fill="#fbf8f0"/><line x1="0" y1="0" x2="0" y2="4" stroke="#2a2522" stroke-width="1.1"/></pattern>`);
  const ln = (d, w = FW, col = P.line, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
  const fl = (d, c, extra = '') => `<path d="${d}" fill="${fillOf(c)}"${extra}/>`;

  // ---- background: flat poster fields, a sun disc, a diagonal band, halftone dots
  const bgKey = opts.background;
  const seed = ((L.skin * 7 + (L.age | 0) * 13 + String(L.hair).length * 31 + String(L.outfitColor).length * 3) % 97) / 97;
  if (bgKey && FIELDS[bgKey] && cutF) {
    // the newsprint cut: paper, one dot-tint band, no sun
    out.push(`<rect width="200" height="240" fill="${CUT_PAPER}"/><path d="M0,${n(176 - seed * 20)} L200,${n(118 + seed * 16)} L200,240 L0,240Z" fill="url(#${id}c1)"/>`);
  } else if (bgKey && FIELDS[bgKey] && sigF) {
    // the sig: a flat field, no sun disc, no band
    out.push(`<rect width="200" height="240" fill="${P.ink ? FIELDS.paper[0] : FIELDS[bgKey][0]}"/>`);
  } else if (bgKey && FIELDS[bgKey]) {
    const [field, sun, band, dots] = P.ink ? FIELDS.paper : FIELDS[bgKey];
    const sx = seed < 0.5 ? 150 - seed * 20 : 44 + (seed - 0.5) * 30, sy = 58 + seed * 26;
    out.push(`<rect width="200" height="240" fill="${field}"/>`);
    if (!lo) {
      defs.push(`<pattern id="${id}d" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="1.5" cy="1.5" r="1.15" fill="${dots}"/></pattern>`);
      out.push(`<rect width="200" height="240" fill="url(#${id}d)" opacity=".45"/>`);
      // sunburst rays behind the disc (Expo 67)
      let rays = '';
      for (let i = 0; i < 12; i++) {
        const a0 = (i * 30) * Math.PI / 180, a1 = (i * 30 + 13) * Math.PI / 180;
        rays += `M${P2(sx, sy)} L${P2(sx + 190 * Math.cos(a0), sy + 190 * Math.sin(a0))} L${P2(sx + 190 * Math.cos(a1), sy + 190 * Math.sin(a1))}Z`;
      }
      out.push(`<path d="${rays}" fill="${sun}" opacity=".16"/>`);
    }
    out.push(`<circle cx="${n(sx)}" cy="${n(sy)}" r="${lo ? 56 : 60}" fill="${sun}"/>`);
    out.push(`<path d="M0,${n(176 - seed * 20)} L200,${n(118 + seed * 16)} L200,240 L0,240Z" fill="${band}" opacity="${P.ink ? 0.25 : 0.55}"/>`);
  }

  const { T, H, y, fx, eyeY, noseY, mouthY, earY } = G;
  const cxF = 100 + fx;                     // the face's centre line
  const pivotY = T + H + 10;
  const headT = `translate(100 ${n(pivotY)}) rotate(${n(G.tilt * 5)}) scale(${n(G.headScale * 100) / 100}) translate(-100 ${n(-pivotY)})`;
  const hp = cr(headPts(G));
  defs.push(`<clipPath id="${id}h"><path d="${hp}"/></clipPath>`);

  // ---- hair, back layer
  const hair = hairShapes(L, G, P, lo, id);
  const headBack = [];
  if (hair.back) headBack.push(hair.back);

  // ---- neck and body
  const build = G.build;
  const nkw = G.jw * 0.5 + 3 + 4 * build;
  const top = 191 - 4 * build;
  const neckP = `M${n(100 + fx * 0.5 - nkw)},${n(y(0.8))} L${n(100 - nkw - 2)},${n(top + 14)} L${n(100 + nkw + 2)},${n(top + 14)} L${n(100 + fx * 0.5 + nkw)},${n(y(0.8))}Z`;
  const neck = `<clipPath id="${id}n"><path d="${neckP}"/></clipPath>${fl(neckP, P.skin)}<g clip-path="url(#${id}n)">${fl(`M${n(100 + nkw * 0.2)},0 H200 V240 H${n(100 + nkw * 0.2)}Z`, P.sh)}<path d="${hp}" fill="${fillOf(P.sh)}" transform="translate(0,10)"/><path d="${hp}" fill="${P.deep}" opacity=".35" transform="translate(2,4)"/></g>${ln(neckP.replace(/Z$/, ''), OW)}`
    + (!lo && G.aget > 0.45 ? ln(`M${n(100 - nkw * 0.5)},${n(G.chinY + 14)} q${n(nkw * 0.5)},4 ${n(nkw)},0`, 1.3, P.shS) : '')
    + (!lo && L.outfit !== 'turtleneck' && L.outfit !== 'blouse' && L.outfit !== 'dress' && L.outfit !== 'twinset' && G.build > 0.3 ? `<path d="M${n(100 + fx * 0.4 - 1.5)},${n(G.chinY + 20)} q1.5,3.5 3,0" stroke="${P.deep}" stroke-width="1.5" fill="none" stroke-linecap="round"/>` : '');
  if (bust) {
    out.push(`<g transform="${headT}">${headBack.join('')}</g>`);
    out.push(neck);
    out.push(outfit(L, G, P, lo, id, nkw, top, OW, defs, fillOf, ln, fl));
  } else if (headBack.length) {
    out.push(`<g transform="${headT}">${headBack.join('')}</g>`);
  }

  // ---- the head
  const h = [];
  h.push(ears(L, G, P, lo, OW, fillOf));
  h.push(fl(hp, P.sh));
  h.push(`<g clip-path="url(#${id}h)">`);
  h.push(`<path class="ap-skin" d="${hp}" fill="${P.skin}" transform="translate(${n(-10 - 3 * G.turn)},-4)"/>`);
  // the shadow plane under the cheekbone and down the jaw (light from the upper left)
  const cwR = 100 + fx * 0.6 + G.cw, jwR = 100 + fx * 0.85 + G.jw;
  h.push(fl(`M${n(cwR - G.cw * 0.22)},${n(y(0.55))} Q${n(cwR - G.cw * 0.45)},${n(y(0.72))} ${n(100 + fx * 0.85 + G.jw * 0.5)},${n(y(0.88))} L${n(jwR + 8)},${n(y(0.92))} L${n(cwR + 8)},${n(y(0.5))}Z`, P.sh, ' opacity=".85"'));
  // a second, deeper tone right under the jaw line and in the far eye socket
  h.push(fl(`M${n(jwR - 2)},${n(y(0.8))} Q${n(100 + fx + G.chw + 4)},${n(y(0.97))} ${n(100 + fx * 0.85)},${n(T + H + 2)} L${n(jwR + 6)},${n(T + H + 4)}Z`, P.deep, ' opacity=".28"'));
  if (G.aget > 0.15 || L.cheekbones > 0.5) {
    for (const k of [-1, 1]) h.push(ln(`M${n(cxF + k * G.cw * 0.92)},${n(y(0.56))} Q${n(cxF + k * G.cw * 0.62)},${n(y(0.63))} ${n(cxF + k * G.cw * 0.48)},${n(y(0.75))}`, lo ? 2.4 : 2.2, k > 0 ? P.deep : P.shS, ` opacity="${n(0.25 + 0.5 * Math.max(G.aget, L.cheekbones - 0.3))}"`));
  }
  // blush and freckles
  // a touch of colour, not two pink discs (art review)
  if (P.blush && (expr === 'grin' || expr === 'shout' || L.cheeks > 0.75 || L.makeup)) {
    const op = expr === 'shout' ? 0.3 : L.makeup ? 0.26 : 0.16;
    for (const k of [-1, 1]) h.push(`<ellipse cx="${n(cxF + k * (G.ex + 6))}" cy="${n(eyeY + 17)}" rx="8" ry="4.2" fill="${P.blush}" opacity="${n(op)}"/>`);
  }
  if (L.freckles && !lo) h.push([[-14, 14], [-10, 17], [-17, 18], [-7, 13], [12, 15], [9, 18], [16, 17], [6, 13], [-12, 20], [14, 20]].map(([dx, dy]) => `<circle cx="${n(cxF + dx)}" cy="${n(eyeY + dy)}" r="0.9" fill="${P.deep}" opacity=".4"/>`).join(''));
  // hair casts a shadow on the forehead
  if (hair.cast) h.push(`<path d="${hair.cast}" fill="${fillOf(P.sh)}" transform="translate(3,6)"/>`);
  if (L.stubble || ['beard', 'goatee', 'mutton_chops'].includes(L.facial)) h.push(fl(`M${n(cxF - G.jw - 4)},${n(y(0.68))} Q${n(cxF)},${n(y(0.78))} ${n(cxF + G.jw + 4)},${n(y(0.68))} L${n(cxF + G.jw + 6)},${n(T + H + 6)} L${n(cxF - G.jw - 6)},${n(T + H + 6)}Z`, P.ink ? '#9a958c' : P.hairSh, ` opacity="${L.stubble ? 0.24 : 0.3}"`));
  // highlights: forehead sheen, the lit cheek, the chin
  if (!P.ink) {
    h.push(ln(`M${n(100 - G.tw * 0.55)},${n(y(0.17))} q${n(G.tw * 0.25)},-9 ${n(G.tw * 0.6)},-11`, lo ? 4 : 4.5, P.hl, ' opacity=".75"'));
    h.push(fl(`M${n(cxF - G.cw * 0.86)},${n(y(0.6))} Q${n(cxF - G.cw * 0.7)},${n(y(0.56))} ${n(cxF - G.ex * 0.75)},${n(y(0.6))} Q${n(cxF - G.cw * 0.68)},${n(y(0.65))} ${n(cxF - G.cw * 0.86)},${n(y(0.6))}Z`, P.hl, ' opacity=".55"'));
    h.push(`<ellipse cx="${n(100 + fx * 0.85 - 3)}" cy="${n(T + H - 7)}" rx="${n(Math.max(3, G.chw * 0.4))}" ry="2.4" fill="${P.hl}" opacity=".6"/>`);
  }
  h.push(`</g>`);
  h.push(`<path d="${hp}" fill="none" stroke="${P.line}" stroke-width="${OW}" stroke-linejoin="round"/>`);
  // chin and jaw modelling
  h.push(ln(`M${n(100 + fx * 0.85 - G.chw * 0.65)},${n(y(0.93))} Q${n(100 + fx * 0.85)},${n(y(0.96))} ${n(100 + fx * 0.85 + G.chw * 0.65)},${n(y(0.93))}`, 1.8, P.shS));
  if (L.chin > 0.55 || G.sig('chin') > 0.3) h.push(ln(`M${n(100 + fx * 0.85)},${n(y(0.935))} l0,${n(H * 0.04)}`, 1.8, P.deep));
  if (G.jowl > 0.22 && !lo) for (const k of [-1, 1]) h.push(ln(`M${n(cxF + k * (G.jw - 5))},${n(y(0.74))} Q${n(cxF + k * (G.jw - 3))},${n(y(0.86))} ${n(cxF + k * (G.chw + 5))},${n(y(0.93))}`, 1.8, k > 0 ? P.deep : P.shS, ` opacity="${n(0.5 + 0.4 * G.jowl)}"`));
  if (G.jowl > 0.45 || (G.aget > 0.5 && L.cheeks > 0.5)) h.push(ln(`M${n(100 + fx - G.chw - 6)},${n(T + H + 5)} Q${n(100 + fx)},${n(T + H + 12)} ${n(100 + fx + G.chw + 6)},${n(T + H + 5)}`, 1.8, P.deep, ' opacity=".7"'));
  // age: forehead lines and crow's feet
  if (!lo) {
    const lines = Math.round(G.aget * 3.2);
    for (let i = 0; i < lines; i++) h.push(ln(`M${n(cxF - G.tw * 0.42)},${n(y(0.24 + i * 0.045))} q${n(G.tw * 0.42)},-3.5 ${n(G.tw * 0.84)},0`, 1.5, P.shS, ' opacity=".8"'));
  }

  h.push(eyes(L, G, P, lo, expr, X, id, FW, ln, fl));
  const grow = (body, cx, cy) => (sigF ? `<g transform="translate(${n(cx)} ${n(cy)}) scale(1.4) translate(${n(-cx)} ${n(-cy)})">${body}</g>` : body);
  h.push(grow(nose(L, G, P, lo, FW, ln, fl), 100 + fx * 1.25, G.noseY));
  if (['beard', 'goatee', 'mutton_chops'].includes(L.facial)) h.push(facialHair(L, G, P, lo, OW, ln, fl, 'base'));
  h.push(grow(mouth(L, G, P, lo, expr, id, FW, ln, fl), 100 + fx * 1.1, mouthY));
  if (L.facial !== 'none') h.push(facialHair(L, G, P, lo, OW, ln, fl, 'top'));
  if (L.sideburns > 0 && !['bald', 'afro', 'long_straight', 'shag', 'bob', 'bouffant', 'beehive', 'perm', 'feathered'].includes(L.hair)) h.push(sideburns(L, G, P, OW, fillOf));
  if (hair.front) h.push(hair.front);
  h.push(glasses(L, G, P, lo, OW, sigF && opts.mark === 'glasses' ? 1.6 : 1));
  if (L.earrings) h.push(earrings(L, G, P));
  h.push(propsHead(L, G, P, lo, OW, ln, fl));
  if (expr === 'shout' && !lo) h.push(ln(`M${n(cxF + G.cw + 8)},${n(eyeY - 18)} l7,-5 M${n(cxF + G.cw + 10)},${n(eyeY - 8)} l9,-1 M${n(cxF - G.cw - 8)},${n(eyeY - 18)} l-7,-5`, 2.2, P.line));
  if (expr === 'worried' && !lo && !P.ink) h.push(`<path d="M${n(cxF + G.tw * 0.7)},${n(y(0.2))} q3,6 0,9 q-3,-3 0,-9Z" fill="#bfe1ef" stroke="${P.line}" stroke-width="1.2"/>`);
  out.push(`<g transform="${headT}">${h.join('')}</g>`);
  if (bust && !sigF) out.push(propsBody(L, G, P, lo, OW, ln, fl));
  if (sigF && L.prop === 'rose') out.push(sigRose(G, P));
  // the sig: a 1px keyline separates the face from whatever it sits on
  if (sigF) out.push(`<rect x="31" y="9" width="138" height="165.6" fill="none" stroke="${CUT_INK}" stroke-width="1" vector-effect="non-scaling-stroke"/>`);

  const vb = sigF ? '30 8 140 168' : opts.crop ? '22 12 156 187.2' : '0 0 200 240';
  const label = opts.label ? esc(opts.label) : null;
  const body = `<defs>${defs.join('')}</defs>${out.join('')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${px}" height="${Math.round(px * 1.2)}" class="ap-cari ap-poster-face-svg ap-cari--${frame}"${label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"'}>`
    + (label && opts.title !== false ? `<title>${label}</title>` : '')
    + (cutF ? toTwoInks(body, id) : body) + '</svg>';
}

// -- ears
function ears(L, G, P, lo, OW, fillOf) {
  const s = [];
  const cxE = 100 - G.fx * 0.35;
  for (const k of [-1, 1]) {
    const far = G.turn * k > 0;
    const sc = G.earS * (far ? 1 - 0.45 * Math.abs(G.turn) : 1 + 0.1 * Math.abs(G.turn));
    const x0 = cxE + k * (G.cw - 3 - (far ? 3 * Math.abs(G.turn) : 0));
    const ey = G.earY;
    const d = `M${n(x0)},${n(ey - 13 * sc)} C${n(x0 + k * 13 * sc)},${n(ey - 18 * sc)} ${n(x0 + k * 15 * sc)},${n(ey + 3 * sc)} ${n(x0 + k * 5 * sc)},${n(ey + 15 * sc)} L${n(x0 - k * 2)},${n(ey + 11 * sc)}Z`;
    s.push(`<path d="${d}" fill="${fillOf(k > 0 ? P.sh : P.skin)}" stroke="${P.line}" stroke-width="${OW}" stroke-linejoin="round"/>`);
    s.push(`<path d="M${n(x0 + k * 3)},${n(ey - 7 * sc)} q${n(k * 7 * sc)},${n(-2 * sc)} ${n(k * 5 * sc)},${n(10 * sc)}" stroke="${P.deep}" stroke-width="${lo ? 2.4 : 2}" fill="none" stroke-linecap="round"/>`);
  }
  return s.join('');
}

// -- eyes and brows
function eyes(L, G, P, lo, expr, X, id, FW, ln, fl) {
  const s = [];
  const { eyeY, fx, turn } = G;
  const sig = G.sig('brow');
  for (const k of [-1, 1]) {
    const far = turn * k > 0;
    const ew = G.ew * (far ? 1 - 0.14 * Math.abs(turn) : 1);
    const eh = G.eh * X.sy;
    const cx = 100 + fx + k * G.ex * (far ? 1 - 0.1 * Math.abs(turn) : 1);
    const ey = eyeY;
    const tl = (L.eyes === 'narrow' ? 0.8 : 0) * k;
    const lowLift = X.low * eh * 0.9;
    const eye = `M${n(cx - ew)},${n(ey + tl)} C${n(cx - ew * 0.5)},${n(ey - eh * 1.35)} ${n(cx + ew * 0.5)},${n(ey - eh * 1.35)} ${n(cx + ew)},${n(ey - tl)} C${n(cx + ew * 0.5)},${n(ey + eh * 1.05 - lowLift)} ${n(cx - ew * 0.5)},${n(ey + eh * 1.05 - lowLift)} ${n(cx - ew)},${n(ey + tl)}Z`;
    const cid = `${id}e${k > 0 ? 'r' : 'l'}`;
    s.push(`<clipPath id="${cid}"><path d="${eye}"/></clipPath>`);
    s.push(`<path d="${eye}" fill="${P.ink ? '#fff' : '#f8f2e6'}"/>`);
    const look = 0.8 + turn * 1.2;
    const ir = eh * 1.02 * (L.eyes === 'bright' ? 1.05 : 1);
    s.push(`<g clip-path="url(#${cid})"><circle cx="${n(cx + look)}" cy="${n(ey)}" r="${n(ir)}" fill="${P.eye}"/>`
      + (lo ? '' : `<circle cx="${n(cx + look)}" cy="${n(ey)}" r="${n(ir)}" fill="none" stroke="${P.ink ? '#222' : mix(P.eye, '#000', 0.45)}" stroke-width="0.9"/>`)
      + `<circle cx="${n(cx + look)}" cy="${n(ey)}" r="${n(ir * 0.48)}" fill="#140c0a"/><circle cx="${n(cx + look - 1.6)}" cy="${n(ey - 1.5)}" r="${lo ? 1.5 : 1.3}" fill="#fff"/>`
      + `<path d="M${n(cx - ew)},${n(ey - eh * 1.4)} H${n(cx + ew)} V${n(ey - eh * 0.35)} Q${n(cx)},${n(ey - eh * 0.9)} ${n(cx - ew)},${n(ey - eh * 0.35)}Z" fill="${P.ink ? '#000' : P.deep}" opacity=".18"/>`);
    // lid cover: heavy lids, smug, frown, age
    let cover = X.lid + (L.eyes === 'heavy' ? 0.3 : 0) + 0.12 * G.aget;
    if (X.asym && k < 0) cover -= 0.25;
    cover = clamp(cover, 0, 0.72);
    if (cover > 0.08) s.push(`<path d="M${n(cx - ew - 2)},${n(ey - eh * 1.6)} H${n(cx + ew + 2)} V${n(ey - eh * 1.1 + cover * eh * 1.9)} Q${n(cx)},${n(ey - eh * 1.5 + cover * eh * 1.9)} ${n(cx - ew - 2)},${n(ey - eh * 1.1 + cover * eh * 1.9)}Z" fill="${P.ink ? '#fbf8f0' : (k > 0 ? P.sh : P.skin)}"/>`);
    s.push(`</g>`);
    const lidY = ey - eh * 0.95 + cover * eh * 1.9 * 0.8;
    s.push(ln(`M${n(cx - ew - 1.5)},${n(ey + tl + 0.5)} Q${n(cx)},${n(lidY - eh * 0.7)} ${n(cx + ew + 1.5)},${n(ey - tl - 0.5)}`, L.makeup ? FW + 1.1 : FW + 0.6));
    if (L.makeup) s.push(ln(`M${n(cx + k * ew)},${n(ey - (k > 0 ? tl : -tl) - 0.5)} l${n(k * 3.2)},-3`, FW * 0.9));
    if (!lo) {
      s.push(ln(`M${n(cx - ew * 0.6)},${n(ey - eh * 2)} Q${n(cx)},${n(ey - eh * 2.6)} ${n(cx + ew * 0.7)},${n(ey - eh * 1.95)}`, 1.5, k > 0 ? P.deep : P.shS, ' opacity=".8"'));
      s.push(ln(`M${n(cx - ew * 0.75)},${n(ey + eh * 0.85 - lowLift)} Q${n(cx)},${n(ey + eh * 1.25 - lowLift)} ${n(cx + ew * 0.8)},${n(ey + eh * 0.75 - lowLift)}`, 1.2, P.shS, ' opacity=".8"'));
      if (G.aget > 0.35 || L.eyes === 'heavy') s.push(ln(`M${n(cx - ew * 0.6)},${n(ey + eh * 1.75)} Q${n(cx)},${n(ey + eh * 2.35)} ${n(cx + ew * 0.75)},${n(ey + eh * 1.6)}`, 1.4, P.shS, ' opacity=".7"'));
      if (G.aget > 0.3 || expr === 'grin' || expr === 'smile') s.push(ln(`M${n(cx + k * (ew + 3))},${n(ey - 1)} l${n(k * 4)},-2 M${n(cx + k * (ew + 3))},${n(ey + 2)} l${n(k * 4)},1.5`, 1.1, P.shS, ' opacity=".8"'));
      if (L.makeup && P.blush) s.push(`<path d="M${n(cx - ew)},${n(ey - 1)} Q${n(cx)},${n(ey - eh * 2.3)} ${n(cx + ew)},${n(ey - 1)} Q${n(cx)},${n(ey - eh * 1.3)} ${n(cx - ew)},${n(ey - 1)}Z" fill="${L.outfitColor === 'green' ? '#6f9a7a' : '#8292c4'}" opacity=".45"/>`);
    }
    // brows
    let bi = X.bi, bo = X.bo;
    if (X.asym) { if (k < 0) { bi -= 3; bo -= 4; } else bi += 1; }
    const bt = 1.8 + 3.4 * L.brow + 3 * sig + (lo ? 1 : 0);
    const arch = L.browShape === 'arched' ? 4.5 : L.browShape === 'bushy' ? 2 : 2.6;
    const by = ey - eh - 7 - (L.browShape === 'arched' ? 1 : 0);
    const inner = cx - k * ew * 1.05, outer = cx + k * (ew * 1.25 + 1.5 * L.brow);
    const iy = by + bi, oy = by + 2.5 + bo;
    const brow = `M${n(inner)},${n(iy)} Q${n(cx + k * 2)},${n(by - arch - bt * 0.5 + (bi + bo) / 2)} ${n(outer)},${n(oy)} Q${n(cx + k * 2)},${n(by - arch + bt * 0.6 + (bi + bo) / 2)} ${n(inner)},${n(iy + bt)}Z`;
    s.push(`<path d="${brow}" fill="${P.brow}" stroke="${P.line}" stroke-width="${lo ? 1.4 : 1.1}" stroke-linejoin="round"/>`);
    if (!lo && (L.browShape === 'bushy' || L.brow > 0.7)) {
      let hairs = '';
      for (let i = 1; i < 6; i++) { const t = i / 6; const hx = inner + (outer - inner) * t; const hy = iy + (oy - iy) * t - (arch + bt * 0.2) * Math.sin(Math.PI * t); hairs += `M${n(hx)},${n(hy + bt * 0.4)} l${n(k * 2.4)},${n(-bt * 0.8 - 0.8)} `; }
      s.push(ln(hairs, 1.1, P.brow));
    }
  }
  return s.join('');
}

// -- nose (shape only; size never exaggerated)
function nose(L, G, P, lo, FW, ln, fl) {
  const { eyeY, fx } = G;
  const ny = G.noseY + (L.nose === 'long' ? 3 : L.nose === 'small' ? -2.5 : 0);
  const tipX = 100 + fx * 1.25;
  const nw = L.nose === 'rounded' ? 8 : L.nose === 'small' ? 5.8 : 7;
  const bump = L.nose === 'aquiline' ? 3 : 0;
  const s = [];
  s.push(fl(`M${n(100 + fx + 3)},${n(eyeY + 3)} C${n(100 + fx + nw * 0.7 + bump)},${n(ny - G.H * 0.1)} ${n(tipX + nw + 3)},${n(ny - 7)} ${n(tipX + nw + 1)},${n(ny - 1)} L${n(tipX + 2)},${n(ny + 1)}Z`, P.sh));
  if (bump) s.push(ln(`M${n(100 + fx + 3)},${n(eyeY + 6)} q${n(bump + 1.5)},${n(G.H * 0.05)} ${n(bump * 0.6)},${n(G.H * 0.11)}`, 1.4, P.shS));
  if (L.nose === 'rounded') s.push(`<circle cx="${n(tipX)}" cy="${n(ny - 2)}" r="5.2" fill="${P.ink ? '#fff' : P.hl}" opacity=".35"/>`);
  s.push(ln(`M${n(tipX - nw - 1)},${n(ny - 3)} Q${n(tipX - nw - 3)},${n(ny + 2)} ${n(tipX - nw * 0.45)},${n(ny + 2)} Q${n(tipX)},${n(ny + 4.5)} ${n(tipX + nw * 0.45)},${n(ny + 2)} Q${n(tipX + nw + 3)},${n(ny + 2)} ${n(tipX + nw + 1)},${n(ny - 3)}`, FW));
  s.push(`<ellipse cx="${n(tipX - nw * 0.4)}" cy="${n(ny + 1)}" rx="1.9" ry="1.15" fill="${P.deep}"/><ellipse cx="${n(tipX + nw * 0.4)}" cy="${n(ny + 1)}" rx="1.9" ry="1.15" fill="${P.deep}"/>`);
  if (!P.ink) s.push(ln(`M${n(tipX - 2.4)},${n(ny - 4)} q-0.8,${n(-G.H * 0.09)} -1.2,${n(-G.H * 0.15)}`, lo ? 2.6 : 2.2, P.hl));
  // the lip groove
  if (!lo) s.push(ln(`M${n(tipX - 0.5)},${n(ny + 6)} l-0.3,${n((G.mouthY - ny) * 0.5)}`, 1.3, P.shS, ' opacity=".7"'));
  return s.join('');
}

// -- mouth
function mouth(L, G, P, lo, expr, id, FW, ln, fl) {
  const mx = 100 + G.fx * 1.1, my = G.mouthY;
  const base = { thin: 12, wide: 16, grin: 14.5, pursed: 9.5 }[L.mouth] || 12.5;
  const mw = base + 4 * G.sig('smile') + (expr === 'grin' || expr === 'shout' ? 2 : 0);
  const s = [];
  const lip = L.makeup ? (P.ink ? '#8a857c' : mix(P.skin, '#b52838', 0.62)) : P.lip;
  const folds = (G.aget > 0.2 || ['smile', 'grin', 'shout'].includes(expr)) && !lo;
  const nyF = G.noseY;
  if (folds) for (const k of [-1, 1]) s.push(ln(`M${n(mx + k * 10)},${n(nyF)} Q${n(mx + k * (mw + 6))},${n((nyF + my) / 2 + 2)} ${n(mx + k * (mw + 3))},${n(my + 5)}`, 1.4 + 1.4 * G.aget, k > 0 ? P.deep : P.shS, ' opacity=".75"'));
  if (expr === 'grin' || expr === 'shout') {
    const mh = expr === 'shout' ? 13 : 8.5;
    const ww = expr === 'shout' ? mw * 0.78 : mw;
    const m = expr === 'shout'
      ? `M${n(mx - ww)},${n(my - 1)} Q${n(mx)},${n(my - 5)} ${n(mx + ww)},${n(my - 1)} Q${n(mx + ww * 0.9)},${n(my + mh * 1.3)} ${n(mx)},${n(my + mh * 1.4)} Q${n(mx - ww * 0.9)},${n(my + mh * 1.3)} ${n(mx - ww)},${n(my - 1)}Z`
      : `M${n(mx - ww)},${n(my - 2)} Q${n(mx)},${n(my - 3.5)} ${n(mx + ww)},${n(my - 2)} Q${n(mx + ww * 0.6)},${n(my + mh * 1.3)} ${n(mx)},${n(my + mh * 1.25)} Q${n(mx - ww * 0.6)},${n(my + mh * 1.3)} ${n(mx - ww)},${n(my - 2)}Z`;
    s.push(`<clipPath id="${id}m"><path d="${m}"/></clipPath><path d="${m}" fill="${P.ink ? '#2b2826' : '#5a1d24'}"/><g clip-path="url(#${id}m)"><rect x="${n(mx - ww)}" y="${n(my - 6)}" width="${n(ww * 2)}" height="${n(expr === 'shout' ? 7.5 : mh * 0.55 + 5)}" fill="#fbf5ea"/>${lo ? '' : `<path d="M${n(mx - ww * 0.45)},${n(my)} v5 M${n(mx + ww * 0.45)},${n(my)} v5 M${n(mx)},${n(my)} v6" stroke="#e1d6c4" stroke-width="1"/>`}<ellipse cx="${n(mx)}" cy="${n(my + mh * 1.3)}" rx="${n(ww * 0.55)}" ry="${n(mh * 0.45)}" fill="${P.ink ? '#77736d' : '#b8454f'}"/></g><path d="${m}" fill="none" stroke="${P.line}" stroke-width="${FW + 0.2}" stroke-linejoin="round"/>`);
    if (L.makeup) s.push(`<path d="M${n(mx - ww)},${n(my - 2)} Q${n(mx - ww * 0.4)},${n(my - 7)} ${n(mx)},${n(my - 4)} Q${n(mx + ww * 0.4)},${n(my - 7)} ${n(mx + ww)},${n(my - 2)} Q${n(mx)},${n(my + 2)} ${n(mx - ww)},${n(my - 2)}Z" fill="${lip}" stroke="${P.line}" stroke-width="1.2"/>`);
    for (const k of [-1, 1]) s.push(ln(`M${n(mx + k * (ww + 1))},${n(my - 6)} q${n(k * 4)},3 ${n(k * 1)},8`, 1.8, P.shS));
    s.push(ln(`M${n(mx - ww * 0.45)},${n(my + mh * 1.3 + 5)} Q${n(mx)},${n(my + mh * 1.3 + 8)} ${n(mx + ww * 0.45)},${n(my + mh * 1.3 + 5)}`, 1.8, P.shS));
    return s.join('');
  }
  // closed mouths: curvature by expression
  const curve = { neutral: L.mouth === 'grin' ? 2.4 : L.mouth === 'pursed' ? -0.5 : 0.8, smile: 5.5, frown: -4, worried: -2, smug: 1.5 }[expr] || 0;
  const skL = expr === 'smug' ? 0 : 0, skR = expr === 'smug' ? 4 : 0;
  const lw = expr === 'worried' ? mw * 0.8 : expr === 'smile' ? mw * 1.06 : mw;
  const cornerY = (k) => my - curve * 0.35 - (k > 0 ? skR : skL);
  if (L.makeup || (!lo && L.mouth !== 'thin')) {
    // lips with form: a darker upper lip, a fuller lower lip with a highlight
    const up = `M${n(mx - lw)},${n(cornerY(-1))} Q${n(mx - lw * 0.45)},${n(my - 5)} ${n(mx)},${n(my - 2.6)} Q${n(mx + lw * 0.45)},${n(my - 5)} ${n(mx + lw)},${n(cornerY(1))} Q${n(mx)},${n(my + curve * 0.55)} ${n(mx - lw)},${n(cornerY(-1))}Z`;
    const lowP = `M${n(mx - lw * 0.85)},${n(cornerY(-1) + 1)} Q${n(mx)},${n(my + curve * 0.55)} ${n(mx + lw * 0.85)},${n(cornerY(1) + 1)} Q${n(mx + lw * 0.5)},${n(my + 8 + curve * 0.2)} ${n(mx)},${n(my + 8 + curve * 0.25)} Q${n(mx - lw * 0.5)},${n(my + 8 + curve * 0.2)} ${n(mx - lw * 0.85)},${n(cornerY(-1) + 1)}Z`;
    s.push(fl(up, L.makeup ? mix(lip, '#2a0a10', P.ink ? 0 : 0.2) : P.lipDark, L.makeup ? '' : ' opacity=".5"'));
    s.push(fl(lowP, lip, L.makeup ? '' : ' opacity=".55"'));
    if (!P.ink && !lo) s.push(ln(`M${n(mx - lw * 0.3)},${n(my + 4.5 + curve * 0.25)} q${n(lw * 0.25)},-1.2 ${n(lw * 0.45)},-0.4`, 1.6, '#fff', ' opacity=".45"'));
  }
  s.push(ln(`M${n(mx - lw)},${n(cornerY(-1))} Q${n(mx)},${n(my + curve)} ${n(mx + lw)},${n(cornerY(1))}`, FW + 0.4));
  if (expr === 'worried') s.push(ln(`M${n(mx - lw * 0.4)},${n(my + 0.5)} q${n(lw * 0.2)},-1.5 ${n(lw * 0.4)},0`, 1.2, P.line));
  if (!L.makeup) s.push(ln(`M${n(mx - mw * 0.45)},${n(my + 6 + Math.max(0, curve) * 0.3)} Q${n(mx)},${n(my + 9 + Math.max(0, curve) * 0.3)} ${n(mx + mw * 0.45)},${n(my + 6 + Math.max(0, curve) * 0.3)}`, lo ? 2.8 : 2.4, P.shS));
  if (curve > 2) for (const k of [-1, 1]) s.push(ln(`M${n(mx + k * (lw + 1))},${n(cornerY(k) - 3)} q${n(k * 3)},2 ${n(k * 1)},6`, 1.7, P.shS));
  if (curve < -1.5 && !lo) for (const k of [-1, 1]) s.push(ln(`M${n(mx + k * (lw + 1))},${n(cornerY(k) + 1)} q${n(k * 2)},3 ${n(k * 1)},6`, 1.4, P.shS));
  return s.join('');
}

// -- facial hair
function facialHair(L, G, P, lo, OW, ln, fl, layer) {
  const mx = 100 + G.fx * 1.1, my = G.mouthY, ny = G.noseY;
  const col = P.hair, sh = P.hairSh;
  const cxF = 100 + G.fx;
  const s = [];
  if (layer === 'base') {
    if (L.facial === 'beard' || L.facial === 'mutton_chops') {
      const pts = L.facial === 'beard'
        ? [[cxF - G.cw + 1, G.y(0.5)], [cxF - G.jw - 3, G.y(0.78)], [cxF - G.chw - 6, G.y(1.02)], [cxF, G.y(1.06) + 4], [cxF + G.chw + 6, G.y(1.02)], [cxF + G.jw + 3, G.y(0.78)], [cxF + G.cw - 1, G.y(0.5)], [cxF + G.cw - 6, G.y(0.6)], [mx + 13, my + 4], [mx, my + 10], [mx - 13, my + 4], [cxF - G.cw + 6, G.y(0.6)]]
        : [[cxF - G.cw + 1, G.y(0.48)], [cxF - G.jw - 3, G.y(0.8)], [mx - 16, my + 4], [mx - 12, my - 3], [cxF - G.cw + 8, G.y(0.62)], [cxF - G.cw + 6, G.y(0.5)]];
      const d = cr(pts);
      s.push(`<path d="${d}" fill="${col}" stroke="${P.line}" stroke-width="${OW * 0.85}" stroke-linejoin="round"/>`);
      if (L.facial === 'mutton_chops') { const m = d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, a, b) => `${n(2 * mx - Number(a))},${b}`); s.push(`<path d="${m}" fill="${col}" stroke="${P.line}" stroke-width="${OW * 0.85}" stroke-linejoin="round"/>`); }
      if (!lo) s.push(ln(`M${n(cxF + G.jw * 0.3)},${n(G.y(0.92))} q6,-6 8,-16 M${n(cxF - G.jw * 0.5)},${n(G.y(0.9))} q-4,-6 -5,-14`, 1.6, P.hairHi, ' opacity=".7"'));
      if (!P.ink) s.push(fl(`M${n(cxF + G.chw)},${n(G.y(1.01))} Q${n(cxF + G.jw + 2)},${n(G.y(0.8))} ${n(cxF + G.cw - 2)},${n(G.y(0.52))} L${n(cxF + G.cw - 5)},${n(G.y(0.62))} Q${n(cxF + G.jw * 0.6)},${n(G.y(0.9))} ${n(cxF)},${n(G.y(1.02))}Z`, sh, ' opacity=".7"'));
    } else if (L.facial === 'goatee') {
      const d = cr([[mx - 12, my - 4], [mx - 13, my + 8], [mx - 6, G.y(1.0) + 3], [mx + 6, G.y(1.0) + 3], [mx + 13, my + 8], [mx + 12, my - 4], [mx + 6, my + 7], [mx - 6, my + 7]]);
      s.push(`<path d="${d}" fill="${col}" stroke="${P.line}" stroke-width="${OW * 0.8}" stroke-linejoin="round"/>`);
    }
    return s.join('');
  }
  // top layer: moustaches over the upper lip
  const wide = { moustache: 12, walrus: 16, pencil: 11, beard: 13, goatee: 11, mutton_chops: 14 }[L.facial] || 12;
  if (L.facial === 'pencil') {
    s.push(`<path d="M${n(mx - wide)},${n(my - 2)} Q${n(mx)},${n(my - 7)} ${n(mx + wide)},${n(my - 2)} Q${n(mx)},${n(my - 5)} ${n(mx - wide)},${n(my - 2)}Z" fill="${col}" stroke="${P.line}" stroke-width="1.3"/>`);
    return s.join('');
  }
  const droop = L.facial === 'walrus' ? 7 : 1;
  const d = `M${n(mx)},${n(ny + 4)} C${n(mx + 10)},${n(ny + 2)} ${n(mx + wide + 4)},${n(ny + 5)} ${n(mx + wide + 4)},${n(my + droop)} C${n(mx + 8)},${n(my - 2)} ${n(mx)},${n(my - 3)} ${n(mx)},${n(my - 4)} C${n(mx)},${n(my - 3)} ${n(mx - 8)},${n(my - 2)} ${n(mx - wide - 4)},${n(my + droop)} C${n(mx - wide - 4)},${n(ny + 5)} ${n(mx - 10)},${n(ny + 2)} ${n(mx)},${n(ny + 4)}Z`;
  s.push(`<path d="${d}" fill="${col}" stroke="${P.line}" stroke-width="${lo ? 2.2 : 1.8}" stroke-linejoin="round"/>`);
  if (!lo) s.push(ln(`M${n(mx - 3)},${n(ny + 6)} q-5,1 -9,5 M${n(mx + 3)},${n(ny + 6)} q5,1 9,5`, 1.3, P.hairHi, ' opacity=".8"'));
  return s.join('');
}

function sideburns(L, G, P, OW, fillOf) {
  const len = L.sideburns === 2 ? 0.72 : 0.6;
  const s = [];
  const cxE = 100 - G.fx * 0.35;
  for (const k of [-1, 1]) {
    // a tapered lock that follows the cheek and thins to a point (art review: the old four-point slabs read as blocks)
    const x0 = cxE + k * (G.tw - 1);
    const w0 = L.sideburns === 2 ? 7 : 5.5;
    const d = `M${n(x0)},${n(G.y(0.35))} Q${n(x0 - k * (w0 + 1))},${n(G.y(0.4))} ${n(x0 - k * w0)},${n(G.y((0.36 + len) / 2))} Q${n(x0 - k * (w0 - 1.5))},${n(G.y(len - 0.03))} ${n(x0 - k * 2)},${n(G.y(len))} Q${n(x0 + k * 0.5)},${n(G.y(len - 0.06))} ${n(x0 + k * 0.6)},${n(G.y((0.36 + len) / 2))} Z`;
    s.push(`<path d="${d}" fill="${fillOf(k > 0 ? P.hairSh : P.hair)}" stroke="${P.line}" stroke-width="${OW * 0.5}" stroke-linejoin="round"/>`);
  }
  return s.join('');
}

// -- hair
// Front and back shapes for the 16 period styles, built on the skull (not the turned face). `cast` is the
// shape whose offset copy shades the forehead.
function hairShapes(L, G, P, lo, id) {
  const { T, H, tw, cw, y } = G;
  const hx = 100 + G.fx * 0.3;
  const v = 4 + 14 * L.hairVolume + 10 * G.sig('hair');
  const hl = L.hairline;
  const X = (dx) => hx + dx;
  const col = P.hair, sh = P.hairSh, hh = P.hairHi, deep = P.hairDeep;
  const fillOf = (c) => (c === 'HATCH' ? `url(#${id}x)` : c);
  const OW = lo ? 3.2 : 2.2;
  let front = null, back = null, extra = '';
  const st = [];
  const strand = (d, c, w) => st.push(`<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`);
  const S = (pts) => pts.map(([dx, fy, dy = 0]) => [X(dx), y(fy) + dy]);
  const fe = (base) => base - 0.12 * hl;     // the front edge rises with the hairline
  switch (L.hair) {
    case 'bald': {
      const parts = [];
      for (const k of [-1, 1]) {
        const p = cr([[X(k * (tw - 4)), y(0.12)], [X(k * (tw + 5)), y(0.17)], [X(k * (tw + 6)), y(0.36)], [X(k * (cw + 1)), y(0.47)], [X(k * (tw - 3)), y(0.42)], [X(k * (tw - 3)), y(0.24)]]);
        parts.push(`<path d="${p}" fill="${fillOf(k > 0 ? sh : col)}" stroke="${P.line}" stroke-width="${OW * 0.9}" stroke-linejoin="round"/>`);
        if (!lo) parts.push(`<path d="M${n(X(k * (tw + 1)))},${n(y(0.19))} q${n(k * 4)},${n(H * 0.08)} ${n(k * 3)},${n(H * 0.2)}" stroke="${hh}" stroke-width="1.4" fill="none"/>`);
      }
      if (!P.ink) parts.push(`<path d="M${n(X(-tw * 0.62))},${n(y(0.09))} q${n(tw * 0.22)},-11 ${n(tw * 0.58)},-13" stroke="${P.hl}" stroke-width="5" fill="none" stroke-linecap="round" opacity=".55"/>`);
      return { front: parts.join(''), back: null, cast: null };
    }
    case 'receding': {
      // receding temples: the corners of the M climb above the forelock; `hairline` raises both and thins the cap
      const mid = 0.15 - 0.09 * hl, corner = mid - 0.08 - 0.06 * hl, cap = Math.max(1.5, v * (1 - 0.55 * hl));
      front = cr(S([[-tw - 1, 0.4], [-tw - 5, 0.2], [-tw * 0.55, 0, -cap], [tw * 0.3, 0, -cap - 1], [tw + 5, 0.17], [tw + 1, 0.4], [tw - 3, 0.3], [tw - 4, corner + 0.12], [tw * 0.62, corner], [tw * 0.22, mid - 0.01], [0, mid], [-tw * 0.22, mid - 0.01], [-tw * 0.62, corner], [-tw + 4, corner + 0.12], [-tw + 3, 0.3]]));
      if (hl > 0.55 && !lo) for (let i = 0; i < 5; i++) strand(`M${n(X(-tw * 0.45 + i * tw * 0.22))},${n(y(mid) - 1)} q${n(tw * 0.04)},${n(-H * 0.06)} ${n(tw * 0.03)},${n(-H * 0.11)}`, sh, 1.3);
      strand(`M${n(X(-tw * 0.2))},${n(y(0.08))} Q${n(X(-tw * 0.6))},${n(T)} ${n(X(-tw - 3))},${n(y(0.22))}`, hh, 2.4);
      break;
    }
    case 'side_part':
      front = cr(S([[-tw - 1, 0.42], [-tw - 7, 0.18], [-tw * 0.55, 0, -v], [tw * 0.2, 0, -v - 3], [tw * 0.8, 0, -v + 4], [tw + 8, 0.16], [tw + 2, 0.42], [tw - 3, 0.3], [tw - 4, fe(0.2)], [tw * 0.4, fe(0.15)], [-tw * 0.1, fe(0.19)], [-tw * 0.55, fe(0.13)], [-tw * 0.7, fe(0.08), 4], [-tw + 2, fe(0.24)], [-tw + 3, 0.32]]));
      strand(`M${n(X(-tw * 0.1))},${n(y(fe(0.19)))} Q${n(X(-tw * 0.5))},${n(T - 2)} ${n(X(-tw - 2))},${n(y(0.2))}`, hh, 3);
      strand(`M${n(X(tw * 0.1))},${n(y(fe(0.15)))} Q${n(X(tw * 0.5))},${n(T - 2)} ${n(X(tw + 4))},${n(y(0.2))}`, sh, 1.6);
      strand(`M${n(X(-tw * 0.55))},${n(y(fe(0.13)))} Q${n(X(-tw * 0.45))},${n(T - v + 4)} ${n(X(-tw * 0.1))},${n(T - v - 1)}`, deep, 1.6);
      break;
    case 'combover': {
      const fr = [];
      for (const k of [-1, 1]) fr.push(cr([[X(k * (tw - 4)), y(0.14)], [X(k * (tw + 5)), y(0.18)], [X(k * (tw + 6)), y(0.36)], [X(k * (cw + 1)), y(0.47)], [X(k * (tw - 3)), y(0.42)], [X(k * (tw - 3)), y(0.24)]]));
      front = fr.join(' ');
      extra = [0, 1, 2, 3].map((i) => `<path d="M${n(X(tw + 2))},${n(y(0.2 - i * 0.03))} Q${n(X(0))},${n(T - 6 + i * 4)} ${n(X(-tw - 2))},${n(y(0.14 + i * 0.035))}" stroke="${col}" stroke-width="${lo ? 4 : 3.4}" fill="none" stroke-linecap="round"/>`).join('')
        + `<path d="M${n(X(tw + 2))},${n(y(0.2))} Q${n(X(0))},${n(T - 6)} ${n(X(-tw - 2))},${n(y(0.14))}" stroke="${P.line}" stroke-width="1" fill="none" opacity=".5"/>`;
      break;
    }
    case 'bouffant':
      back = cr(S([[0, 0, -v - 16], [tw + 16, 0.04, -v], [tw + 22, 0.34], [tw + 20, 0.62], [tw + 26, 0.74], [tw + 8, 0.72], [0, 0.55], [-tw - 8, 0.72], [-tw - 26, 0.74], [-tw - 20, 0.62], [-tw - 22, 0.34], [-tw - 16, 0.04, -v]]));
      front = cr(S([[-tw - 14, 0.5], [-tw - 18, 0.18], [-tw * 0.6, 0, -v - 14], [tw * 0.3, 0, -v - 18], [tw + 18, 0.12], [tw + 16, 0.5], [tw + 2, 0.46], [tw - 1, 0.26], [tw * 0.45, fe(0.16)], [-tw * 0.2, fe(0.12)], [-tw * 0.75, fe(0.22)], [-tw - 2, 0.32], [-tw - 2, 0.48]]));
      strand(`M${n(X(-tw * 0.2))},${n(y(0.12))} Q${n(X(-tw * 0.8))},${n(T - v - 8)} ${n(X(-tw - 12))},${n(y(0.3))}`, hh, 3.4);
      strand(`M${n(X(tw * 0.2))},${n(y(0.12))} Q${n(X(tw * 0.8))},${n(T - v - 8)} ${n(X(tw + 12))},${n(y(0.3))}`, sh, 2);
      break;
    case 'feathered':
      back = cr(S([[0, 0, -v - 6], [tw + 12, 0.06], [tw + 16, 0.45], [tw + 18, 0.82], [tw + 4, 0.8], [0, 0.6], [-tw - 4, 0.8], [-tw - 18, 0.82], [-tw - 16, 0.45], [-tw - 12, 0.06]]));
      front = cr(S([[-tw - 10, 0.56], [-tw - 13, 0.2], [-tw * 0.5, 0, -v - 6], [0, 0, -v - 3], [tw * 0.5, 0, -v - 6], [tw + 13, 0.2], [tw + 10, 0.56], [tw + 1, 0.5], [tw - 2, 0.3], [tw * 0.4, fe(0.2)], [tw * 0.06, fe(0.12)], [-tw * 0.06, fe(0.12)], [-tw * 0.4, fe(0.2)], [-tw + 2, 0.3], [-tw - 1, 0.5]]));
      for (const k of [-1, 1]) {
        strand(`M${n(X(k * tw * 0.1))},${n(y(0.13))} Q${n(X(k * tw * 0.7))},${n(T - v)} ${n(X(k * (tw + 10)))},${n(y(0.42))}`, k < 0 ? hh : sh, k < 0 ? 3 : 1.8);
        strand(`M${n(X(k * tw * 0.4))},${n(y(0.21))} Q${n(X(k * (tw + 2)))},${n(y(0.12))} ${n(X(k * (tw + 8)))},${n(y(0.52))}`, k < 0 ? hh : deep, 1.5);
      }
      break;
    case 'shag':
      back = cr(S([[0, 0, -v - 6], [tw + 13, 0.06], [tw + 15, 0.5], [tw + 12, 0.88], [tw + 4, 0.8], [tw - 2, 0.92], [0, 0.6], [-tw + 2, 0.92], [-tw - 4, 0.8], [-tw - 12, 0.88], [-tw - 15, 0.5], [-tw - 13, 0.06]]));
      front = cr(S([[-tw - 9, 0.6], [-tw - 12, 0.18], [-tw * 0.5, 0, -v - 7], [tw * 0.4, 0, -v - 7], [tw + 12, 0.18], [tw + 9, 0.6], [tw + 1, 0.52], [tw - 1, 0.34], [tw * 0.6, fe(0.28)], [tw * 0.4, fe(0.2)], [tw * 0.15, fe(0.29)], [-tw * 0.1, fe(0.2)], [-tw * 0.35, fe(0.3)], [-tw * 0.6, fe(0.21)], [-tw * 0.85, fe(0.31)], [-tw - 1, 0.52]]));
      for (let i = -2; i <= 2; i++) strand(`M${n(X(i * tw * 0.3))},${n(T - v + 2)} Q${n(X(i * tw * 0.32 + 2))},${n(y(0.1))} ${n(X(i * tw * 0.3 - 1))},${n(y(fe(0.24)))}`, i < 0 ? hh : sh, 1.6);
      break;
    case 'afro':
      back = cr(S([[0, 0, -32 - v * 0.6], [tw + 20, 0, -18 - v * 0.4], [tw + 32, 0.22], [tw + 30, 0.5], [tw + 18, 0.7], [0, 0.55], [-tw - 18, 0.7], [-tw - 30, 0.5], [-tw - 32, 0.22], [-tw - 20, 0, -18 - v * 0.4]]));
      front = cr(S([[-tw - 6, 0.38], [-tw - 12, 0.1], [-tw * 0.5, 0, -22], [tw * 0.5, 0, -22], [tw + 12, 0.1], [tw + 6, 0.38], [tw - 2, 0.34], [tw - 5, 0.2], [tw * 0.4, fe(0.15)], [-tw * 0.4, fe(0.15)], [-tw + 5, 0.2], [-tw + 2, 0.34]]));
      if (!lo) { let r = 7; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280; for (let i = 0; i < 70; i++) extra += `<circle cx="${n(X(-tw - 28 + rnd() * (tw * 2 + 56)))}" cy="${n(T - 30 + rnd() * 60)}" r="${n(1 + rnd() * 1.6)}" fill="${rnd() > 0.5 ? hh : sh}" opacity=".55"/>`; }
      break;
    case 'long_straight':
      back = cr(S([[0, 0, -v - 4], [tw + 11, 0.06], [tw + 15, 0.5], [tw + 18, 1.0], [tw + 22, 1.2], [tw - 4, 1.18], [0, 0.8], [-tw + 4, 1.18], [-tw - 22, 1.2], [-tw - 18, 1.0], [-tw - 15, 0.5], [-tw - 11, 0.06]]));
      front = cr(S([[-tw - 10, 0.92], [-tw - 12, 0.2], [-tw * 0.4, 0, -v - 5], [0, 0, -v - 3], [tw * 0.4, 0, -v - 5], [tw + 12, 0.2], [tw + 10, 0.92], [tw + 2, 0.8], [tw - 1, 0.4], [tw * 0.4, fe(0.16)], [0, fe(0.07)], [-tw * 0.4, fe(0.16)], [-tw + 1, 0.4], [-tw - 2, 0.8]]));
      for (const k of [-1, 1]) strand(`M${n(X(k * 3))},${n(y(0.06))} Q${n(X(k * tw * 0.7))},${n(T - v)} ${n(X(k * (tw + 6)))},${n(y(0.85))}`, k < 0 ? hh : sh, k < 0 ? 3 : 1.8);
      break;
    case 'curly': {
      const R = [];
      const steps = 13;
      for (let i = 0; i <= steps; i++) { const a = Math.PI * (1.05 + 0.9 * (i / steps)); const rr = tw + 9 + v * 0.5 + (i % 2 ? 4 : 0); R.push([X(Math.cos(a) * rr), y(0.34) + Math.sin(a) * (H * 0.36 + v * 0.6 + (i % 2 ? 3 : 0))]); }
      back = null;
      front = cr([...R, [X(tw + 4), y(0.46)], [X(tw - 2), y(0.32)], [X(tw * 0.4), y(fe(0.17))], [X(0), y(fe(0.2))], [X(-tw * 0.4), y(fe(0.16))], [X(-tw + 2), y(0.32)], [X(-tw - 4), y(0.46)]]);
      if (!lo) for (let i = 0; i < 9; i++) { const a = Math.PI * (1.1 + 0.8 * (i / 8)); const rr = tw + 2; extra += `<path d="M${n(X(Math.cos(a) * rr) - 3)},${n(y(0.3) + Math.sin(a) * H * 0.3)} a3.5,3.5 0 1 1 6,1" stroke="${i < 4 ? hh : sh}" stroke-width="1.6" fill="none"/>`; }
      break;
    }
    case 'bob':
      back = cr(S([[0, 0, -14], [tw + 10, 0.06], [tw + 17, 0.4], [tw + 15, 0.72], [tw + 4, 0.8], [0, 0.6], [-tw - 4, 0.8], [-tw - 15, 0.72], [-tw - 17, 0.4], [-tw - 10, 0.06]]));
      front = cr(S([[-tw - 12, 0.74], [-tw - 13, 0.3], [-tw * 0.7, 0, -v], [tw * 0.3, 0, -v - 2], [tw + 13, 0.2], [tw + 13, 0.74], [tw + 2, 0.72], [tw - 2, 0.42], [tw - 5, 0.28], [tw * 0.3, fe(0.24)], [-tw * 0.1, fe(0.17)], [-tw * 0.6, fe(0.26)], [-tw + 1, 0.42], [-tw - 1, 0.7]]));
      strand(`M${n(X(-tw * 0.1))},${n(y(0.15))} Q${n(X(-tw * 0.9))},${n(y(0.05))} ${n(X(-tw - 8))},${n(y(0.6))}`, hh, 3);
      strand(`M${n(X(tw * 0.2))},${n(y(0.12))} Q${n(X(tw))},${n(y(0.1))} ${n(X(tw + 8))},${n(y(0.6))}`, sh, 1.6);
      break;
    case 'beehive':
      back = cr(S([[0, 0, -v - 36], [tw + 8, 0, -v - 22], [tw + 14, 0.2], [tw + 12, 0.55], [0, 0.5], [-tw - 12, 0.55], [-tw - 14, 0.2], [-tw - 8, 0, -v - 22]]));
      front = cr(S([[-tw - 7, 0.46], [-tw - 11, 0.12], [-tw * 0.8, 0, -v - 22], [-tw * 0.3, 0, -v - 38], [tw * 0.3, 0, -v - 38], [tw * 0.8, 0, -v - 22], [tw + 11, 0.12], [tw + 7, 0.46], [tw, 0.4], [tw - 2, 0.22], [tw * 0.3, fe(0.14)], [-tw * 0.4, fe(0.2)], [-tw + 2, 0.24], [-tw, 0.4]]));
      strand(`M${n(X(-tw * 0.5))},${n(y(0.1))} Q${n(X(-tw * 0.6))},${n(T - v - 30)} ${n(X(tw * 0.1))},${n(T - v - 34)}`, hh, 3.2);
      strand(`M${n(X(tw * 0.3))},${n(y(0.12))} Q${n(X(tw * 0.7))},${n(T - v - 16)} ${n(X(tw * 0.2))},${n(T - v - 30)}`, sh, 1.8);
      break;
    case 'perm': {
      const R = [];
      const steps = 15;
      for (let i = 0; i <= steps; i++) { const a = Math.PI * (0.98 + 1.04 * (i / steps)); const rr = tw + 11 + v * 0.45 + (i % 2 ? 3.5 : 0); R.push([X(Math.cos(a) * rr), y(0.38) + Math.sin(a) * (H * 0.34 + v * 0.55 + (i % 2 ? 3 : 0))]); }
      back = cr([[X(-tw - 16), y(0.3)], [X(-tw - 18), y(0.6)], [X(-tw - 6), y(0.66)], [X(tw + 6), y(0.66)], [X(tw + 18), y(0.6)], [X(tw + 16), y(0.3)], [X(0), y(0.1)]]);
      front = cr([...R, [X(tw + 6), y(0.52)], [X(tw - 1), y(0.34)], [X(tw * 0.5), y(fe(0.2))], [X(tw * 0.1), y(fe(0.15))], [X(-tw * 0.4), y(fe(0.19))], [X(-tw + 1), y(0.34)], [X(-tw - 6), y(0.52)]]);
      if (!lo) for (let i = 0; i < 14; i++) { const a = Math.PI * (1.02 + 0.96 * (i / 13)); const rr = tw + 4 + (i % 3) * 3; extra += `<path d="M${n(X(Math.cos(a) * rr) - 3)},${n(y(0.34) + Math.sin(a) * (H * 0.28 + (i % 2) * 5))} a3,3 0 1 1 5,1.5" stroke="${i < 7 ? hh : sh}" stroke-width="1.5" fill="none"/>`; }
      break;
    }
    case 'pompadour':
      front = cr(S([[-tw - 3, 0.42], [-tw - 7, 0.18], [-tw * 0.8, 0, -v - 4], [-tw * 0.2, 0, -v - 16], [tw * 0.5, 0, -v - 14], [tw + 8, 0.12], [tw + 5, 0.42], [tw - 2, 0.38], [tw - 3, 0.2], [tw * 0.4, 0.06], [-tw * 0.1, 0.05, 2], [-tw * 0.5, 0.1], [-tw + 3, 0.2], [-tw + 2, 0.38]]));
      strand(`M${n(X(-tw * 0.7))},${n(y(0.12))} Q${n(X(-tw * 0.5))},${n(T - v - 16)} ${n(X(tw * 0.3))},${n(T - v - 12)}`, hh, 4);
      strand(`M${n(X(-tw * 0.3))},${n(y(0.08))} Q${n(X(0))},${n(T - v - 8)} ${n(X(tw * 0.6))},${n(T - v - 6)}`, sh, 1.8);
      break;
    case 'brush_cut':
      front = cr(S([[-tw - 2, 0.36], [-tw - 4, 0.1], [-tw * 0.75, 0, -6 - v * 0.3], [tw * 0.75, 0, -6 - v * 0.3], [tw + 4, 0.1], [tw + 2, 0.36], [tw - 2, 0.32], [tw - 3, 0.14], [tw * 0.5, fe(0.1)], [-tw * 0.5, fe(0.1)], [-tw + 3, 0.14], [-tw + 2, 0.32]]));
      if (!lo) for (let i = -4; i <= 4; i++) strand(`M${n(X(i * tw * 0.18))},${n(T - 5 - v * 0.3)} v${n(4 + v * 0.2)}`, i < 0 ? hh : sh, 1.4);
      break;
    case 'wavy_swept':
    default:
      front = cr(S([[-tw, 0.44], [-tw - 8, 0.2], [-tw * 0.75, 0, -v + 6], [-tw * 0.35, 0, -v - 6], [tw * 0.15, 0, -v - 7], [tw * 0.7, 0, -v + 1], [tw + 8, 0.2], [tw, 0.44], [tw - 4, 0.32], [tw - 4, 0.22], [tw * 0.55, fe(0.1)], [tw * 0.1, fe(0.075)], [-tw * 0.2, fe(0.095)], [-tw * 0.6, fe(0.11)], [-tw + 4, 0.22], [-tw + 4, 0.32]]));
      strand(`M${n(X(-tw * 0.55))},${n(y(fe(0.08)))} Q${n(X(-tw * 0.45))},${n(T - v + 2)} ${n(X(tw * 0.1))},${n(T - v - 1)}`, hh, 4.5);
      strand(`M${n(X(-tw * 0.8))},${n(y(0.2))} Q${n(X(-tw * 0.8))},${n(T - 2)} ${n(X(-tw * 0.3))},${n(T - v + 4)}`, hh, 2);
      for (let i = 0; i <= 2; i++) strand(`M${n(X(i * tw * 0.3))},${n(y(fe(0.09)))} Q${n(X(i * tw * 0.38))},${n(T - 4)} ${n(X(i * tw * 0.5 + 8))},${n(T - v + 2)}`, sh, 1.6);
      break;
  }
  const backHtml = back ? `<path d="${back}" fill="${fillOf(sh)}" stroke="${P.line}" stroke-width="${OW}" stroke-linejoin="round"/>` : null;
  let frontHtml = '';
  if (front) {
    const fid = `${id}hr`;
    const shadeBand = `<rect x="${n(hx + tw * 0.3)}" y="0" width="120" height="240" fill="${fillOf(sh)}" opacity=".8" transform="rotate(10 100 100)"/>`;
    frontHtml = `<path d="${front}" fill="${col}" stroke="${P.line}" stroke-width="${OW}" stroke-linejoin="round"/>`
      + `<clipPath id="${fid}"><path d="${front}"/></clipPath><g clip-path="url(#${fid})">${shadeBand}${lo ? st.slice(0, 1).join('') : st.join('')}${lo ? '' : extra}</g>`
      + (L.hair === 'combover' ? extra : '');
  }
  return { front: frontHtml, back: backHtml, cast: front && !['combover', 'brush_cut'].includes(L.hair) ? front : null };
}

// -- glasses
function glasses(L, G, P, lo, OW, boost = 1) {
  if (L.glasses === 'none') return '';
  const s = [];
  const big = 1 + 0.25 * G.sig('glasses');
  const ty = L.glasses;
  const col = { horn_rim: P.ink ? '#1d1a17' : '#2e1d16', wire: P.ink ? '#555' : '#b08a3e', aviator: P.ink ? '#555' : '#9a8a6a', half_moon: P.ink ? '#555' : '#a88440', big_square: P.ink ? '#2a2725' : '#5a3a24', cat_eye: P.ink ? '#1d1a17' : '#3a1f2e' }[ty];
  const thick = { horn_rim: 4, wire: 1.6, aviator: 1.8, half_moon: 1.8, big_square: 3, cat_eye: 3.4 }[ty] * (lo ? 1.3 : 1) * boost;
  const tint = ty === 'aviator' || ty === 'big_square' ? 0.3 : 0.16;
  const { eyeY: ey, fx, turn } = G;
  for (const k of [-1, 1]) {
    const far = turn * k > 0;
    const cx = 100 + fx + k * G.ex * (far ? 0.9 : 1);
    const gw = (G.ew + 5) * big * (far ? 0.86 : 1), gh = (G.eh + 6) * big;
    let d;
    if (ty === 'aviator') d = aviatorLens(cx, ey, gw, gh, k);
    else if (ty === 'half_moon') d = `M${n(cx - gw)},${n(ey + 1)} L${n(cx + gw)},${n(ey + 1)} Q${n(cx + gw)},${n(ey + gh * 1.1)} ${n(cx)},${n(ey + gh * 1.1)} Q${n(cx - gw)},${n(ey + gh * 1.1)} ${n(cx - gw)},${n(ey + 1)}Z`;
    else if (ty === 'big_square') d = `M${n(cx - gw - 1)},${n(ey - gh * 0.85)} L${n(cx + gw + 1)},${n(ey - gh * 0.85)} L${n(cx + gw + 1)},${n(ey + gh * 1.1)} Q${n(cx)},${n(ey + gh * 1.3)} ${n(cx - gw - 1)},${n(ey + gh * 1.1)}Z`;
    else if (ty === 'cat_eye') d = `M${n(cx - gw)},${n(ey - gh * 0.4)} Q${n(cx)},${n(ey - gh * 1.05)} ${n(cx + k * gw * 1.3)},${n(ey - gh * 1.0)} Q${n(cx + k * gw)},${n(ey + gh)} ${n(cx)},${n(ey + gh * 0.95)} Q${n(cx - k * gw)},${n(ey + gh * 0.9)} ${n(cx - k * gw)},${n(ey - gh * 0.4)}Z`;
    else if (ty === 'wire') d = `M${n(cx - gw)},${n(ey)} A${n(gw)},${n(gh * 0.95)} 0 1 1 ${n(cx + gw)},${n(ey)} A${n(gw)},${n(gh * 0.95)} 0 1 1 ${n(cx - gw)},${n(ey)}Z`;
    else d = `M${n(cx - gw)},${n(ey - gh * 0.7)} Q${n(cx)},${n(ey - gh * 1.1)} ${n(cx + gw)},${n(ey - gh * 0.7)} Q${n(cx + gw + 1)},${n(ey + gh)} ${n(cx + k * 2)},${n(ey + gh * 1.05)} Q${n(cx - gw - 1)},${n(ey + gh)} ${n(cx - gw)},${n(ey - gh * 0.7)}Z`;
    s.push(`<path d="${d}" fill="${P.lens}" fill-opacity="${tint}" stroke="${col}" stroke-width="${n(thick)}" stroke-linejoin="round"/>`);
    if (!lo && !P.ink) s.push(`<path d="M${n(cx - gw * 0.5)},${n(ey + gh * 0.5)} l${n(gw * 0.6)},${n(-gh * 0.9)}" stroke="#fff" stroke-width="1.8" opacity=".6"/>`);
    s.push(`<path d="M${n(cx + k * gw)},${n(ey - gh * 0.5)} L${n(100 - G.fx * 0.35 + k * (G.cw - 1))},${n(ey - gh * 0.3)}" stroke="${col}" stroke-width="${n(Math.max(2, thick * 0.7))}"/>`);
  }
  const bl = 100 + fx - G.ex + (G.ew + 5) * big, br = 100 + fx + G.ex - (G.ew + 5) * big;
  const bridgeY = ty === 'half_moon' ? ey + 2 : ey - (G.eh + 6) * big * 0.55;
  s.push(`<path d="M${n(bl)},${n(bridgeY)} Q${n(100 + fx * 1.1)},${n(bridgeY - 4)} ${n(br)},${n(bridgeY)}" stroke="${col}" stroke-width="${n(Math.max(2.2, thick * 0.75))}" fill="none"/>`);
  return s.join('');
}

/**
 * One aviator lens: a flat brow bar, the outer side dropping into a deep rounded belly, the inner side running
 * straight down by the nose. One closed curve with no cusp (the old two-arc path met in a point and read as a heart).
 */
export function aviatorLens(cx, ey, gw, gh, k) {
  const o = (dx) => n(cx + k * dx); // k = +1: the outer side is to the right
  return `M${o(-gw)},${n(ey - gh * 0.78)} L${o(gw)},${n(ey - gh * 0.82)} C${o(gw + 3)},${n(ey - gh * 0.1)} ${o(gw + 1)},${n(ey + gh * 1.05)} ${o(gw * 0.25)},${n(ey + gh * 1.2)} C${o(-gw * 0.35)},${n(ey + gh * 1.18)} ${o(-gw - 1)},${n(ey + gh * 0.55)} ${o(-gw)},${n(ey - gh * 0.78)}Z`;
}

function earrings(L, G, P) {
  const s = [];
  const cxE = 100 - G.fx * 0.35;
  for (const k of [-1, 1]) {
    if (G.turn * k > 0.4) continue;
    const x = cxE + k * (G.cw + 1), yy = G.earY + 16;
    s.push(`<circle cx="${n(x)}" cy="${n(yy)}" r="3.4" fill="${P.ink ? '#fff' : '#f4e9d0'}" stroke="${P.line}" stroke-width="1.2"/><circle cx="${n(x - 1)}" cy="${n(yy - 1)}" r="1" fill="#fff"/>`);
  }
  return s.join('');
}

// -- clothes
function outfit(L, G, P, lo, id, nkw, top, OW, defs, fillOf, ln, fl) {
  const s = [];
  const sw = 74 + 24 * G.build;
  const bx = 100 + G.fx * 0.3;
  const body = `M${n(100 - sw - 22)},240 C${n(100 - sw - 18)},${n(top + 18)} ${n(100 - sw + 2)},${n(top + 6)} ${n(100 - nkw - 8)},${n(top)} L${n(bx)},${n(top + 9)} L${n(100 + nkw + 8)},${n(top)} C${n(100 + sw - 2)},${n(top + 6)} ${n(100 + sw + 18)},${n(top + 18)} ${n(100 + sw + 22)},240Z`;
  const o = L.outfit;
  const C = P.cloth, CS = P.clothSh, CD = P.clothDeep, CH = P.clothHi;
  const shadeR = `M${n(bx + 26)},240 L${n(bx + 14)},${n(top + 16)} L${n(100 + sw - 4)},${n(top + 10)} C${n(100 + sw + 10)},${n(top + 20)} ${n(100 + sw + 18)},${n(top + 34)} ${n(100 + sw + 22)},240Z`;
  const patterned = (pat) => `<path d="${body}" fill="url(#${id}${pat})" opacity="${pat === 'pl' ? 0.85 : 0.55}"/>`;
  if (o === 'tweed' && !lo) defs.push(`<pattern id="${id}tw" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0,0 L2.5,2.5 M2.5,0 L5,2.5 M0,2.5 L2.5,5" stroke="${P.ink ? '#bbb' : mix(C, '#f2e2c0', 0.35)}" stroke-width=".9"/></pattern>`);
  if (o === 'plaid_shirt') defs.push(`<pattern id="${id}pl" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="${P.ink ? '#eee' : mix(C, '#f4ead6', 0.15)}"/><rect width="16" height="5" fill="${P.ink ? '#888' : '#b8312f'}" opacity=".75"/><rect width="5" height="16" fill="${P.ink ? '#888' : '#b8312f'}" opacity=".6"/><rect y="9" width="16" height="1.2" fill="${P.ink ? '#444' : '#2a2a2a'}" opacity=".6"/><rect x="11" width="1.2" height="16" fill="${P.ink ? '#444' : '#2a2a2a'}" opacity=".6"/></pattern>`);
  if (L.pinstripe && !lo) defs.push(`<pattern id="${id}ps" width="7" height="10" patternUnits="userSpaceOnUse"><rect width="1" height="10" fill="${P.ink ? '#bbb' : mix(C, '#fff', 0.35)}"/></pattern>`);
  const jacket = (lapelW) => {
    s.push(`<path d="${body}" fill="${fillOf(C)}" stroke="${P.line}" stroke-width="${OW}"/>`);
    if (o === 'tweed' && !lo) s.push(patterned('tw'));
    if (L.pinstripe && !lo) s.push(patterned('ps'));
    s.push(fl(shadeR, CS, ' opacity=".9"'));
    if (!P.ink && !lo) s.push(ln(`M${n(100 - sw - 12)},${n(top + 22)} Q${n(100 - sw + 4)},${n(top + 9)} ${n(100 - nkw - 14)},${n(top + 3)}`, 3, CH, ' opacity=".8"'));
    // shirt and collar
    s.push(`<path d="M${n(bx - nkw - 6)},${n(top - 1)} L${n(bx)},${n(top + 42)} L${n(bx + nkw + 6)},${n(top - 1)}Z" fill="${P.shirt}" stroke="${P.line}" stroke-width="${OW * 0.85}"/>`);
    tie();
    const cw = L.collar === 'wide' ? 1.35 : 1;
    s.push(`<path d="M${n(bx - nkw - 4)},${n(top - 3)} L${n(bx - 2)},${n(top + 10)} L${n(bx - 13 * cw)},${n(top + 20 * cw)}Z M${n(bx + nkw + 4)},${n(top - 3)} L${n(bx + 2)},${n(top + 10)} L${n(bx + 13 * cw)},${n(top + 20 * cw)}Z" fill="${P.ink ? '#fff' : mix(P.shirt, '#fff', 0.4)}" stroke="${P.line}" stroke-width="${OW * 0.75}" stroke-linejoin="round"/>`);
    if (o === 'three_piece') s.push(`<path d="M${n(bx - nkw - 2)},${n(top + 12)} L${n(bx - 6)},${n(top + 36)} L${n(bx)},${n(top + 46)} L${n(bx + 6)},${n(top + 36)} L${n(bx + nkw + 2)},${n(top + 12)} L${n(bx + 30)},240 L${n(bx - 30)},240Z" fill="${fillOf(mix(C, '#000', P.ink ? 0 : 0.08))}" stroke="${P.line}" stroke-width="${OW * 0.8}"/>` + [0, 1].map((i) => `<circle cx="${n(bx)}" cy="${n(top + 52 + i * 11)}" r="1.9" fill="${P.ink ? '#555' : '#c9a04a'}"/>`).join(''));
    // lapels: the lit one and the shaded one
    const lw = lapelW;
    const lap = (k) => `M${n(bx + k * (nkw + 7))},${n(top - 2)} L${n(bx + k * lw)},${n(top + 19)} L${n(bx + k * (lw - 9))},${n(top + 25)} L${n(bx + k * 4)},240 L${n(bx + k * 11)},240 L${n(bx + k * 14)},${n(top + 42)} L${n(bx + k * (nkw + 1))},${n(top + 6)}Z`;
    s.push(`<path d="${lap(-1)}" fill="${fillOf(P.ink ? '#e5e2dc' : CH)}" stroke="${P.line}" stroke-width="${OW * 0.85}" stroke-linejoin="round"/>`);
    s.push(`<path d="${lap(1)}" fill="${fillOf(CS)}" stroke="${P.line}" stroke-width="${OW * 0.85}" stroke-linejoin="round"/>`);
    if (!lo) s.push(ln(`M${n(bx - 2)},${n(top + 50)} L${n(bx - 2)},240`, 1.4, CD, ' opacity=".8"'));
    s.push(fl(`M${n(bx + 4)},240 L${n(bx + 14)},${n(top + 42)} L${n(bx + 22)},${n(top + 60)} L${n(bx + 24)},240Z`, CD, ' opacity=".35"'));
  };
  const tie = () => {
    const t = L.tie;
    if (t === 'none') return;
    if (t === 'bow') { s.push(`<path d="M${n(bx)},${n(top + 9)} L${n(bx - 11)},${n(top + 3)} L${n(bx - 11)},${n(top + 16)}Z M${n(bx)},${n(top + 9)} L${n(bx + 11)},${n(top + 3)} L${n(bx + 11)},${n(top + 16)}Z" fill="${P.tie}" stroke="${P.line}" stroke-width="1.6" stroke-linejoin="round"/><rect x="${n(bx - 2.8)}" y="${n(top + 5.5)}" width="5.6" height="7" rx="1.5" fill="${mix(P.tie, '#000', 0.2)}" stroke="${P.line}" stroke-width="1.2"/>`); return; }
    if (t === 'ascot') { s.push(`<path d="M${n(bx - 9)},${n(top + 2)} Q${n(bx)},${n(top + 14)} ${n(bx + 9)},${n(top + 2)} L${n(bx + 7)},${n(top + 30)} Q${n(bx)},${n(top + 38)} ${n(bx - 7)},${n(top + 30)}Z" fill="${P.tie}" stroke="${P.line}" stroke-width="1.6"/>`); return; }
    const w = t === 'wide' ? 10 : 6;
    s.push(`<path d="M${n(bx - 6)},${n(top + 9)} L${n(bx + 6)},${n(top + 9)} L${n(bx + 4)},${n(top + 18)} L${n(bx - 4)},${n(top + 18)}Z" fill="${mix(P.tie, '#000', P.ink ? 0 : 0.15)}" stroke="${P.line}" stroke-width="1.6"/>`);
    s.push(`<path d="M${n(bx - 4)},${n(top + 18)} L${n(bx + 4)},${n(top + 18)} L${n(bx + w)},240 L${n(bx - w)},240Z" fill="${P.tie}" stroke="${P.line}" stroke-width="1.6"/>`);
    if (!lo && ['striped', 'maroon', 'navy', 'rust', 'gold'].includes(L.tieColor)) s.push(`<path d="M${n(bx - 6)},${n(top + 30)} L${n(bx + 8)},${n(top + 22)} M${n(bx - 8)},${n(top + 40)} L${n(bx + 9)},${n(top + 30)}" stroke="${P.stripe}" stroke-width="2.6"/>`);
    if (!lo && L.tieColor === 'paisley') s.push(`<circle cx="${n(bx - 1)}" cy="${n(top + 28)}" r="2.2" fill="${P.stripe}"/><circle cx="${n(bx + 2)}" cy="${n(top + 38)}" r="1.8" fill="${P.stripe}"/>`);
    if (!P.ink) s.push(fl(`M${n(bx + 1)},${n(top + 18)} L${n(bx + 4)},${n(top + 18)} L${n(bx + w)},240 L${n(bx + 3)},240Z`, '#000', ' opacity=".2"'));
  };
  if (o === 'suit' || o === 'three_piece' || o === 'tweed') jacket(L.lapels === 'wide' ? 42 : 34);
  else if (o === 'clerical' || o === 'gown') {
    const gown = o === 'gown';
    s.push(`<path d="${body}" fill="${fillOf(P.ink ? '#3a3633' : '#1f1d24')}" stroke="${P.line}" stroke-width="${OW}"/>`);
    if (gown) for (const k of [-1, 1]) s.push(`<path d="M${n(bx + k * (nkw + 6))},${n(top - 1)} Q${n(bx + k * 30)},${n(top + 40)} ${n(bx + k * 22)},240 L${n(bx + k * 40)},240 Q${n(bx + k * 44)},${n(top + 30)} ${n(bx + k * (nkw + 14))},${n(top + 2)}Z" fill="${k < 0 ? '#3a3742' : '#141218'}" stroke="${P.line}" stroke-width="${OW * 0.8}"/>`);
    s.push(fl(shadeR, '#000', ' opacity=".25"'));
    s.push(`<path d="M${n(bx - nkw - 5)},${n(top - 2)} Q${n(bx)},${n(top + 8)} ${n(bx + nkw + 5)},${n(top - 2)} L${n(bx + nkw + 3)},${n(top + 4)} Q${n(bx)},${n(top + 13)} ${n(bx - nkw - 3)},${n(top + 4)}Z" fill="#f6f2ea" stroke="${P.line}" stroke-width="${OW * 0.7}"/>`);
    if (gown) s.push(`<path d="M${n(bx - 6)},${n(top + 9)} L${n(bx - 7)},${n(top + 32)} L${n(bx - 0.5)},${n(top + 32)} L${n(bx - 0.5)},${n(top + 10)}Z M${n(bx + 0.5)},${n(top + 10)} L${n(bx + 0.5)},${n(top + 32)} L${n(bx + 7)},${n(top + 32)} L${n(bx + 6)},${n(top + 9)}Z" fill="#ffffff" stroke="${P.line}" stroke-width="1.4"/>`);
    else s.push(`<rect x="${n(bx - 4)}" y="${n(top + 4)}" width="8" height="7" fill="#ffffff" stroke="${P.line}" stroke-width="1.2"/>`);
  } else if (o === 'turtleneck') {
    s.push(`<path d="${body}" fill="${fillOf(C)}" stroke="${P.line}" stroke-width="${OW}"/>`);
    s.push(fl(shadeR, CS, ' opacity=".9"'));
    if (!lo) for (let i = -4; i <= 4; i++) s.push(ln(`M${n(bx + i * 14)},${n(top + 24)} L${n(bx + i * 16)},240`, 1.2, CS, ' opacity=".6"'));
    const rc = `M${n(bx - nkw - 6)},${n(top + 8)} L${n(bx - nkw - 4)},${n(G.y(0.86))} Q${n(bx)},${n(G.y(0.9))} ${n(bx + nkw + 4)},${n(G.y(0.86))} L${n(bx + nkw + 6)},${n(top + 8)} Q${n(bx)},${n(top + 16)} ${n(bx - nkw - 6)},${n(top + 8)}Z`;
    s.push(`<path d="${rc}" fill="${fillOf(C)}" stroke="${P.line}" stroke-width="${OW * 0.9}"/>`);
    if (!lo) for (let i = 0; i < 3; i++) s.push(ln(`M${n(bx - nkw - 3)},${n(top - 4 - i * 6)} Q${n(bx)},${n(top + 2 - i * 6)} ${n(bx + nkw + 3)},${n(top - 4 - i * 6)}`, 1.4, CS));
    if (L.outfitColor !== 'black' && !L.pearls && G.build > 0.55) jacketOver();
  } else if (o === 'blouse' || o === 'twinset' || o === 'dress' || o === 'cardigan') {
    s.push(`<path d="${body}" fill="${fillOf(C)}" stroke="${P.line}" stroke-width="${OW}"/>`);
    s.push(fl(shadeR, CS, ' opacity=".9"'));
    if (!P.ink && !lo) s.push(ln(`M${n(100 - sw - 12)},${n(top + 22)} Q${n(100 - sw + 4)},${n(top + 9)} ${n(100 - nkw - 14)},${n(top + 3)}`, 3, CH, ' opacity=".8"'));
    const shirt = o === 'cardigan' ? P.shirt : o === 'twinset' ? mix(C, '#fff6e6', 0.45) : o === 'dress' ? C : (P.ink ? '#f4f1ea' : '#efe6d4');
    if (o === 'dress') {
      s.push(`<path d="M${n(bx - nkw - 4)},${n(top - 1)} Q${n(bx)},${n(top + 18)} ${n(bx + nkw + 4)},${n(top - 1)}" fill="${fillOf(P.sh)}" stroke="${P.line}" stroke-width="${OW * 0.8}"/>`);
      if (!lo) s.push(`<g fill="${CH}" opacity=".85">${[[-46, 28], [-24, 40], [-2, 30], [20, 44], [42, 30], [-36, 56], [32, 58]].map(([dx, dy]) => `<circle cx="${n(bx + dx)}" cy="${n(top + dy)}" r="2.4"/>`).join('')}</g>`);
    } else {
      s.push(`<path d="M${n(bx - nkw - 4)},${n(top - 2)} L${n(bx)},${n(top + (o === 'twinset' ? 14 : 30))} L${n(bx + nkw + 4)},${n(top - 2)} L${n(bx + nkw + 12)},${n(top + 2)} L${n(bx)},240 L${n(bx - nkw - 12)},${n(top + 2)}Z" fill="${fillOf(shirt)}" stroke="${P.line}" stroke-width="${OW * 0.8}"/>`);
      if (o === 'blouse') s.push(`<path d="M${n(bx - nkw - 6)},${n(top - 2)} L${n(bx)},${n(top + 26)} L${n(bx - 30)},${n(top + 28)} L${n(bx - nkw - 18)},${n(top + 4)}Z M${n(bx + nkw + 6)},${n(top - 2)} L${n(bx)},${n(top + 26)} L${n(bx + 30)},${n(top + 28)} L${n(bx + nkw + 18)},${n(top + 4)}Z" fill="${P.ink ? '#fff' : mix(shirt, '#fff', 0.5)}" stroke="${P.line}" stroke-width="${OW * 0.8}" stroke-linejoin="round"/>`);
      if (o === 'cardigan' || o === 'twinset') {
        if (o === 'cardigan') tie();
        for (let i = 0; i < 3; i++) s.push(`<circle cx="${n(bx + (o === 'twinset' ? 14 : 9))}" cy="${n(top + 40 + i * 14)}" r="2.1" fill="${P.ink ? '#fff' : mix(C, '#fff', 0.5)}" stroke="${P.line}" stroke-width=".9"/>`);
        if (!lo) for (let i = -3; i <= 3; i++) if (i) s.push(ln(`M${n(bx + i * 20)},${n(top + 30)} L${n(bx + i * 22)},240`, 1.1, CS, ' opacity=".55"'));
      }
    }
  } else if (o === 'plaid_shirt') {
    s.push(`<path d="${body}" fill="url(#${id}pl)" stroke="${P.line}" stroke-width="${OW}"/>`);
    s.push(fl(shadeR, '#1a0f14', ' opacity=".28"'));
    s.push(`<path d="M${n(bx - nkw - 4)},${n(top - 2)} L${n(bx)},${n(top + 22)} L${n(bx + nkw + 4)},${n(top - 2)}Z" fill="${fillOf(P.sh)}" stroke="${P.line}" stroke-width="${OW * 0.8}"/>`);
    s.push(`<path d="M${n(bx - nkw - 6)},${n(top - 3)} L${n(bx - 1)},${n(top + 22)} L${n(bx - 20)},${n(top + 22)}Z M${n(bx + nkw + 6)},${n(top - 3)} L${n(bx + 1)},${n(top + 22)} L${n(bx + 20)},${n(top + 22)}Z" fill="url(#${id}pl)" stroke="${P.line}" stroke-width="${OW * 0.8}" stroke-linejoin="round"/>`);
    s.push(ln(`M${n(bx)},${n(top + 22)} L${n(bx)},240`, 1.6));
  } else if (o === 'safari') {
    s.push(`<path d="${body}" fill="${fillOf(C)}" stroke="${P.line}" stroke-width="${OW}"/>`);
    s.push(fl(shadeR, CS, ' opacity=".9"'));
    s.push(`<path d="M${n(bx - nkw - 4)},${n(top - 2)} L${n(bx)},${n(top + 24)} L${n(bx + nkw + 4)},${n(top - 2)}Z" fill="${fillOf(P.sh)}" stroke="${P.line}" stroke-width="${OW * 0.8}"/>`);
    s.push(`<path d="M${n(bx - nkw - 6)},${n(top - 3)} L${n(bx - 1)},${n(top + 24)} L${n(bx - 24)},${n(top + 18)}Z M${n(bx + nkw + 6)},${n(top - 3)} L${n(bx + 1)},${n(top + 24)} L${n(bx + 24)},${n(top + 18)}Z" fill="${fillOf(CH)}" stroke="${P.line}" stroke-width="${OW * 0.8}" stroke-linejoin="round"/>`);
    for (const k of [-1, 1]) s.push(`<rect x="${n(bx + k * 34 - 11)}" y="${n(top + 34)}" width="22" height="22" rx="2" fill="none" stroke="${P.line}" stroke-width="1.4"/><path d="M${n(bx + k * 34 - 12)},${n(top + 34)} h24 v7 h-24Z" fill="${fillOf(CS)}" stroke="${P.line}" stroke-width="1.4"/>`);
    s.push(ln(`M${n(bx)},${n(top + 24)} L${n(bx)},240`, 1.6));
  } else jacket(40);

  function jacketOver() {
    const lap = (k) => `M${n(bx + k * (nkw + 12))},${n(top + 4)} L${n(bx + k * 38)},${n(top + 22)} L${n(bx + k * 30)},${n(top + 28)} L${n(bx + k * 22)},240 L${n(bx + k * 62)},240 L${n(bx + k * 58)},${n(top + 8)}Z`;
    s.push(`<path d="${lap(-1)}" fill="${fillOf(P.ink ? '#bbb' : mix(C, '#3a2a20', 0.5))}" stroke="${P.line}" stroke-width="${OW * 0.8}"/>`);
    s.push(`<path d="${lap(1)}" fill="${fillOf(P.ink ? '#888' : mix(C, '#1a1010', 0.62))}" stroke="${P.line}" stroke-width="${OW * 0.8}"/>`);
  }
  if (L.pearls) for (let i = -6; i <= 6; i++) { const a = i / 6; s.push(`<circle cx="${n(bx + a * (nkw + 7))}" cy="${n(top + 4 + 10 * (1 - a * a))}" r="${lo ? 3 : 2.6}" fill="#f6efe0" stroke="${P.line}" stroke-width=".8"/>`); }
  if (L.brooch && !lo) s.push(`<circle cx="${n(bx - 34)}" cy="${n(top + 26)}" r="4.5" fill="${P.ink ? '#ddd' : '#d9a93a'}" stroke="${P.line}" stroke-width="1.2"/><circle cx="${n(bx - 34)}" cy="${n(top + 26)}" r="1.8" fill="${P.ink ? '#777' : '#8a2a3a'}"/>`);
  return s.join('');
}

function propsHead(L, G, P, lo, OW, ln, fl) {
  const mx = 100 + G.fx * 1.1, my = G.mouthY;
  const p = L.prop;
  if (p === 'pipe') return `<path d="M${n(mx + 7)},${n(my + 2)} L${n(mx + 26)},${n(my + 10)}" stroke="${P.ink ? '#333' : '#3a2416'}" stroke-width="4" stroke-linecap="round"/><path d="M${n(mx + 22)},${n(my + 4)} h12 v12 q-6,5 -12,0Z" fill="${P.ink ? '#555' : '#6a3d22'}" stroke="${P.line}" stroke-width="1.6"/>${lo ? '' : `<path d="M${n(mx + 28)},${n(my)} q-4,-6 0,-12 q4,-6 0,-12" stroke="#cfc8bc" stroke-width="1.6" fill="none" opacity=".75"/>`}`;
  if (p === 'cigar') return `<path d="M${n(mx + 6)},${n(my + 2)} L${n(mx + 28)},${n(my + 6)}" stroke="${P.ink ? '#555' : '#6a3d22'}" stroke-width="5" stroke-linecap="round"/><circle cx="${n(mx + 29)}" cy="${n(my + 6)}" r="2" fill="#e05a2a"/>`;
  if (p === 'cigarette') return `<path d="M${n(mx + 6)},${n(my + 1)} L${n(mx + 22)},${n(my + 5)}" stroke="#f4f0e6" stroke-width="2.6" stroke-linecap="round"/><path d="M${n(mx + 20)},${n(my + 4.5)} L${n(mx + 23)},${n(my + 5.3)}" stroke="#e05a2a" stroke-width="2.6"/>${lo ? '' : `<path d="M${n(mx + 24)},${n(my + 2)} q-3,-6 1,-10 q4,-5 0,-10" stroke="#cfc8bc" stroke-width="1.3" fill="none" opacity=".7"/>`}`;
  if (p === 'hard_hat') {
    const T = G.T;
    return `<path d="M${n(100 - G.tw - 16)},${n(G.y(0.16))} Q${n(100)},${n(G.y(0.21))} ${n(100 + G.tw + 16)},${n(G.y(0.16))} L${n(100 + G.tw + 6)},${n(G.y(0.1))} Q${n(100 + G.tw)},${n(T - 22)} ${n(100)},${n(T - 22)} Q${n(100 - G.tw)},${n(T - 22)} ${n(100 - G.tw - 6)},${n(G.y(0.1))}Z" fill="${P.ink ? '#ddd' : '#f2c230'}" stroke="${P.line}" stroke-width="${OW}"/><path d="M100,${n(T - 22)} v${n(G.y(0.1) - T + 20)}" stroke="${P.line}" stroke-width="2"/>`;
  }
  return '';
}
function propsBody(L, G, P, lo, OW, ln, fl) {
  const top = 191 - 4 * G.build;
  const bx = 100 + G.fx * 0.3;
  if (L.prop === 'rose') return `<g transform="translate(${n(bx - 34)},${n(top + 28)}) scale(${lo ? 1.8 : 1.45})"><path d="M0,0 l-3,12" stroke="#2f6b2a" stroke-width="2"/><path d="M-2,6 q-7,-1 -8,4 q6,1 8,-4Z" fill="${P.ink ? '#888' : '#3c8a34'}" stroke="${P.line}" stroke-width="1"/><circle r="6.5" fill="${P.ink ? '#666' : '#d8233a'}" stroke="${P.line}" stroke-width="1.6"/><path d="M-3,-1 q3,-4 6,0 q-2,3 -5,2 M-1,-4 q4,1 4,5" stroke="${P.ink ? '#333' : '#8e0f22'}" stroke-width="1.3" fill="none"/></g>`;
  if (L.prop === 'mukluks_badge') return `<g transform="translate(${n(bx - 36)},${n(top + 28)})"><circle r="${lo ? 7 : 5.5}" fill="${P.ink ? '#ddd' : '#c8202f'}" stroke="${P.line}" stroke-width="1.4"/><path d="M0,-3 l1,2 2,-.5 -1,2 1.5,1 -3.5,0 0,2.5 -.5,0 0,-2.5 -3.5,0 1.5,-1 -1,-2 2,.5Z" fill="#fff"/></g>`;
  if (L.prop === 'reading_glasses_on_chain') return `<path d="M${n(bx - 26)},${n(top + 2)} Q${n(bx - 20)},${n(top + 44)} ${n(bx)},${n(top + 46)} Q${n(bx + 20)},${n(top + 44)} ${n(bx + 26)},${n(top + 2)}" stroke="${P.ink ? '#777' : '#c9a04a'}" stroke-width="1.2" fill="none"/><g transform="translate(${n(bx)},${n(top + 50)})"><ellipse cx="-8" rx="7" ry="5" fill="${P.lens}" fill-opacity=".25" stroke="${P.line}" stroke-width="1.6"/><ellipse cx="8" rx="7" ry="5" fill="${P.lens}" fill-opacity=".25" stroke="${P.line}" stroke-width="1.6"/></g>`;
  return '';
}

// -- the three renderings of one LOOK (style bible 11)
/** 'poster': the colour portrait (96 px and up); 'cut': newsprint, two inks; 'sig': under 56 px, tight and bold. */
export const FRAMES = ['poster', 'cut', 'sig'];
export const CUT_INK = '#1B1A17';
export const CUT_PAPER = '#FBF8EF';
const CUT_DOTS = [1, 1.7, 2.5, 3.3];
/** The four shared dot screens on paper (radius on a 7-unit grid at 45 degrees), plus the hatch slot as dots. */
function cutDots(id) {
  const pat = (pid, r) => `<pattern id="${pid}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="${CUT_PAPER}"/><circle cx="3.5" cy="3.5" r="${r}" fill="${CUT_INK}"/></pattern>`;
  return CUT_DOTS.map((r, i) => pat(`${id}c${i + 1}`, r)).join('') + pat(`${id}x`, CUT_DOTS[0]);
}
/**
 * Reduce a drawn portrait to two inks: every solid fill becomes paper, ink, or one of the four dot screens by its
 * lightness; every stroke becomes ink (or paper when it is a highlight). Skin is paper; hair and cloth are ink or dots.
 */
function toTwoInks(markup, id) {
  const hexL = (h) => {
    let x = h.slice(1); if (x.length === 3) x = x.split('').map((c) => c + c).join('');
    return lum('#' + x.slice(0, 6));
  };
  const fill = (h) => {
    const v = hexL(h);
    if (v > 0.8) return CUT_PAPER;
    if (v < 0.16) return CUT_INK;
    const i = v > 0.62 ? 1 : v > 0.45 ? 2 : v > 0.3 ? 3 : 4;
    return `url(#${id}c${i})`;
  };
  return markup
    .replace(/(<pattern[\s\S]*?<\/pattern>)|\sfill="(#[0-9a-fA-F]{3,8})"/g, (m, pat, h) => (pat ? pat : ` fill="${fill(h)}"`))
    .replace(/(<pattern[\s\S]*?<\/pattern>)|\sstroke="(#[0-9a-fA-F]{3,8})"/g, (m, pat, h) => (pat ? pat : ` stroke="${hexL(h) > 0.8 ? CUT_PAPER : CUT_INK}"`));
}
/** The distinguishing mark of a leader at small sizes, drawn from the LOOK they already have (looks.js SIG_MARKS). */
function markLook(L, mark) {
  const M = { ...L };
  if (mark === 'hair' && M.hair !== 'bald') M.hairVolume = Math.min(1, M.hairVolume + 0.35);
  if (mark === 'brow') { M.brow = 1; if (M.browShape === 'straight') M.browShape = 'bushy'; }
  if (mark === 'chin') M.chin = Math.min(1, M.chin + 0.3);
  return M;
}
/** The rose, worn at the jaw line where the sig crop can still see it. */
function sigRose(G, P) {
  const x = 100 - G.cw - 4, y = G.chinY + 4;
  return `<g transform="translate(${n(x)},${n(y)}) scale(2)"><circle r="6.5" fill="${P.ink ? '#666' : '#d8233a'}" stroke="${P.line}" stroke-width="1.4"/><path d="M-3,-1 q3,-4 6,0 q-2,3 -5,2 M-1,-4 q4,1 4,5" stroke="${P.ink ? '#333' : '#8e0f22'}" stroke-width="1.2" fill="none"/></g>`;
}

/**
 * A neutral silhouette (no gender, no features) for a character who has no title yet. Ink-two on the ground.
 * opts: { px, frame: 'poster'|'cut'|'sig', label }
 */
export function silhouette(opts = {}) {
  const px = opts.px || 72;
  const sig = opts.frame === 'sig';
  const vb = sig ? '30 8 140 168' : '0 0 200 240';
  const label = opts.label ? esc(opts.label) : null;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${px}" height="${Math.round(px * 1.2)}" class="ap-cari ap-cari--silhouette"${label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"'}>`
    + `<rect width="200" height="240" fill="#E3DAC4"/>`
    + `<path d="M100,40 C128,40 144,62 144,92 C144,124 126,150 100,150 C74,150 56,124 56,92 C56,62 72,40 100,40Z" fill="#544E45"/>`
    + `<path d="M84,146 L116,146 L120,170 C160,176 186,196 192,240 L8,240 C14,196 40,176 80,170Z" fill="#544E45"/>`
    + (sig ? `<rect x="31" y="9" width="138" height="165.6" fill="none" stroke="${CUT_INK}" stroke-width="1" vector-effect="non-scaling-stroke"/>` : '')
    + '</svg>';
}
