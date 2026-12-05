// AllPol caricature generator (ARCH §9.3). Pure: LOOK -> SVG string. Deterministic.
//
// Editorial-illustration style: layered SVG with skin planes (gradient + shadow and highlight shapes),
// textured hair with strands and volume, shaped brows, eyes with lids and irises, lips with form,
// age lines, period clothes (lapels, shirt collars, ties, pearls) with fabric texture.
// mode 'color' (default) or 'ink' (pen-and-ink with cross-hatching, for newspapers and cartoons).
//
// Policy (ARCH §9.1 rule 2): exaggeration only touches neutral features (head size, chin, jaw, ears,
// brows, hair volume, glasses, smile width, jowls). Skin tone comes from a fixed natural palette and is
// never shifted by expression, age, exaggeration or mode (ink mode greys everything equally).
// Eye shape, nose size and lips are never exaggerated. `exaggerate` is capped at 0.6 for real people.

import { esc, hash, clamp, n, mix, darken, lighten, grey, lum, rng } from './util.js';

// ------------------------------------------------------------------ LOOK v1 schema
export const LOOK_ENUMS = {
  face: ['oval', 'round', 'long', 'square', 'heart'],
  browShape: ['straight', 'arched', 'bushy'],
  eyes: ['round', 'narrow', 'heavy', 'bright'],
  eyeColor: ['brown', 'dark', 'hazel', 'green', 'blue', 'grey'],
  nose: ['small', 'straight', 'long', 'rounded', 'aquiline'],
  mouth: ['thin', 'wide', 'grin', 'pursed'],
  hair: ['bald', 'receding', 'side_part', 'combover', 'bouffant', 'feathered', 'shag', 'afro', 'long_straight', 'curly', 'bob', 'beehive', 'perm', 'pompadour', 'brush_cut', 'wavy_swept'],
  hairColor: ['black', 'dark_brown', 'brown', 'auburn', 'blond', 'red', 'grey', 'white', 'salt_pepper'],
  facial: ['none', 'moustache', 'walrus', 'pencil', 'beard', 'goatee', 'mutton_chops'],
  glasses: ['none', 'aviator', 'horn_rim', 'wire', 'half_moon', 'big_square', 'cat_eye'],
  outfit: ['suit', 'three_piece', 'tweed', 'turtleneck', 'blouse', 'dress', 'twinset', 'clerical', 'plaid_shirt', 'cardigan', 'safari'],
  outfitColor: ['navy', 'brown', 'grey', 'tan', 'green', 'burgundy', 'black', 'cream'],
  tie: ['none', 'wide', 'narrow', 'bow', 'ascot'],
  tieColor: ['maroon', 'navy', 'gold', 'green', 'rust', 'brown', 'silver', 'red', 'paisley', 'striped'],
  lapels: ['wide', 'normal'],
  collar: ['wide', 'normal'],
  prop: ['none', 'pipe', 'cigar', 'cigarette', 'rose', 'hard_hat', 'mukluks_badge', 'reading_glasses_on_chain'],
  // Only neutral features may be a signature (policy). No skin, eyes, nose or lips here, ever.
  signature: ['chin', 'jaw', 'ears', 'brow', 'hair', 'glasses', 'smile', 'jowls', 'none'],
};
export const LOOK_RANGES = {
  skin: [0, 7, 1], jaw: [-1, 1, 0.1], chin: [-1, 1, 0.1], cheeks: [0, 1, 0.1], jowls: [0, 1, 0.1],
  cheekbones: [0, 1, 0.1], headW: [-1, 1, 0.1], brow: [0, 1, 0.1], ears: [0, 1, 0.1],
  hairVolume: [0, 1, 0.1], hairline: [0, 1, 0.1], sideburns: [0, 2, 1], age: [25, 90, 1], exaggerate: [0, 0.8, 0.05],
};
export const LOOK_BOOLS = ['teeth', 'stubble', 'pearls', 'earrings', 'brooch', 'freckles'];
export const EXPRESSIONS = ['neutral', 'smile', 'grin', 'frown', 'shout', 'worried', 'smug'];
export const MOOD_TO_EXPRESSION = { friendly: 'smile', neutral: 'neutral', guarded: 'worried', hostile: 'frown', heckling: 'shout', triumph: 'grin', edge: 'smug' };
export const FORBIDDEN_SIGNATURES = ['skin', 'eyes', 'eyeShape', 'nose', 'noseWidth', 'lips', 'mouthSize'];

export const DEFAULT_LOOK = Object.freeze({
  v: 1, skin: 1, face: 'oval', jaw: 0, chin: 0, cheeks: 0.3, jowls: 0, cheekbones: 0.3, headW: 0,
  brow: 0.4, browShape: 'straight', eyes: 'round', eyeColor: 'brown', ears: 0.4,
  nose: 'straight', mouth: 'thin', teeth: false,
  hair: 'side_part', hairColor: 'brown', hairVolume: 0.4, hairline: 0.1,
  sideburns: 0, facial: 'none', stubble: false, glasses: 'none',
  outfit: 'suit', outfitColor: 'navy', tie: 'wide', tieColor: 'maroon', lapels: 'wide', collar: 'wide',
  pearls: false, earrings: false, brooch: false, freckles: false, prop: 'none',
  age: 45, exaggerate: 0.35, signature: 'none',
});

/** Fill defaults, drop unknown keys, clamp ranges, enforce enums. `real` caps exaggeration at 0.6. */
export function normalizeLook(look, { real = false } = {}) {
  const out = { ...DEFAULT_LOOK };
  const src = look || {};
  for (const [k, vals] of Object.entries(LOOK_ENUMS)) if (vals.includes(src[k])) out[k] = src[k];
  for (const [k, [lo, hi]] of Object.entries(LOOK_RANGES)) {
    const v = Number(src[k]);
    if (src[k] !== undefined && src[k] !== null && Number.isFinite(v)) out[k] = clamp(v, lo, hi);
  }
  out.skin = Math.round(out.skin);
  out.sideburns = Math.round(out.sideburns);
  for (const k of LOOK_BOOLS) if (typeof src[k] === 'boolean') out[k] = src[k];
  out.exaggerate = clamp(out.exaggerate, 0, real ? 0.6 : 0.8);
  out.v = 1;
  return out;
}

// ------------------------------------------------------------------ palettes
// Natural skin palette (index 0..7, light to deep). Never shifted for effect.
export const SKIN = ['#f7dfca', '#efcdb0', '#e5bb96', '#d4a27a', '#bd8a60', '#9c6a45', '#7b4e33', '#573624'];
const HAIR = {
  black: '#1c1714', dark_brown: '#3a281d', brown: '#6b4a2f', auburn: '#8c4a2b', blond: '#cfa962',
  red: '#a9532c', grey: '#9c978f', white: '#e6e2da', salt_pepper: '#5f5a55',
};
const EYE = { brown: '#6b4423', dark: '#2e1d12', hazel: '#7d6a33', green: '#4f7a4a', blue: '#4f7fae', grey: '#7c8a94' };
const CLOTH = {
  navy: '#26324f', brown: '#5b4030', grey: '#5d6168', tan: '#a88b62', green: '#3f5a3c',
  burgundy: '#6e2433', black: '#1f2024', cream: '#e7dcc2',
};
const TIE = {
  maroon: '#7a1f2b', navy: '#1f2f5a', gold: '#c49a2c', green: '#2f5d3a', rust: '#a4502a',
  brown: '#6a4527', silver: '#9aa0a8', red: '#b3242f', paisley: '#7d3c5a', striped: '#29406e',
};
const INK = '#231a16';

// ------------------------------------------------------------------ geometry
const FACE = {
  oval: { fw: 44, cw: 47, jw: 37, chw: 13, top: 36, chin: 166 },
  round: { fw: 46, cw: 52, jw: 44, chw: 19, top: 38, chin: 162 },
  long: { fw: 41, cw: 44, jw: 35, chw: 13, top: 32, chin: 174 },
  square: { fw: 46, cw: 49, jw: 46, chw: 21, top: 36, chin: 166 },
  heart: { fw: 48, cw: 48, jw: 33, chw: 10, top: 36, chin: 166 },
};

function geometry(L) {
  const e = L.exaggerate;
  const sig = (k) => (L.signature === k ? e : 0);
  const f = FACE[L.face];
  const wk = 1 + 0.07 * L.headW;
  const cx = 100;
  const top = f.top;
  let chinY = f.chin + 7 * L.chin + 14 * sig('chin') + 3 * L.jowls;
  const len = f.chin - top;
  const eyeY = top + 0.475 * len;
  const fw = f.fw * wk;
  const cw = (f.cw + 4 * L.cheeks + 2 * L.cheekbones) * wk;
  const jw = (f.jw + 7 * L.jaw + 12 * sig('jaw') + 3 * L.jowls) * wk;
  const chw = Math.max(6, f.chw + 4 * L.chin + 7 * sig('chin') + 5 * sig('jaw'));
  const jowl = clamp(L.jowls + 0.7 * sig('jowls'), 0, 1.4);
  const browY = eyeY - 11;
  const noseTip = top + 0.7 * len + (L.nose === 'long' ? 4 : L.nose === 'small' ? -3 : 0);
  const mouthY = top + 0.83 * len + 0.25 * (chinY - f.chin);
  const jawY = mouthY + 3;
  const exX = 0.41 * fw + 0.4;
  const earS = 0.82 + 0.36 * L.ears + 0.55 * sig('ears');
  const headScale = 1.1 + 0.12 * e;
  const age = L.age;
  const aget = clamp((age - 34) / 46, 0, 1);
  return { cx, top, chinY, eyeY, fw, cw, jw, chw, jowl, browY, noseTip, mouthY, jawY, exX, earS, headScale, age, aget, e, sig };
}

function headPath(G, inset = 0) {
  const { cx, top, eyeY, fw, cw, jw, chw, chinY, jawY, jowl } = G;
  const t = top + inset, f = fw - inset, c = cw - inset, j = jw - inset, ch = Math.max(2, chw - inset), cy = chinY - inset;
  const cheekY = eyeY + 15;
  const jx = 3 * jowl;
  const side = (s) => {
    const X = (d) => n(cx + s * d);
    return [`C ${X(f * 0.64)} ${n(t)} ${X(f)} ${n(t + 17)} ${X(f)} ${n(eyeY - 13)}`,
      `C ${X(f)} ${n(eyeY - 3)} ${X(c)} ${n(eyeY + 3)} ${X(c)} ${n(cheekY)}`,
      `C ${X(c)} ${n(cheekY + 13)} ${X(j + 2 + jx)} ${n(jawY - 8)} ${X(j + jx)} ${n(jawY + 2 * jowl)}`,
      `C ${X(j - 3 + jx * 0.8)} ${n(jawY + 12 + 5 * jowl)} ${X(ch + 9)} ${n(cy + 0.5)} ${X(0)} ${n(cy + 0.5)}`];
  };
  const r = side(1), l = side(-1);
  // left side reversed: rebuild with reversed control points
  const X = (d) => n(cx - d);
  const back = [
    `C ${X(ch + 9)} ${n(cy + 0.5)} ${X(j - 3 + jx * 0.8)} ${n(jawY + 12 + 5 * jowl)} ${X(j + jx)} ${n(jawY + 2 * jowl)}`,
    `C ${X(j + 2 + jx)} ${n(jawY - 8)} ${X(c)} ${n(cheekY + 13)} ${X(c)} ${n(cheekY)}`,
    `C ${X(c)} ${n(eyeY + 3)} ${X(f)} ${n(eyeY - 3)} ${X(f)} ${n(eyeY - 13)}`,
    `C ${X(f)} ${n(t + 17)} ${X(f * 0.64)} ${n(t)} ${n(cx)} ${n(t)}`,
  ];
  void l;
  return `M ${n(cx)} ${n(t)} ${r.join(' ')} ${back.join(' ')} Z`;
}

// ------------------------------------------------------------------ paint context
function paint(L, mode) {
  const ink = mode === 'ink';
  const skin0 = SKIN[L.skin];
  const g = (c) => (ink ? grey(c) : c);
  const skin = ink ? '#fbf8f1' : skin0;
  const shadowBase = ink ? '#000' : mix(skin0, '#5a2e22', 0.5);
  let hair = HAIR[L.hairColor];
  // greying with age for natural colours (deterministic per look)
  if (!ink && !['grey', 'white', 'salt_pepper'].includes(L.hairColor) && L.age > 52) {
    hair = mix(hair, '#a7a29a', clamp((L.age - 52) / 40, 0, 0.55));
  }
  const hairInk = ink ? (lum(hair) > 0.6 ? '#f4f1ea' : lum(hair) > 0.35 ? '#8c8c8c' : '#2a2a2a') : hair;
  return {
    skin, skin0,
    skinLight: ink ? '#ffffff' : lighten(skin0, 0.16),
    skinDark: ink ? '#d8d3c8' : mix(skin0, '#5a2e22', 0.22),
    shadow: shadowBase,
    blush: ink ? 'none' : mix(skin0, '#d0484a', 0.28),
    lip: ink ? '#9a9a9a' : mix(skin0, '#9c3f3a', L.skin >= 5 ? 0.25 : 0.38),
    lipDark: ink ? '#555' : mix(skin0, '#5b1f1d', 0.5),
    hair: hairInk,
    hairLight: ink ? '#fff' : lighten(hairInk, lum(hairInk) > 0.6 ? 0.35 : 0.28),
    hairDark: ink ? '#000' : darken(hairInk, 0.38),
    brow: ink ? '#222' : (lum(hair) > 0.65 ? mix(hair, '#6b6560', 0.35) : darken(hair, 0.18)),
    eye: ink ? '#333' : EYE[L.eyeColor],
    cloth: g(CLOTH[L.outfitColor]),
    tie: g(TIE[L.tieColor]),
    ink: INK, inkMode: ink,
    g,
  };
}

// ------------------------------------------------------------------ renderer
const cache = new Map();
const HEAD_DROP = 10;   // headroom for big 1970s hair

/**
 * Render a LOOK as SVG.
 * opts: { size: px|'xs'..'xl', expression, background: party code | 'paper' | 'night' | null,
 *         mode: 'color'|'ink', label, bust: true (false = head only, for cartoons), real, idPrefix, title: bool }
 */
export function renderCaricature(look, opts = {}) {
  const key = JSON.stringify([look, opts]);
  if (cache.has(key)) return cache.get(key);
  const svg = draw(look, opts);
  if (cache.size > 600) cache.clear();
  cache.set(key, svg);
  return svg;
}

const BG = {
  PC: ['#3f6fc0', '#1b3c78'], LIB: ['#df4a55', '#8c1520'], NDP: ['#f6a64c', '#b8650c'],
  SC: ['#4fae5d', '#1f6a2c'], OTH: ['#9aa3b2', '#5a6272'], paper: ['#f4ecd8', '#ddd0b0'], night: ['#2b3446', '#161b25'],
};

