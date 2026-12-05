// Small pure helpers shared by engine modules.
import { AXES, AXIS_WEIGHTS } from './rules/npcTraits.js';

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const round = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;
export const sum = (arr, f = (x) => x) => arr.reduce((s, x) => s + f(x), 0);
export const words = (t) => String(t || '').trim().split(/\s+/).filter(Boolean);
export const wordCount = (t) => words(t).length;
export const truncWords = (t, n) => { const w = words(t); return w.length <= n ? String(t || '').trim() : w.slice(0, n).join(' ') + '…'; };
export const cap1 = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
export const fill = (tpl, vars = {}) => String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));

/**
 * Ideological distance (DESIGN §11.3): Σ wᵢ|aᵢ − bᵢ| / (200 Σ wᵢ). The Quebec weight doubles if either person is
 * from Quebec; the energy weight doubles if either is from the West.
 */
export function distance(a, b, { quebec = false, west = false } = {}) {
  if (!a || !b) return 0.5;
  let num = 0, den = 0;
  for (const ax of AXES) {
    let w = AXIS_WEIGHTS[ax];
    if (ax === 'quebec' && quebec) w *= 2;
    if (ax === 'energy' && west) w *= 2;
    num += w * Math.abs((a[ax] || 0) - (b[ax] || 0));
    den += w;
  }
  return num / (200 * den);
}

/** Normalize a share map so it sums to 1 (or to `total`). Negative values are floored at 0. */
export function normalize(m, total = 1) {
  const out = {};
  let s = 0;
  for (const [k, v] of Object.entries(m)) { out[k] = Math.max(0, v || 0); s += out[k]; }
  if (s <= 0) return out;
  for (const k of Object.keys(out)) out[k] = (out[k] / s) * total;
  return out;
}

/** Party with the largest value. */
export const argmax = (m) => Object.entries(m).reduce((b, e) => (b == null || e[1] > b[1] ? e : b), null)?.[0] ?? null;

/** Stable deep copy for JSON states (structuredClone where present). */
export const clone = (x) => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));
