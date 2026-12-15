// AllPol face generator (ARCH §9.3): the LOOK schema, its defaults, the seeded period looks, the avatar-builder
// options and presets. Drawing lives in art/portrait.js ("Parliament Hill Poster" vector portraits).
//
// Policy (ARCH §9.1 rule 2): exaggeration only touches neutral features (head size, chin, jaw, ears, brows, hair
// volume, glasses, smile, jowls), capped at 0.6 for real people. Skin comes from a fixed natural palette and is
// never shifted by expression, age, exaggeration or mode. Eye shape, nose size and lips are never exaggerated.

import { hash, clamp, rng } from './util.js';
import { drawPortrait, SKIN, FRAMES, silhouette } from './portrait.js';

export { SKIN, FRAMES, silhouette };

// -- LOOK v1 schema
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
  outfit: ['suit', 'three_piece', 'tweed', 'turtleneck', 'blouse', 'dress', 'twinset', 'clerical', 'plaid_shirt', 'cardigan', 'safari', 'gown'],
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
  // pose and build (poster portraits): a slight turn and tilt of the head, and the sitter's frame
  turn: [-1, 1, 0.1], tilt: [-1, 1, 0.1], build: [0, 1, 0.1],
};
export const LOOK_BOOLS = ['teeth', 'stubble', 'pearls', 'earrings', 'brooch', 'freckles', 'makeup', 'pinstripe'];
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
  pearls: false, earrings: false, brooch: false, freckles: false, makeup: false, pinstripe: false, prop: 'none',
  age: 45, exaggerate: 0.35, signature: 'none', turn: 0, tilt: 0, build: 0.4,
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

// -- renderer (art/portrait.js draws)
const cache = new Map();

/**
 * Render a LOOK as a poster portrait (SVG string).
 * opts: { size: px|'xs'..'xl', expression, background: party code | 'paper' | 'night' | 'gold' | 'green' | null,
 *         mode: 'color'|'ink', label, bust: true (false = head only, for cartoons), real, idPrefix, title: bool,
 *         crop: bool (head-and-shoulders crop; default on under 60 px),
 *         frame: 'poster' (colour, 96 px up) | 'cut' (newsprint, two inks) | 'sig' (under 56 px), mark: a SIG_MARKS entry }
 */
export function renderCaricature(look, opts = {}) {
  const key = JSON.stringify([look, opts]);
  if (cache.has(key)) return cache.get(key);
  const L = normalizeLook(look, { real: !!opts.real });
  const px = typeof opts.size === 'number' ? opts.size : ({ xs: 32, sm: 44, md: 72, lg: 128, xl: 200 }[opts.size] || 72);
  const expression = EXPRESSIONS.includes(opts.expression) ? opts.expression : 'neutral';
  const bust = opts.bust !== false;
  const crop = opts.crop === undefined ? (px < 60 && bust) : !!opts.crop;
  const frame = FRAMES.includes(opts.frame) ? opts.frame : 'poster';
  const id = (opts.idPrefix || 'k') + hash(JSON.stringify([L, expression, opts.mode || 'color', opts.background || null, bust, px < 60, crop, frame, opts.mark || null])).toString(36);
  const svg = drawPortrait(L, { px, expression, background: opts.background || null, mode: opts.mode, label: opts.label, title: opts.title, bust, id, crop, detail: opts.detail, frame, mark: opts.mark });
  if (cache.size > 600) cache.clear();
  cache.set(key, svg);
  return svg;
}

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
  outfit: { suit: 'Suit', three_piece: 'Three-piece suit', tweed: 'Tweed jacket', turtleneck: 'Turtleneck', blouse: 'Blouse and jacket', dress: 'Dress', twinset: 'Twinset', clerical: 'Clerical collar', plaid_shirt: 'Plaid shirt', cardigan: 'Cardigan', safari: 'Safari jacket', gown: 'Gown and bands' },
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
  turn: ['Left', 'A little left', 'Straight on', 'A little right', 'Right'], tilt: ['Left', 'A little left', 'Level', 'A little right', 'Right'],
  build: ['Slight', 'Slim', 'Medium', 'Solid', 'Big'],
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
  { id: 'face', label: 'Face', fields: ['skin', 'face', 'headW', 'jaw', 'chin', 'cheeks', 'cheekbones', 'jowls', 'ears', 'age', 'build'] },
  { id: 'eyes', label: 'Eyes and brows', fields: ['eyes', 'eyeColor', 'brow', 'browShape', 'glasses'] },
  { id: 'nose', label: 'Nose and mouth', fields: ['nose', 'mouth', 'teeth', 'freckles', 'makeup'] },
  { id: 'hair', label: 'Hair', fields: ['hair', 'hairColor', 'hairVolume', 'hairline', 'sideburns', 'facial', 'stubble'] },
  { id: 'dress', label: 'Clothes', fields: ['outfit', 'outfitColor', 'pinstripe', 'tie', 'tieColor', 'lapels', 'collar', 'pearls', 'earrings', 'brooch', 'prop'] },
  { id: 'style', label: 'Pose and style', fields: ['turn', 'tilt', 'signature', 'exaggerate'] },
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
  // pose and build: a slight three-quarter turn and tilt, the sitter's frame; period make-up for women
  L.turn = Math.round(r.range(-0.45, 0.45) * 10) / 10;
  L.tilt = Math.round(r.range(-0.4, 0.4) * 10) / 10;
  L.build = Math.round(clamp(r.range(0.1, 0.8) + (g === 'm' ? 0.1 : -0.1) + (age > 50 ? 0.1 : 0), 0, 1) * 10) / 10;
  L.makeup = g === 'f' && r.chance(0.85);
  L.pinstripe = ['suit', 'three_piece'].includes(L.outfit) && ['navy', 'grey', 'black'].includes(L.outfitColor) && r.chance(0.3);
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
    L.pearls = false; L.brooch = false; L.earrings = false; L.pinstripe = false;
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