function draw(look, opts) {
  const L = normalizeLook(look, { real: !!opts.real });
  const mode = opts.mode === 'ink' ? 'ink' : 'color';
  const px = typeof opts.size === 'number' ? opts.size : ({ xs: 32, sm: 44, md: 72, lg: 128, xl: 200 }[opts.size] || 72);
  const full = px >= 60 || opts.detail === 'full';
  const expr = EXPRESSIONS.includes(opts.expression) ? opts.expression : 'neutral';
  const P = paint(L, mode);
  const G = geometry(L);
  const id = (opts.idPrefix || 'k') + hash(JSON.stringify([L, expr, mode, opts.background || null, opts.bust !== false, full])).toString(36);
  const R = rng(hash(JSON.stringify(L)));   // texture choices depend on the look only, never on the expression
  const defs = [];
  const out = [];
  const bust = opts.bust !== false;

  // ---- defs
  defs.push(`<radialGradient id="${id}s" cx="0.4" cy="0.36" r="0.75"><stop offset="0" stop-color="${P.skinLight}"/><stop offset="0.62" stop-color="${P.skin}"/><stop offset="1" stop-color="${P.skinDark}"/></radialGradient>`);
  defs.push(`<linearGradient id="${id}h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.hairLight}"/><stop offset="0.45" stop-color="${P.hair}"/><stop offset="1" stop-color="${P.hairDark}"/></linearGradient>`);
  defs.push(`<linearGradient id="${id}c" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${lighten(P.cloth, 0.14)}"/><stop offset="0.5" stop-color="${P.cloth}"/><stop offset="1" stop-color="${darken(P.cloth, 0.32)}"/></linearGradient>`);
  defs.push(`<linearGradient id="${id}n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.shadow}" stop-opacity="${P.inkMode ? 0 : 0.55}"/><stop offset="1" stop-color="${P.shadow}" stop-opacity="0"/></linearGradient>`);
  if (P.inkMode) {
    defs.push(`<pattern id="${id}x" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><line x1="0" y1="0" x2="0" y2="4" stroke="#222" stroke-width="0.9"/></pattern>`);
    defs.push(`<pattern id="${id}xx" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)"><line x1="0" y1="0" x2="0" y2="4" stroke="#222" stroke-width="0.8"/></pattern>`);
  }
  // shading helper: colour mode = translucent shadow colour; ink mode = hatching
  const shade = (d, op = 0.3, extra = '') => P.inkMode
    ? `<path d="${d}" fill="url(#${id}x)" opacity="${n(Math.min(1, op * 2.2))}"${extra}/>`
    : `<path d="${d}" fill="${P.shadow}" opacity="${n(op)}"${extra}/>`;
  const shade2 = (d, op = 0.3) => P.inkMode ? `<path d="${d}" fill="url(#${id}xx)" opacity="${n(Math.min(1, op * 2))}"/>` : '';
  const hi = (d, op = 0.25) => P.inkMode ? '' : `<path d="${d}" fill="#fff" opacity="${n(op)}"/>`;
  const stroke = (d, w = 1.2, op = 1, col = P.ink, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round" opacity="${n(op)}"${extra}/>`;

  // ---- background
  const bgKey = opts.background;
  if (bgKey && BG[bgKey]) {
    const [a, b] = P.inkMode ? ['#f2efe6', '#d9d4c7'] : BG[bgKey];
    defs.push(`<radialGradient id="${id}b" cx="0.5" cy="0.38" r="0.7"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`);
    out.push(`<rect width="200" height="240" fill="url(#${id}b)"/>`);
    if (full && !P.inkMode) out.push(`<circle cx="100" cy="104" r="86" fill="#fff" opacity="0.07"/>`);
  }

  const { cx } = G;
  const hs = G.headScale;
  const headT = `translate(0 ${n(HEAD_DROP)}) translate(${n(cx)} 182) scale(${n(hs * 100) / 100}) translate(${n(-cx)} -182)`;

  // ---- hair (back layer), drawn in head space
  const hairParts = hairShapes(L, G, P, R, full, id);
  if (hairParts.back) out.push(`<g transform="${headT}">${hairParts.back}</g>`);

  // ---- neck
  const nw = G.jw * 0.52 + 2 + (L.outfit === 'turtleneck' ? 2 : 0);
  const neckTop = G.jawY - 6;
  const neck = `M ${n(cx - nw)} ${n(neckTop)} L ${n(cx - nw - 1.5)} 200 L ${n(cx + nw + 1.5)} 200 L ${n(cx + nw)} ${n(neckTop)} Z`;
  out.push(`<g transform="${headT}"><path d="${neck}" fill="${P.skinDark}" stroke="${P.ink}" stroke-width="1.6"/>`
    + `<path d="M ${n(cx - nw)} ${n(neckTop)} L ${n(cx + nw)} ${n(neckTop)} L ${n(cx + nw + 1)} ${n(G.chinY + 16)} L ${n(cx - nw - 1)} ${n(G.chinY + 16)} Z" fill="url(#${id}n)"/>`
    + (P.inkMode ? `<path d="M ${n(cx - nw)} ${n(G.chinY - 2)} Q ${n(cx)} ${n(G.chinY + 16)} ${n(cx + nw)} ${n(G.chinY - 2)} L ${n(cx + nw)} ${n(G.chinY + 6)} Q ${n(cx)} ${n(G.chinY + 18)} ${n(cx - nw)} ${n(G.chinY + 6)} Z" fill="url(#${id}x)"/>` : '')
    + (full && G.aget > 0.45 ? stroke(`M ${n(cx - nw * 0.6)} ${n(G.chinY + 14)} Q ${n(cx)} ${n(G.chinY + 18)} ${n(cx + nw * 0.6)} ${n(G.chinY + 14)}`, 0.8, 0.35 * G.aget) : '')
    + `</g>`);

  // ---- body / outfit
  if (bust) out.push(`<g>${outfit(L, G, P, R, full, id, nw, stroke, shade, defs)}</g>`);

  // ---- head group
  const head = [];
  head.push(ears(L, G, P, full, stroke, shade));
  const hp = headPath(G);
  head.push(`<path d="${hp}" fill="url(#${id}s)" stroke="${P.ink}" stroke-width="2.2" stroke-linejoin="round"/>`);
  head.push(skinShading(L, G, P, full, shade, shade2, hi, stroke, expr));
  if (L.facial === 'beard' || L.facial === 'goatee' || L.facial === 'mutton_chops' || L.stubble) head.push(facialHairBase(L, G, P, R, full, stroke));
  head.push(eyesAndBrows(L, G, P, full, expr, stroke, id));
  head.push(nose(L, G, P, full, shade, hi, stroke));
  head.push(mouth(L, G, P, full, expr, stroke, shade));
  head.push(ageLines(L, G, P, full, expr, stroke));
  if (L.facial !== 'none') head.push(facialHairTop(L, G, P, R, full, stroke));
  if (L.sideburns > 0 && !['bald'].includes(L.hair)) head.push(sideburns(L, G, P, stroke));
  if (hairParts.front) head.push(hairParts.front);
  head.push(glasses(L, G, P, full, stroke, id, defs));
  if (L.earrings) head.push(earrings(L, G, P));
  head.push(propsHead(L, G, P, full, stroke));
  head.push(expressionExtras(G, P, expr, stroke));
  out.push(`<g transform="${headT}">${head.join('')}</g>`);

  if (bust) out.push(`<g>${propsBody(L, G, P, full, stroke, nw)}</g>`);

  const px2 = Math.round(px * 1.2);
  const label = opts.label ? esc(opts.label) : null;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240" width="${px}" height="${px2}" class="ap-cari"${label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"'}>`
    + (label && opts.title !== false ? `<title>${label}</title>` : '')
    + `<defs>${defs.join('')}</defs>${out.join('')}</svg>`;
  return svg;
}

// ------------------------------------------------------------------ ears
function ears(L, G, P, full, stroke, shade) {
  const { cx, eyeY, cw, earS } = G;
  const parts = [];
  for (const s of [-1, 1]) {
    const x0 = cx + s * (cw - 4);
    const t = eyeY - 5;
    const X = (d) => n(x0 + s * d * earS);
    const Y = (d) => n(t + d * earS);
    const d = `M ${n(x0)} ${Y(0)} C ${X(8)} ${Y(-5)} ${X(15)} ${Y(4)} ${X(13)} ${Y(14)} C ${X(12)} ${Y(23)} ${X(8)} ${Y(30)} ${X(3)} ${Y(32)} C ${X(1)} ${Y(33)} ${n(x0 - s)} ${Y(31)} ${n(x0 - s)} ${Y(28)} Z`;
    parts.push(`<path d="${d}" fill="${s > 0 ? P.skinDark : P.skin}" stroke="${P.ink}" stroke-width="1.8"/>`);
    if (full) {
      parts.push(stroke(`M ${X(3)} ${Y(5)} C ${X(9)} ${Y(3)} ${X(11)} ${Y(11)} ${X(8)} ${Y(17)} C ${X(6)} ${Y(21)} ${X(8)} ${Y(25)} ${X(5)} ${Y(27)}`, 1, 0.6));
      parts.push(shade(`M ${X(3)} ${Y(6)} C ${X(8)} ${Y(5)} ${X(9)} ${Y(12)} ${X(6)} ${Y(18)} L ${X(2)} ${Y(18)} Z`, 0.25));
    }
  }
  return parts.join('');
}

// ------------------------------------------------------------------ skin shading
function skinShading(L, G, P, full, shade, shade2, hi, stroke, expr) {
  const { cx, top, eyeY, cw, jw, chinY, jawY, fw, noseTip, mouthY, chw } = G;
  const s = [];
  // shadow side (light from upper left): right cheek plane and jaw
  s.push(shade(`M ${n(cx + fw - 2)} ${n(eyeY - 18)} C ${n(cx + cw)} ${n(eyeY)} ${n(cx + cw - 1)} ${n(eyeY + 22)} ${n(cx + jw + 1)} ${n(jawY)} C ${n(cx + jw - 4)} ${n(jawY + 12)} ${n(cx + chw + 8)} ${n(chinY)} ${n(cx + 4)} ${n(chinY)} C ${n(cx + chw + 4)} ${n(chinY - 8)} ${n(cx + jw - 8)} ${n(jawY + 2)} ${n(cx + cw - 9)} ${n(eyeY + 16)} C ${n(cx + cw - 10)} ${n(eyeY + 2)} ${n(cx + fw - 8)} ${n(eyeY - 10)} ${n(cx + fw - 2)} ${n(eyeY - 18)} Z`, 0.2));
  // cheekbone hollow
  const cb = 0.08 + 0.16 * L.cheekbones + 0.08 * G.aget;
  for (const sd of [-1, 1]) {
    s.push(shade(`M ${n(cx + sd * (cw - 4))} ${n(eyeY + 14)} C ${n(cx + sd * (cw - 12))} ${n(eyeY + 22)} ${n(cx + sd * (cw - 16))} ${n(eyeY + 28)} ${n(cx + sd * (jw - 8))} ${n(jawY - 4)} C ${n(cx + sd * (cw - 8))} ${n(eyeY + 26)} ${n(cx + sd * (cw - 4))} ${n(eyeY + 22)} ${n(cx + sd * (cw - 2))} ${n(eyeY + 14)} Z`, sd > 0 ? cb * 1.3 : cb * 0.8));
  }
  // eye sockets
  for (const sd of [-1, 1]) {
    const ex = cx + sd * G.exX;
    s.push(shade(`M ${n(ex - 10)} ${n(eyeY - 2)} C ${n(ex - 8)} ${n(eyeY - 11)} ${n(ex + 8)} ${n(eyeY - 11)} ${n(ex + 10)} ${n(eyeY - 2)} C ${n(ex + 6)} ${n(eyeY - 6)} ${n(ex - 6)} ${n(eyeY - 6)} ${n(ex - 10)} ${n(eyeY - 2)} Z`, 0.12 + 0.1 * G.aget));
  }
  // under the lower lip and chin dimple
  s.push(shade(`M ${n(cx - 8)} ${n(mouthY + 6)} C ${n(cx - 4)} ${n(mouthY + 10)} ${n(cx + 4)} ${n(mouthY + 10)} ${n(cx + 8)} ${n(mouthY + 6)} C ${n(cx + 4)} ${n(mouthY + 8)} ${n(cx - 4)} ${n(mouthY + 8)} ${n(cx - 8)} ${n(mouthY + 6)} Z`, 0.25));
  if (L.chin > 0.3 || G.sig('chin') > 0) s.push(stroke(`M ${n(cx - 4)} ${n(chinY - 6)} Q ${n(cx)} ${n(chinY - 3)} ${n(cx + 4)} ${n(chinY - 6)}`, 0.9, 0.35));
  // jowls
  if (G.jowl > 0.15) {
    for (const sd of [-1, 1]) {
      s.push(stroke(`M ${n(cx + sd * (jw - 6))} ${n(jawY - 6)} C ${n(cx + sd * (jw - 4))} ${n(jawY + 6)} ${n(cx + sd * (chw + 10))} ${n(chinY - 4)} ${n(cx + sd * (chw + 3))} ${n(chinY - 3)}`, 1.1, clamp(0.25 + 0.4 * G.jowl, 0, 0.8)));
    }
    s.push(shade(`M ${n(cx + jw - 6)} ${n(jawY - 6)} C ${n(cx + jw - 4)} ${n(jawY + 6)} ${n(cx + chw + 10)} ${n(chinY - 4)} ${n(cx + chw + 3)} ${n(chinY - 3)} L ${n(cx + chw + 8)} ${n(chinY)} C ${n(cx + jw)} ${n(jawY + 12)} ${n(cx + jw + 2)} ${n(jawY)} ${n(cx + jw - 6)} ${n(jawY - 6)} Z`, 0.22));
  }
  // highlights: forehead, cheek, chin
  s.push(hi(`M ${n(cx - 20)} ${n(top + 30)} C ${n(cx - 12)} ${n(top + 20)} ${n(cx + 8)} ${n(top + 20)} ${n(cx + 10)} ${n(top + 30)} C ${n(cx)} ${n(top + 26)} ${n(cx - 12)} ${n(top + 27)} ${n(cx - 20)} ${n(top + 30)} Z`, 0.14));
  s.push(hi(`M ${n(cx - cw + 12)} ${n(eyeY + 12)} C ${n(cx - cw + 16)} ${n(eyeY + 8)} ${n(cx - G.exX + 2)} ${n(eyeY + 10)} ${n(cx - G.exX + 2)} ${n(eyeY + 16)} C ${n(cx - G.exX - 4)} ${n(eyeY + 18)} ${n(cx - cw + 14)} ${n(eyeY + 17)} ${n(cx - cw + 12)} ${n(eyeY + 12)} Z`, 0.09));
  s.push(hi(`M ${n(cx - 5)} ${n(chinY - 7)} C ${n(cx - 2)} ${n(chinY - 10)} ${n(cx + 3)} ${n(chinY - 9)} ${n(cx + 3)} ${n(chinY - 6)} Z`, 0.2));
  // blush on smiles and for rosy cheeks
  if (!P.inkMode && (expr === 'smile' || expr === 'grin' || expr === 'shout' || L.cheeks > 0.6)) {
    const op = expr === 'shout' ? 0.38 : 0.22;
    for (const sd of [-1, 1]) s.push(`<ellipse cx="${n(cx + sd * (G.exX + 6))}" cy="${n(eyeY + 17)}" rx="9" ry="5.5" fill="${P.blush}" opacity="${n(op)}"/>`);
  }
  if (L.freckles && full) {
    const pts = [[-14, 14], [-10, 17], [-17, 18], [-7, 13], [12, 15], [9, 18], [16, 17], [6, 13], [-12, 20], [14, 20]];
    s.push(pts.map(([dx, dy]) => `<circle cx="${n(cx + dx)}" cy="${n(eyeY + dy)}" r="0.8" fill="${P.shadow}" opacity="0.35"/>`).join(''));
  }
  void noseTip; void shade2;
  return s.join('');
}

// ------------------------------------------------------------------ eyes and brows
const EXP = {
  //          brow inner dy, outer dy, lid cover (0..1), lower lid raise, eye scale y
  neutral: { bi: 0, bo: 0, lid: 0.12, low: 0, sy: 1 },
  smile: { bi: -1, bo: -1, lid: 0.12, low: 0.25, sy: 0.95 },
  grin: { bi: -2, bo: -1.5, lid: 0.1, low: 0.45, sy: 0.85 },
  frown: { bi: 4, bo: -1, lid: 0.3, low: 0.1, sy: 0.92 },
  shout: { bi: 5, bo: -2.5, lid: 0.15, low: 0.3, sy: 0.85 },
  worried: { bi: -5, bo: 2, lid: 0.05, low: 0, sy: 1.08 },
  smug: { bi: 0, bo: 0, lid: 0.5, low: 0.15, sy: 0.95, asym: true },
};

function eyesAndBrows(L, G, P, full, expr, stroke, id) {
  const X = EXP[expr];
  const { cx, eyeY, browY, exX, sig } = G;
  const s = [];
  const base = { round: [8.2, 5.2], narrow: [8.4, 3.8], heavy: [8.2, 4.8], bright: [8.4, 5.8] }[L.eyes];
  const [ew, eh0] = base;
  const eh = eh0 * X.sy;
  for (const sd of [-1, 1]) {
    const ex = cx + sd * exX;
    const ey = eyeY;
    const clip = `${id}e${sd > 0 ? 'r' : 'l'}`;
    const top = `M ${n(ex - ew)} ${n(ey)} C ${n(ex - ew * 0.55)} ${n(ey - eh)} ${n(ex + ew * 0.55)} ${n(ey - eh * 1.05)} ${n(ex + ew)} ${n(ey - 0.5)}`;
    const lowLift = X.low * eh * 0.8;
    const bottom = `C ${n(ex + ew * 0.5)} ${n(ey + eh * 0.72 - lowLift)} ${n(ex - ew * 0.5)} ${n(ey + eh * 0.72 - lowLift)} ${n(ex - ew)} ${n(ey)} Z`;
    const white = `${top} ${bottom}`;
    s.push(`<clipPath id="${clip}"><path d="${white}"/></clipPath>`);
    s.push(`<path d="${white}" fill="${P.inkMode ? '#fff' : '#f7f3ec'}"/>`);
    const look = sd * 0.3;
    const irisR = L.eyes === 'bright' ? 4.3 : 3.9;
    s.push(`<g clip-path="url(#${clip})"><circle cx="${n(ex + look)}" cy="${n(ey - 0.3)}" r="${n(irisR)}" fill="${P.eye}"/>`
      + (full ? `<circle cx="${n(ex + look)}" cy="${n(ey - 0.3)}" r="${n(irisR)}" fill="none" stroke="${darken(P.eye, 0.45)}" stroke-width="0.7"/>` : '')
      + `<circle cx="${n(ex + look)}" cy="${n(ey - 0.3)}" r="1.7" fill="#120c09"/>`
      + `<circle cx="${n(ex + look - 1.2)}" cy="${n(ey - 1.5)}" r="0.95" fill="#fff"/>`
      // upper lid shadow on the eyeball
      + `<path d="${top} L ${n(ex + ew)} ${n(ey - eh)} L ${n(ex - ew)} ${n(ey - eh)} Z" fill="${P.shadow}" opacity="0.18" transform="translate(0 1.6)"/>`
      + `</g>`);
    // lid cover (heavy lids, smug, frown)
    let cover = X.lid + (L.eyes === 'heavy' ? 0.25 : 0) + 0.12 * G.aget;
    if (X.asym && sd < 0) cover -= 0.25;
    cover = clamp(cover, 0, 0.75);
    if (cover > 0.1) {
      const ly = ey - eh + cover * eh * 1.7;
      s.push(`<path d="M ${n(ex - ew - 0.5)} ${n(ey + 0.2)} C ${n(ex - ew * 0.6)} ${n(ey - eh - 1)} ${n(ex + ew * 0.6)} ${n(ey - eh - 1.2)} ${n(ex + ew + 0.5)} ${n(ey - 0.3)} L ${n(ex + ew * 0.7)} ${n(ly)} C ${n(ex + ew * 0.3)} ${n(ly + 0.6)} ${n(ex - ew * 0.3)} ${n(ly + 0.6)} ${n(ex - ew * 0.7)} ${n(ly)} Z" fill="${P.skin}"/>`);
      s.push(stroke(`M ${n(ex - ew * 0.85)} ${n(ly - 0.4)} C ${n(ex - ew * 0.3)} ${n(ly + 0.6)} ${n(ex + ew * 0.3)} ${n(ly + 0.6)} ${n(ex + ew * 0.85)} ${n(ly - 0.4)}`, 1.6, 0.95));
    } else {
      s.push(stroke(top, 1.9, 0.95));
    }
    // crease above the lid
    if (full) s.push(stroke(`M ${n(ex - ew * 0.8)} ${n(ey - eh - 1.6)} C ${n(ex - ew * 0.3)} ${n(ey - eh - 3.6)} ${n(ex + ew * 0.4)} ${n(ey - eh - 3.6)} ${n(ex + ew * 0.95)} ${n(ey - eh - 1.4)}`, 0.8, 0.45));
    // lower lid
    s.push(stroke(`M ${n(ex - ew * 0.8)} ${n(ey + eh * 0.45 - lowLift)} C ${n(ex - ew * 0.3)} ${n(ey + eh * 0.75 - lowLift)} ${n(ex + ew * 0.3)} ${n(ey + eh * 0.75 - lowLift)} ${n(ex + ew * 0.85)} ${n(ey + eh * 0.3 - lowLift)}`, 0.8, 0.45));
    // lashes (subtle) for a period mascara look on women's looks with outfit cues
    if (full && ['blouse', 'dress', 'twinset'].includes(L.outfit)) {
      const ox = ex + sd * ew;
      s.push(stroke(`M ${n(ox - sd * 1)} ${n(ey - 1)} l ${n(sd * 2.6)} -2 M ${n(ox - sd * 3)} ${n(ey - eh * 0.75)} l ${n(sd * 1.8)} -2.4`, 1, 0.8));
    }
    // brow
    const bh = 1.6 + 3.2 * L.brow + 3 * sig('brow');
    const by = browY - (L.browShape === 'arched' ? 1 : 0);
    let bi = X.bi, bo = X.bo;
    if (X.asym) { if (sd < 0) { bi -= 3; bo -= 4; } else { bi += 1; } }
    const inner = cx + sd * (exX - ew - 1.5);
    const outer = cx + sd * (exX + ew + 3 + 1.5 * L.brow);
    const peakX = cx + sd * (exX + (L.browShape === 'arched' ? 2.5 : 1));
    const peakY = by - (L.browShape === 'arched' ? 3.6 : L.browShape === 'bushy' ? 1.6 : 1.2) + (bi + bo) / 2;
    const iy = by + 1 + bi, oy = by + 1.6 + bo;
    const browD = `M ${n(inner)} ${n(iy)} Q ${n(peakX)} ${n(peakY - bh * 0.7)} ${n(outer)} ${n(oy)} Q ${n(peakX)} ${n(peakY + bh * 0.25)} ${n(inner)} ${n(iy + bh * 0.9)} Z`;
    s.push(`<path d="${browD}" fill="${P.brow}" stroke="${P.brow}" stroke-width="0.6" stroke-linejoin="round"/>`);
    if (full && (L.browShape === 'bushy' || L.brow > 0.6)) {
      let hairs = '';
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        const hx = inner + (outer - inner) * t;
        const hy = iy + (oy - iy) * t - bh * 0.4 * Math.sin(Math.PI * t);
        hairs += `M ${n(hx)} ${n(hy + bh * 0.3)} l ${n(sd * 2.2)} ${n(-bh * 0.7 - 0.6)} `;
      }
      s.push(stroke(hairs, 0.8, 0.9, P.brow));
    }
  }
  return s.join('');
}

