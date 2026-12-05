// Original party emblems (ARCH §9.1 rule 5, §9.5). Period campaign-badge style in each party's colour,
// with the party's name as text. NOT the parties' logos: no maple-leaf box, no arrow, no wordmark.
// Motifs are AllPol inventions: PC the Peace Tower, Liberal an oil lamp, NDP a sunrise over a field,
// Social Credit a wheat sheaf, Other a ballot box.
import { esc, n, PARTY, sizePx, darken, lighten } from './util.js';

const MOTIF = {
  // all motifs drawn in a 40x40 box centred on (0,0)
  PC: (c) => `<path d="M-6 16 V-6 L-4 -9 V-14 L0 -20 L4 -14 V-9 L6 -6 V16 Z" fill="${c}"/><rect x="-2.6" y="-4" width="5.2" height="5.2" rx="2.6" fill="none" stroke="${c}" stroke-width="0" /><circle cx="0" cy="-1.5" r="2.4" fill="#fff" opacity="0.9"/><path d="M-3 6 h6 M-3 10 h6" stroke="#fff" stroke-width="1.2" opacity="0.75"/><path d="M-12 16 H12" stroke="${c}" stroke-width="2.4"/>`,
  LIB: (c) => `<path d="M-11 9 C-11 2 11 2 11 9 L8 12 H-8 Z" fill="${c}"/><path d="M11 6 C16 5 17 -2 12 -1" fill="none" stroke="${c}" stroke-width="2.2"/><path d="M-12 7 L-16 3" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/><path d="M-15 3.5 C-17 -3 -12 -8 -14 -14 C-9 -10 -10 -4 -12 1 Z" fill="#f4c542"/><rect x="-9" y="12" width="18" height="3" rx="1.5" fill="${c}"/>`,
  NDP: (c) => `<path d="M-15 6 A15 15 0 0 1 15 6 Z" fill="${c}"/>${[-60, -30, 0, 30, 60].map((a) => `<path d="M0 6 L${n(Math.sin(a * Math.PI / 180) * 20)} ${n(6 - Math.cos(a * Math.PI / 180) * 20)}" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`).join('')}<path d="M-17 10 H17 M-14 14 H14" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`,
  SC: (c) => `${[-10, -5, 0, 5, 10].map((a) => `<g transform="rotate(${a} 0 14)"><path d="M0 14 V-6" stroke="${c}" stroke-width="1.6"/>${[-14, -9, -4].map((y) => `<ellipse cx="-2" cy="${y}" rx="2" ry="3.4" fill="${c}" transform="rotate(-25 -2 ${y})"/><ellipse cx="2" cy="${y}" rx="2" ry="3.4" fill="${c}" transform="rotate(25 2 ${y})"/>`).join('')}</g>`).join('')}<path d="M-7 6 Q0 10 7 6" fill="none" stroke="${c}" stroke-width="3"/>`,
  OTH: (c) => `<rect x="-11" y="-2" width="22" height="16" rx="1.5" fill="${c}"/><rect x="-5" y="-2.5" width="10" height="2.4" fill="#fff"/><path d="M-4 -14 H6 V-3 H-4 Z" fill="#fff" stroke="${c}" stroke-width="1.4"/><path d="M-2 -10 L0 -7 L4 -12" fill="none" stroke="${c}" stroke-width="1.6"/>`,
};

const NAME_LONG = { PC: 'PROGRESSIVE CONSERVATIVE', LIB: 'LIBERAL PARTY OF CANADA', NDP: 'NEW DEMOCRATIC PARTY', SC: 'SOCIAL CREDIT · CRÉDITISTE', OTH: 'INDEPENDENT' };
const NAME_SHORT = { PC: 'P.C.', LIB: 'LIBERAL', NDP: 'N.D.P.', SC: 'SOCRED', OTH: 'IND.' };

/** Text set around a circle without textPath (no ids, so any number of emblems can share a page). */
function ringText(text, r, size, color, startDeg = -90, spanDeg = 300) {
  const chars = [...text];
  const step = spanDeg / Math.max(1, chars.length - 1);
  const a0 = startDeg - spanDeg / 2;
  return chars.map((ch, i) => {
    const a = a0 + i * step;
    const rad = (a * Math.PI) / 180;
    const x = Math.cos(rad) * r, y = Math.sin(rad) * r;
    return `<text x="${n(x)}" y="${n(y)}" transform="rotate(${n(a + 90)} ${n(x)} ${n(y)})" text-anchor="middle" dominant-baseline="central" font-size="${size}" font-family="Oswald, 'Arial Narrow', sans-serif" font-weight="600" fill="${color}">${esc(ch)}</text>`;
  }).join('');
}

/**
 * emblem(party, { size, variant: 'badge'|'rosette'|'flat'|'mono', title }) -> svg
 * The party's name is always present as text (accessibility rule: colour is never the only carrier).
 */
