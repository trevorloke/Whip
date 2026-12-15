// The Parliament Hill Poster scenery the client draws itself (owner's chosen direction, 5 Dec 2026): Expo 67 and
// centennial poster art meeting the Gothic Revival Centre Block. Flat colour fields, bold geometric shapes, a
// sunburst behind the Peace Tower. Original drawings, no photographs, no logos. Pure functions returning SVG/HTML
// strings (testable in Node); every text value is escaped.
import { esc, icon, cut, towerGroup, plate } from '../../art/index.js';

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

/** The Centre Block and Peace Tower silhouette, tower centred on x = 0, ground at y = 0 (drawn upward). The tower is
 * the art kit's one Peace Tower drawing (art/cuts.js), shared with the cuts and the favicon. */
export function centreBlock(fill = P.ink, glow = P.orange, opts = {}) {
  const w = opts.wings ?? 210;
  const win = [];
  for (let x = -w + 24; x < -44; x += 28) win.push(`<rect x="${x}" y="-58" width="8" height="18" rx="4"/>`);
  for (let x = 44; x < w - 20; x += 28) win.push(`<rect x="${x}" y="-58" width="8" height="18" rx="4"/>`);
  const turrets = [-w, -w + 50, -w + 90, w - 120, w - 80, w - 28].map((x) => `<path d="M${x},-80 l10,-18 l10,18Z"/>`).join('');
  return `<g fill="${fill}"><rect x="${-w}" y="-80" width="${w * 2}" height="80"/>${turrets}
  <rect x="${-w}" y="-110" width="28" height="30"/><rect x="${w - 28}" y="-110" width="28" height="30"/><path d="M${-w},-110 l14,-22 l14,22Z M${w - 28},-110 l14,-22 l14,22Z"/>
  </g>
  <g transform="scale(1.75)">${towerGroup({ ink: fill, paper: glow, roof: P.paper, flag: P.lib })}</g>
  <g fill="${glow}">${win.join('')}</g>`;
}

/** A geometric maple leaf in a disc (the poster's roundel). */
export function leafRoundel(r = 44, disc = '#fff6e6', leaf = P.lib) {
  const s = r / 44;
  return `<circle r="${r}" fill="${disc}"/><path transform="scale(${s.toFixed(3)})" d="M0,-30 l7,14 l9,-4 l-3,16 l12,-6 l-4,10 l9,4 l-14,8 l3,8 l-16,-3 l0,16 l-6,0 l0,-16 l-16,3 l3,-8 l-14,-8 l9,-4 l-4,-10 l12,6 l-3,-16 l9,4Z" fill="${leaf}"/>`;
}

/**
 * The header scene behind the AllPol wordmark: sky field, hills, red colour fields, the sun and its rays, the
 * Centre Block. viewBox 1440×250, sliced from the bottom so phones keep the tower.
 * opts.mood: 'day' | 'sitting' (deeper sky) | 'night' (navy, moon-gold sun); with opts.plate, a season of heroMood().
 */
/** The index header's picture slot for the season: night look → hill-night; December to March → hill-winter; the
 * House sitting or September to November → hill-autumn; else hill-summer. month: 0–11. */
export const HERO_PLATES = { summer: 'hill-summer', autumn: 'hill-autumn', winter: 'hill-winter', night: 'hill-night' };
export function heroMood({ month = 5, sitting = false, night = false } = {}) {
  if (night) return 'night';
  if (month === 11 || month <= 2) return 'winter';
  if (sitting || (month >= 8 && month <= 10)) return 'autumn';
  return 'summer';
}
export function heroScene(opts = {}) {
  // the mood hook: a season names the header's picture slot (its drawn cut until a picture lands; no text over it)
  if (HERO_PLATES[opts.mood] && opts.plate) return plate(HERO_PLATES[opts.mood], { ratio: '4:1', className: 'pr-hero-plate', sizes: '100vw', eager: true });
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
// Since the print look (style bible 8) a board is told by its cut: a small two-colour drawing of the real place.
const CUT_OF = {
  clerk: 'ledger', library: 'rotunda', archives: 'ledger', commons: 'chamber', business: 'chamber', qp: 'chamber', so43: 'lecterns', bills: 'ledger',
  committees: 'horseshoe', division: 'bell-door', senate: 'red-chamber', hansard: 'printing-press', caucus: 'oak-door', regional_caucus: 'oak-door',
  caucus_committees: 'oak-door', whip: 'bell-door', pmo: 'mansard-block', hq: 'phone-table', convention: 'arena', conventions: 'arena', party_forum: 'stacking-chairs',
  cabinet: 'mansard-block', department: 'mansard-block', ministries: 'mansard-block', treasury: 'ledger', newsstand: 'lamp-street', editorials: 'printing-press',
  releases: 'typewriter', scrums: 'corridor', columns: 'typewriter', letters: 'typewriter', broadcast: 'anchor-desk-national', gossip: 'bar', riding: 'storefront',
  provinces: 'station-hall', cities: 'streetcar', byelections: 'ballot-boxes', lobbies: 'booth', foreign: 'terminal', bank: 'bank', court: 'court', airport: 'terminal',
  rideau: 'gate', elections: 'ballot-boxes', auditor: 'ledger', pressclub: 'bar', clc: 'stacking-chairs', bcni: 'boardroom', fmc: 'station-hall', pm: 'phone-table',
  groups: 'booth', venues: 'lamp-street', gm_ask: 'press-desks', gm_suggest: 'press-desks', corner: 'hill-day', membership: 'phone-table',
  legislature: 'legislature', council: 'horseshoe', unionhall: 'stacking-chairs', boardroom: 'boardroom', firm: 'booth', warroom: 'tally-board', natoffice: 'phone-table',
};
/** The cut that stands for a board (every board has one; an unknown board draws the Hill). */
export const boardCut = (id) => CUT_OF[id] || 'hill-day';
/** boardTile(boardId, { size, locked, unread }) → html: the board's cut as a small square tile (28px by default). */
export function boardTile(id, opts = {}) {
  const size = opts.size || 28;
  const lock = opts.locked || opts.icon === 'lock' ? `<span class="ui-tile-lock">${icon('lock', { size: Math.max(10, Math.round(size * 0.42)), color: '#1B1A17' })}</span>` : '';
  return `<span class="ui-tile${opts.unread ? ' is-unread' : ''}${opts.locked ? ' is-locked' : ''}" style="width:${size}px;height:${size}px" aria-hidden="true">${cut(boardCut(id), { size, decorative: true })}${lock}</span>`;
}
export const TILE_IDS = Object.keys(CUT_OF);
/** Which colour a party's author sidebar takes. */
export function partyField(party) { return { PC: P.pc, LIB: P.lib, NDP: '#c96a12', SC: P.sc, OTH: '#5d6675' }[party] || P.green; }