// ------------------------------------------------------------------ nose (shape only; size never exaggerated)
function nose(L, G, P, full, shade, hi, stroke) {
  const { cx, eyeY, noseTip: t } = G;
  const w = L.nose === 'rounded' ? 9.5 : L.nose === 'small' ? 7 : 8;
  const s = [];
  // bridge shadow on the right
  const bump = L.nose === 'aquiline' ? 3 : 0;
  s.push(shade(`M ${n(cx + 3)} ${n(eyeY + 1)} C ${n(cx + 4.5 + bump)} ${n(eyeY + 12)} ${n(cx + 6)} ${n(t - 9)} ${n(cx + w * 0.75)} ${n(t - 1)} L ${n(cx + 3)} ${n(t - 2)} C ${n(cx + 2.5)} ${n(t - 10)} ${n(cx + 1.5)} ${n(eyeY + 10)} ${n(cx + 1)} ${n(eyeY + 2)} Z`, 0.24));
  s.push(stroke(`M ${n(cx + 3.6)} ${n(eyeY + 3)} C ${n(cx + 4.2 + bump)} ${n(eyeY + 12)} ${n(cx + 5.2)} ${n(t - 10)} ${n(cx + w * 0.7)} ${n(t - 2.5)}`, 1.1, 0.55));
  // tip
  const tipR = L.nose === 'rounded' ? 4.6 : L.nose === 'small' ? 3 : 3.6;
  s.push(shade(`M ${n(cx - w * 0.6)} ${n(t + 3.4)} C ${n(cx - 2)} ${n(t + 6.4)} ${n(cx + 3)} ${n(t + 6.6)} ${n(cx + w * 0.8)} ${n(t + 3.2)} C ${n(cx + 3)} ${n(t + 4.6)} ${n(cx - 2)} ${n(t + 4.6)} ${n(cx - w * 0.6)} ${n(t + 3.4)} Z`, 0.3));
  s.push(stroke(`M ${n(cx - w)} ${n(t + 0.5)} C ${n(cx - w - 1.6)} ${n(t + 3.6)} ${n(cx - w * 0.6)} ${n(t + 4.6)} ${n(cx - tipR * 0.7)} ${n(t + 3.2)} C ${n(cx - tipR * 0.6)} ${n(t + 4.8)} ${n(cx + tipR * 0.6)} ${n(t + 4.8)} ${n(cx + tipR * 0.7)} ${n(t + 3.2)} C ${n(cx + w * 0.6)} ${n(t + 4.6)} ${n(cx + w + 1.6)} ${n(t + 3.6)} ${n(cx + w)} ${n(t + 0.5)}`, 1.3, 0.85));
  // nostrils
  s.push(`<ellipse cx="${n(cx - 3.2)}" cy="${n(t + 3.3)}" rx="1.6" ry="0.9" fill="${P.ink}" opacity="0.55"/><ellipse cx="${n(cx + 3.2)}" cy="${n(t + 3.3)}" rx="1.6" ry="0.9" fill="${P.ink}" opacity="0.6"/>`);
  s.push(hi(`M ${n(cx - 1.6)} ${n(t - 1.8)} C ${n(cx - 1)} ${n(t - 3.6)} ${n(cx + 1.6)} ${n(t - 3.2)} ${n(cx + 1.4)} ${n(t - 1)} Z`, 0.5));
  if (full) s.push(hi(`M ${n(cx - 0.6)} ${n(eyeY + 4)} L ${n(cx + 0.8)} ${n(eyeY + 4)} L ${n(cx + 0.6)} ${n(t - 5)} L ${n(cx - 0.6)} ${n(t - 5)} Z`, 0.22));
  return s.join('');
}

// ------------------------------------------------------------------ mouth
const MOUTH = {
  neutral: { cl: 0, cr: 0, open: 0 },
  smile: { cl: -4.6, cr: -4.6, open: 0 },
  grin: { cl: -6, cr: -6, open: 9, teeth: true },
  frown: { cl: 4.6, cr: 4.6, open: 0 },
  shout: { cl: 1.5, cr: 1.5, open: 17, teeth: true, narrow: 0.85 },
  worried: { cl: 2.6, cr: 3.2, open: 2.2, wavy: true },
  smug: { cl: -1, cr: -5.6, open: 0 },
};
function mouth(L, G, P, full, expr, stroke, shade) {
  const M = { ...MOUTH[expr] };
  const { cx, mouthY: my, sig } = G;
  let mw = { thin: 12.5, wide: 15, grin: 14.5, pursed: 9.5 }[L.mouth] + 6 * sig('smile');
  if (M.narrow) mw *= M.narrow;
  if (L.mouth === 'grin' && expr === 'neutral') { M.cl = -1.6; M.cr = -1.6; }
  if (L.teeth && (expr === 'smile')) { M.open = 4; M.teeth = true; }
  const lipT = L.mouth === 'thin' ? 2.2 : L.mouth === 'pursed' ? 3.2 : 2.8;   // fixed lip thickness, never exaggerated
  const xl = cx - mw, xr = cx + mw;
  const yl = my + M.cl, yr = my + M.cr;
  const mid = my + (M.cl + M.cr) / 2 * -0.35 + 0.6;
  const s = [];
  if (M.open > 0) {
    const o = M.open;
    const upper = `M ${n(xl)} ${n(yl)} C ${n(cx - mw * 0.5)} ${n(mid - 1.5)} ${n(cx + mw * 0.5)} ${n(mid - 1.5)} ${n(xr)} ${n(yr)}`;
    const lower = `C ${n(cx + mw * 0.6)} ${n(mid + o)} ${n(cx - mw * 0.6)} ${n(mid + o)} ${n(xl)} ${n(yl)} Z`;
    s.push(`<path d="${upper} ${lower}" fill="${P.inkMode ? '#222' : '#3b1514'}"/>`);
    if (M.teeth) {
      s.push(`<path d="${upper} L ${n(xr - 1.5)} ${n(yr + 1.8)} C ${n(cx + mw * 0.45)} ${n(mid + 2.4)} ${n(cx - mw * 0.45)} ${n(mid + 2.4)} ${n(xl + 1.5)} ${n(yl + 1.8)} Z" fill="#f6f2e8"/>`);
      if (full) s.push(stroke(`M ${n(cx)} ${n(mid - 1.2)} L ${n(cx)} ${n(mid + 2)} M ${n(cx - mw * 0.35)} ${n(mid - 1)} L ${n(cx - mw * 0.35)} ${n(mid + 1.8)} M ${n(cx + mw * 0.35)} ${n(mid - 1)} L ${n(cx + mw * 0.35)} ${n(mid + 1.8)}`, 0.5, 0.3));
    }
    if (o > 8) s.push(`<ellipse cx="${n(cx)}" cy="${n(mid + o * 0.62)}" rx="${n(mw * 0.5)}" ry="${n(o * 0.22)}" fill="${P.inkMode ? '#777' : '#b5524f'}"/>`);
    s.push(`<path d="${upper} ${lower}" fill="none" stroke="${P.ink}" stroke-width="1.5" stroke-linejoin="round"/>`);
    // lips around the opening
    s.push(`<path d="M ${n(xl - 0.5)} ${n(yl)} C ${n(cx - mw * 0.5)} ${n(mid - 1.5 - lipT)} ${n(cx - 2)} ${n(mid - 2 - lipT)} ${n(cx)} ${n(mid - 1.4 - lipT)} C ${n(cx + 2)} ${n(mid - 2 - lipT)} ${n(cx + mw * 0.5)} ${n(mid - 1.5 - lipT)} ${n(xr + 0.5)} ${n(yr)} C ${n(cx + mw * 0.5)} ${n(mid - 1.5)} ${n(cx - mw * 0.5)} ${n(mid - 1.5)} ${n(xl - 0.5)} ${n(yl)} Z" fill="${P.lip}" opacity="0.85"/>`);
    s.push(`<path d="M ${n(xl)} ${n(yl)} C ${n(cx - mw * 0.6)} ${n(mid + o)} ${n(cx + mw * 0.6)} ${n(mid + o)} ${n(xr)} ${n(yr)} C ${n(cx + mw * 0.6)} ${n(mid + o + lipT * 1.3)} ${n(cx - mw * 0.6)} ${n(mid + o + lipT * 1.3)} ${n(xl)} ${n(yl)} Z" fill="${P.lip}" opacity="0.7"/>`);
  } else {
    // closed lips: upper (darker), lower (lighter, with highlight), seam line
    const seamMid = mid;
    const seam = M.wavy
      ? `M ${n(xl)} ${n(yl)} C ${n(cx - mw * 0.6)} ${n(seamMid - 1.5)} ${n(cx - 2)} ${n(seamMid + 1.2)} ${n(cx)} ${n(seamMid)} C ${n(cx + 2)} ${n(seamMid - 1.2)} ${n(cx + mw * 0.6)} ${n(seamMid + 1.6)} ${n(xr)} ${n(yr)}`
      : `M ${n(xl)} ${n(yl)} C ${n(cx - mw * 0.5)} ${n(seamMid + 0.2)} ${n(cx + mw * 0.5)} ${n(seamMid + 0.2)} ${n(xr)} ${n(yr)}`;
    s.push(`<path d="M ${n(xl)} ${n(yl)} C ${n(cx - mw * 0.55)} ${n(seamMid - lipT)} ${n(cx - 2.2)} ${n(seamMid - lipT - 0.8)} ${n(cx)} ${n(seamMid - lipT + 0.2)} C ${n(cx + 2.2)} ${n(seamMid - lipT - 0.8)} ${n(cx + mw * 0.55)} ${n(seamMid - lipT)} ${n(xr)} ${n(yr)} C ${n(cx + mw * 0.5)} ${n(seamMid + 0.2)} ${n(cx - mw * 0.5)} ${n(seamMid + 0.2)} ${n(xl)} ${n(yl)} Z" fill="${P.lipDark}" opacity="0.55"/>`);
    s.push(`<path d="M ${n(xl + 1)} ${n(yl + 0.3)} C ${n(cx - mw * 0.5)} ${n(seamMid + lipT * 1.5)} ${n(cx + mw * 0.5)} ${n(seamMid + lipT * 1.5)} ${n(xr - 1)} ${n(yr + 0.3)} C ${n(cx + mw * 0.5)} ${n(seamMid + 0.4)} ${n(cx - mw * 0.5)} ${n(seamMid + 0.4)} ${n(xl + 1)} ${n(yl + 0.3)} Z" fill="${P.lip}" opacity="0.75"/>`);
    if (!P.inkMode && full) s.push(`<ellipse cx="${n(cx - 1)}" cy="${n(seamMid + lipT * 0.8)}" rx="${n(mw * 0.3)}" ry="0.8" fill="#fff" opacity="0.25"/>`);
    s.push(stroke(seam, 1.6, 0.95));
    // corner tucks
    if (full) s.push(stroke(`M ${n(xl - 0.6)} ${n(yl - 1.4)} q -1 1.2 0 2.6 M ${n(xr + 0.6)} ${n(yr - 1.4)} q 1 1.2 0 2.6`, 0.8, 0.5));
  }
  void shade;
  return s.join('');
}

// ------------------------------------------------------------------ age lines and smile folds
function ageLines(L, G, P, full, expr, stroke) {
  const { cx, top, eyeY, exX, noseTip: t, mouthY: my, aget, browY } = G;
  const s = [];
  const smiling = ['smile', 'grin', 'smug', 'shout'].includes(expr);
  // nasolabial folds (everyone a little; more with age and smiles)
  const fo = 0.12 + 0.35 * aget + (smiling ? 0.18 : 0);
  for (const sd of [-1, 1]) {
    s.push(stroke(`M ${n(cx + sd * 10)} ${n(t + 1)} C ${n(cx + sd * (17 + (smiling ? 2 : 0)))} ${n(t + 6)} ${n(cx + sd * 19)} ${n(my - 3)} ${n(cx + sd * (18 + 2 * aget))} ${n(my + 4 + 3 * aget)}`, 1.1, clamp(fo, 0, 0.7)));
  }
  if (!full) return s.join('');
  if (aget > 0.15) {
    const k = clamp((aget - 0.15) * 1.3, 0, 1);
    for (let i = 0; i < 3; i++) {
      const y = top + 26 + i * 5 - (L.hairline * 2);
      if (y > browY - 6) break;
      s.push(stroke(`M ${n(cx - 16 + i * 2)} ${n(y)} C ${n(cx - 6)} ${n(y - 2)} ${n(cx + 6)} ${n(y + 1.5)} ${n(cx + 15 - i * 2)} ${n(y - 0.5)}`, 0.8, 0.22 + 0.3 * k));
    }
    // crow's feet
    for (const sd of [-1, 1]) {
      const ox = cx + sd * (exX + 9.5);
      s.push(stroke(`M ${n(ox)} ${n(eyeY - 1)} l ${n(sd * 4)} -2 M ${n(ox)} ${n(eyeY + 1)} l ${n(sd * 4.5)} 0.6 M ${n(ox - sd * 0.5)} ${n(eyeY + 3)} l ${n(sd * 3.8)} 2.6`, 0.75, 0.2 + 0.35 * k));
      // bags under the eyes
      s.push(stroke(`M ${n(cx + sd * (exX - 6))} ${n(eyeY + 6.5)} C ${n(cx + sd * (exX - 2))} ${n(eyeY + 9)} ${n(cx + sd * (exX + 3))} ${n(eyeY + 9)} ${n(cx + sd * (exX + 7))} ${n(eyeY + 5.5)}`, 0.8, 0.15 + 0.35 * k));
    }
  }
  // frown furrows
  if (expr === 'frown' || expr === 'shout' || expr === 'worried') {
    s.push(stroke(`M ${n(cx - 2.5)} ${n(browY - 1)} l -0.6 5 M ${n(cx + 2.5)} ${n(browY - 1)} l 0.6 5`, 0.9, 0.5));
  }
  return s.join('');
}

