// The offices' seals (style bible 8): original round seals for the offices that post on the forum, drawn in one ink
// on bond, with a pictogram in the middle. None imitates a real coat of arms, crest or wordmark: no lettering, no
// crown of a real heraldic design, no shield. Every seal has an aria-label naming its office, and a letterhead that
// sets the office's name in type beside it. Pure string functions.
import { esc } from './util.js';
import { iconPaths } from './icons.js';

/** A filled shape whose inner sub-paths are holes. */
const F = (c, d) => `<path d="${d}" fill="${c}" fill-rule="evenodd"/>`;
const B = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}Z`;

// the middles: the drawn ones are in a 24-unit box centred on (0,0); the borrowed pictograms are scaled from 40 to 24
const scaled = (id, k = 0.6) => (c) => `<g transform="scale(${k})">${iconPaths(id, c)}</g>`;
const MID = {
  // a stack of coins seen edge on, a column of the Bank's own building behind
  bank: (c) => F(c, `${B(-9, 5, 18, 3.6)}${B(-8, 0.6, 16, 3.6)}${B(-9, -3.8, 18, 3.6)}${B(-7.4, -8.2, 14.8, 3.6)}M-11 9.6h22v2h-22Z`),
  // a balance: post, beam and two pans
  court: (c) => F(c, 'M-1.1 -11h2.2v19h-2.2ZM-6 8h12v2.4h-12ZM-11 -8h22v2h-22ZM-10.6 -6L-14 2H-7.2ZM10.6 -6L7.2 2H14ZM-14.6 2.4Q-10.6 6.4 -6.6 2.4ZM6.6 2.4Q10.6 6.4 14.6 2.4Z'),
  // the mace laid across a closed minute book
  clerk: (c) => `${F(c, `${B(-12, 5, 24, 6)}`)}<g transform="translate(0 -1) rotate(-35) scale(.56)">${iconPaths('mace', c)}</g>`,
  // a plain coronet of five points over a band (no jewels, no arches: not a heraldic crown)
  rideau: (c) => F(c, 'M-11 3L-12 -7L-6 -1L-3 -9L0 -2L3 -9L6 -1L12 -7L11 3ZM-11 5h22v4h-22Z'),
  elections: scaled('ballot_box', 0.72),
  // a ledger: two ruled pages and a tick
  auditor: (c) => F(c, `M-12 -9H-1V10H-12ZM1 -9H12V10H1Z${B(-10, -5, 7, 1.4)}${B(-10, -1, 7, 1.4)}${B(-10, 3, 7, 1.4)}M3 1.6L5 -0.4L6.4 1.2L10.4 -4.4L12.4 -2.8L6.6 5Z`),
  // the Library's round reading room: drum, cone and lantern
  library: (c) => F(c, 'M-9 10V0H9V10ZM-10 -1L0 -11L10 -1ZM-1 -14h2v4h-2ZM-6 3h2v6h-2ZM4 3h2v6h-2ZM-1 3h2v6h-2Z'),
  // four bars on a baseline
  statcan: (c) => F(c, `${B(-11, 2, 4.4, 7)}${B(-5, -3, 4.4, 12)}${B(1, -7, 4.4, 16)}${B(7, -1, 4.4, 10)}M-12 9.6h24v1.8h-24Z`),
  // a four-engined airliner from above
  uplands: (c) => F(c, 'M-1.6 -13Q0 -15 1.6 -13V-3L13 3V6L1.6 2V9L5 11.4V13L0 12L-5 13V11.4L-1.6 9V2L-13 6V3L-1.6 -3ZM-8.6 -1h2v4h-2ZM6.6 -1h2v4h-2Z'),
};

/** The offices, each with its own ink (all at least 7:1 on bond) and the name the letterhead sets. */
export const SEALS = Object.freeze({
  bank: { name: 'Bank of Canada', ink: '#17522D', address: '234 Wellington Street, Ottawa' },
  court: { name: 'Supreme Court of Canada', ink: '#8F1712', address: 'Wellington Street, Ottawa' },
  clerk: { name: 'Office of the Clerk', ink: '#1D3F8F', address: 'House of Commons, Ottawa' },
  rideau: { name: 'Government House', ink: '#4A2C6B', address: '1 Sussex Drive, Ottawa' },
  elections: { name: 'Elections Canada', ink: '#1B1A17', address: '440 Coventry Road, Ottawa' },
  auditor: { name: 'Office of the Auditor General', ink: '#5A3A0C', address: '240 Sparks Street, Ottawa' },
  library: { name: 'Library of Parliament', ink: '#17522D', address: 'Parliament Hill, Ottawa' },
  statcan: { name: 'Statistics Canada', ink: '#1D3F8F', address: "Tunney's Pasture, Ottawa" },
  uplands: { name: 'Uplands information desk', ink: '#2B3A67', address: 'Ottawa International Airport' },
});
export const SEAL_IDS = Object.freeze(Object.keys(SEALS));

// which posting office (an author's id, or its office key) takes which seal
const BY_KEY = [
  [/boc_office|^bank$/, 'bank'], [/scc_registrar|^court$/, 'court'],
  [/office_of_the_clerk|clerk_privy_council|tb_secretary|^clerk$/, 'clerk'], [/government_house|^rideau$/, 'rideau'],
  [/chief_electoral_officer|^elections$/, 'elections'], [/auditor_general|^auditor$/, 'auditor'],
  [/library_research|^library$/, 'library'], [/statcan|^statcan$/, 'statcan'],
  [/yow_desk|parl_relations|protocol_office|^uplands$|^airport$/, 'uplands'],
];
/** sealKeyOf(id) -> the seal for an office's author id (fic_office_…) or board id, or null for a person. */
export function sealKeyOf(id) {
  const s = String(id || '');
  if (!s) return null;
  for (const [re, k] of BY_KEY) if (re.test(s)) return k;
  return null;
}

/** seal(key, { size=40, title }) -> svg: a round seal in the office's one ink on bond, with a serrated rim. */
export function seal(key, opts = {}) {
  const S = SEALS[key];
  if (!S) return '';
  const px = opts.size || 40;
  const c = S.ink;
  const label = opts.title || `Seal: ${S.name}`;
  const teeth = Array.from({ length: 32 }, (_, i) => { const a = (i * Math.PI * 2) / 32; return `<circle cx="${(19 * Math.cos(a)).toFixed(2)}" cy="${(19 * Math.sin(a)).toFixed(2)}" r="1.25" fill="${c}"/>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-21 -21 42 42" width="${px}" height="${px}" class="ap-seal ap-seal--${esc(key)}" role="img" aria-label="${esc(label)}">`
    + `<circle r="19.6" fill="#FBF8EF"/>${teeth}<circle r="17.4" fill="#FBF8EF" stroke="${c}" stroke-width="1.6"/><circle r="14.6" fill="none" stroke="${c}" stroke-width=".8"/>`
    + `${Array.from({ length: 4 }, (_, i) => { const a = (i * Math.PI) / 2 + Math.PI / 4; return `<circle cx="${(16 * Math.cos(a)).toFixed(2)}" cy="${(16 * Math.sin(a)).toFixed(2)}" r=".9" fill="${c}"/>`; }).join('')}`
    + `<g transform="scale(.92)">${MID[key](c)}</g></svg>`;
}

/** letterhead(key, { size }) -> html: the seal and the office's name set in type, for the head of its posts. */
export function letterhead(key, opts = {}) {
  const S = SEALS[key];
  if (!S) return '';
  return `<div class="ap-letterhead-office" data-seal="${esc(key)}">${seal(key, { size: opts.size || 40 })}<div><b>${esc(S.name)}</b><span>${esc(opts.address || S.address)}</span></div></div>`;
}
