// Small shared helpers for the art package. Pure, no DOM. Its one import (tokens.js, which imports this file back)
// is used only inside functions, never while either module is first evaluated.
import { partyTokens as tokensFor } from './tokens.js';
export { partyTokens } from './tokens.js';

/** HTML/XML-escape any text value. Every string that reaches markup goes through this. */
export function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** 32-bit FNV-1a hash of a string. */
export function hash(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** Seeded PRNG (mulberry32). Returns a function with helpers attached. */
export function rng(seed) {
  let a = (typeof seed === 'number' ? seed : hash(seed)) >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => Math.floor(r.range(lo, hi + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p) => r() < p;
  /** weighted pick from {value: weight} or [[value, weight]] */
  r.weighted = (table) => {
    const entries = Array.isArray(table) ? table : Object.entries(table);
    const total = entries.reduce((s, [, w]) => s + w, 0);
    let x = r() * total;
    for (const [v, w] of entries) { x -= w; if (x <= 0) return v; }
    return entries[entries.length - 1][0];
  };
  return r;
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Round for compact SVG output. */
export const n = (v) => {
  const r = Math.round(v * 10) / 10;
  return Object.is(r, -0) ? '0' : String(r);
};

// ---- colours -------------------------------------------------------------
export function hexToRgb(h) {
  const s = h.replace('#', '');
  const f = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
}
export function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map((x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0')).join('');
}
/** Mix colour a toward b by t (0..1). */
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A.map((x, i) => x + (B[i] - x) * t));
}
export const darken = (c, t) => mix(c, '#000000', t);
export const lighten = (c, t) => mix(c, '#ffffff', t);
/** Perceived luminance 0..1 */
export function lum(c) {
  const [r, g, b] = hexToRgb(c);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}
/** Greyscale version of a colour (for the pen-and-ink mode). */
export function grey(c) {
  const v = Math.round(lum(c) * 255);
  return rgbToHex([v, v, v]);
}

// ---- tiny markup helpers -----------------------------------------------
/** Attributes object -> string; skips null/undefined/false. Values are escaped. */
export function attrs(o) {
  let s = '';
  for (const [k, v] of Object.entries(o)) {
    if (v === null || v === undefined || v === false) continue;
    s += v === true ? ` ${k}` : ` ${k}="${esc(v)}"`;
  }
  return s;
}

/** Party tokens shared with ui/styles/print.css (ARCH §9.5): `color` is the fill that may carry text (art/tokens.js has the rest). */
export const PARTY = {
  PC: { color: '#1f4aa0', dark: '#123266', light: '#d9e3f5', name: 'Progressive Conservative', short: 'Conservative', tag: 'Conservative', fr: 'Progressiste-conservateur' },
  LIB: { color: '#cf2a2f', dark: '#7f121c', light: '#f7d9dc', name: 'Liberal', short: 'Liberal', tag: 'Liberal', fr: 'Libéral' },
  NDP: { color: '#ef8b1d', dark: '#8a4200', light: '#fde6cc', name: 'New Democratic', short: 'New Democrat', tag: 'New Democrat', fr: 'Néo-démocrate' },
  SC: { color: '#26753f', dark: '#1b5a26', light: '#d6eedb', name: 'Social Credit', short: 'Social Credit', tag: 'Social Credit', fr: 'Crédit social' },
  OTH: { color: '#5d6675', dark: '#4a5260', light: '#e3e6eb', name: 'Independent / Other', short: 'Independent', tag: 'Independent', fr: 'Autre' },
};
export const partyOf = (p) => PARTY[p] || null;
/**
 * A party that emerged or merged in play (state.parties) joins the palette: its colour, name and shorthand, so every
 * emblem, chip and tag can draw it. The four of 1979 and Other are never overwritten. Returns the entry.
 */
export function registerParty(id, { name, short, colour, color } = {}) {
  if (!id || ['PC', 'LIB', 'NDP', 'SC', 'OTH'].includes(id)) return PARTY[id] || null;
  const c = /^#[0-9a-f]{6}$/i.test(colour || color || '') ? (colour || color) : '#6b5b95';
  const sh = short || name || id;
  // a party founded in play gets the four values the fixed five have (fill, text by day and night, studio mark)
  PARTY[id] = { color: c, dark: darken(c, 0.35), light: lighten(c, 0.8), name: name || sh, short: sh, tag: sh, fr: name || sh, emergent: true, tokens: tokensFor(c) };
  return PARTY[id];
}

export const SIZES = { xs: 32, sm: 44, md: 72, lg: 128, xl: 200 };
/** Faces come in four sizes (style bible 11): 40, 56, 96, 128 (and 200 for the builder). Under 56 px a name sits beside. */
export const FACE_SIZES = { xs: 40, sm: 56, md: 96, lg: 128, xl: 200 };
export const facePx = (s) => (typeof s === 'number' ? s : FACE_SIZES[s] || FACE_SIZES.md);
export const sizePx = (s) => (typeof s === 'number' ? s : SIZES[s] || SIZES.md);

/** Initials for fallbacks and monograms. */
export function initials(name) {
  return String(name || '?').split(/[\s-]+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
}

// SVG <defs> ids must be unique per document: Chrome does not paint a gradient, pattern or filter whose
// first definition sits inside a display:none subtree (a collapsed <details>, a hidden tab), even when a
// visible copy with the same id follows. Inline renders that may appear more than once take a fresh prefix.
let SEQ = 0;
export const uid = (p = 'u') => p + (++SEQ).toString(36) + '_';