// ------------------------------------------------------------------ facial hair
function facialHairBase(L, G, P, R, full, stroke) {
  const { cx, eyeY, cw, jw, chw, chinY, jawY, mouthY: my, jowl } = G;
  const s = [];
  const col = P.hair;
  const jx = 3 * jowl;
  if (L.facial === 'beard') {
    const outer = `M ${n(cx - cw + 1)} ${n(eyeY + 8)} C ${n(cx - cw)} ${n(eyeY + 26)} ${n(cx - jw - jx - 3)} ${n(jawY - 4)} ${n(cx - jw - jx + 1)} ${n(jawY + 6)} C ${n(cx - jw + 2)} ${n(jawY + 18)} ${n(cx - chw - 8)} ${n(chinY + 7)} ${n(cx)} ${n(chinY + 7)} C ${n(cx + chw + 8)} ${n(chinY + 7)} ${n(cx + jw - 2)} ${n(jawY + 18)} ${n(cx + jw + jx - 1)} ${n(jawY + 6)} C ${n(cx + jw + jx + 3)} ${n(jawY - 4)} ${n(cx + cw)} ${n(eyeY + 26)} ${n(cx + cw - 1)} ${n(eyeY + 8)} L ${n(cx + cw - 7)} ${n(eyeY + 12)} C ${n(cx + cw - 10)} ${n(eyeY + 24)} ${n(cx + 16)} ${n(my - 6)} ${n(cx + 14)} ${n(my + 2)} C ${n(cx + 10)} ${n(my + 9)} ${n(cx - 10)} ${n(my + 9)} ${n(cx - 14)} ${n(my + 2)} C ${n(cx - 16)} ${n(my - 6)} ${n(cx - cw + 10)} ${n(eyeY + 24)} ${n(cx - cw + 7)} ${n(eyeY + 12)} Z`;
    s.push(`<path d="${outer}" fill="${col}" stroke="${P.ink}" stroke-width="1.4" stroke-linejoin="round"/>`);
    if (full) s.push(hairStrands(R, 22, cx - jw, jawY - 8, cx + jw, chinY + 4, P, 'down'));
  } else if (L.facial === 'goatee') {
    s.push(`<path d="M ${n(cx - 9)} ${n(my + 4)} C ${n(cx - 10)} ${n(chinY - 2)} ${n(cx - 6)} ${n(chinY + 5)} ${n(cx)} ${n(chinY + 6)} C ${n(cx + 6)} ${n(chinY + 5)} ${n(cx + 10)} ${n(chinY - 2)} ${n(cx + 9)} ${n(my + 4)} C ${n(cx + 5)} ${n(my + 7)} ${n(cx - 5)} ${n(my + 7)} ${n(cx - 9)} ${n(my + 4)} Z" fill="${col}" stroke="${P.ink}" stroke-width="1.2"/>`);
  } else if (L.facial === 'mutton_chops') {
    for (const sd of [-1, 1]) {
      s.push(`<path d="M ${n(cx + sd * (cw - 1))} ${n(eyeY - 4)} C ${n(cx + sd * cw)} ${n(eyeY + 18)} ${n(cx + sd * (jw + 2))} ${n(jawY)} ${n(cx + sd * (jw - 4))} ${n(jawY + 8)} C ${n(cx + sd * (jw - 10))} ${n(jawY + 6)} ${n(cx + sd * 16)} ${n(my + 2)} ${n(cx + sd * 12)} ${n(my - 4)} C ${n(cx + sd * 18)} ${n(my - 12)} ${n(cx + sd * (cw - 10))} ${n(eyeY + 14)} ${n(cx + sd * (cw - 7))} ${n(eyeY - 4)} Z" fill="${col}" stroke="${P.ink}" stroke-width="1.2"/>`);
    }
  }
  if (L.stubble && !['beard'].includes(L.facial)) {
    s.push(`<path d="M ${n(cx - jw - jx + 2)} ${n(jawY - 6)} C ${n(cx - jw + 2)} ${n(jawY + 14)} ${n(cx - chw - 8)} ${n(chinY - 1)} ${n(cx)} ${n(chinY - 1)} C ${n(cx + chw + 8)} ${n(chinY - 1)} ${n(cx + jw - 2)} ${n(jawY + 14)} ${n(cx + jw + jx - 2)} ${n(jawY - 6)} C ${n(cx + 18)} ${n(my - 2)} ${n(cx + 12)} ${n(my - 8)} ${n(cx)} ${n(my - 7)} C ${n(cx - 12)} ${n(my - 8)} ${n(cx - 18)} ${n(my - 2)} ${n(cx - jw - jx + 2)} ${n(jawY - 6)} Z" fill="${P.inkMode ? '#888' : col}" opacity="${P.inkMode ? 0.25 : 0.2}"/>`);
  }
  return s.join('');
}

function facialHairTop(L, G, P, R, full, stroke) {
  const { cx, noseTip: t, mouthY: my } = G;
  const col = P.hair;
  const out = [];
  const st = `stroke="${P.ink}" stroke-width="1.2" stroke-linejoin="round"`;
  const tufts = (w, y0, y1, k) => full ? hairStrands(R, k, cx - w, y0, cx + w, y1, P, 'down') : '';
  if (L.facial === 'moustache' || L.facial === 'beard' || L.facial === 'goatee' || L.facial === 'mutton_chops') {
    const w = L.facial === 'mutton_chops' ? 14 : 12.5;
    out.push(`<path d="M ${n(cx - w)} ${n(my - 0.5)} C ${n(cx - w + 1)} ${n(t + 6)} ${n(cx - 4)} ${n(t + 4.5)} ${n(cx)} ${n(t + 6)} C ${n(cx + 4)} ${n(t + 4.5)} ${n(cx + w - 1)} ${n(t + 6)} ${n(cx + w)} ${n(my - 0.5)} C ${n(cx + w * 0.5)} ${n(my - 3)} ${n(cx - w * 0.5)} ${n(my - 3)} ${n(cx - w)} ${n(my - 0.5)} Z" fill="${col}" ${st}/>`);
    out.push(tufts(w - 2, t + 5, my - 2, 9));
  } else if (L.facial === 'walrus') {
    out.push(`<path d="M ${n(cx - 16)} ${n(my + 5)} C ${n(cx - 16)} ${n(t + 4)} ${n(cx - 5)} ${n(t + 3)} ${n(cx)} ${n(t + 5)} C ${n(cx + 5)} ${n(t + 3)} ${n(cx + 16)} ${n(t + 4)} ${n(cx + 16)} ${n(my + 5)} C ${n(cx + 10)} ${n(my + 1)} ${n(cx + 6)} ${n(my + 2)} ${n(cx)} ${n(my + 1)} C ${n(cx - 6)} ${n(my + 2)} ${n(cx - 10)} ${n(my + 1)} ${n(cx - 16)} ${n(my + 5)} Z" fill="${col}" ${st}/>`);
    out.push(tufts(14, t + 4, my + 3, 12));
  } else if (L.facial === 'pencil') {
    out.push(`<path d="M ${n(cx - 10)} ${n(my - 2)} C ${n(cx - 6)} ${n(my - 4.4)} ${n(cx - 2)} ${n(my - 4.6)} ${n(cx)} ${n(my - 3.6)} C ${n(cx + 2)} ${n(my - 4.6)} ${n(cx + 6)} ${n(my - 4.4)} ${n(cx + 10)} ${n(my - 2)} C ${n(cx + 6)} ${n(my - 3.2)} ${n(cx - 6)} ${n(my - 3.2)} ${n(cx - 10)} ${n(my - 2)} Z" fill="${col}" stroke="${P.ink}" stroke-width="0.6"/>`);
  }
  return out.join('');
}

function sideburns(L, G, P, stroke) {
  const { cx, eyeY, cw, jawY } = G;
  const len = L.sideburns === 2 ? jawY - 8 : eyeY + 18;
  const out = [];
  for (const sd of [-1, 1]) {
    const x0 = cx + sd * (cw - 1);
    out.push(`<path d="M ${n(x0)} ${n(eyeY - 10)} C ${n(x0 + sd * 1)} ${n(eyeY + 6)} ${n(x0 + sd * 0.5)} ${n(len - 4)} ${n(x0 - sd * 1.5)} ${n(len)} L ${n(x0 - sd * 7)} ${n(len - 3)} C ${n(x0 - sd * 6.5)} ${n(eyeY + 8)} ${n(x0 - sd * 6)} ${n(eyeY)} ${n(x0 - sd * 5)} ${n(eyeY - 10)} Z" fill="${P.hair}" stroke="${P.ink}" stroke-width="1"/>`);
  }
  return out.join('');
}

/** Hair strand texture: short curved strokes between two corners. dir: 'down' | 'right' | 'left' | 'back' | 'up' */
function hairStrands(R, count, x0, y0, x1, y1, P, dir = 'down', dark = true) {
  let d = '', d2 = '';
  for (let i = 0; i < count; i++) {
    const x = x0 + (x1 - x0) * R();
    const y = y0 + (y1 - y0) * R();
    const len = 5 + R() * 7;
    let dx = 0, dy = 0;
    if (dir === 'down') { dx = (R() - 0.5) * 3; dy = len; }
    else if (dir === 'right') { dx = len; dy = (R() - 0.3) * 4; }
    else if (dir === 'left') { dx = -len; dy = (R() - 0.3) * 4; }
    else if (dir === 'up') { dx = (R() - 0.5) * 3; dy = -len; }
    else { dx = (x < (x0 + x1) / 2 ? -1 : 1) * len * 0.8; dy = -len * 0.4; }
    const seg = `M ${n(x)} ${n(y)} q ${n(dx * 0.5 + 1.2)} ${n(dy * 0.5 - 1)} ${n(dx)} ${n(dy)} `;
    if (i % 3 === 0) d2 += seg; else d += seg;
  }
  return (dark ? `<path d="${d}" fill="none" stroke="${P.hairDark}" stroke-width="0.8" stroke-linecap="round" opacity="0.55"/>` : '')
    + `<path d="${d2}" fill="none" stroke="${P.hairLight}" stroke-width="0.8" stroke-linecap="round" opacity="0.6"/>`;
}

