// The Parliament Hill Poster scenery the client draws itself (owner's chosen direction, 5 Dec 2026): Expo 67 and
// centennial poster art meeting the Gothic Revival Centre Block. Flat colour fields, bold geometric shapes, a
// sunburst behind the Peace Tower. Original drawings, no photographs, no logos. Pure functions returning SVG/HTML
// strings (testable in Node); every text value is escaped.
import { esc, icon } from '../../art/index.js';

export const POSTER = {
  paper: '#f3e8d2', paper2: '#ead9b8', card: '#fffaf0', ink: '#2a1c18', blue: '#2b5fb4', navy: '#1e4486',
  pc: '#1f4aa0', lib: '#cf2a2f', ndp: '#ef8b1d', sc: '#2f8a4c', green: '#2f5a3a', gold: '#e9b23a', sun: '#f3c64b',
  orange: '#f2a43a', sky: '#9fc4e8', stone: '#c9b48a', plum: '#6b3a5b', teal: '#2a7f7a',
};
const P = POSTER;

/** Rays of a sunburst as one path: n wedges from (cx, cy) out to radius r. */
export function rays(cx, cy, r, n = 24, phase = 0) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a0 = phase + (i * 2 * Math.PI) / n, a1 = a0 + Math.PI / n;
    d += `M${cx},${cy}L${(cx + r * Math.cos(a0)).toFixed(1)},${(cy + r * Math.sin(a0)).toFixed(1)}L${(cx + r * Math.cos(a1)).toFixed(1)},${(cy + r * Math.sin(a1)).toFixed(1)}Z`;
  }
  return d;
}

/** The Centre Block and Peace Tower silhouette, tower centred on x = 0, ground at y = 0 (drawn upward). */
export function centreBlock(fill = P.ink, glow = P.orange, opts = {}) {
  const w = opts.wings ?? 210;
  const win = [];
  for (let x = -w + 24; x < -44; x += 28) win.push(`<rect x="${x}" y="-58" width="8" height="18" rx="4"/>`);
  for (let x = 44; x < w - 20; x += 28) win.push(`<rect x="${x}" y="-58" width="8" height="18" rx="4"/>`);
  const turrets = [-w, -w + 50, -w + 90, w - 120, w - 80, w - 28].map((x) => `<path d="M${x},-80 l10,-18 l10,18Z"/>`).join('');
  return `<g fill="${fill}"><rect x="${-w}" y="-80" width="${w * 2}" height="80"/>${turrets}
  <rect x="${-w}" y="-110" width="28" height="30"/><rect x="${w - 28}" y="-110" width="28" height="30"/><path d="M${-w},-110 l14,-22 l14,22Z M${w - 28},-110 l14,-22 l14,22Z"/>
  <rect x="-40" y="-188" width="80" height="188"/><rect x="-30" y="-210" width="60" height="26"/><path d="M-36,-188 l6,-10 l6,10Z M24,-188 l6,-10 l6,10Z"/>
  <path d="M-30,-210 L0,-264 L30,-210Z"/><rect x="-2" y="-280" width="4" height="22"/></g>
  <rect x="-1" y="-278" width="16" height="10" fill="${P.lib}"/>
  <circle cx="0" cy="-146" r="14" fill="${P.sun}" stroke="${fill}" stroke-width="3"/><path d="M0,-146 v-9 M0,-146 l7,4" stroke="${fill}" stroke-width="2.5" fill="none"/>
  <g fill="${glow}"><rect x="-22" y="-110" width="10" height="26" rx="5"/><rect x="12" y="-110" width="10" height="26" rx="5"/><rect x="-22" y="-66" width="10" height="26" rx="5"/><rect x="12" y="-66" width="10" height="26" rx="5"/>${win.join('')}</g>`;
}

/** A geometric maple leaf in a disc (the poster's roundel). */
export function leafRoundel(r = 44, disc = '#fff6e6', leaf = P.lib) {
  const s = r / 44;
  return `<circle r="${r}" fill="${disc}"/><path transform="scale(${s.toFixed(3)})" d="M0,-30 l7,14 l9,-4 l-3,16 l12,-6 l-4,10 l9,4 l-14,8 l3,8 l-16,-3 l0,16 l-6,0 l0,-16 l-16,3 l3,-8 l-14,-8 l9,-4 l-4,-10 l12,6 l-3,-16 l9,4Z" fill="${leaf}"/>`;
}

/**
 * The header scene behind the AllPol wordmark: sky field, hills, red colour fields, the sun and its rays, the
 * Centre Block. viewBox 1440×250, sliced from the bottom so phones keep the tower.
 * opts.mood: 'day' | 'sitting' (deeper sky) | 'night' (navy, moon-gold sun).
 */
