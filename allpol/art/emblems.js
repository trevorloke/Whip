// Original party emblems (ARCH §9.1 rule 5, §9.5). Poster-style campaign badges in each party's colour (flat
// fields, a sunburst behind the motif, one shade tone and a hard highlight, a heavy outline),
// with the party's name as text. The default badge for the four 1979 parties is their real logo (see LOGO).
// Motifs are AllPol inventions: PC the Peace Tower, Liberal an oil lamp, NDP a sunrise over a field,
// Social Credit a wheat sheaf, Other a ballot box.
import { esc, n, PARTY, sizePx, darken, lighten } from './util.js';
import { tokensOf } from './tokens.js';

/** Sunburst wedges inside radius r, alternating with the field (poster backgrounds, same as the portraits'). */
function rays(r, color, count = 12) {
  let d = '';
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2, b = a + Math.PI / count;
    d += `M0 0 L${n(Math.cos(a) * r)} ${n(Math.sin(a) * r)} L${n(Math.cos(b) * r)} ${n(Math.sin(b) * r)} Z`;
  }
  return `<path d="${d}" fill="${color}"/>`;
}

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
    return `<text x="${n(x)}" y="${n(y)}" transform="rotate(${n(a + 90)} ${n(x)} ${n(y)})" text-anchor="middle" dominant-baseline="central" font-size="${size}" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-weight="600" fill="${color}">${esc(ch)}</text>`;
  }).join('');
}


// The four parties' real logos of the period (owner: "use real logos for each of the parties"). The image files
// are in assets/logos/ (sources and terms: assets/CREDITS.md): PC 1968–88, Liberal 1968, NDP 1974–84, Social
// Credit 1979–80. Each entry: file, width, height, and the part shown in a square badge (the Liberal "L").
const LOGO = { PC: ['pc', 500, 254], LIB: ['lib', 500, 104, [402, 0, 98, 104]], NDP: ['ndp', 500, 706], SC: ['sc', 500, 571] };
const logoSrc = (f) => new URL(`../assets/logos/${f}.png`, import.meta.url).href;
/** logo(party, { size, full }) -> svg tile carrying the party's real logo. full: the whole mark (the Liberal wordmark). */
export function logo(party, opts = {}) {
  const L = LOGO[party];
  if (!L) return '';
  const px = sizePx(opts.size || 'sm'), P = PARTY[party], [file, w, h, crop] = L;
  const [x, y, cw, ch] = (!opts.full && crop) || [0, 0, w, h];
  const W = opts.full ? Math.max(100, Math.round((100 * cw) / ch)) : 100;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 100" width="${n((px * W) / 100)}" height="${n(px)}" class="ap-emblem ap-emblem--logo" data-party="${party}" role="img" aria-label="${esc(P.name)} logo"><title>${esc(P.name)}</title>`
    + `<rect x="0.5" y="0.5" width="${W - 1}" height="99" fill="#FFFFFF" stroke="#1B1A17" stroke-width="1" vector-effect="non-scaling-stroke"/>`
    + `<svg x="9" y="9" width="${W - 18}" height="82" viewBox="${x} ${y} ${cw} ${ch}" preserveAspectRatio="xMidYMid meet"><image href="${esc(logoSrc(file))}" width="${w}" height="${h}"/></svg></svg>`;
}

/**
 * emblem(party, { size, variant: 'badge'|'rosette'|'flat'|'mono', title }) -> svg
 * The party's name is always present as text (accessibility rule: colour is never the only carrier).
 */
// A party that emerges in play (art/util registerParty) gets a badge of its own: its one colour, a motif
// chosen from its name (a maple leaf, mountains or a rising sun), and its name set straight on a band, never a
// fallback ballot box and never letters stacked round a rim too small to read.
const NEW_MOTIF = {
  leaf: (c) => `<path d="M0 -17 L3 -10 L7 -12 L6 -4 L12 -7 L10 -1 L15 1 L9 5 L10 9 L3 7 L2 14 H-2 L-3 7 L-10 9 L-9 5 L-15 1 L-10 -1 L-12 -7 L-6 -4 L-7 -12 L-3 -10 Z" fill="${c}"/>`,
  peaks: (c) => `<path d="M-17 12 L-6 -8 L0 2 L6 -12 L17 12 Z" fill="${c}"/><path d="M6 -12 L9.5 -5.5 L6 -7 L3 -5 Z M-6 -8 L-3.6 -3.6 L-6 -5 L-8.2 -3.8 Z" fill="#fff"/>`,
  sun: (c) => `<circle cy="4" r="8" fill="${c}"/>${[-70, -35, 0, 35, 70].map((a) => `<path d="M0 4 L${n(Math.sin(a * Math.PI / 180) * 17)} ${n(4 - Math.cos(a * Math.PI / 180) * 17)}" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`).join('')}<rect x="-17" y="6" width="34" height="8" fill="#f7f1e1"/>`,
};
function newBadge(id, P, opts) {
  const px = sizePx(opts.size || 'sm');
  const nm = String(P.short || P.name || id).toUpperCase();
  const kind = /west|prairie|alberta|rock|mountain|bc\b/i.test(P.name) ? 'peaks' : /new|renew|dawn|forward|reform/i.test(P.name) ? 'sun' : 'leaf';
  const fs = nm.length > 14 ? 7 : nm.length > 10 ? 8.4 : nm.length > 7 ? 10 : 12;
  // a campaign button as a job printer would run it: the party's one ink on white stock, no gilt and no highlight
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100" width="${n(px)}" height="${n(px)}" class="ap-emblem ap-emblem--badge ap-emblem--new" data-party="${esc(id)}" data-motif="${kind}" role="img" aria-label="${esc(P.name)} party emblem (AllPol original)"><title>${esc(P.name)}</title>`
    + `<circle r="49" fill="#FBF8EF"/><circle r="46" fill="none" stroke="${P.color}" stroke-width="4"/>`
    + `<g transform="translate(0 -11) scale(1.45)">${NEW_MOTIF[kind](P.color)}</g>`
    + `<path d="M-41.5 20H41.5A46 46 0 0 1 30 35H-30A46 46 0 0 1 -41.5 20Z" fill="${darken(P.color, 0.3)}"/>`
    + `<text y="27.5" text-anchor="middle" dominant-baseline="central" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-weight="700" font-size="${fs}" letter-spacing=".5" fill="#fff">${esc(nm)}</text></svg>`;
}