// ------------------------------------------------------------------ hair styles
function hairShapes(L, G, P, R, full, id) {
  const { cx, top: T, fw, cw, eyeY, jawY, sig } = G;
  const vol = clamp(L.hairVolume + 0.6 * sig('hair'), 0, 1.6);
  const v = 4 + 12 * vol;                  // extra height above the skull
  const rec = clamp(L.hairline, 0, 1);
  const hl = T + 22 + 10 * rec;             // front hairline y
  const Lx = cx - fw, Rx = cx + fw;
  const fill = `fill="url(#${id}h)" stroke="${P.ink}" stroke-width="1.9" stroke-linejoin="round"`;
  const S = (count, x0, y0, x1, y1, dir) => (full ? hairStrands(R, count, x0, y0, x1, y1, P, dir) : '');
  const sheen = (x, y, w) => (full && !P.inkMode ? `<path d="M ${n(x - w)} ${n(y + 3)} C ${n(x - w * 0.4)} ${n(y - 2)} ${n(x + w * 0.5)} ${n(y - 2)} ${n(x + w)} ${n(y + 2)}" fill="none" stroke="${P.hairLight}" stroke-width="2.2" stroke-linecap="round" opacity="0.45"/>` : '');
  // dome over the skull: from (left side y=yl) over the top to (right side y=yr), outward offset o
  const dome = (o, yl, yr, vv = v) => `M ${n(Lx - o)} ${n(yl)} C ${n(Lx - o - 1)} ${n(T + 10 - vv * 0.4)} ${n(cx - fw * 0.72)} ${n(T - o - vv)} ${n(cx)} ${n(T - o - vv)} C ${n(cx + fw * 0.72)} ${n(T - o - vv)} ${n(Rx + o + 1)} ${n(T + 10 - vv * 0.4)} ${n(Rx + o)} ${n(yr)}`;
  // natural hairline back from the right side to the left side, with temple recession
  const hairline = (yr, yl, r = rec, peak = 0) => {
    const tr = hl - 4 - 14 * r;            // temple corner height
    return `L ${n(Rx - 2)} ${n(yr)} C ${n(Rx - 3)} ${n(hl + 6)} ${n(Rx - 5)} ${n(tr + 3)} ${n(cx + fw * 0.56)} ${n(tr)} C ${n(cx + fw * 0.3)} ${n(tr - 1)} ${n(cx + fw * 0.22)} ${n(hl - 1)} ${n(cx)} ${n(hl + peak)} C ${n(cx - fw * 0.22)} ${n(hl - 1)} ${n(cx - fw * 0.3)} ${n(tr - 1)} ${n(cx - fw * 0.56)} ${n(tr)} C ${n(Lx + 5)} ${n(tr + 3)} ${n(Lx + 3)} ${n(hl + 6)} ${n(Lx + 2)} ${n(yl)} Z`;
  };
  const sideY = eyeY - 6;
  let back = '', front = '';
  switch (L.hair) {
    case 'bald': {
      back = `<path d="M ${n(Lx - 3)} ${n(eyeY + 6)} C ${n(Lx - 6)} ${n(eyeY - 16)} ${n(Lx + 2)} ${n(T + 20)} ${n(Lx + 12)} ${n(T + 18)} L ${n(Lx + 8)} ${n(T + 30)} C ${n(Lx + 3)} ${n(eyeY - 14)} ${n(Lx + 3)} ${n(eyeY - 4)} ${n(Lx + 4)} ${n(eyeY + 6)} Z M ${n(Rx + 3)} ${n(eyeY + 6)} C ${n(Rx + 6)} ${n(eyeY - 16)} ${n(Rx - 2)} ${n(T + 20)} ${n(Rx - 12)} ${n(T + 18)} L ${n(Rx - 8)} ${n(T + 30)} C ${n(Rx - 3)} ${n(eyeY - 14)} ${n(Rx - 3)} ${n(eyeY - 4)} ${n(Rx - 4)} ${n(eyeY + 6)} Z" ${fill}/>`;
      front = (P.inkMode ? '' : `<ellipse cx="${n(cx - 12)}" cy="${n(T + 14)}" rx="14" ry="6" fill="#fff" opacity="0.3" transform="rotate(-18 ${n(cx - 12)} ${n(T + 14)})"/>`)
        + `<path d="M ${n(Lx + 1)} ${n(eyeY)} C ${n(Lx - 2)} ${n(eyeY - 14)} ${n(Lx + 2)} ${n(T + 26)} ${n(Lx + 9)} ${n(T + 22)} C ${n(Lx + 7)} ${n(T + 32)} ${n(Lx + 5)} ${n(eyeY - 12)} ${n(Lx + 6)} ${n(eyeY - 2)} Z M ${n(Rx - 1)} ${n(eyeY)} C ${n(Rx + 2)} ${n(eyeY - 14)} ${n(Rx - 2)} ${n(T + 26)} ${n(Rx - 9)} ${n(T + 22)} C ${n(Rx - 7)} ${n(T + 32)} ${n(Rx - 5)} ${n(eyeY - 12)} ${n(Rx - 6)} ${n(eyeY - 2)} Z" ${fill}/>`
        + S(8, Lx, T + 26, Lx + 6, eyeY - 6, 'down') + S(8, Rx - 6, T + 26, Rx, eyeY - 6, 'down');
      break;
    }
    case 'receding': {
      const r2 = Math.max(rec, 0.55);
      back = `<path d="${dome(4, eyeY + 2, eyeY + 2, v * 0.5)} L ${n(Rx - 2)} ${n(eyeY + 2)} L ${n(Lx + 2)} ${n(eyeY + 2)} Z" ${fill}/>`;
      const thin = `M ${n(Lx - 3)} ${n(sideY + 2)} C ${n(Lx - 4)} ${n(T + 10)} ${n(cx - fw * 0.7)} ${n(T - 3 - v * 0.4)} ${n(cx)} ${n(T - 3 - v * 0.4)} C ${n(cx + fw * 0.7)} ${n(T - 3 - v * 0.4)} ${n(Rx + 4)} ${n(T + 10)} ${n(Rx + 3)} ${n(sideY + 2)} ${hairline(sideY + 2, sideY + 2, r2, 2)}`;
      front = `<path d="${thin}" ${fill}/>` + S(14, cx - fw * 0.5, T, cx + fw * 0.5, hl - 6, 'back') + S(8, Lx, T + 18, Lx + 6, sideY, 'down') + S(8, Rx - 6, T + 18, Rx, sideY, 'down') + sheen(cx - 6, T - 1, 12);
      break;
    }
    case 'combover': {
      back = `<path d="${dome(3, eyeY + 2, eyeY + 2, 2)} L ${n(Rx)} ${n(eyeY + 2)} L ${n(Lx)} ${n(eyeY + 2)} Z" ${fill}/>`;
      // bare scalp showing through, then long strands combed from a low left part
      const part = T + 30;
      let strands = '';
      for (let i = 0; i < 6; i++) {
        const y0 = part + i * 1.5, yTop = T - 1 + i * 4.2;
        strands += `<path d="M ${n(Lx - 1)} ${n(y0)} C ${n(Lx + 6)} ${n(yTop - 4)} ${n(cx + fw * 0.4)} ${n(yTop - 2)} ${n(Rx - 2 - i * 2)} ${n(yTop + 14)}" fill="none" stroke="${P.hair}" stroke-width="${n(3.4 - i * 0.2)}" stroke-linecap="round"/>`;
      }
      front = (P.inkMode ? '' : `<ellipse cx="${n(cx + 6)}" cy="${n(T + 14)}" rx="12" ry="5" fill="#fff" opacity="0.2"/>`)
        + `<path d="M ${n(Lx - 2)} ${n(sideY + 2)} C ${n(Lx - 4)} ${n(T + 20)} ${n(Lx + 2)} ${n(T + 26)} ${n(Lx + 6)} ${n(T + 28)} L ${n(Lx + 4)} ${n(sideY + 2)} Z M ${n(Rx + 2)} ${n(sideY + 2)} C ${n(Rx + 4)} ${n(T + 20)} ${n(Rx - 2)} ${n(T + 24)} ${n(Rx - 6)} ${n(T + 24)} L ${n(Rx - 4)} ${n(sideY + 2)} Z" ${fill}/>`
        + strands + stroke2(`M ${n(Lx + 2)} ${n(part)} C ${n(Lx + 10)} ${n(T + 4)} ${n(cx + fw * 0.5)} ${n(T + 2)} ${n(Rx - 4)} ${n(T + 22)}`, P, 0.6);
      break;
    }
    case 'side_part': case 'wavy_swept': case 'pompadour': case 'brush_cut': {
      const wavy = L.hair === 'wavy_swept', pomp = L.hair === 'pompadour', brush = L.hair === 'brush_cut';
      const vv = brush ? 3 : pomp ? v + 10 : v;
      const o = brush ? 2 : 4;
      back = `<path d="${dome(o + 1, eyeY + 4, eyeY + 4, vv * 0.7)} L ${n(Rx)} ${n(eyeY + 4)} L ${n(Lx)} ${n(eyeY + 4)} Z" ${fill}/>`;
      if (brush) {
        const flat = T - 6;
        front = `<path d="M ${n(Lx - 2)} ${n(sideY)} C ${n(Lx - 3)} ${n(T + 4)} ${n(Lx + 4)} ${n(flat)} ${n(cx - fw * 0.5)} ${n(flat)} L ${n(cx + fw * 0.5)} ${n(flat)} C ${n(Rx - 4)} ${n(flat)} ${n(Rx + 3)} ${n(T + 4)} ${n(Rx + 2)} ${n(sideY)} ${hairline(sideY, sideY, rec * 0.6)}" ${fill}/>`
          + (full ? `<path d="${Array.from({ length: 22 }, (_, i) => `M ${n(Lx + 4 + i * (2 * fw - 8) / 21)} ${n(flat + 2 + (i % 2))} l 0 ${n(4 + (i % 3))}`).join(' ')}" stroke="${P.hairDark}" stroke-width="0.8" opacity="0.5"/>` : '');
      } else {
        // part on the left; hair swept right across the top
        const px = cx - fw * 0.42;
        const lift = pomp ? 12 : wavy ? 5 : 3;
        const hr = hl - 3 * rec;
        const d = `M ${n(Lx - 3)} ${n(sideY)} C ${n(Lx - 4)} ${n(T + 8)} ${n(px - 10)} ${n(T - 4 - vv * 0.5)} ${n(px)} ${n(T - 4 - vv * 0.6)} C ${n(cx + fw * 0.2)} ${n(T - 8 - vv)} ${n(Rx + 6)} ${n(T - 2 - vv * 0.4)} ${n(Rx + 4)} ${n(sideY)} `
          + `L ${n(Rx - 1)} ${n(sideY)} C ${n(Rx - 2)} ${n(hr + 6 - 6 * rec)} ${n(Rx - 6)} ${n(hr - 1 - 8 * rec)} ${n(cx + fw * 0.55)} ${n(hr - 2 - 6 * rec - lift * 0.3)} `
          + `C ${n(cx + fw * 0.15)} ${n(hr + 3 - lift * 0.5)} ${n(px + 12)} ${n(hr + 1 - lift * 0.5)} ${n(px + 2)} ${n(hr - 7 - lift * 0.5)} `
          + `L ${n(px)} ${n(hr - 10 - lift * 0.5)} C ${n(px - 5)} ${n(hr - 6)} ${n(Lx + 6)} ${n(hr - 4 - 6 * rec)} ${n(Lx + 3)} ${n(hr + 4 - 4 * rec)} L ${n(Lx + 1)} ${n(sideY)} Z`;
        front = `<path d="${d}" ${fill}/>`;
        if (full) {
          let flow = '';
          for (let i = 0; i < 9; i++) {
            const t0 = i / 8;
            const sx = px + 2, sy = T - 2 - vv * 0.5 + t0 * (hl - T - 8);
            const ex2 = Rx - 2 - t0 * 6, ey2 = sideY - 18 + t0 * 14;
            const w2 = wavy ? 4 : 0;
            flow += `M ${n(sx)} ${n(sy)} C ${n(sx + 16)} ${n(sy - 6 - w2)} ${n(cx + fw * 0.3)} ${n(sy + w2)} ${n(ex2)} ${n(ey2)} `;
          }
          front += `<path d="${flow}" fill="none" stroke="${P.hairDark}" stroke-width="0.8" opacity="0.45"/>`;
          front += stroke2(`M ${n(px)} ${n(hl - 10 - 3 * rec)} C ${n(px - 1)} ${n(T + 6)} ${n(px)} ${n(T)} ${n(px + 1)} ${n(T - 4 - vv * 0.5)}`, P, 0.7);
          front += sheen(cx + 4, T - 2 - vv * 0.6, 16);
          front += S(8, Lx, T + 14, Lx + 7, sideY, 'down') + S(6, Rx - 7, T + 14, Rx, sideY, 'down');
        }
      }
      break;
    }
    case 'feathered': case 'shag': {
      const shag = L.hair === 'shag';
      const longish = ['blouse', 'dress', 'twinset', 'turtleneck'].includes(L.outfit) || shag;
      const bottom = longish ? jawY + 10 : eyeY + 18;
      back = `<path d="${dome(9, bottom, bottom, v)} C ${n(Rx + 8)} ${n(bottom + 6)} ${n(Rx - 2)} ${n(bottom + 8)} ${n(Rx - 6)} ${n(bottom + 2)} L ${n(Lx + 6)} ${n(bottom + 2)} C ${n(Lx + 2)} ${n(bottom + 8)} ${n(Lx - 8)} ${n(bottom + 6)} ${n(Lx - 9)} ${n(bottom)} Z" ${fill}/>`;
      // center part, wings sweeping back
      const fr = shag ? G.browY - 4 : hl;
      const d = `M ${n(Lx - 8)} ${n(eyeY + 6)} C ${n(Lx - 10)} ${n(T + 4)} ${n(cx - fw * 0.6)} ${n(T - 4 - v)} ${n(cx)} ${n(T - 4 - v)} C ${n(cx + fw * 0.6)} ${n(T - 4 - v)} ${n(Rx + 10)} ${n(T + 4)} ${n(Rx + 8)} ${n(eyeY + 6)} `
        + (shag
          ? `L ${n(Rx - 1)} ${n(eyeY - 4)} L ${n(Rx - 6)} ${n(fr + 4)} L ${n(cx + fw * 0.55)} ${n(fr)} L ${n(cx + fw * 0.35)} ${n(fr + 3)} L ${n(cx + fw * 0.15)} ${n(fr - 1)} L ${n(cx)} ${n(fr + 3)} L ${n(cx - fw * 0.15)} ${n(fr - 1)} L ${n(cx - fw * 0.35)} ${n(fr + 3)} L ${n(cx - fw * 0.55)} ${n(fr)} L ${n(Lx + 6)} ${n(fr + 4)} L ${n(Lx + 1)} ${n(eyeY - 4)} Z`
          : `L ${n(Rx - 1)} ${n(eyeY - 2)} C ${n(Rx - 4)} ${n(hl + 2)} ${n(cx + fw * 0.5)} ${n(hl - 6)} ${n(cx + 3)} ${n(hl - 3)} L ${n(cx)} ${n(hl - 6)} L ${n(cx - 3)} ${n(hl - 3)} C ${n(cx - fw * 0.5)} ${n(hl - 6)} ${n(Lx + 4)} ${n(hl + 2)} ${n(Lx + 1)} ${n(eyeY - 2)} Z`);
      front = `<path d="${d}" ${fill}/>`;
      if (full) {
        let flow = '';
        for (let i = 0; i < 7; i++) {
          const t0 = i / 6;
          for (const sd of [-1, 1]) flow += `M ${n(cx + sd * 2)} ${n(T - 2 - v + t0 * (hl - T))} C ${n(cx + sd * fw * 0.5)} ${n(T - v + t0 * 8)} ${n(cx + sd * (fw + 6))} ${n(T + 10 + t0 * 16)} ${n(cx + sd * (fw + 7))} ${n(eyeY + t0 * 6)} `;
        }
        front += `<path d="${flow}" fill="none" stroke="${P.hairDark}" stroke-width="0.8" opacity="0.45"/>` + sheen(cx - 14, T - v + 2, 10) + sheen(cx + 14, T - v + 2, 10);
        if (longish) front += S(14, Lx - 8, eyeY, Lx, bottom, 'down') + S(14, Rx, eyeY, Rx + 8, bottom, 'down');
      }
      // long side curtains in front of the ears for long feathered styles
      if (longish) {
        front += `<path d="M ${n(Lx - 9)} ${n(eyeY - 4)} C ${n(Lx - 10)} ${n(eyeY + 20)} ${n(Lx - 6)} ${n(bottom - 4)} ${n(Lx - 1)} ${n(bottom + 2)} C ${n(Lx + 4)} ${n(bottom - 6)} ${n(Lx + 4)} ${n(eyeY + 10)} ${n(Lx + 2)} ${n(eyeY - 6)} Z M ${n(Rx + 9)} ${n(eyeY - 4)} C ${n(Rx + 10)} ${n(eyeY + 20)} ${n(Rx + 6)} ${n(bottom - 4)} ${n(Rx + 1)} ${n(bottom + 2)} C ${n(Rx - 4)} ${n(bottom - 6)} ${n(Rx - 4)} ${n(eyeY + 10)} ${n(Rx - 2)} ${n(eyeY - 6)} Z" ${fill}/>`;
      }
      break;
    }
    case 'afro': {
      const r = 50 + 14 * vol;
      back = `<ellipse cx="${n(cx)}" cy="${n(T + 30)}" rx="${n(fw + 16 + 8 * vol)}" ry="${n(r * 0.86)}" ${fill}/>`;
      if (full) {
        let curls = '';
        for (let i = 0; i < 46; i++) {
          const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * (fw + 12);
          const x = cx + Math.cos(a) * rr, y = T + 30 + Math.sin(a) * rr * 0.86;
          curls += `M ${n(x)} ${n(y)} a 2.2 2.2 0 1 1 3 1.6 `;
        }
        back += `<path d="${curls}" fill="none" stroke="${P.hairLight}" stroke-width="0.8" opacity="0.45"/>`;
      }
      front = `<path d="${dome(2, sideY + 4, sideY + 4, 2)} ${hairline(sideY + 4, sideY + 4, rec * 0.6)}" fill="url(#${id}h)" stroke="${P.hairDark}" stroke-width="0.8"/>`;
      break;
    }
    case 'long_straight': {
      const bottom = 232;
      back = `<path d="M ${n(Lx - 6)} ${n(T + 20)} C ${n(Lx - 10)} ${n(T - 6)} ${n(Rx + 10)} ${n(T - 6)} ${n(Rx + 6)} ${n(T + 20)} L ${n(Rx + 14)} ${n(bottom)} L ${n(Lx - 14)} ${n(bottom)} Z" ${fill}/>`;
      front = `<path d="M ${n(Lx - 6)} ${n(eyeY + 10)} C ${n(Lx - 8)} ${n(T + 4)} ${n(cx - fw * 0.6)} ${n(T - 3 - v * 0.6)} ${n(cx)} ${n(T - 3 - v * 0.6)} C ${n(cx + fw * 0.6)} ${n(T - 3 - v * 0.6)} ${n(Rx + 8)} ${n(T + 4)} ${n(Rx + 6)} ${n(eyeY + 10)} L ${n(Rx + 12)} ${n(bottom - 20)} L ${n(Rx + 1)} ${n(bottom - 18)} C ${n(Rx - 2)} ${n(eyeY + 20)} ${n(Rx - 3)} ${n(hl + 4)} ${n(cx + 3)} ${n(hl - 2)} L ${n(cx)} ${n(hl - 5)} L ${n(cx - 3)} ${n(hl - 2)} C ${n(Lx + 3)} ${n(hl + 4)} ${n(Lx + 2)} ${n(eyeY + 20)} ${n(Lx - 1)} ${n(bottom - 18)} L ${n(Lx - 12)} ${n(bottom - 20)} Z" ${fill}/>`
        + S(18, Lx - 10, eyeY, Lx - 2, bottom - 34, 'down') + S(18, Rx + 2, eyeY, Rx + 10, bottom - 34, 'down') + sheen(cx - 12, T - v * 0.6 + 2, 10);
      break;
    }
    case 'curly': case 'perm': {
      const perm = L.hair === 'perm';
      const bottom = perm ? eyeY + 14 : eyeY + 4;
      const o = perm ? 10 + 6 * vol : 7 + 4 * vol;
      // scalloped outline
      let d = `M ${n(Lx - o + 4)} ${n(bottom)}`;
      const pts = 14;
      for (let i = 0; i <= pts; i++) {
        const a = Math.PI * (1 - i / pts);
        const x = cx + Math.cos(a) * (fw + o);
        const y = T + 26 - Math.sin(a) * (26 + o + v * 0.6) + (1 - Math.sin(a)) * (bottom - T - 26);
        d += ` A 6 6 0 0 1 ${n(x)} ${n(y)}`;
      }
      back = `<path d="${d} L ${n(Rx)} ${n(bottom + 4)} L ${n(Lx)} ${n(bottom + 4)} Z" ${fill}/>`;
      let curls = '';
      if (full) {
        for (let i = 0; i < 40; i++) {
          const a = Math.PI * R(), rr = fw * (0.55 + 0.5 * R());
          const x = cx + Math.cos(a) * (rr + 4), y = T + 22 - Math.sin(a) * (rr * 0.62 + 4);
          if (y > hl - 2) continue;
          curls += `M ${n(x)} ${n(y)} a 2.6 2.6 0 1 1 3.2 2 `;
        }
      }
      front = `<path d="M ${n(Lx - o + 6)} ${n(bottom - 2)} C ${n(Lx - o)} ${n(T)} ${n(cx - fw * 0.6)} ${n(T - o - v * 0.6 + 4)} ${n(cx)} ${n(T - o - v * 0.6 + 4)} C ${n(cx + fw * 0.6)} ${n(T - o - v * 0.6 + 4)} ${n(Rx + o)} ${n(T)} ${n(Rx + o - 6)} ${n(bottom - 2)} L ${n(Rx - 1)} ${n(bottom - 6)} C ${n(Rx - 3)} ${n(hl)} ${n(cx + fw * 0.4)} ${n(hl - 6)} ${n(cx + 6)} ${n(hl - 2)} C ${n(cx + 2)} ${n(hl + 2)} ${n(cx - 4)} ${n(hl - 1)} ${n(cx - 8)} ${n(hl - 2)} C ${n(cx - fw * 0.5)} ${n(hl - 6)} ${n(Lx + 3)} ${n(hl)} ${n(Lx + 1)} ${n(bottom - 6)} Z" ${fill}/>`
        + (curls ? `<path d="${curls}" fill="none" stroke="${P.hairDark}" stroke-width="0.9" opacity="0.55"/><path d="${curls}" fill="none" stroke="${P.hairLight}" stroke-width="0.6" opacity="0.5" transform="translate(-0.8 -0.8)"/>` : '');
      break;
    }
    case 'bob': case 'bouffant': case 'beehive': {
      const bob = L.hair === 'bob', hive = L.hair === 'beehive';
      const bottom = bob ? jawY + 2 : hive ? eyeY + 8 : jawY - 4;
      const o = bob ? 8 : hive ? 6 : 12 + 4 * vol;
      const vv = hive ? 22 + 8 * vol : bob ? v * 0.8 : v + 2;
      back = `<path d="${dome(o, bottom, bottom, vv)} C ${n(Rx + o + 2)} ${n(bottom + 8)} ${n(Rx + 2)} ${n(bottom + 8)} ${n(Rx - 4)} ${n(bottom + 2)} L ${n(Lx + 4)} ${n(bottom + 2)} C ${n(Lx - 2)} ${n(bottom + 8)} ${n(Lx - o - 2)} ${n(bottom + 8)} ${n(Lx - o)} ${n(bottom)} Z" ${fill}/>`;
      // side-swept fringe from a left part
      const px = cx - fw * 0.38;
      const fr = bob ? G.browY - 6 : hl - 2;
      front = `<path d="M ${n(Lx - o + 2)} ${n(bottom - 2)} C ${n(Lx - o - 2)} ${n(T)} ${n(cx - fw * 0.6)} ${n(T - o - vv + 2)} ${n(cx)} ${n(T - o - vv + 2)} C ${n(cx + fw * 0.6)} ${n(T - o - vv + 2)} ${n(Rx + o + 2)} ${n(T)} ${n(Rx + o - 2)} ${n(bottom - 2)} `
        + `C ${n(Rx + o - 4)} ${n(bottom + 4)} ${n(Rx + 2)} ${n(bottom + 4)} ${n(Rx - 1)} ${n(bottom - 4)} C ${n(Rx - 3)} ${n(eyeY)} ${n(Rx - 4)} ${n(fr + 6)} ${n(cx + fw * 0.45)} ${n(fr + 2)} C ${n(cx + fw * 0.1)} ${n(fr - 2)} ${n(px + 6)} ${n(fr - 6)} ${n(px)} ${n(fr - 10)} C ${n(px - 6)} ${n(fr - 6)} ${n(Lx + 4)} ${n(fr)} ${n(Lx + 1)} ${n(eyeY)} C ${n(Lx)} ${n(bottom - 2)} ${n(Lx - o + 6)} ${n(bottom + 4)} ${n(Lx - o + 2)} ${n(bottom - 2)} Z" ${fill}/>`;
      if (full) {
        let flow = '';
        for (let i = 0; i < 8; i++) {
          const t0 = i / 7;
          flow += `M ${n(px)} ${n(T - o - vv * 0.6 + 6 + t0 * 12)} C ${n(cx + 6)} ${n(T - vv * 0.5 + t0 * 14)} ${n(Rx + o * 0.6)} ${n(T + 6 + t0 * 10)} ${n(Rx + o * 0.4)} ${n(bottom - 14 + t0 * 8)} `;
          flow += `M ${n(px - 2)} ${n(T - o - vv * 0.6 + 8 + t0 * 12)} C ${n(Lx)} ${n(T - vv * 0.3 + t0 * 14)} ${n(Lx - o * 0.8)} ${n(T + 10 + t0 * 10)} ${n(Lx - o * 0.5)} ${n(bottom - 14 + t0 * 8)} `;
        }
        front += `<path d="${flow}" fill="none" stroke="${P.hairDark}" stroke-width="0.8" opacity="0.4"/>` + sheen(cx - 6, T - o - vv + 6, 16);
      }
      break;
    }
    default: break;
  }
  return { back, front };
}
function stroke2(d, P, op) {
  return `<path d="${d}" fill="none" stroke="${P.hairDark}" stroke-width="1" stroke-linecap="round" opacity="${op}"/>`;
}