export function heroScene(opts = {}) {
  const night = opts.mood === 'night';
  const sky = night ? '#17254a' : opts.mood === 'sitting' ? '#24529e' : P.blue;
  const sun = night ? '#e9d79a' : P.sun;
  const sun2 = night ? '#c9a95a' : P.orange;
  return `<svg class="ui-hero-art" viewBox="0 0 1440 250" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
  <rect width="1440" height="250" fill="${sky}"/>
  <g class="ui-hero-rays"><path d="${rays(760, 210, 760, 28)}" fill="#fff" opacity="${night ? 0.05 : 0.08}"/></g>
  <circle cx="760" cy="210" r="190" fill="${sun}"/><circle cx="760" cy="210" r="140" fill="${sun2}"/>
  <path d="M300,250 L540,40 L640,140 L720,90 L920,250Z" fill="${P.navy}" opacity=".55"/>
  <path d="M0,250 L0,190 Q300,140 600,206 L600,250Z" fill="${P.lib}"/>
  <path d="M1080,250 L1440,110 L1440,250Z" fill="${P.lib}"/>
  <path d="M1140,250 L1440,170 L1440,250Z" fill="${P.gold}" opacity=".9"/>
  <g transform="translate(760,250)">${centreBlock(P.ink, night ? '#f6d27a' : P.orange)}</g>
  <g class="ui-hero-roundel" transform="translate(1000,192) scale(.9)">${leafRoundel(44)}</g>
  <path d="M0,250 h1440" stroke="${P.ink}" stroke-width="6"/></svg>`;
}

