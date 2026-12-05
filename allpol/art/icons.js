// Small line icons for badges, board rows and the forum chrome (ARCH §4.4 badge icons, FORUM-UX §1).
// Every icon is drawn in a 40×40 box centred on (0,0) with `currentColor`-style strokes passed in `c`.
// Original drawings; no external sources.
import { esc } from './util.js';

const S = (c, w = 2.4) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;

export const ICONS = {
  quill: (c) => `<path d="M12 -15 C2 -12 -6 -2 -10 12 L-6 9 C-2 0 4 -6 12 -15 Z" fill="${c}"/><path d="M-10 12 L-13 16" ${S(c)}/><path d="M-8 4 L2 -6 M-5 -2 L5 -10" ${S('#00000033', 1)}/>`,
  microphone: (c) => `<rect x="-6" y="-17" width="12" height="20" rx="6" fill="${c}"/><path d="M-11 -2 C-11 9 11 9 11 -2 M0 8 V15 M-7 15 H7" ${S(c)}/><path d="M-6 -10 H6 M-6 -5 H6" ${S('#ffffff66', 1.2)}/>`,
  gavel: (c) => `<g transform="rotate(-35)"><rect x="-12" y="-15" width="24" height="10" rx="2" fill="${c}"/><rect x="-2" y="-5" width="4" height="20" rx="1.5" fill="${c}"/></g><path d="M-15 15 H5" ${S(c, 3)}/>`,
  scroll: (c) => `<path d="M-10 -14 H10 Q14 -14 14 -10 V12 Q14 16 10 16 H-10 Q-14 16 -14 12 V-10 Q-14 -14 -10 -14 Z" ${S(c)}/><path d="M-7 -7 H7 M-7 -1 H7 M-7 5 H3" ${S(c, 1.8)}/><circle cx="8" cy="10" r="3" fill="${c}"/>`,
  handshake: (c) => `<path d="M-17 -2 L-9 -8 L-1 -4 L7 -9 L17 -2 M-12 1 L-3 9 Q0 12 3 9 L10 2 M-6 4 L1 10 M-1 2 L5 7" ${S(c)}/>`,
  telephone: (c) => `<path d="M-15 -6 Q-15 -14 0 -14 Q15 -14 15 -6 L10 -3 L6 -8 H-6 L-10 -3 Z" fill="${c}"/><path d="M-8 -3 H8 L12 14 H-12 Z" fill="${c}"/><circle cx="0" cy="6" r="4.5" fill="none" stroke="#ffffffaa" stroke-width="1.4"/>`,
  typewriter: (c) => `<rect x="-15" y="-2" width="30" height="15" rx="3" fill="${c}"/><rect x="-10" y="-14" width="20" height="12" fill="#fff" stroke="${c}" stroke-width="1.6"/><path d="M-6 -9 H6 M-6 -5 H3" ${S(c, 1.2)}/>${[-10, -5, 0, 5, 10].map((x) => `<circle cx="${x}" cy="5" r="1.6" fill="#fff"/>`).join('')}<path d="M-8 10 H8" stroke="#fff" stroke-width="1.6"/>`,
  maple_leaf: (c) => `<path d="M0 -17 L3 -10 L7 -12 L6 -4 L13 -8 L11 -2 L16 0 L9 5 L10 9 L2 7 L1 14 H-1 L-2 7 L-10 9 L-9 5 L-16 0 L-11 -2 L-13 -8 L-6 -4 L-7 -12 L-3 -10 Z" fill="${c}"/><path d="M0 7 V17" ${S(c, 2)}/>`,
  ballot_box: (c) => `<rect x="-14" y="-3" width="28" height="18" rx="2" fill="${c}"/><rect x="-7" y="-4" width="14" height="3" fill="#fff"/><path d="M-6 -16 H8 V-4 H-6 Z" fill="#fff" stroke="${c}" stroke-width="1.6"/><path d="M-3 -10 L0 -7 L5 -13" ${S(c, 1.8)}/>`,
  mace: (c) => `<path d="M0 -10 V16" ${S(c, 3.2)}/><circle cx="0" cy="-12" r="5.5" fill="${c}"/><path d="M-5 -17 L-3 -21 L0 -18 L3 -21 L5 -17" fill="${c}"/><path d="M-4 2 H4 M-4 9 H4" ${S(c, 2)}/>`,
  rosette: (c) => `${Array.from({ length: 12 }, (_, i) => `<ellipse cx="0" cy="-9" rx="3.4" ry="6" fill="${c}" transform="rotate(${i * 30})"/>`).join('')}<circle r="6" fill="#fff"/><path d="M-5 6 L-9 17 L-5 15 L-3 18 L-1 8 M5 6 L9 17 L5 15 L3 18 L1 8" fill="${c}"/>`,
  newspaper: (c) => `<rect x="-15" y="-13" width="30" height="26" rx="2" fill="#fff" stroke="${c}" stroke-width="2"/><path d="M-11 -8 H11" ${S(c, 3)}/><rect x="-11" y="-3" width="9" height="9" fill="${c}"/><path d="M1 -3 H11 M1 1 H11 M1 5 H11 M-11 9 H11" ${S(c, 1.4)}/>`,
  camera: (c) => `<rect x="-15" y="-8" width="30" height="20" rx="3" fill="${c}"/><path d="M-6 -8 L-3 -13 H3 L6 -8" fill="${c}"/><circle cx="0" cy="2" r="6.5" fill="#fff"/><circle cx="0" cy="2" r="3.5" fill="${c}"/><rect x="8" y="-5" width="4" height="2.4" fill="#fff"/>`,
  key: (c) => `<circle cx="-7" cy="0" r="7" ${S(c, 3)}/><path d="M0 0 H16 M11 0 V6 M15 0 V5" ${S(c, 3)}/>`,
  lamp: (c) => `<path d="M-12 8 C-12 0 12 0 12 8 L9 11 H-9 Z" fill="${c}"/><path d="M12 5 C17 4 18 -3 13 -2" ${S(c, 2.2)}/><path d="M-12 6 L-16 2" ${S(c, 2.4)}/><path d="M-15 2 C-17 -4 -12 -9 -14 -15 C-9 -11 -10 -5 -12 0 Z" fill="#f4c542"/><rect x="-9" y="11" width="18" height="3" rx="1.5" fill="${c}"/>`,
  bridge: (c) => `<path d="M-18 4 H18 M-18 4 Q0 -16 18 4 M-10 4 V-4 M-4 4 V-8 M4 4 V-8 M10 4 V-4 M-14 4 V14 M14 4 V14" ${S(c, 2.2)}/><path d="M-18 14 Q-12 11 -6 14 T6 14 T18 14" ${S(c, 1.6)}/>`,
  wharf: (c) => `<path d="M-17 2 H17 M-13 2 V14 M-4 2 V14 M5 2 V14 M14 2 V14" ${S(c, 2.4)}/><path d="M-6 -2 L4 -14 L4 -2 Z M-8 -2 H10" fill="${c}" stroke="${c}" stroke-width="1.4"/><path d="M-18 10 Q-12 7 -6 10 T6 10 T18 10" ${S(c, 1.4)}/>`,
  train: (c) => `<rect x="-12" y="-14" width="24" height="22" rx="4" fill="${c}"/><rect x="-8" y="-10" width="16" height="7" rx="1.5" fill="#fff"/><circle cx="-6" cy="3" r="2" fill="#fff"/><circle cx="6" cy="3" r="2" fill="#fff"/><path d="M-8 8 L-13 15 M8 8 L13 15 M-15 15 H15" ${S(c, 2.2)}/>`,
  tractor: (c) => `<circle cx="-7" cy="6" r="8" ${S(c, 3)}/><circle cx="10" cy="10" r="4.5" ${S(c, 2.6)}/><path d="M-4 -3 V-12 H7 L10 -2 H15 V6" fill="none" stroke="${c}" stroke-width="2.6" stroke-linejoin="round"/><path d="M-2 -2 H12" ${S(c, 2.6)}/>`,
  fish: (c) => `<path d="M-14 0 C-6 -10 8 -10 12 0 C8 10 -6 10 -14 0 Z" fill="${c}"/><path d="M12 0 L18 -7 V7 Z" fill="${c}"/><circle cx="-8" cy="-2" r="1.6" fill="#fff"/>`,
  hard_hat: (c) => `<path d="M-13 6 C-13 -8 13 -8 13 6 Z" fill="${c}"/><path d="M-17 7 H17" ${S(c, 3.2)}/><path d="M0 -8 V4" stroke="#ffffff88" stroke-width="2"/>`,
  church: (c) => `<path d="M0 -18 V-10 M-3 -15 H3" ${S(c, 2)}/><path d="M-6 -6 L0 -11 L6 -6 V16 H-6 Z" fill="${c}"/><path d="M-15 16 V2 L-6 -4 M6 -4 L15 2 V16 Z M-15 16 H15" fill="${c}" stroke="${c}" stroke-width="2"/><path d="M-2 16 V9 Q0 7 2 9 V16" fill="#fff"/>`,
  pipe: (c) => `<path d="M-16 -4 Q-6 -2 2 2" ${S(c, 3.2)}/><path d="M2 -6 H14 V6 Q14 12 8 12 Q2 12 2 6 Z" fill="${c}"/><path d="M6 -10 Q8 -14 6 -18 M10 -10 Q12 -14 10 -18" ${S(c, 1.4)}/>`,
  coffee: (c) => `<path d="M-12 -4 H8 V8 Q8 14 2 14 H-6 Q-12 14 -12 8 Z" fill="${c}"/><path d="M8 -1 Q15 -1 14 5 Q13 9 8 8" ${S(c, 2.4)}/><path d="M-6 -9 Q-4 -12 -6 -16 M0 -9 Q2 -12 0 -16" ${S(c, 1.6)}/><path d="M-16 16 H12" ${S(c, 2)}/>`,
  // forum chrome
  speech: (c) => `<path d="M-15 -12 H15 V6 H-2 L-9 13 V6 H-15 Z" ${S(c)}/>`,
  lock: (c) => `<rect x="-11" y="-2" width="22" height="16" rx="2.5" fill="${c}"/><path d="M-7 -2 V-8 Q-7 -15 0 -15 Q7 -15 7 -8 V-2" ${S(c, 3)}/><circle cy="6" r="2.4" fill="#fff"/>`,
  envelope: (c) => `<rect x="-15" y="-10" width="30" height="21" rx="2" ${S(c)}/><path d="M-15 -9 L0 3 L15 -9" ${S(c)}/>`,
  people: (c) => `<circle cx="-6" cy="-7" r="5.5" fill="${c}"/><circle cx="8" cy="-5" r="4.5" fill="${c}"/><path d="M-16 14 Q-16 1 -6 1 Q4 1 4 14 Z M5 14 Q6 4 8 4 Q17 4 17 14 Z" fill="${c}"/>`,
  peace_tower: (c) => `<path d="M-6 16 V-6 L-4 -9 V-14 L0 -20 L4 -14 V-9 L6 -6 V16 Z" fill="${c}"/><circle cx="0" cy="-2" r="2.4" fill="#fff"/><path d="M-12 16 H12" ${S(c, 2.4)}/>`,
  globe: (c) => `<circle r="14" ${S(c)}/><path d="M-14 0 H14 M0 -14 Q-9 0 0 14 Q9 0 0 -14" ${S(c, 1.8)}/>`,
  book: (c) => `<path d="M0 -10 Q-8 -15 -16 -12 V12 Q-8 9 0 14 Q8 9 16 12 V-12 Q8 -15 0 -10 Z" ${S(c)}/><path d="M0 -10 V14" ${S(c, 1.8)}/>`,
  glass: (c) => `<path d="M-10 -14 H10 L6 2 Q0 6 -6 2 Z" ${S(c)}/><path d="M0 4 V14 M-6 14 H6" ${S(c)}/>`,
  map: (c) => `<path d="M-15 -11 L-5 -14 L5 -11 L15 -14 V11 L5 14 L-5 11 L-15 14 Z" ${S(c)}/><path d="M-5 -14 V11 M5 -11 V14" ${S(c, 1.6)}/>`,
  question: (c) => `<circle r="15" ${S(c)}/><path d="M-5 -5 Q-5 -11 0 -11 Q6 -11 6 -5 Q6 -1 0 1 V5" ${S(c, 2.6)}/><circle cy="10" r="1.8" fill="${c}"/>`,
  dollar: (c) => `<circle r="15" ${S(c)}/><path d="M6 -7 Q4 -10 0 -10 Q-6 -10 -6 -5 Q-6 -1 0 0 Q6 1 6 5 Q6 10 0 10 Q-4 10 -6 7 M0 -14 V14" ${S(c, 2.2)}/>`,
  star: (c) => `<path d="M0 -15 L4.4 -5 L15 -4.6 L6.8 2.4 L9.4 13 L0 7 L-9.4 13 L-6.8 2.4 L-15 -4.6 L-4.4 -5 Z" fill="${c}"/>`,
  courthouse: (c) => `<path d="M-16 -6 L0 -16 L16 -6 Z M-16 15 H16 M-13 12 H13" fill="${c}" stroke="${c}" stroke-width="2"/>${[-10, -3.3, 3.3, 10].map((x) => `<rect x="${x - 1.6}" y="-4" width="3.2" height="15" fill="${c}"/>`).join('')}`,
  bell: (c) => `<path d="M-11 8 Q-10 -12 0 -12 Q10 -12 11 8 H-11 Z" fill="${c}"/><circle cy="12" r="3" fill="${c}"/><path d="M0 -12 V-16" ${S(c, 2)}/>`,
  pin: (c) => `<path d="M-6 -15 H6 L4 -3 L10 3 H-10 L-4 -3 Z" fill="${c}"/><path d="M0 3 V16" ${S(c, 2)}/>`,
  fire: (c) => `<path d="M0 16 C-12 16 -14 4 -7 -4 C-6 2 -3 3 -2 2 C-6 -6 0 -12 2 -17 C6 -9 14 -4 12 6 C11 13 6 16 0 16 Z" fill="${c}"/>`,
  eye: (c) => `<path d="M-16 0 Q0 -14 16 0 Q0 14 -16 0 Z" ${S(c)}/><circle r="5" fill="${c}"/>`,
  tv: (c) => `<rect x="-15" y="-10" width="30" height="22" rx="4" ${S(c)}/><path d="M-6 -16 L0 -10 L6 -16" ${S(c, 2)}/><rect x="-10" y="-5" width="16" height="12" rx="2" fill="${c}"/>`,
  radio: (c) => `<rect x="-16" y="-8" width="32" height="20" rx="4" ${S(c)}/><circle cx="-7" cy="2" r="5" ${S(c, 1.8)}/><path d="M3 -2 H12 M3 3 H12 M3 8 H12 M-10 -8 L6 -16" ${S(c, 1.6)}/>`,
};
export const ICON_IDS = Object.keys(ICONS);
export const BADGE_ICONS = ['quill', 'microphone', 'gavel', 'scroll', 'handshake', 'telephone', 'typewriter', 'maple_leaf', 'ballot_box', 'mace', 'rosette', 'newspaper', 'camera', 'key', 'lamp', 'bridge', 'wharf', 'train', 'tractor', 'fish', 'hard_hat', 'church', 'pipe', 'coffee'];

/** icon(id, { size=20, color='currentColor', title }) -> svg (unknown ids draw a star). */
export function icon(id, opts = {}) {
  const f = ICONS[id] || ICONS.star;
  const px = opts.size || 20;
  const c = opts.color || 'currentColor';
  const t = opts.title ? `<title>${esc(opts.title)}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 40 40" width="${px}" height="${px}" class="ap-icon ap-icon--${esc(id)}"${opts.title ? ` role="img" aria-label="${esc(opts.title)}"` : ' aria-hidden="true"'}>${t}${f(c)}</svg>`;
}
/** Raw icon paths for embedding inside another SVG. */
export function iconPaths(id, color) { return (ICONS[id] || ICONS.star)(color); }