// ------------------------------------------------------------------ glasses
function glasses(L, G, P, full, stroke, id, defs) {
  if (L.glasses === 'none') return '';
  const { cx, eyeY, exX, cw, sig } = G;
  const gs = 1 + 0.35 * sig('glasses') + (L.glasses === 'big_square' ? 0.12 : 0);
  const kind = L.glasses;
  const metal = P.inkMode ? '#333' : '#b8973e';
  const dark = P.inkMode ? '#1a1a1a' : (kind === 'big_square' ? '#5a3a22' : '#1f1a17');
  const out = [];
  const lens = [];
  const w = 9.5 * gs, h = 7.5 * gs;
  const y = eyeY + (kind === 'half_moon' ? 3.5 : kind === 'big_square' ? 1.5 : 0.5);
  let frameW = kind === 'horn_rim' || kind === 'big_square' || kind === 'cat_eye' ? 2.4 : 1.2;
  const col = kind === 'wire' || kind === 'aviator' || kind === 'half_moon' ? metal : dark;
  for (const sd of [-1, 1]) {
    const x = cx + sd * exX;
    let d;
    if (kind === 'aviator') {
      d = `M ${n(x - w)} ${n(y - h + 1)} C ${n(x - w * 0.2)} ${n(y - h - 1.5)} ${n(x + w * 0.7)} ${n(y - h - 0.5)} ${n(x + w)} ${n(y - h + 1)} C ${n(x + w + 1)} ${n(y + h * 0.6)} ${n(x + w * 0.4)} ${n(y + h + 2)} ${n(x)} ${n(y + h + 1.5)} C ${n(x - w * 0.6)} ${n(y + h + 1)} ${n(x - w - 1)} ${n(y + h * 0.2)} ${n(x - w)} ${n(y - h + 1)} Z`;
      if (sd < 0) d = mirrorPath(d, x);
    } else if (kind === 'wire') {
      d = `M ${n(x - w + 0.5)} ${n(y)} a ${n(w - 0.5)} ${n(h - 0.5)} 0 1 0 ${n(2 * w - 1)} 0 a ${n(w - 0.5)} ${n(h - 0.5)} 0 1 0 ${n(-2 * w + 1)} 0 Z`;
    } else if (kind === 'half_moon') {
      d = `M ${n(x - w)} ${n(y - 1)} L ${n(x + w)} ${n(y - 1)} C ${n(x + w)} ${n(y + h)} ${n(x - w)} ${n(y + h)} ${n(x - w)} ${n(y - 1)} Z`;
    } else if (kind === 'cat_eye') {
      d = `M ${n(x - w)} ${n(y - h * 0.4)} C ${n(x - w * 0.4)} ${n(y - h)} ${n(x + w * 0.5)} ${n(y - h)} ${n(x + w + 2.5)} ${n(y - h - 2)} C ${n(x + w + 1)} ${n(y + h * 0.4)} ${n(x + w * 0.5)} ${n(y + h)} ${n(x)} ${n(y + h)} C ${n(x - w * 0.7)} ${n(y + h)} ${n(x - w)} ${n(y + h * 0.4)} ${n(x - w)} ${n(y - h * 0.4)} Z`;
      if (sd < 0) d = mirrorPath(d, x);
    } else {
      const rr = kind === 'horn_rim' ? 3.2 : 3.8;
      d = `M ${n(x - w + rr)} ${n(y - h)} L ${n(x + w - rr)} ${n(y - h)} Q ${n(x + w)} ${n(y - h)} ${n(x + w)} ${n(y - h + rr)} L ${n(x + w)} ${n(y + h - rr)} Q ${n(x + w)} ${n(y + h)} ${n(x + w - rr)} ${n(y + h)} L ${n(x - w + rr)} ${n(y + h)} Q ${n(x - w)} ${n(y + h)} ${n(x - w)} ${n(y + h - rr)} L ${n(x - w)} ${n(y - h + rr)} Q ${n(x - w)} ${n(y - h)} ${n(x - w + rr)} ${n(y - h)} Z`;
    }
    lens.push(d);
    // arms to the ears
    out.push(stroke(`M ${n(x + sd * w)} ${n(y - h * 0.5)} L ${n(cx + sd * (cw - 2))} ${n(eyeY - 2)}`, frameW * 0.8, 1, col));
  }
  const tint = kind === 'aviator' && !P.inkMode;
  if (tint) defs.push(`<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4a2a" stop-opacity="0.45"/><stop offset="1" stop-color="#6b4a2a" stop-opacity="0.05"/></linearGradient>`);
  for (const d of lens) {
    out.push(`<path d="${d}" fill="${tint ? `url(#${id}g)` : '#dfe9ef'}" fill-opacity="${tint ? 1 : 0.18}" stroke="${col}" stroke-width="${n(frameW)}" stroke-linejoin="round"/>`);
    if (full && !P.inkMode) out.push(`<path d="${d}" fill="none" stroke="#fff" stroke-width="0.8" opacity="0.35" transform="translate(-1 -1) scale(1)" stroke-dasharray="3 30"/>`);
  }
  if (kind === 'horn_rim') {
    // browline: heavier top bar
    for (const sd of [-1, 1]) {
      const x = cx + sd * exX;
      out.push(`<path d="M ${n(x - w)} ${n(y - h + 3.4)} L ${n(x - w)} ${n(y - h + 2)} Q ${n(x - w)} ${n(y - h)} ${n(x - w + 3)} ${n(y - h)} L ${n(x + w - 3)} ${n(y - h)} Q ${n(x + w)} ${n(y - h)} ${n(x + w)} ${n(y - h + 2)} L ${n(x + w)} ${n(y - h + 3.4)} Z" fill="${dark}"/>`);
    }
  }
  // bridge
  const bx = cx - exX + w, bx2 = cx + exX - w;
  out.push(stroke(`M ${n(bx)} ${n(y - h * 0.35)} Q ${n(cx)} ${n(y - h * 0.8)} ${n(bx2)} ${n(y - h * 0.35)}`, frameW, 1, col));
  if (kind === 'aviator') out.push(stroke(`M ${n(bx)} ${n(y - h + 1)} L ${n(bx2)} ${n(y - h + 1)}`, 1, 1, col));
  return out.join('');
}
function mirrorPath(d, x) {
  // mirror absolute x coordinates in a path made of M/C/L/Z commands about the vertical line through x
  return d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, a, b) => `${n(2 * x - Number(a))} ${b}`);
}

function earrings(L, G, P) {
  const { cx, eyeY, cw, earS } = G;
  const y = eyeY - 5 + 31 * earS;
  const col = P.inkMode ? '#ddd' : '#e9e1cf';
  return [-1, 1].map((sd) => `<circle cx="${n(cx + sd * (cw - 1 + 3 * earS))}" cy="${n(y)}" r="2.6" fill="${col}" stroke="${P.ink}" stroke-width="0.8"/>`).join('');
}

// ------------------------------------------------------------------ outfits
function outfit(L, G, P, R, full, id, nw, stroke, shade, defs) {
  const cx = 100;
  const top = 184;                      // shoulder line near the neck
  const sw = 78;
  const o = [];
  const jacket = `M ${n(cx - sw - 6)} 252 L ${n(cx - sw - 4)} 222 C ${n(cx - sw - 2)} 204 ${n(cx - sw + 14)} 194 ${n(cx - 40)} 190 C ${n(cx - 28)} 187 ${n(cx - nw - 4)} ${top - 2} ${n(cx)} ${top + 2} C ${n(cx + nw + 4)} ${top - 2} ${n(cx + 28)} 187 ${n(cx + 40)} 190 C ${n(cx + sw - 14)} 194 ${n(cx + sw + 2)} 204 ${n(cx + sw + 4)} 222 L ${n(cx + sw + 6)} 252 Z`;
  const shirt = P.inkMode ? '#fff' : (L.outfit === 'clerical' ? '#1d1d22' : ['#f4f1ea', '#dfe9f3', '#f1e7cf'][R.int(0, 2)]);
  const textured = full && (L.outfit === 'tweed' || (L.outfit === 'suit' && R.chance(0.35)) || L.outfit === 'plaid_shirt');
  let clothFill = `url(#${id}c)`;
  if (textured) {
    const pat = `${id}t`;
    if (L.outfit === 'tweed') defs.push(`<pattern id="${pat}" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="${P.cloth}"/><path d="M0 0 L4 4 M4 0 L0 4" stroke="${lighten(P.cloth, 0.2)}" stroke-width="0.5" opacity="0.7"/></pattern>`);
    else if (L.outfit === 'plaid_shirt') defs.push(`<pattern id="${pat}" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${P.inkMode ? '#bbb' : '#a8322d'}"/><rect y="5" width="14" height="4" fill="${P.inkMode ? '#666' : '#2b2f45'}" opacity="0.7"/><rect x="5" width="4" height="14" fill="${P.inkMode ? '#666' : '#2b2f45'}" opacity="0.6"/><path d="M0 2 H14 M2 0 V14" stroke="#f3e7c9" stroke-width="0.6" opacity="0.6"/></pattern>`);
    else defs.push(`<pattern id="${pat}" width="5" height="10" patternUnits="userSpaceOnUse"><rect width="5" height="10" fill="${P.cloth}"/><path d="M2.5 0 V10" stroke="${lighten(P.cloth, 0.35)}" stroke-width="0.45" opacity="0.6"/></pattern>`);
    clothFill = `url(#${pat})`;
  }
  const inkStroke = `stroke="${P.ink}" stroke-width="2" stroke-linejoin="round"`;
  const pearls = () => {
    let s = '';
    const k = 15;
    for (let i = 0; i < k; i++) {
      const t = i / (k - 1);
      const x = cx - nw - 4 + t * (2 * nw + 8);
      const y = top - 1 + Math.sin(Math.PI * t) * 12;
      s += `<circle cx="${n(x)}" cy="${n(y)}" r="2.1" fill="${P.inkMode ? '#fff' : '#f3eee2'}" stroke="${P.inkMode ? '#333' : '#b9ad95'}" stroke-width="0.6"/>`;
      if (full && !P.inkMode) s += `<circle cx="${n(x - 0.6)}" cy="${n(y - 0.7)}" r="0.6" fill="#fff"/>`;
    }
    return s;
  };
  const tie = () => {
    if (L.tie === 'none') return '';
    const tc = P.tie;
    const pattern = L.tieColor === 'striped' || L.tieColor === 'paisley';
    let s = '';
    if (L.tie === 'bow') {
      s += `<path d="M ${n(cx)} ${top + 6} L ${n(cx - 11)} ${top} L ${n(cx - 12)} ${top + 13} Z M ${n(cx)} ${top + 6} L ${n(cx + 11)} ${top} L ${n(cx + 12)} ${top + 13} Z" fill="${tc}" ${inkStroke}/><rect x="${n(cx - 3)}" y="${top + 3}" width="6" height="7" rx="1.5" fill="${darken(tc, 0.2)}" stroke="${P.ink}" stroke-width="1.2"/>`;
      return s;
    }
    if (L.tie === 'ascot') {
      s += `<path d="M ${n(cx - 9)} ${top} C ${n(cx - 12)} ${top + 14} ${n(cx - 6)} ${top + 26} ${n(cx)} ${top + 30} C ${n(cx + 6)} ${top + 26} ${n(cx + 12)} ${top + 14} ${n(cx + 9)} ${top} Z" fill="${tc}" ${inkStroke}/>`;
      if (full) s += stroke(`M ${n(cx - 5)} ${top + 4} Q ${n(cx - 2)} ${top + 16} ${n(cx)} ${top + 26} M ${n(cx + 5)} ${top + 4} Q ${n(cx + 3)} ${top + 14} ${n(cx + 1)} ${top + 24}`, 0.8, 0.5);
      return s;
    }
    const tw = L.tie === 'wide' ? 12.5 : 7.5;
    const blade = `M ${n(cx - 4)} ${top + 12} L ${n(cx - tw)} 236 L ${n(cx)} 242 L ${n(cx + tw)} 236 L ${n(cx + 4)} ${top + 12} Z`;
    s += `<path d="${blade}" fill="${tc}" ${inkStroke}/>`;
    if (pattern && full) {
      const pc = L.tieColor === 'paisley' ? '#e6b04a' : '#d8c27a';
      let stripes = '';
      for (let i = 0; i < 7; i++) stripes += `M ${n(cx - tw)} ${n(top + 18 + i * 7)} l ${n(2 * tw)} ${n(-8)} `;
      s += `<path d="${stripes}" stroke="${P.inkMode ? '#fff' : pc}" stroke-width="${L.tieColor === 'paisley' ? 1.6 : 1.2}" stroke-dasharray="${L.tieColor === 'paisley' ? '2 3' : 'none'}" opacity="0.75" clip-path="none"/>`;
      s += `<path d="${blade}" fill="none" ${inkStroke}/>`;
    }
    s += `<path d="M ${n(cx - 6)} ${top + 3} L ${n(cx + 6)} ${top + 3} L ${n(cx + 4)} ${top + 13} L ${n(cx - 4)} ${top + 13} Z" fill="${darken(tc, 0.15)}" stroke="${P.ink}" stroke-width="1.6" stroke-linejoin="round"/>`;
    if (!P.inkMode && full) s += `<path d="M ${n(cx - 2)} ${top + 16} L ${n(cx - tw * 0.6)} 232" stroke="#fff" stroke-width="1.4" opacity="0.15"/>`;
    return s;
  };
  const collarPts = (wide) => {
    const dy = wide ? 22 : 15, dx = wide ? 14 : 10;
    return [-1, 1].map((sd) => `<path d="M ${n(cx + sd * (nw + 3))} ${top - 4} L ${n(cx + sd * 1.5)} ${top + 5} L ${n(cx + sd * dx * 0.5)} ${top + dy} L ${n(cx + sd * (nw + dx * 0.4))} ${top + dy - 6} Z" fill="${shirt}" stroke="${P.ink}" stroke-width="1.6" stroke-linejoin="round"/>`).join('');
  };
  const lapels = (wide, col = P.cloth) => {
    const lx = wide ? 34 : 26;
    return [-1, 1].map((sd) => `<path d="M ${n(cx + sd * (nw + 5))} ${top - 4} L ${n(cx + sd * (nw + 14))} ${top + 4} L ${n(cx + sd * lx)} ${top + 26} L ${n(cx + sd * (lx - 8))} ${top + 28} L ${n(cx + sd * (lx - 2))} ${top + 34} L ${n(cx + sd * 6)} 252 L ${n(cx + sd * 3)} 252 L ${n(cx + sd * (nw * 0.5))} ${top + 14} Z" fill="${sd > 0 ? darken(col, 0.12) : lighten(col, 0.06)}" stroke="${P.ink}" stroke-width="1.8" stroke-linejoin="round"/>`).join('')
      + (full ? stroke(`M ${n(cx - lx + 4)} ${top + 30} l 4 18 M ${n(cx + lx - 4)} ${top + 30} l -4 18`, 0.7, 0.3) : '');
  };
  const vNeck = (depth) => `M ${n(cx - nw - 4)} ${top - 4} L ${n(cx)} ${top + depth} L ${n(cx + nw + 4)} ${top - 4} Z`;

  o.push(`<path d="${jacket}" fill="${clothFill}" ${inkStroke}/>`);
  // shading across the body (right side darker)
  o.push(shade(`M ${n(cx + 36)} 192 C ${n(cx + sw - 10)} 198 ${n(cx + sw + 2)} 210 ${n(cx + sw + 5)} 252 L ${n(cx + 46)} 252 C ${n(cx + 44)} 220 ${n(cx + 40)} 204 ${n(cx + 36)} 192 Z`, 0.25));

  switch (L.outfit) {
    case 'suit': case 'three_piece': case 'tweed': {
      o.push(`<path d="${vNeck(64)}" fill="${shirt}" stroke="${P.ink}" stroke-width="1.4"/>`);
      if (L.outfit === 'three_piece') {
        o.push(`<path d="M ${n(cx - 22)} 252 L ${n(cx - 16)} ${top + 18} L ${n(cx)} ${top + 40} L ${n(cx + 16)} ${top + 18} L ${n(cx + 22)} 252 Z" fill="${darken(P.cloth, 0.08)}" stroke="${P.ink}" stroke-width="1.4"/>`);
      }
      o.push(tie());
      if (L.outfit === 'three_piece') o.push(`<path d="M ${n(cx - 22)} 252 L ${n(cx - 15)} ${top + 26} L ${n(cx - 4)} ${top + 40} L ${n(cx - 4)} 252 Z M ${n(cx + 22)} 252 L ${n(cx + 15)} ${top + 26} L ${n(cx + 4)} ${top + 40} L ${n(cx + 4)} 252 Z" fill="${darken(P.cloth, 0.08)}" stroke="${P.ink}" stroke-width="1.2"/>`
        + [0, 1].map((i) => `<circle cx="${n(cx + 6)}" cy="${n(top + 46 + i * 7)}" r="1.2" fill="${P.ink}"/>`).join(''));
      o.push(collarPts(L.collar === 'wide'));
      o.push(lapels(L.lapels === 'wide'));
      if (full && R.chance(0.4)) o.push(`<path d="M ${n(cx - 54)} 214 l 12 -3 l -2 6 l -10 2 Z" fill="${P.inkMode ? '#fff' : '#efe6cf'}" stroke="${P.ink}" stroke-width="1"/>`);
      break;
    }
    case 'clerical': {
      o.push(`<path d="${vNeck(30)}" fill="#1d1d22" stroke="${P.ink}" stroke-width="1.4"/>`);
      o.push(`<path d="M ${n(cx - nw - 2)} ${top - 4} Q ${n(cx)} ${top + 8} ${n(cx + nw + 2)} ${top - 4} L ${n(cx + nw + 1)} ${top + 2} Q ${n(cx)} ${top + 13} ${n(cx - nw - 1)} ${top + 2} Z" fill="#1d1d22" stroke="${P.ink}" stroke-width="1.2"/><rect x="${n(cx - 4)}" y="${top + 2}" width="8" height="6" fill="#fafafa" stroke="${P.ink}" stroke-width="0.8"/>`);
      o.push(lapels(false));
      break;
    }
    case 'turtleneck': {
      const tn = P.inkMode ? '#444' : ({ navy: '#2c2f3a', black: '#1a1a1d', cream: '#e8dcc0', brown: '#5a3e2c', grey: '#4b4f57', tan: '#8d7355', green: '#34492f', burgundy: '#5f1e2a' }[L.outfitColor]);
      o.push(`<path d="M ${n(cx - nw - 3)} ${top - 16} L ${n(cx + nw + 3)} ${top - 16} L ${n(cx + nw + 6)} ${top + 8} Q ${n(cx)} ${top + 14} ${n(cx - nw - 6)} ${top + 8} Z" fill="${tn}" ${inkStroke}/>`);
      if (full) o.push(stroke(Array.from({ length: 7 }, (_, i) => `M ${n(cx - nw + i * nw / 3)} ${top - 14} l 0 ${20}`).join(' '), 0.7, 0.35));
      o.push(`<path d="M ${n(cx - nw - 6)} ${top + 8} Q ${n(cx)} ${top + 14} ${n(cx + nw + 6)} ${top + 8} L ${n(cx + 18)} 252 L ${n(cx - 18)} 252 Z" fill="${tn}" stroke="${P.ink}" stroke-width="1.4"/>`);
      if (R.chance(0.6)) o.push(lapels(true));
      break;
    }
    case 'blouse': case 'dress': case 'twinset': {
      const top2 = P.inkMode ? '#ddd' : ({ navy: '#e9ddc8', black: '#efe3d1', cream: '#c97b6b', brown: '#e8d5b5', grey: '#dfd6e8', tan: '#f1e2c4', green: '#e9e2c8', burgundy: '#f0dccc' }[L.outfitColor]);
      if (L.outfit === 'dress') {
        o.push(`<path d="M ${n(cx - nw - 6)} ${top - 4} Q ${n(cx)} ${top + 18} ${n(cx + nw + 6)} ${top - 4}" fill="${P.skinDark}" stroke="${P.ink}" stroke-width="1.6"/>`);
        if (full) {
          let dots = '';
          for (let i = 0; i < 26; i++) dots += `<circle cx="${n(cx - 70 + R() * 140)}" cy="${n(200 + R() * 40)}" r="1.6" fill="${P.inkMode ? '#fff' : lighten(P.cloth, 0.55)}" opacity="0.7"/>`;
          o.push(dots);
        }
      } else if (L.outfit === 'twinset') {
        o.push(`<path d="M ${n(cx - nw - 5)} ${top - 4} Q ${n(cx)} ${top + 12} ${n(cx + nw + 5)} ${top - 4} L ${n(cx + 22)} 252 L ${n(cx - 22)} 252 Z" fill="${top2}" stroke="${P.ink}" stroke-width="1.6"/>`);
        o.push([-1, 1].map((sd) => `<path d="M ${n(cx + sd * (nw + 6))} ${top - 3} L ${n(cx + sd * 18)} 252 L ${n(cx + sd * 28)} 252 L ${n(cx + sd * (nw + 14))} ${top} Z" fill="${darken(P.cloth, 0.05)}" stroke="${P.ink}" stroke-width="1.4"/>`).join(''));
        if (full) o.push(stroke(`M ${n(cx - 14)} 214 l 0.1 0 M ${n(cx - 15)} 226 l 0.1 0`, 2.6, 0.8));
      } else {
        // blouse with a soft pussy-bow
        o.push(`<path d="${vNeck(30)}" fill="${top2}" stroke="${P.ink}" stroke-width="1.4"/>`);
        o.push(`<path d="M ${n(cx - 26)} ${top + 6} L ${n(cx)} ${top + 30} L ${n(cx + 26)} ${top + 6} L ${n(cx + 30)} 252 L ${n(cx - 30)} 252 Z" fill="${top2}" stroke="${P.ink}" stroke-width="1.4"/>`);
        const bc = P.inkMode ? '#888' : darken(top2, 0.35);
        o.push(`<path d="M ${n(cx)} ${top + 10} C ${n(cx - 10)} ${top + 2} ${n(cx - 14)} ${top + 14} ${n(cx - 2)} ${top + 14} C ${n(cx - 8)} ${top + 24} ${n(cx - 6)} ${top + 34} ${n(cx - 2)} ${top + 38} M ${n(cx)} ${top + 10} C ${n(cx + 10)} ${top + 2} ${n(cx + 14)} ${top + 14} ${n(cx + 2)} ${top + 14} C ${n(cx + 6)} ${top + 24} ${n(cx + 8)} ${top + 34} ${n(cx + 5)} ${top + 40}" fill="none" stroke="${bc}" stroke-width="3.2" stroke-linecap="round"/>`);
        o.push(lapels(false));
      }
      if (L.pearls) o.push(pearls());
      if (L.brooch) o.push(`<circle cx="${n(cx - 36)}" cy="${top + 22}" r="4" fill="${P.inkMode ? '#ccc' : '#d9b24c'}" stroke="${P.ink}" stroke-width="1"/><circle cx="${n(cx - 36)}" cy="${top + 22}" r="1.6" fill="${P.inkMode ? '#555' : '#2f6e8c'}"/>`);
      break;
    }
    case 'plaid_shirt': case 'safari': case 'cardigan': {
      if (L.outfit === 'cardigan') {
        o.push(`<path d="${vNeck(58)}" fill="${shirt}" stroke="${P.ink}" stroke-width="1.4"/>`);
        o.push(tie());
        o.push(collarPts(L.collar === 'wide'));
        o.push([-1, 1].map((sd) => `<path d="M ${n(cx + sd * (nw + 4))} ${top - 4} L ${n(cx + sd * 3)} 252 L ${n(cx + sd * 14)} 252 L ${n(cx + sd * (nw + 12))} ${top - 2} Z" fill="${darken(P.cloth, 0.06)}" stroke="${P.ink}" stroke-width="1.4"/>`).join(''));
        o.push([0, 1, 2].map((i) => `<circle cx="${n(cx - 8)}" cy="${n(top + 34 + i * 10)}" r="1.5" fill="${P.ink}"/>`).join(''));
      } else {
        // open collar, no tie
        o.push(`<path d="${vNeck(26)}" fill="${P.skinDark}" stroke="${P.ink}" stroke-width="1.4"/>`);
        o.push([-1, 1].map((sd) => `<path d="M ${n(cx + sd * (nw + 4))} ${top - 6} L ${n(cx + sd * 1)} ${top + 26} L ${n(cx + sd * 14)} ${top + 30} L ${n(cx + sd * (nw + 20))} ${top + 10} Z" fill="${L.outfit === 'safari' ? lighten(P.cloth, 0.08) : clothFill}" stroke="${P.ink}" stroke-width="1.6" stroke-linejoin="round"/>`).join(''));
        if (L.outfit === 'safari' && full) o.push([-1, 1].map((sd) => `<rect x="${n(cx + sd * 44 - 9)}" y="208" width="18" height="16" rx="2" fill="none" stroke="${P.ink}" stroke-width="1.2" opacity="0.7"/><path d="M ${n(cx + sd * 44 - 9)} 212 h 18" stroke="${P.ink}" stroke-width="1" opacity="0.6"/>`).join(''));
      }
      break;
    }
    default: break;
  }
  if (L.pearls && !['blouse', 'dress', 'twinset'].includes(L.outfit)) o.push(pearls());
  return o.join('');
}