export function emblem(party, opts = {}) {
  if (PARTY[party]?.emergent && (opts.variant || 'badge') === 'badge') return newBadge(party, PARTY[party], opts);
  const p = PARTY[party] ? party : 'OTH';
  const P = PARTY[p];
  const MOT = MOTIF[p] || NEW_MOTIF.leaf, NS = NAME_SHORT[p] || String(P.short).toUpperCase(), NL = NAME_LONG[p] || String(P.name).toUpperCase();
  const variant = opts.variant || 'badge';
  if (variant === 'badge' && LOGO[p] && opts.logo !== false) return logo(p, opts);
  // no party, no mark: a plain square of the neutral colour, with the word for a screen reader
  if (variant === 'badge' && p === 'OTH' && opts.logo !== false) return `<span class="ap-emblem ap-emblem--plain" data-party="OTH" role="img" aria-label="${esc(P.name)}" title="${esc(P.name)}" style="--sz:${n(sizePx(opts.size || 'sm'))}px"></span>`;
  const px = sizePx(opts.size || 'sm');
  const label = `${P.name} party emblem (AllPol original)`;
  const head = (vb, w, h) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${n(w)}" height="${n(h)}" class="ap-emblem ap-emblem--${variant}" data-party="${p}" role="img" aria-label="${esc(label)}"><title>${esc(P.name)}</title>`;
  if (variant === 'flat') {
    const w = px * 3.2, h = px;
    const text = (opts.text || P.short).toUpperCase();
    // the band takes the party's text-carrying fill and its own text colour (orange carries ink, never white)
    const T = P.tokens || tokensOf(p, P.color);
    return head('0 0 160 50', w, h)
      + `<rect x="1.5" y="1.5" width="157" height="47" rx="8" fill="${T.fill}" stroke="#141820" stroke-width="3"/>`
      + `<path d="M52 49 L76 1 H92 L68 49 Z" fill="${darken(T.fill, 0.18)}"/><path d="M3 10 Q3 3 10 3 H150" fill="none" stroke="#fff" stroke-width="2" opacity="0.35"/>`
      + `<g transform="translate(25 25) scale(0.85)"><circle r="20" fill="#f7f1e1" stroke="#141820" stroke-width="2.4"/>${MOT(P.color)}</g>`
      + `<text x="100" y="27" text-anchor="middle" dominant-baseline="central" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-weight="700" font-size="${text.length > 9 ? 15 : 19}" letter-spacing="1" fill="${T.on}">${esc(text)}</text></svg>`;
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
      // no letters on the rosette: the party's name sits beside it (and in the title), never a code under 12 px
      + `<g transform="scale(0.8)">${MOT(P.color)}</g></svg>`;
  }
  const mono = variant === 'mono';
  const ink = mono ? (opts.color || 'currentColor') : '#fff';
  const field = mono ? 'none' : P.color;
  return head('-50 -50 100 100', px, px)
    + (mono ? '' : `<circle r="49" fill="#141820"/>`)
    + `<circle r="${mono ? 47 : 46}" fill="${field}" stroke="${mono ? ink : '#e3b54a'}" stroke-width="${mono ? 2.5 : 2}"/>`
    + (mono ? '' : `<path d="M32.5 -32.5 A46 46 0 0 1 -32.5 32.5 A40 40 0 0 0 32.5 -32.5 Z" fill="${darken(P.color, 0.22)}"/>`)
    + `<circle r="31" fill="${mono ? 'none' : '#f7f1e1'}" stroke="${mono ? ink : '#141820'}" stroke-width="${mono ? 2 : 2.4}"/>`
    + (mono ? '' : rays(30, lighten(P.color, 0.78)) + `<circle r="30" fill="none" stroke="#e3b54a" stroke-width="1"/>`)
    // the name round the rim is lettering only where it can be read: 12px and up at the size drawn (the name is always in the title and the label)
    + ((NL.length > 20 ? 7.2 : 8.4) * px / 100 >= 12 ? ringText(NL, 38.5, NL.length > 20 ? 7.2 : 8.4, ink, -90, NL.length > 20 ? 300 : 250) : '')
    + `<g transform="scale(0.95)">${MOT(mono ? ink : P.color)}</g>`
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