/** The title screen's poster: a tall sunburst, the tower, the river and the Hill. viewBox 800×900. */
export function titlePoster() {
  const stars = night();
  return `<svg class="ui-title-art" viewBox="0 0 800 900" preserveAspectRatio="xMidYMid slice" role="img" aria-label="A poster of the Peace Tower on Parliament Hill under a sunburst">
  <rect width="800" height="900" fill="${P.blue}"/>${stars}
  <g class="ui-title-rays"><path d="${rays(400, 560, 900, 32)}" fill="#fff" opacity=".09"/></g>
  <circle cx="400" cy="560" r="300" fill="${P.sun}"/><circle cx="400" cy="560" r="226" fill="${P.orange}"/><circle cx="400" cy="560" r="150" fill="${P.lib}" opacity=".85"/>
  <path d="M0,900 L0,640 L180,520 L300,640 L380,600 L520,720 L800,560 L800,900Z" fill="${P.navy}" opacity=".6"/>
  <g transform="translate(400,780) scale(1.55)">${centreBlock(P.ink, P.gold, { wings: 230 })}</g>
  <path d="M0,780 h800 v120 h-800Z" fill="${P.green}"/><path d="M0,800 Q200,780 400,808 T800,796 V900 H0Z" fill="#245066"/>
  ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${40 + i * 140},850 q30,-10 60,0" stroke="${P.sky}" stroke-width="4" fill="none" opacity=".6"/>`).join('')}
  <g transform="translate(680,130)">${leafRoundel(52)}</g></svg>`;
}
function night() { return Array.from({ length: 26 }, (_, i) => `<circle cx="${(i * 97) % 800}" cy="${(i * 53) % 300}" r="${(i % 3) + 1.5}" fill="#fff6e6" opacity=".35"/>`).join(''); }

/** The celebratory sunburst overlay used on big moments (division result, end of week, swearing-in). */
export function burstSvg(colors = [P.sun, P.orange]) {
  return `<svg viewBox="-500 -500 1000 1000" aria-hidden="true" focusable="false"><g class="ui-burst-rays"><path d="${rays(0, 0, 720, 36)}" fill="${colors[0]}"/></g><circle r="200" fill="${colors[1]}"/><circle r="150" fill="${colors[0]}"/></svg>`;
}

// ------------------------------------------------------------------------------------------------ board tiles
// A small illustrated tile per board and venue: a flat colour field, one bold geometric shape and ART's icon.
const TILE = {
  clerk: ['green', 'gold', 'tri', 'scroll'], library: ['navy', 'sun', 'disc', 'book'], archives: ['stone', 'ink', 'half', 'key'],
  commons: ['green', 'gold', 'arch', 'mace'], business: ['ink', 'gold', 'disc', 'gavel'], qp: ['lib', 'sun', 'disc', 'speech'],
  so43: ['orange', 'card', 'half', 'microphone'], bills: ['paper2', 'lib', 'tri', 'scroll'], committees: ['teal', 'sun', 'disc', 'people'],
  division: ['green', 'lib', 'split', 'ballot_box'], senate: ['lib', 'gold', 'arch', 'courthouse'], hansard: ['ink', 'paper', 'half', 'book'],
  caucus: ['pc', 'gold', 'disc', 'people'], regional_caucus: ['pc', 'sky', 'tri', 'map'], caucus_committees: ['navy', 'gold', 'half', 'quill'],
  whip: ['ink', 'lib', 'tri', 'mace'], pmo: ['navy', 'sun', 'arch', 'key'], hq: ['pc', 'sun', 'disc', 'dollar'], convention: ['lib', 'gold', 'arch', 'ballot_box'], conventions: ['navy', 'gold', 'half', 'ballot_box'], party_forum: ['sky', 'pc', 'half', 'speech'],
  cabinet: ['ink', 'gold', 'disc', 'lock'], department: ['stone', 'navy', 'tri', 'scroll'], ministries: ['stone', 'pc', 'arch', 'courthouse'], treasury: ['green', 'gold', 'tri', 'dollar'],
  newsstand: ['paper2', 'ink', 'half', 'newspaper'], editorials: ['card', 'lib', 'disc', 'ballot_box'], releases: ['orange', 'ink', 'tri', 'typewriter'],
  scrums: ['lib', 'sun', 'half', 'microphone'], columns: ['plum', 'sun', 'disc', 'quill'], letters: ['sky', 'card', 'tri', 'envelope'],
  broadcast: ['ink', 'orange', 'disc', 'tv'], gossip: ['plum', 'gold', 'half', 'eye'],
  riding: ['orange', 'sun', 'disc', 'lamp'], provinces: ['sc', 'gold', 'tri', 'map'], cities: ['sky', 'navy', 'half', 'bridge'],
  byelections: ['lib', 'card', 'split', 'ballot_box'], lobbies: ['teal', 'gold', 'tri', 'handshake'], foreign: ['navy', 'sky', 'disc', 'globe'],
  bank: ['green', 'gold', 'disc', 'dollar'], court: ['ink', 'gold', 'arch', 'courthouse'], airport: ['navy', 'sky', 'tri', 'globe'], rideau: ['lib', 'gold', 'arch', 'key'], elections: ['pc', 'card', 'split', 'ballot_box'], auditor: ['stone', 'lib', 'tri', 'scroll'],
  pressclub: ['plum', 'gold', 'disc', 'glass'], clc: ['orange', 'ink', 'half', 'people'], bcni: ['teal', 'gold', 'disc', 'handshake'], fmc: ['navy', 'gold', 'split', 'map'],
  pm: ['pc', 'sun', 'half', 'telephone'], groups: ['plum', 'orange', 'disc', 'glass'], venues: ['green', 'gold', 'tri', 'coffee'],
  gm_ask: ['gold', 'ink', 'disc', 'question'], gm_suggest: ['sun', 'lib', 'half', 'bell'],
  corner: ['stone', 'gold', 'half', 'people'], membership: ['navy', 'gold', 'disc', 'handshake'],
  // where you work (batch 8): one room for each position outside the House
  legislature: ['sc', 'gold', 'arch', 'mace'], council: ['green', 'sun', 'half', 'gavel'], unionhall: ['orange', 'ink', 'tri', 'people'], boardroom: ['teal', 'gold', 'disc', 'dollar'],
  firm: ['plum', 'gold', 'tri', 'handshake'], warroom: ['ink', 'orange', 'split', 'telephone'], natoffice: ['navy', 'sun', 'half', 'map'],
};
const fg = (k) => (['ink', 'navy', 'pc', 'lib', 'green', 'plum', 'teal', 'sc'].includes(k) ? '#fff6e6' : P.ink);
function shape(kind, c) {
  if (kind === 'disc') return `<circle cx="29" cy="29" r="20" fill="${c}"/>`;
  if (kind === 'tri') return `<path d="M0,58 L29,8 L58,58Z" fill="${c}"/>`;
  if (kind === 'half') return `<path d="M4,58 A25,25 0 0 1 54,58Z" fill="${c}"/>`;
  if (kind === 'arch') return `<path d="M12,58 V30 A17,17 0 0 1 46,30 V58Z" fill="${c}"/>`;
  if (kind === 'split') return `<path d="M0,0 L58,58 H0Z" fill="${c}"/>`;
  return '';
}
/** boardTile(boardId, { size, locked, unread }) → html: the board's illustrated tile. */
export function boardTile(id, opts = {}) {
  const [bg, acc, sh, ic] = TILE[id] || ['stone', 'gold', 'disc', 'speech'];
  const size = opts.size || 58;
  const B = P[bg] || bg, A = P[acc] || acc;
  const glyph = opts.icon || ic;
  return `<span class="ui-tile${opts.unread ? ' is-unread' : ''}${opts.locked ? ' is-locked' : ''}" style="width:${size}px;height:${size}px" aria-hidden="true"><svg viewBox="0 0 58 58" width="${size}" height="${size}"><rect width="58" height="58" fill="${B}"/>${shape(sh, A)}</svg><span class="ui-tile-ic">${icon(glyph, { size: Math.round(size * 0.52), color: fg(acc) })}</span></span>`;
}
export const TILE_IDS = Object.keys(TILE);
/** Which colour a party's author sidebar takes. */
export function partyField(party) { return { PC: P.pc, LIB: P.lib, NDP: '#c96a12', SC: P.sc, OTH: '#5d6675' }[party] || P.green; }