// ------------------------------------------------------------------ props
function propsHead(L, G, P, full, stroke) {
  const { cx, mouthY: my, top, fw } = G;
  switch (L.prop) {
    case 'pipe': {
      const x = cx + 9, y = my + 1;
      return `<path d="M ${n(x)} ${n(y)} L ${n(x + 16)} ${n(y + 8)}" stroke="${P.inkMode ? '#222' : '#2a1b12'}" stroke-width="3" stroke-linecap="round"/>`
        + `<path d="M ${n(x + 14)} ${n(y + 4)} L ${n(x + 24)} ${n(y + 4)} L ${n(x + 23)} ${n(y + 16)} Q ${n(x + 19)} ${n(y + 20)} ${n(x + 15)} ${n(y + 16)} Z" fill="${P.inkMode ? '#555' : '#6b3f22'}" stroke="${P.ink}" stroke-width="1.4"/>`
        + (full ? `<path d="M ${n(x + 19)} ${n(y + 2)} c -3 -6 4 -8 1 -14 c -2 -4 3 -7 2 -10" fill="none" stroke="#bbb" stroke-width="1.2" opacity="0.6"/>` : '');
    }
    case 'cigar': {
      const x = cx + 8, y = my + 1;
      return `<path d="M ${n(x)} ${n(y)} L ${n(x + 22)} ${n(y + 5)}" stroke="${P.inkMode ? '#444' : '#6b4226'}" stroke-width="4.5" stroke-linecap="round"/><circle cx="${n(x + 23)}" cy="${n(y + 5.2)}" r="2" fill="${P.inkMode ? '#999' : '#d8572a'}"/>`
        + (full ? `<path d="M ${n(x + 24)} ${n(y + 2)} c 3 -6 -3 -9 1 -15" fill="none" stroke="#bbb" stroke-width="1.2" opacity="0.6"/>` : '');
    }
    case 'cigarette': {
      const x = cx + 7, y = my + 0.5;
      return `<path d="M ${n(x)} ${n(y)} L ${n(x + 17)} ${n(y + 4)}" stroke="#f4f0e6" stroke-width="2.4" stroke-linecap="butt"/><path d="M ${n(x)} ${n(y)} L ${n(x + 4)} ${n(y + 1)}" stroke="${P.inkMode ? '#aaa' : '#d9a35c'}" stroke-width="2.4"/><circle cx="${n(x + 17.5)}" cy="${n(y + 4.1)}" r="1.3" fill="${P.inkMode ? '#666' : '#e05a2a'}"/>`
        + (full ? `<path d="M ${n(x + 18)} ${n(y + 1)} c 4 -5 -3 -8 2 -13 c 3 -3 -1 -6 2 -9" fill="none" stroke="#c9c9c9" stroke-width="1.1" opacity="0.6"/>` : '');
    }
    case 'hard_hat': {
      const y = top - 6;
      return `<path d="M ${n(cx - fw - 10)} ${n(y + 22)} Q ${n(cx)} ${n(y + 14)} ${n(cx + fw + 10)} ${n(y + 22)} L ${n(cx + fw + 8)} ${n(y + 27)} Q ${n(cx)} ${n(y + 20)} ${n(cx - fw - 8)} ${n(y + 27)} Z" fill="${P.inkMode ? '#ddd' : '#e8b520'}" stroke="${P.ink}" stroke-width="1.8"/>`
        + `<path d="M ${n(cx - fw + 2)} ${n(y + 19)} C ${n(cx - fw + 2)} ${n(y - 8)} ${n(cx + fw - 2)} ${n(y - 8)} ${n(cx + fw - 2)} ${n(y + 19)} Z" fill="${P.inkMode ? '#eee' : '#f2c53a'}" stroke="${P.ink}" stroke-width="1.8"/>`
        + `<path d="M ${n(cx)} ${n(y - 3)} L ${n(cx)} ${n(y + 18)}" stroke="${P.ink}" stroke-width="1.2" opacity="0.5"/>`;
    }
    default: return '';
  }
}
function propsBody(L, G, P, full, stroke, nw) {
  const cx = 100, top = 184;
  switch (L.prop) {
    case 'rose':
      return `<g transform="translate(${n(cx - 40)} ${top + 20})"><path d="M 0 6 L 2 16" stroke="${P.inkMode ? '#333' : '#2f5d2a'}" stroke-width="1.6"/><circle r="6" fill="${P.inkMode ? '#777' : '#c51f35'}" stroke="${P.ink}" stroke-width="1.2"/><path d="M -3 -1 Q 0 -5 3 -1 Q 0 3 -3 -1 M -4 2 Q 0 6 4 2" fill="none" stroke="${P.inkMode ? '#222' : '#7c0f1f'}" stroke-width="1"/></g>`;
    case 'mukluks_badge':
      return `<g transform="translate(${n(cx - 40)} ${top + 22})"><circle r="5" fill="${P.inkMode ? '#eee' : '#f4ecd8'}" stroke="${P.ink}" stroke-width="1.2"/><path d="M -2.5 2 L 0 -3 L 2.5 2 Z" fill="${P.inkMode ? '#444' : '#c8202f'}"/></g>`;
    case 'reading_glasses_on_chain':
      return `<path d="M ${n(cx - nw - 2)} ${top - 2} Q ${n(cx - 16)} ${top + 34} ${n(cx - 12)} ${top + 36} M ${n(cx + nw + 2)} ${top - 2} Q ${n(cx + 16)} ${top + 34} ${n(cx + 12)} ${top + 36}" fill="none" stroke="${P.inkMode ? '#555' : '#c9a74a'}" stroke-width="0.9" stroke-dasharray="1.5 1"/>`
        + `<g transform="translate(${n(cx)} ${top + 40})"><path d="M -14 -3 L -2 -3 C -2 5 -14 5 -14 -3 Z M 2 -3 L 14 -3 C 14 5 2 5 2 -3 Z" fill="#dfe9ef" fill-opacity="0.3" stroke="${P.inkMode ? '#333' : '#b8973e'}" stroke-width="1.2"/><path d="M -2 -2 Q 0 -4 2 -2" fill="none" stroke="${P.inkMode ? '#333' : '#b8973e'}" stroke-width="1"/></g>`;
    default: return '';
  }
}

function expressionExtras(G, P, expr, stroke) {
  const { cx, top, fw, eyeY } = G;
  if (expr === 'shout') {
    return stroke(`M ${n(cx - fw - 14)} ${n(top + 20)} l -8 -6 M ${n(cx - fw - 16)} ${n(top + 34)} l -10 -1 M ${n(cx + fw + 14)} ${n(top + 20)} l 8 -6 M ${n(cx + fw + 16)} ${n(top + 34)} l 10 -1`, 2, 0.8);
  }
  if (expr === 'worried') {
    return `<path d="M ${n(cx + fw + 4)} ${n(eyeY - 22)} q 3 5 0 7 q -3 -2 0 -7 Z" fill="${P.inkMode ? '#fff' : '#bfe0f2'}" stroke="${P.ink}" stroke-width="1"/>`;
  }
  return '';
}

// ------------------------------------------------------------------ builder support
const LABELS = {
  face: { oval: 'Oval', round: 'Round', long: 'Long', square: 'Square', heart: 'Heart' },
  browShape: { straight: 'Straight', arched: 'Arched', bushy: 'Bushy' },
  eyes: { round: 'Round', narrow: 'Narrow', heavy: 'Heavy-lidded', bright: 'Bright' },
  eyeColor: { brown: 'Brown', dark: 'Dark brown', hazel: 'Hazel', green: 'Green', blue: 'Blue', grey: 'Grey' },
  nose: { small: 'Small', straight: 'Straight', long: 'Long', rounded: 'Rounded', aquiline: 'Aquiline' },
  mouth: { thin: 'Thin', wide: 'Wide', grin: 'Ready grin', pursed: 'Pursed' },
  hair: { bald: 'Bald', receding: 'Receding', side_part: 'Side part', combover: 'Comb-over', bouffant: 'Bouffant', feathered: 'Feathered', shag: 'Shag', afro: 'Afro', long_straight: 'Long and straight', curly: 'Curly', bob: 'Bob', beehive: 'Beehive', perm: 'Perm', pompadour: 'Pompadour', brush_cut: 'Brush cut', wavy_swept: 'Swept back, wavy' },
  hairColor: { black: 'Black', dark_brown: 'Dark brown', brown: 'Brown', auburn: 'Auburn', blond: 'Blond', red: 'Red', grey: 'Grey', white: 'White', salt_pepper: 'Salt and pepper' },
  facial: { none: 'Clean-shaven', moustache: 'Moustache', walrus: 'Walrus moustache', pencil: 'Pencil moustache', beard: 'Full beard', goatee: 'Goatee', mutton_chops: 'Mutton chops' },
  glasses: { none: 'None', aviator: 'Aviators', horn_rim: 'Horn-rims', wire: 'Wire frames', half_moon: 'Half-moons', big_square: 'Big square frames', cat_eye: 'Cat-eye' },
  outfit: { suit: 'Suit', three_piece: 'Three-piece suit', tweed: 'Tweed jacket', turtleneck: 'Turtleneck', blouse: 'Blouse and jacket', dress: 'Dress', twinset: 'Twinset', clerical: 'Clerical collar', plaid_shirt: 'Plaid shirt', cardigan: 'Cardigan', safari: 'Safari jacket' },
  outfitColor: { navy: 'Navy', brown: 'Brown', grey: 'Grey', tan: 'Tan', green: 'Green', burgundy: 'Burgundy', black: 'Black', cream: 'Cream' },
  tie: { none: 'No tie', wide: 'Wide tie', narrow: 'Narrow tie', bow: 'Bow tie', ascot: 'Ascot' },
  tieColor: { maroon: 'Maroon', navy: 'Navy', gold: 'Gold', green: 'Green', rust: 'Rust', brown: 'Brown', silver: 'Silver', red: 'Red', paisley: 'Paisley', striped: 'Striped' },
  lapels: { wide: 'Wide lapels', normal: 'Normal lapels' },
  collar: { wide: 'Wide collar', normal: 'Normal collar' },
  prop: { none: 'None', pipe: 'Pipe', cigar: 'Cigar', cigarette: 'Cigarette', rose: 'Rose in the lapel', hard_hat: 'Hard hat', mukluks_badge: 'Lapel pin', reading_glasses_on_chain: 'Glasses on a chain' },
  signature: { chin: 'Chin', jaw: 'Jaw', ears: 'Ears', brow: 'Eyebrows', hair: 'Hair', glasses: 'Glasses', smile: 'Smile', jowls: 'Jowls', none: 'Nothing in particular' },
};
const RANGE_LABELS = {
  skin: ['Very fair', 'Fair', 'Light', 'Light olive', 'Olive', 'Tan', 'Brown', 'Deep brown'],
  jaw: ['Narrow', 'Slim', 'Medium', 'Broad', 'Very broad'], chin: ['Receding', 'Soft', 'Medium', 'Strong', 'Very strong'],
  cheeks: ['Lean', 'Slim', 'Medium', 'Full', 'Round'], jowls: ['None', 'A little', 'Some', 'Heavy', 'Very heavy'],
  cheekbones: ['Soft', 'Low', 'Medium', 'High', 'Very high'], headW: ['Narrow', 'Slim', 'Medium', 'Wide', 'Very wide'],
  brow: ['Fine', 'Light', 'Medium', 'Heavy', 'Very heavy'], ears: ['Small', 'Neat', 'Medium', 'Large', 'Very large'],
  hairVolume: ['Flat', 'Light', 'Medium', 'Full', 'Big'], hairline: ['Full', 'Slight', 'Receding', 'High', 'Very high'],
  sideburns: ['None', 'Medium', 'Long'], exaggerate: ['Gentle', 'Light', 'Cartoon', 'Strong', 'Bold'],
  age: ['25', '35', '45', '55', '65', '75', '85'],
};

