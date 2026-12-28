// Colour tokens of "On the Record", as numbers (the CSS of record is ui/styles/print.css; tests/art/tokens.test.js
// holds the two together). Pure, no DOM. Four layers: the DESK (green leather by day, the same leather in shadow by
// lamp) and its solid RAIL, the SHEET (light paper and dark ink in both looks), the STOCKS (paper artefacts) and the
// STUDIO (a television picture: always dark).
import { hexToRgb, rgbToHex } from './util.js';

// ------------------------------------------------------------------------------------------------ contrast
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
/** WCAG relative luminance of a hex colour. */
export function luminance(hex) { const [r, g, b] = hexToRgb(hex); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); }
/** WCAG contrast ratio of two hex colours (1 to 21). */
export function contrast(a, b) { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }

// ------------------------------------------------------------------------------------------------ the grounds
export const INK = '#1B1A17';
export const GROUNDS = {
  day: { paper: '#FBF8EF', bond: '#FBF8EF', sunk: '#EFE9DA' }, // the sheet in daylight: the sheet, a card on it, a well
  night: { paper: '#E6E0D0', bond: '#E6E0D0', sunk: '#D9D2C0' }, // the same sheet under the lamp
  desk: { day: '#1E3A2B', night: '#12100C', rail: '#17140F' }, // the leather by day and by lamp, and the rail
  studio: { bg: '#0F1830', bg2: '#18244A', bg3: '#22315F' },
  newsprint: { day: '#E9E2CF', night: '#DCD4BF' },
  card: { day: '#EFE6D0', night: '#DDD4BE' },
};
/** Every light ground that may carry a party's name as coloured text, and every dark one. */
export const LIGHT_GROUNDS = [...Object.values(GROUNDS.day), ...Object.values(GROUNDS.night), ...Object.values(GROUNDS.newsprint), ...Object.values(GROUNDS.card)];
export const DARK_GROUNDS = [...Object.values(GROUNDS.desk), ...Object.values(GROUNDS.studio)];

// ------------------------------------------------------------------------------------------------ OKLab
const toLab = (hex) => {
  const [r, g, b] = hexToRgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const unlin = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const fromLab = ([L, a, b]) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return rgbToHex([4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(unlin));
};
/** The colour with its OKLab lightness moved (hue kept, chroma eased toward the ends so it stays in gamut). */
function withLightness(hex, L) {
  const [L0, a, b] = toLab(hex);
  const k = L < L0 ? Math.min(1, L / Math.max(L0, 0.01)) : Math.min(1, (1 - L) / Math.max(1 - L0, 0.01));
  const ease = 0.35 + 0.65 * k;
  return fromLab([Math.max(0, Math.min(1, L)), a * ease, b * ease]);
}
/** Move a colour darker (dir -1) or lighter (dir +1) in small steps until it reaches `need` against every ground. */
function until(hex, grounds, need, dir) {
  const ok = (c) => grounds.every((g) => contrast(c, g) >= need);
  if (ok(hex)) return hex;
  const L0 = toLab(hex)[0];
  for (let i = 1; i <= 100; i++) { const c = withLightness(hex, L0 + dir * i * 0.01); if (ok(c)) return c; }
  return dir < 0 ? INK : '#F5EFE0';
}

// ------------------------------------------------------------------------------------------------ party tokens
/** The four of 1979 and Other, as the style sheet has them. */
// Each set carries the style bible's names (fill, onFill, textDay, textNight, markStudio) and the shorter ones the
// first builders used (on, text, markNight): the same values, so either reads.
const named = (t) => Object.freeze({ ...t, onFill: t.on, textDay: t.text, markStudio: t.markNight });
export const PARTY_TOKENS = {
  PC: named({ fill: '#1F4AA0', on: '#FFFFFF', text: '#1F4AA0', textNight: '#8FB4F2', markNight: '#5B8BE6' }),
  LIB: named({ fill: '#CF2A2F', on: '#FFFFFF', text: '#A61B1B', textNight: '#FF8F88', markNight: '#E0444A' }),
  NDP: named({ fill: '#EF8B1D', on: INK, text: '#8A4200', textNight: '#FFB25A', markNight: '#EF8B1D' }),
  SC: named({ fill: '#26753F', on: '#FFFFFF', text: '#1F5E34', textNight: '#7FD69A', markNight: '#3FA862' }),
  OTH: named({ fill: '#5D6675', on: '#FFFFFF', text: '#4A5260', textNight: '#B7BFCC', markNight: '#8791A3' }),
};
/**
 * partyTokens(colour) → { fill, onFill, textDay, textNight, markStudio } (also as on, text, markNight) for a party founded in play, from its one colour:
 *   fill       a field that may carry text, with `on` (white, or ink where the colour is light) at 4.5:1 or better
 *   text       the party's name as coloured text on every light ground (4.5:1)
 *   textNight  the same on every night and studio ground (4.5:1)
 *   markNight  bars, squares and dots on night and studio grounds (3:1); on paper a mark is the fill with a keyline
 */
export function partyTokens(colour) {
  const c = /^#[0-9a-f]{6}$/i.test(colour || '') ? colour.toUpperCase() : '#6B5B95';
  let fill = c, on = '#FFFFFF';
  if (contrast('#FFFFFF', c) < 4.5) { if (contrast(INK, c) >= 4.5) on = INK; else fill = until(c, ['#FFFFFF'], 4.5, -1); }
  return named({
    fill: fill.toUpperCase(), on,
    text: until(c, LIGHT_GROUNDS, 4.5, -1).toUpperCase(),
    textNight: until(c, DARK_GROUNDS, 4.5, +1).toUpperCase(),
    markNight: until(c, DARK_GROUNDS, 3, +1).toUpperCase(),
  });
}
/** Tokens for any party id: the five fixed ones, else worked out from its colour. */
export const tokensOf = (id, colour) => PARTY_TOKENS[id] || partyTokens(colour);