export function emblem(party, opts = {}) {
  const p = PARTY[party] ? party : 'OTH';
  const P = PARTY[p];
  const variant = opts.variant || 'badge';
  const px = sizePx(opts.size || 'sm');
  const label = `${P.name} party emblem (AllPol original)`;
  const head = (vb, w, h) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${n(w)}" height="${n(h)}" class="ap-emblem ap-emblem--${variant}" data-party="${p}" role="img" aria-label="${esc(label)}"><title>${esc(P.name)}</title>`;
  if (variant === 'flat') {
    const w = px * 3.2, h = px;
    const text = (opts.text || P.short).toUpperCase();
    return head('0 0 160 50', w, h)
      + `<rect x="1" y="1" width="158" height="48" rx="8" fill="${P.color}" stroke="${darken(P.color, 0.35)}" stroke-width="2"/>`
      + `<g transform="translate(25 25) scale(0.85)"><circle r="20" fill="#fff" opacity="0.95"/>${MOTIF[p](P.color)}</g>`
      + `<text x="100" y="27" text-anchor="middle" dominant-baseline="central" font-family="Oswald, 'Arial Narrow', sans-serif" font-weight="700" font-size="${text.length > 9 ? 15 : 19}" letter-spacing="1" fill="#fff">${esc(text)}</text></svg>`;
  }
  if (variant === 'rosette') {
    let petals = '';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      petals += `<ellipse cx="${n(Math.cos(a) * 34)}" cy="${n(Math.sin(a) * 34)}" rx="11" ry="6" transform="rotate(${n((a * 180) / Math.PI)} ${n(Math.cos(a) * 34)} ${n(Math.sin(a) * 34)})" fill="${i % 2 ? P.color : lighten(P.color, 0.25)}" stroke="${darken(P.color, 0.3)}" stroke-width="0.8"/>`;
    }
    return head('-50 -50 100 140', px, px * 1.4)
      + `<path d="M-20 20 L-30 88 L-20 80 L-12 90 L-4 24 Z" fill="${P.color}" stroke="${darken(P.color, 0.35)}" stroke-width="1.4"/><path d="M20 20 L30 88 L20 80 L12 90 L4 24 Z" fill="${darken(P.color, 0.12)}" stroke="${darken(P.color, 0.35)}" stroke-width="1.4"/>`
      + petals
      + `<circle r="27" fill="#f7f1e1" stroke="${P.color}" stroke-width="3"/>`
      + `<g transform="translate(0 -5) scale(0.62)">${MOTIF[p](P.color)}</g>`
      + `<text y="15" text-anchor="middle" font-family="Oswald, 'Arial Narrow', sans-serif" font-weight="700" font-size="${NAME_SHORT[p].length > 6 ? 8 : 10}" fill="${darken(P.color, 0.25)}">${esc(NAME_SHORT[p])}</text></svg>`;
  }
  const mono = variant === 'mono';
  const ink = mono ? (opts.color || 'currentColor') : '#fff';
  const field = mono ? 'none' : P.color;
  return head('-50 -50 100 100', px, px)
    + (mono ? '' : `<circle r="49" fill="${darken(P.color, 0.35)}"/>`)
    + `<circle r="${mono ? 47 : 46}" fill="${field}" stroke="${mono ? ink : '#e3b54a'}" stroke-width="${mono ? 2.5 : 2}"/>`
    + `<circle r="31" fill="${mono ? 'none' : '#f7f1e1'}" stroke="${mono ? ink : '#e3b54a'}" stroke-width="${mono ? 2 : 1.6}"/>`
    + ringText(NAME_LONG[p], 38.5, NAME_LONG[p].length > 20 ? 7.2 : 8.4, ink, -90, NAME_LONG[p].length > 20 ? 300 : 250)
    + `<g transform="scale(0.95)">${MOTIF[p](mono ? ink : P.color)}</g>`
    + (mono ? '' : `<path d="M-30 -10 A31 31 0 0 1 10 -30" fill="none" stroke="#fff" stroke-width="3" opacity="0.25"/>`)
    + `</svg>`;
}

/** emblem + short name, for lists. */
export function partyChip(party, opts = {}) {
  const p = PARTY[party] ? party : 'OTH';
  return `<span class="ap-chip ap-party--${p}">${emblem(p, { size: opts.size || 18, variant: 'badge' })}<span class="ap-chip-name">${esc(opts.long ? PARTY[p].name : PARTY[p].short)}</span></span>`;
}

/** Party tag after a name, as the old forums did: "Joe Clark (PC)". */
export function partyTag(party) {
  const p = PARTY[party] ? party : null;
  return p ? `<span class="ap-ptag ap-ptag--${p}" title="${esc(PARTY[p].name)}">${esc(PARTY[p].tag)}</span>` : '';
}

export const PARTY_COLORS = Object.fromEntries(Object.entries(PARTY).map(([k, v]) => [k, v.color]));