/** What the avatar builder offers: { field: [{value, label}] } (numbers as a few labelled steps). */
export function lookOptions() {
  const out = {};
  for (const [k, vals] of Object.entries(LOOK_ENUMS)) out[k] = vals.map((v) => ({ value: v, label: (LABELS[k] && LABELS[k][v]) || v }));
  for (const [k, [lo, hi]] of Object.entries(LOOK_RANGES)) {
    const labels = RANGE_LABELS[k];
    if (!labels) continue;
    out[k] = labels.map((label, i) => {
      const value = k === 'skin' || k === 'sideburns' ? i : k === 'age' ? Number(label) : Math.round((lo + (hi - lo) * (i / (labels.length - 1))) * 100) / 100;
      return { value, label };
    });
  }
  for (const k of LOOK_BOOLS) out[k] = [{ value: false, label: 'No' }, { value: true, label: 'Yes' }];
  return out;
}

/** Field groups for the avatar builder UI. */
export const LOOK_GROUPS = [
  { id: 'face', label: 'Face', fields: ['skin', 'face', 'headW', 'jaw', 'chin', 'cheeks', 'cheekbones', 'jowls', 'ears', 'age'] },
  { id: 'eyes', label: 'Eyes and brows', fields: ['eyes', 'eyeColor', 'brow', 'browShape', 'glasses'] },
  { id: 'nose', label: 'Nose and mouth', fields: ['nose', 'mouth', 'teeth', 'freckles'] },
  { id: 'hair', label: 'Hair', fields: ['hair', 'hairColor', 'hairVolume', 'hairline', 'sideburns', 'facial', 'stubble'] },
  { id: 'dress', label: 'Clothes', fields: ['outfit', 'outfitColor', 'tie', 'tieColor', 'lapels', 'collar', 'pearls', 'earrings', 'brooch', 'prop'] },
  { id: 'style', label: 'Cartoonist', fields: ['signature', 'exaggerate'] },
];

/** A period-appropriate seeded look ("shuffle"). gender 'm'|'f'|'?', born year. */
export function randomLook(seed, { gender = '?', born = 1935, real = false, plain = false } = {}) {
  const r = rng(typeof seed === 'number' ? seed : hash('look:' + seed));
  const g = gender === 'm' || gender === 'f' ? gender : (r.chance(0.5) ? 'm' : 'f');
  const age = clamp(1979 - (Number(born) || 1935), 25, 90);
  const old = age >= 55, young = age < 38;
  const L = { v: 1 };
  L.skin = r.weighted([[0, 14], [1, 26], [2, 24], [3, 14], [4, 9], [5, 6], [6, 4], [7, 3]]);
  L.face = r.weighted({ oval: 4, round: 3, long: 2, square: 3, heart: 1 });
  L.jaw = Math.round(r.range(-0.6, 0.7) * 10) / 10;
  L.chin = Math.round(r.range(-0.5, 0.6) * 10) / 10;
  L.cheeks = Math.round(r.range(0.1, 0.8) * 10) / 10;
  L.cheekbones = Math.round(r.range(0.1, 0.8) * 10) / 10;
  L.headW = Math.round(r.range(-0.5, 0.5) * 10) / 10;
  L.jowls = old ? Math.round(r.range(0, 0.7) * 10) / 10 : age > 45 ? Math.round(r.range(0, 0.35) * 10) / 10 : 0;
  L.brow = Math.round(r.range(g === 'm' ? 0.3 : 0.1, g === 'm' ? 0.85 : 0.45) * 10) / 10;
  L.browShape = g === 'f' ? r.weighted({ arched: 5, straight: 2 }) : r.weighted({ straight: 5, arched: 1, bushy: old ? 3 : 1 });
  L.eyes = r.weighted({ round: 4, narrow: 2, heavy: old ? 3 : 1, bright: young ? 2 : 1 });
  L.eyeColor = L.skin >= 4 ? r.weighted({ brown: 4, dark: 4, hazel: 1 }) : r.weighted({ brown: 4, dark: 1, hazel: 2, green: 1, blue: 3, grey: 1 });
  L.ears = Math.round(r.range(0.1, 0.7) * 10) / 10;
  L.nose = r.weighted({ small: 2, straight: 4, long: 2, rounded: 2, aquiline: 1 });
  L.mouth = r.weighted({ thin: 3, wide: 2, grin: 2, pursed: 1 });
  L.teeth = r.chance(0.25);
  if (g === 'm') {
    L.hair = old ? r.weighted({ bald: 3, receding: 5, side_part: 3, combover: 2, wavy_swept: 3, brush_cut: 2, pompadour: 1 })
      : young ? r.weighted({ feathered: 4, shag: 3, side_part: 3, curly: 2, long_straight: 1, wavy_swept: 2, receding: 1 })
        : r.weighted({ side_part: 5, receding: 3, wavy_swept: 3, pompadour: 1, brush_cut: 2, feathered: 2, combover: 1, curly: 1 });
    L.facial = r.weighted({ none: 70, moustache: 16, walrus: young ? 3 : 2, beard: young ? 7 : 3, goatee: 1, mutton_chops: 1, pencil: old ? 3 : 1 });
    L.sideburns = age < 55 ? r.weighted([[0, 4], [1, 4], [2, 2]]) : r.weighted([[0, 6], [1, 2]]);
    L.stubble = r.chance(0.04);
    L.outfit = r.weighted({ suit: 8, three_piece: 2, tweed: 2, cardigan: 1, turtleneck: young ? 1 : 0.3, plaid_shirt: 0.6, safari: young ? 0.6 : 0.2 });
    L.outfitColor = r.weighted({ navy: 4, brown: 4, grey: 4, tan: 2, green: 1.5, burgundy: 0.6, black: 1 });
    L.tie = ['turtleneck', 'plaid_shirt', 'safari'].includes(L.outfit) ? 'none' : (old ? r.weighted({ narrow: 3, wide: 3, bow: 1 }) : r.weighted({ wide: 6, narrow: 2, bow: 0.3 }));
    L.pearls = false; L.earrings = false; L.brooch = false;
  } else {
    L.hair = old ? r.weighted({ perm: 5, bouffant: 4, bob: 2, beehive: 1, curly: 2, wavy_swept: 1 })
      : young ? r.weighted({ feathered: 5, long_straight: 3, bob: 2, shag: 2, curly: 1, perm: 1 })
        : r.weighted({ bouffant: 3, bob: 3, perm: 3, feathered: 3, beehive: 1, shag: 1, long_straight: 1 });
    L.facial = 'none'; L.sideburns = 0; L.stubble = false;
    L.outfit = r.weighted({ blouse: 5, twinset: 3, dress: 3, turtleneck: 1 });
    L.outfitColor = r.weighted({ navy: 3, burgundy: 2, green: 2, cream: 2, grey: 2, brown: 2, tan: 1, black: 1 });
    L.tie = 'none';
    L.pearls = r.chance(old ? 0.5 : 0.25);
    L.earrings = r.chance(0.55);
    L.brooch = r.chance(0.2);
  }
  if (L.skin >= 5 && r.chance(0.5) && !['bald', 'receding', 'combover'].includes(L.hair)) L.hair = g === 'm' ? r.weighted({ afro: 2, brush_cut: 2, curly: 1 }) : r.weighted({ afro: 2, curly: 2, bob: 1 });
  const dark = L.skin >= 4;
  L.hairColor = age > 66 ? r.weighted({ white: 3, grey: 4, salt_pepper: 2 }) : age > 52 ? r.weighted({ grey: 3, salt_pepper: 3, dark_brown: 1, brown: 1, black: dark ? 2 : 0.5 })
    : dark ? r.weighted({ black: 5, dark_brown: 3 }) : r.weighted({ black: 2, dark_brown: 4, brown: 4, auburn: 1, blond: 2, red: 0.6 });
  L.hairVolume = Math.round(r.range(0.2, 0.8) * 10) / 10;
  L.hairline = L.hair === 'receding' ? Math.round(r.range(0.5, 0.9) * 10) / 10 : g === 'm' && old ? Math.round(r.range(0.1, 0.5) * 10) / 10 : Math.round(r.range(0, 0.25) * 10) / 10;
  L.glasses = r.chance(old ? 0.5 : 0.32) ? (old ? r.weighted({ horn_rim: 4, wire: 3, half_moon: 2, big_square: 1 }) : r.weighted({ aviator: 3, big_square: 3, horn_rim: 2, wire: 2, cat_eye: g === 'f' ? 1.5 : 0 })) : 'none';
  L.tieColor = r.pick(LOOK_ENUMS.tieColor);
  L.lapels = r.chance(young ? 0.8 : 0.55) ? 'wide' : 'normal';
  L.collar = r.chance(young ? 0.8 : 0.5) ? 'wide' : 'normal';
  L.freckles = L.skin <= 1 && (L.hairColor === 'red' || L.hairColor === 'auburn') && r.chance(0.6);
  L.prop = r.chance(0.06) ? r.weighted({ pipe: old ? 3 : 1, cigarette: 2, reading_glasses_on_chain: g === 'f' && old ? 2 : 0 }) : 'none';
  L.age = age;
  L.exaggerate = real ? 0.15 : Math.round(r.range(0.25, 0.6) * 100) / 100;
  L.signature = real ? 'none' : r.weighted({ none: 3, chin: 1, jaw: 1, ears: 1, brow: 1, hair: 1, glasses: L.glasses !== 'none' ? 1 : 0, smile: 1, jowls: L.jowls > 0.3 ? 1 : 0 });
  if (plain) { L.signature = 'none'; L.exaggerate = 0.15; L.prop = 'none'; L.freckles = false; }
  if (plain && real) {
    // A real person nobody has checked against a photo yet: no invented distinguishing features. No facial
    // hair, no glasses, a plain conventional haircut, and a neutral mid-light skin tone from the shared
    // palette (not a claim about the person; a hand-tuned entry in looks.js replaces it once checked).
    L.skin = r.chance(0.5) ? 1 : 2;
    L.facial = 'none'; L.stubble = false; L.glasses = 'none'; L.teeth = false;
    if (['afro', 'mutton_chops', 'beehive', 'shag', 'long_straight'].includes(L.hair)) L.hair = g === 'm' ? 'side_part' : 'bob';
    if (['red', 'auburn', 'blond'].includes(L.hairColor)) L.hairColor = 'brown';
    L.eyeColor = 'brown';
    L.pearls = false; L.brooch = false; L.earrings = false;
  }
  return normalizeLook(L, { real });
}

/** Period presets for the avatar builder (gender-aware partial looks). */
export const PRESETS = {
  bay_street: { label: 'Bay Street', m: { outfit: 'three_piece', outfitColor: 'navy', tie: 'narrow', tieColor: 'striped', hair: 'side_part', hairColor: 'dark_brown', glasses: 'horn_rim', lapels: 'normal', collar: 'normal' }, f: { outfit: 'blouse', outfitColor: 'navy', hair: 'bob', hairColor: 'dark_brown', pearls: true, earrings: true } },
  prairie_populist: { label: 'Prairie populist', m: { outfit: 'suit', outfitColor: 'brown', tie: 'wide', tieColor: 'rust', hair: 'brush_cut', hairColor: 'brown', glasses: 'wire', sideburns: 1, lapels: 'wide' }, f: { outfit: 'twinset', outfitColor: 'brown', hair: 'perm', hairColor: 'brown', glasses: 'wire', brooch: true } },
  union_hall: { label: 'Union hall', m: { outfit: 'cardigan', outfitColor: 'grey', tie: 'wide', tieColor: 'brown', hair: 'wavy_swept', hairColor: 'black', facial: 'moustache', sideburns: 2 }, f: { outfit: 'turtleneck', outfitColor: 'burgundy', hair: 'shag', hairColor: 'dark_brown', glasses: 'big_square' } },
  notaire: { label: 'Notaire', m: { outfit: 'suit', outfitColor: 'grey', tie: 'narrow', tieColor: 'navy', hair: 'receding', hairline: 0.6, hairColor: 'salt_pepper', glasses: 'half_moon', lapels: 'normal' }, f: { outfit: 'dress', outfitColor: 'navy', hair: 'bouffant', hairColor: 'black', glasses: 'cat_eye', pearls: true } },
  schoolteacher: { label: 'Schoolteacher', m: { outfit: 'tweed', outfitColor: 'brown', tie: 'wide', tieColor: 'green', hair: 'side_part', hairColor: 'brown', glasses: 'horn_rim' }, f: { outfit: 'twinset', outfitColor: 'green', hair: 'bob', hairColor: 'brown', glasses: 'big_square', pearls: true } },
  oilpatch: { label: 'Oilpatch', m: { outfit: 'suit', outfitColor: 'tan', tie: 'wide', tieColor: 'gold', hair: 'pompadour', hairColor: 'brown', glasses: 'aviator', sideburns: 2, lapels: 'wide', collar: 'wide' }, f: { outfit: 'blouse', outfitColor: 'tan', hair: 'feathered', hairColor: 'blond', glasses: 'aviator', earrings: true } },
  fisherman: { label: 'Outport', m: { outfit: 'plaid_shirt', outfitColor: 'navy', tie: 'none', hair: 'curly', hairColor: 'red', facial: 'beard', sideburns: 1 }, f: { outfit: 'turtleneck', outfitColor: 'navy', hair: 'curly', hairColor: 'auburn' } },
  country_lawyer: { label: 'Country lawyer', m: { outfit: 'suit', outfitColor: 'grey', tie: 'wide', tieColor: 'maroon', hair: 'wavy_swept', hairColor: 'dark_brown', glasses: 'wire' }, f: { outfit: 'blouse', outfitColor: 'grey', hair: 'bouffant', hairColor: 'auburn', pearls: true } },
  organizer: { label: 'Back-room organizer', m: { outfit: 'suit', outfitColor: 'navy', tie: 'wide', tieColor: 'red', hair: 'side_part', hairColor: 'black', glasses: 'big_square', prop: 'cigarette', lapels: 'wide' }, f: { outfit: 'blouse', outfitColor: 'burgundy', hair: 'feathered', hairColor: 'dark_brown', glasses: 'big_square' } },
  steelworker: { label: 'Steelworker', m: { outfit: 'safari', outfitColor: 'tan', tie: 'none', hair: 'brush_cut', hairColor: 'dark_brown', facial: 'moustache', prop: 'hard_hat' }, f: { outfit: 'turtleneck', outfitColor: 'grey', hair: 'shag', hairColor: 'brown', prop: 'hard_hat' } },
  farmer: { label: 'Co-op farmer', m: { outfit: 'plaid_shirt', outfitColor: 'green', tie: 'none', hair: 'receding', hairColor: 'brown', hairline: 0.5, sideburns: 1 }, f: { outfit: 'cardigan', outfitColor: 'tan', hair: 'perm', hairColor: 'brown' } },
  auctioneer: { label: 'Auctioneer', m: { outfit: 'suit', outfitColor: 'brown', tie: 'wide', tieColor: 'paisley', hair: 'pompadour', hairColor: 'black', facial: 'pencil', sideburns: 2, lapels: 'wide', collar: 'wide' }, f: { outfit: 'dress', outfitColor: 'burgundy', hair: 'beehive', hairColor: 'black', earrings: true } },
};
PRESETS.prairie = PRESETS.prairie_populist;

export function applyPreset(look, presetId, gender = 'm') {
  const p = PRESETS[presetId];
  if (!p) return normalizeLook(look);
  return normalizeLook({ ...look, ...(gender === 'f' ? p.f : p.m) });
}
