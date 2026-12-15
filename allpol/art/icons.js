// Pictograms for badges, board rows and the forum chrome (ARCH §4.4 badge icons, FORUM-UX §1).
// Every one is a solid, one-colour drawing in a 40×40 box centred on (0,0), in the manner of 1970s public signage:
// a filled silhouette in the colour passed as `c`, with details knocked out of it (even-odd holes) so the ground
// shows through. No second colour, no tints: an icon takes its one ink from the text around it.
// Original drawings; no external sources.
import { esc } from './util.js';

/** A filled shape; sub-paths inside it are holes. */
const F = (c, d) => `<path d="${d}" fill="${c}" fill-rule="evenodd"/>`;
/** A line in the same ink (stems, rails, cords). */
const L = (c, d, w = 2.6) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** A circle as a sub-path (for holes and dots inside F). */
const O = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
/** A box as a sub-path. */
const B = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}Z`;

export const ICONS = {
  quill: (c) => F(c, 'M13 -16C2 -14 -7 -4 -11 10L-15 16L-13 17.5L-9 12C2 9 11 -2 13 -16ZM-7 8L8 -10L-5 5Z'),
  microphone: (c) => F(c, `M-6 -11a6 6 0 0 1 12 0v8a6 6 0 0 1 -12 0Z${B(-6, -9.4, 12, 1.6)}${B(-6, -5.4, 12, 1.6)}`) + L(c, 'M-11 -3C-11 10 11 10 11 -3M0 7V15M-7 15H7'),
  gavel: (c) => `<g transform="rotate(-35)">${F(c, 'M-12 -15h24v10h-24ZM-2 -5h4v20h-4Z')}</g>${L(c, 'M-15 15H5', 3)}`,
  scroll: (c) => F(c, `M-12 -16H8L13 -11V16H-12Z${B(-7, -9, 12, 2.2)}${B(-7, -3.6, 14, 2.2)}${B(-7, 1.8, 14, 2.2)}${B(-7, 7.2, 6, 2.2)}${O(7, 10, 2.8)}`),
  handshake: (c) => F(c, 'M-18 -7L-10 -11L-6 1L-14 5ZM18 -7L10 -11L6 1L14 5ZM-8.6 -9L0 -12L8.6 -9L11 0L3 9Q0 12 -3 9L-11 0ZM-5 1.2L-3.6 0L3 6.4L1.6 7.6ZM-0.4 -2.2L1 -3.4L7.2 2.6L5.8 3.8Z'),
  telephone: (c) => F(c, `M-16 -6Q-16 -14 0 -14Q16 -14 16 -6L10 -3L6 -8H-6L-10 -3ZM-8 -4H8L13 15H-13Z${O(0, 6, 5)}${O(0, 6, 2.2)}`),
  typewriter: (c) => F(c, `M-9 -16h18v11h-18Z${B(-5, -12.6, 10, 1.6)}${B(-5, -9.4, 7, 1.6)}M-15 -3h30v18h-30Z${[-10, -5, 0, 5, 10].map((x) => O(x, 3.4, 1.6)).join('')}${B(-8, 8.4, 16, 2)}`),
  maple_leaf: (c) => F(c, 'M0 -17L3 -10L7 -12L6 -4L13 -8L11 -2L16 0L9 5L10 9L2 7L1.2 14V17H-1.2V14L-2 7L-10 9L-9 5L-16 0L-11 -2L-13 -8L-6 -4L-7 -12L-3 -10Z'),
  ballot_box: (c) => F(c, `M-5 -16.5H7V-5H-5ZM-2.6 -11L-1.2 -12.4L0.4 -10.6L4 -14.4L5.4 -13L0.4 -7.8ZM-15 -3H15V15H-15Z${B(-7, 0, 14, 2.2)}`),
  mace: (c) => F(c, `${O(0, -11, 5.5)}M-5 -16L-3 -20.5L0 -17.5L3 -20.5L5 -16ZM-1.7 -6h3.4v23h-3.4ZM-4.4 1h8.8v2.4h-8.8ZM-4.4 8h8.8v2.4h-8.8Z`).replace('fill-rule="evenodd"', 'fill-rule="nonzero"'),
  rosette: (c) => `${Array.from({ length: 12 }, (_, i) => `<ellipse cx="0" cy="-12.6" rx="3.2" ry="5" fill="${c}" transform="rotate(${i * 30} 0 -3)"/>`).join('')}<circle cx="0" cy="-3" r="2.6" fill="${c}"/>${F(c, 'M-6 8L-10 19L-6 17L-3.6 19.5L-1 10ZM6 8L10 19L6 17L3.6 19.5L1 10Z')}`,
  newspaper: (c) => F(c, `M-16 -14H16V14H-16Z${B(-11.5, -10, 23, 3)}${B(-11.5, -3.5, 10, 10)}${B(-9.9, -1.9, 6.8, 6.8)}${B(1.5, -3.5, 10, 1.8)}${B(1.5, 0.6, 10, 1.8)}${B(1.5, 4.7, 10, 1.8)}${B(-11.5, 9.4, 23, 1.8)}`),
  camera: (c) => F(c, `M-16 -8H-7L-4 -13H4L7 -8H16V13H-16Z${O(0, 2.5, 6.6)}${O(0, 2.5, 3.4)}${B(9.5, -4.6, 3.6, 2.4)}`),
  key: (c) => F(c, `${O(-8.5, 0, 7.5)}${O(-8.5, 0, 3.2)}M-2 -2H17V2H-2ZM9.5 2h3v6h-3ZM14 2h3v4.4h-3Z`),
  lamp: (c) => F(c, 'M-14 -3Q-14 -15 0 -15Q14 -15 14 -3ZM-1.8 -1h3.6v11h-3.6ZM-10 16Q-10 11 0 11Q10 11 10 16ZM4.6 -1h1.6v5.6h-1.6ZM3.6 5.6h3.6v2.6h-3.6Z'),
  bridge: (c) => L(c, 'M-18 4H18M-18 4Q0 -16 18 4M-10 4V-4M-4 4V-8M4 4V-8M10 4V-4M-14 4V14M14 4V14', 2.4) + L(c, 'M-18 14Q-12 11 -6 14T6 14T18 14', 1.8),
  wharf: (c) => F(c, 'M-6 -3L4 -15V-3ZM-9 -1.6H11V0.4H-9Z') + L(c, 'M-17 4H17M-13 4V14M-4 4V14M5 4V14M14 4V14', 2.6) + L(c, 'M-18 11Q-12 8 -6 11T6 11T18 11', 1.6),
  train: (c) => F(c, `M-12 -11a4 4 0 0 1 4 -4h16a4 4 0 0 1 4 4v16a4 4 0 0 1 -4 4h-16a4 4 0 0 1 -4 -4Z${B(-8, -11, 16, 7)}${O(-6, 3, 2)}${O(6, 3, 2)}`) + L(c, 'M-8 9L-13 16M8 9L13 16M-15 16H15', 2.4),
  tractor: (c) => F(c, `${O(-7, 6, 9.5)}${O(-7, 6, 4.2)}${O(10, 10, 5.8)}${O(10, 10, 2.4)}M-5 -14H7L10.4 -4H16V5H8.6Q4.5 4 3.6 9.4H2.4Q1.4 -3.4 -5 -3.8Z${B(-2.2, -11.4, 7.4, 5.4)}`),
  fish: (c) => F(c, `M-15 0C-7 -10 8 -10 12 -1L18 -7V7L12 1C8 10 -7 10 -15 0Z${O(-8.5, -2, 1.7)}`),
  hard_hat: (c) => F(c, `M-13 5C-13 -9.5 13 -9.5 13 5Z${B(-1.1, -5.4, 2.2, 8.4)}M-17.5 6.4h35v3.2h-35Z`),
  church: (c) => F(c, 'M-1.1 -19h2.2v2.6h2.6v2.2h-2.6V-11L6 -6V-3.4L16 3V16H2.4V10Q0 7.4 -2.4 10V16H-16V3L-6 -3.4V-6L-1.1 -11v-3.2h-2.6v-2.2h2.6Z'),
  pipe: (c) => F(c, 'M2 -6H14V6Q14 12 8 12Q2 12 2 6V4.4L-16 -2L-15 -5.4L2 0.6Z') + L(c, 'M6 -10Q8 -14 6 -18M10 -10Q12 -14 10 -18', 1.6),
  coffee: (c) => F(c, `M-12 -4H8V-2H10.4Q16 -2 15.4 4Q14.8 9 8 9.4Q7.4 14 2 14H-6Q-12 14 -12 8ZM8 1V6.4Q12.4 6 12.6 3.6Q12.6 1 10.4 1ZM-17 15.6h30v2.2h-30Z`) + L(c, 'M-6 -9Q-4 -12 -6 -16M0 -9Q2 -12 0 -16', 1.8),
  // forum chrome
  speech: (c) => F(c, `M-16 -14H16V7H-1L-9 15V7H-16Z${B(-10, -8.4, 20, 2.4)}${B(-10, -3, 13, 2.4)}`),
  lock: (c) => F(c, `M-8.6 -2V-8Q-8.6 -16.5 0 -16.5Q8.6 -16.5 8.6 -8V-2H12V15H-12V-2ZM-5 -2H5V-8Q5 -13 0 -13Q-5 -13 -5 -8Z${O(0, 5, 2.4)}${B(-1, 6, 2, 4.6)}`),
  envelope: (c) => F(c, 'M-16 -11H16V11H-16ZM-16 -11L0 2L16 -11V-8.4L0 4.6L-16 -8.4Z'),
  people: (c) => F(c, `${O(-6, -7, 5.5)}${O(8, -5, 4.5)}M-16 14Q-16 1 -6 1Q4 1 4 14ZM6 14Q6.4 6.6 4.6 4.6Q6 4 8 4Q17 4 17 14Z`).replace('fill-rule="evenodd"', 'fill-rule="nonzero"'),
  peace_tower: (c) => F(c, `M-6 14V-6L-4 -9V-14L0 -20L4 -14V-9L6 -6V14H13V17H-13V14Z${O(0, -2, 2.5)}`),
  globe: (c) => F(c, `${O(0, 0, 15.5)}${B(-15, -1.1, 30, 2.2)}${B(-1.1, -15, 2.2, 13.9)}${B(-1.1, 1.1, 2.2, 13.9)}${B(-12, -9.1, 10.9, 2)}${B(1.1, -9.1, 10.9, 2)}${B(-12, 7.1, 10.9, 2)}${B(1.1, 7.1, 10.9, 2)}`),
  book: (c) => F(c, 'M-1.3 -9Q-8 -14 -17 -11V12Q-8 9 -1.3 13.4ZM1.3 -9Q8 -14 17 -11V12Q8 9 1.3 13.4Z'),
  glass: (c) => F(c, 'M-11 -16H11L6.6 0Q4.4 4 1.4 4.6V13H7V16H-7V13H-1.4V4.6Q-4.4 4 -6.6 0ZM-8 -13.4L-7 -9.6H7L8 -13.4Z'),
  map: (c) => F(c, `M-16 -11L-5 -14.4L5 -11L16 -14.4V11L5 14.4L-5 11L-16 14.4Z${B(-5.8, -13.5, 1.6, 24.5)}${B(4.2, -10.9, 1.6, 24.5)}`),
  question: (c) => L(c, 'M-6.5 -8Q-6.5 -15 0 -15Q7 -15 7 -8.5Q7 -4 0 -0.5V4', 4.4) + F(c, O(0, 12, 2.9)),
  dollar: (c) => L(c, 'M7 -7.5Q5 -11 0 -11Q-7 -11 -7 -5.6Q-7 -1.2 0 0Q7 1.2 7 5.6Q7 11 0 11Q-5 11 -7 7.5', 3.8) + L(c, 'M0 -16V16', 2.6),
  star: (c) => F(c, 'M0 -16L4.6 -5.4L16 -4.8L7.2 2.6L10 13.8L0 7.6L-10 13.8L-7.2 2.6L-16 -4.8L-4.6 -5.4Z'),
  courthouse: (c) => F(c, `M-17 -6L0 -17L17 -6ZM-17 13h34v3.4h-34Z${[-10, -3.4, 3.4, 10].map((x) => B(x - 1.8, -4, 3.6, 15)).join('')}`),
  bell: (c) => F(c, `M-1 -17h2v3.2Q10 -12 11 6L14 10H-14L-11 6Q-10 -12 -1 -13.8Z${O(0, 13.6, 3)}`).replace('fill-rule="evenodd"', 'fill-rule="nonzero"'),
  pin: (c) => F(c, 'M-6 -16H6L4 -4L10 2V4H1.2V17H-1.2V4H-10V2L-4 -4Z'),
  fire: (c) => F(c, 'M0 17C-12 17 -14 5 -7 -4C-6 2 -3 3 -2 2C-6 -6 0 -12 2 -18C6 -10 14 -4 12 6C11 13 6 17 0 17Z'),
  eye: (c) => F(c, `M-18 0Q0 -15 18 0Q0 15 -18 0Z${O(0, 0, 6.4)}${O(0, 0, 3)}`),
  tv: (c) => F(c, `M-16 -5a4 4 0 0 1 4 -4h24a4 4 0 0 1 4 4v15a4 4 0 0 1 -4 4h-24a4 4 0 0 1 -4 -4ZM-12 -3a2 2 0 0 1 2 -2h13a2 2 0 0 1 2 2v11a2 2 0 0 1 -2 2h-13a2 2 0 0 1 -2 -2Z${O(10.4, -1, 1.7)}${O(10.4, 4.4, 1.7)}`) + L(c, 'M-6 -16L0 -10L6 -16', 2.2),
  radio: (c) => F(c, `M-17 -4a4 4 0 0 1 4 -4h26a4 4 0 0 1 4 4v13a4 4 0 0 1 -4 4h-26a4 4 0 0 1 -4 -4Z${O(-7, 2.5, 6)}${O(-7, 2.5, 3)}${B(3, -3, 10, 1.8)}${B(3, 1.6, 10, 1.8)}${B(3, 6.2, 10, 1.8)}`) + L(c, 'M-10 -8L6 -17', 2),
  // the shell and the in-tray
  house: (c) => F(c, 'M0 -17L18 -1H13V16H3.4V5H-3.4V16H-13V-1H-18ZM8 -14h4v6l-4 -3.6Z'),
  gear: (c) => `${Array.from({ length: 8 }, (_, i) => `<rect x="-3.4" y="-17" width="6.8" height="8" rx="1" fill="${c}" transform="rotate(${i * 45})"/>`).join('')}${F(c, `${O(0, 0, 11.4)}${O(0, 0, 4.6)}`)}`,
  folder: (c) => F(c, `M-17 -13H-5L-2 -9H17V14H-17Z${B(-17, -4.8, 34, 1.8)}`),
  telegram: (c) => F(c, `M-17 -13H17V13H-17Z${B(-12.5, -9, 13, 2.2)}M10 -10.6L5.5 -6H8.5L7 -3.6L12.5 -8.2H9.6L11.5 -10.6Z${B(-12.5, -1.6, 25, 2.6)}${B(-12.5, 3.2, 25, 2.6)}${B(-12.5, 8, 15, 2.2)}`),
  invitation: (c) => F(c, `M-16 -12H16V12H-16Z${B(-12.6, -8.6, 25.2, 17.2)}${B(-11, -7, 22, 14)}${B(-6.5, -3.6, 13, 2)}${B(-4, 0.2, 8, 2)}${O(0, 4.6, 1.2)}`),
  calendar: (c) => F(c, `M-14 -12H14V8H7V16H-14Z${B(-14, -6.8, 28, 1.8)}${B(-9, -1.6, 6, 5)}${B(-1.6, -1.6, 6, 5)}${B(-9, 6.4, 6, 5)}M8.8 9.8H14L8.8 16ZM-9.4 -17h3v5h-3ZM6.4 -17h3v5h-3Z`),
  ladder: (c) => L(c, 'M-7.5 -17V17M7.5 -17V17', 3) + L(c, 'M-7.5 -11H7.5M-7.5 -4H7.5M-7.5 3H7.5M-7.5 10H7.5', 2.6),
  flag: (c) => F(c, 'M-13.4 -17h3v34h-3ZM-9 -15H14L8.6 -7.5L14 0H-9Z'),
  // the broadcast set: twelve marks for the board, the night and the results, always set beside a word
  bc_onair: (c) => F(c, `${O(0, 0, 9)}`) + L(c, 'M-14 -10A17 17 0 0 0 -14 10M14 -10A17 17 0 0 1 14 10', 2.6),
  bc_up: (c) => F(c, 'M0 -15L15 11H-15Z'),
  bc_down: (c) => F(c, 'M0 15L15 -11H-15Z'),
  bc_level: (c) => F(c, `${B(-15, -8, 30, 5)}${B(-15, 3, 30, 5)}`),
  bc_gain: (c) => F(c, 'M-12 -16H12V14L0 6L-12 14Z' + `M-6 -6L-2 -2L6 -10L8 -8L-2 2L-8 -4Z`),
  bc_hold: (c) => F(c, 'M-15 0L-10 -5L-4 1L10 -13L15 -8L-4 11Z'),
  bc_declared: (c) => F(c, `${Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8, r = i % 2 ? 13 : 17; return `${i ? 'L' : 'M'}${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`; }).join('')}Z${O(0, 0, 8)}${O(0, 0, 5.4)}`),
  bc_majority: (c) => F(c, `${B(-17, -4, 34, 8)}M-2 -16H2V16H-2Z${B(-15, -2, 11, 4)}`),
  bc_polls_closed: (c) => F(c, `${O(0, 0, 16)}${O(0, 0, 12.6)}M-1.4 -10H1.4V1.4H-1.4ZM-1.4 -1.4H8V1.4H-1.4Z`),
  bc_swing: (c) => F(c, 'M-15 8A15 15 0 0 1 9 -10L6 -14H17V-3L13 -6A11 11 0 0 0 -11 9Z'),
  bc_pin: (c) => F(c, `M0 17L-10 2A12 12 0 1 1 10 2Z${O(0, -6, 4.6)}`),
  bc_too_close: (c) => F(c, 'M-11 -17H11V-14L2 -1V1L11 14V17H-11V14L-2 1V-1L-11 -14ZM-6 -13H6L0 -5ZM-7 14H7L0 7Z'),
};
export const ICON_IDS = Object.keys(ICONS);
/** The broadcast glyphs, each with the word it is always set beside. */
export const BROADCAST_ICONS = { bc_onair: 'On air', bc_up: 'Up', bc_down: 'Down', bc_level: 'No change', bc_gain: 'Gain', bc_hold: 'Hold', bc_declared: 'Declared', bc_majority: 'Majority', bc_polls_closed: 'Polls closed', bc_swing: 'Swing', bc_pin: 'Riding', bc_too_close: 'Too close to call' };
/** glyph(id, { size, word }) → a broadcast mark with its word beside it (never a mark alone). */
export function glyph(id, { size = 16, word } = {}) { return `<span class="sb-glyph sb-glyph--${esc(id)}">${icon(id, { size })}<span>${esc(word ?? BROADCAST_ICONS[id] ?? '')}</span></span>`; }
export const BADGE_ICONS = ['quill', 'microphone', 'gavel', 'scroll', 'handshake', 'telephone', 'typewriter', 'maple_leaf', 'ballot_box', 'mace', 'rosette', 'newspaper', 'camera', 'key', 'lamp', 'bridge', 'wharf', 'train', 'tractor', 'fish', 'hard_hat', 'church', 'pipe', 'coffee'];

/** icon(id, { size=20, color='currentColor', title }) -> svg: one ink, so it follows the text colour (unknown ids draw a star). */
export function icon(id, opts = {}) {
  const f = ICONS[id] || ICONS.star;
  const px = opts.size || 20;
  const c = opts.color || 'currentColor';
  const t = opts.title ? `<title>${esc(opts.title)}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 40 40" width="${px}" height="${px}" class="ap-icon ap-icon--${esc(id)}"${opts.title ? ` role="img" aria-label="${esc(opts.title)}"` : ' aria-hidden="true"'}>${t}${f(c)}</svg>`;
}
/** Raw icon paths for embedding inside another SVG. */
export function iconPaths(id, color) { return (ICONS[id] || ICONS.star)(color); }
