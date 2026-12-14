// Editorial cartoons (ARCH §9.7), in the poster style: flat colour scenes under a sunburst sky, with 1–3
// poster-portrait heads on small suited bodies, label tags
// and props. Every scene is a political metaphor (realSafe): no misconduct, illness, injury, death,
// intimacy or crime imagery for anyone. Code picks scene and cast; the GM (or CONTENT's templates) writes
// only the caption. Signed by the outlet's fictional cartoonist.
import { esc, n, hash, uid } from './util.js';
import { renderCaricature } from './caricature.js';
import { lookFor } from './faces.js';
import { CLOTH } from './portrait.js';

const INK = '#1d1a17';
const PAPER = '#f6f1e4';
const CREAM = '#fbf4e2';
const ACCENT = '#e9b949';
// Suit colours of the cast, in body() call order (set per cartoon).
let SUITS = [], suitIdx = 0;

export const SCENES = [
  { id: 'tightrope', title: 'The tightrope', castSlots: 1, labelSlots: ['rope'], propSlots: ['pole'], topics: ['minority', 'confidence', 'budget'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'seesaw', title: 'The seesaw', castSlots: 2, labelSlots: ['fulcrum'], propSlots: [], topics: ['minority', 'socred', 'confidence'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'budget_axe', title: 'The budget axe', castSlots: 1, labelSlots: ['axe'], propSlots: ['log'], topics: ['budget', 'economy'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'the_long_wait', title: 'The long wait', castSlots: 1, labelSlots: ['door'], propSlots: ['bench'], topics: ['backbench', 'minority'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'hot_potato', title: 'Hot potato', castSlots: 2, labelSlots: ['potato'], propSlots: [], topics: ['budget', 'economy', 'backbench', 'minority'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'calendar_countdown', title: 'The countdown', castSlots: 1, labelSlots: ['date'], propSlots: ['calendar'], topics: ['confidence', 'budget'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'gas_pump', title: 'At the pumps', castSlots: 1, labelSlots: ['price'], propSlots: ['pump'], topics: ['budget', 'economy'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'rowboat', title: 'All in one boat', castSlots: 2, labelSlots: ['boat'], propSlots: ['oars'], topics: ['minority', 'socred', 'backbench'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'tug_of_war', title: 'Tug of war', castSlots: 2, labelSlots: ['rope'], propSlots: [], topics: ['economy', 'minority', 'budget'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'crystal_ball', title: 'The crystal ball', castSlots: 1, labelSlots: ['ball'], propSlots: [], topics: ['confidence', 'economy', 'minority'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'open_door', title: 'The open door', castSlots: 1, labelSlots: ['door'], propSlots: [], topics: ['backbench', 'minority'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'snowball', title: 'The snowball', castSlots: 1, labelSlots: ['snowball'], propSlots: ['hill'], topics: ['budget', 'economy', 'confidence'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'phone_booth', title: 'Long distance', castSlots: 1, labelSlots: ['booth'], propSlots: [], topics: ['socred', 'minority', 'confidence'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'report_card', title: 'The report card', castSlots: 1, labelSlots: ['teacher'], propSlots: ['card'], topics: ['backbench', 'budget', 'economy'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'lifeboat', title: 'The lifeboat', castSlots: 3, labelSlots: ['boat'], propSlots: [], topics: ['confidence', 'minority'], satire: ['sharp', 'savage'] },
  { id: 'boxing_ring', title: 'The ring', castSlots: 2, labelSlots: ['belt'], propSlots: [], topics: ['confidence', 'economy', 'budget'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'house_of_cards', title: 'House of cards', castSlots: 1, labelSlots: ['card'], propSlots: [], topics: ['minority', 'confidence'], satire: ['sharp', 'savage'] },
  { id: 'ship_of_state', title: 'The ship of state', castSlots: 2, labelSlots: ['ship'], propSlots: ['wheel'], topics: ['economy', 'minority', 'budget'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'snakes_and_ladders', title: 'Snakes and ladders', castSlots: 1, labelSlots: ['ladder', 'snake'], propSlots: [], topics: ['backbench', 'minority'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'hockey_faceoff', title: 'The faceoff', castSlots: 2, labelSlots: ['puck'], propSlots: [], topics: ['confidence', 'minority', 'economy'], satire: ['dry', 'sharp', 'savage'] },
  { id: 'canoe_one_paddle', title: 'One paddle', castSlots: 2, labelSlots: ['canoe'], propSlots: ['paddle'], topics: ['minority', 'socred', 'backbench'], satire: ['dry', 'sharp', 'savage'] },
].map((s) => ({ ...s, realSafe: true }));
export const SCENE_IDS = SCENES.map((s) => s.id);

// ---- drawing helpers (viewBox 400 x 300)
const st = `stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`;
const hatch = (id) => `url(#${id}h)`;
function head(who, x, y, w, opts = {}) {
  if (!who) return '';
  const look = who.v === 1 ? who : lookFor(who);
  const real = !!(who.real || String(who.id || '').startsWith('npc_'));
  const svg = renderCaricature(look, { size: w, mode: 'color', bust: false, background: null, expression: opts.expression || 'neutral', real, title: false, idPrefix: uid('ch') });
  return svg.replace('<svg ', `<svg x="${n(x - w / 2)}" y="${n(y - w * 0.62)}" `).replace(/ class="ap-cari"/, ' class="ap-cartoon-head"');
}
/** A small cartoon body. pose: stand | arms_out | pull_left | pull_right | sit | lift | box | row | point */
function body(x, y, s, pose = 'stand', id = 'c') {
  const S = (v) => n(v * s);
  const suit = SUITS[suitIdx++ % Math.max(1, SUITS.length)] || CLOTH.navy;
  const torso = `<path d="M${n(x - 16 * s)} ${n(y)} Q${n(x)} ${n(y - 6 * s)} ${n(x + 16 * s)} ${n(y)} L${n(x + 13 * s)} ${n(y + 38 * s)} L${n(x - 13 * s)} ${n(y + 38 * s)} Z" fill="${suit}" ${st}/><path d="M${n(x)} ${n(y - 2 * s)} L${n(x)} ${n(y + 36 * s)}" ${st} stroke-width="1.2"/><path d="M${n(x + 4 * s)} ${n(y + 2 * s)} L${n(x + 13 * s)} ${n(y + 38 * s)} L${n(x + 4 * s)} ${n(y + 38 * s)} Z" fill="${hatch(id)}"/>`;
  const legs = pose === 'sit'
    ? `<path d="M${n(x - 8 * s)} ${n(y + 38 * s)} L${n(x - 8 * s)} ${n(y + 44 * s)} L${n(x - 26 * s)} ${n(y + 46 * s)} M${n(x + 8 * s)} ${n(y + 38 * s)} L${n(x + 8 * s)} ${n(y + 44 * s)} L${n(x + 26 * s)} ${n(y + 46 * s)}" fill="none" ${st} stroke-width="5"/>`
    : `<path d="M${n(x - 7 * s)} ${n(y + 38 * s)} L${n(x - 9 * s)} ${n(y + 66 * s)} M${n(x + 7 * s)} ${n(y + 38 * s)} L${n(x + 9 * s)} ${n(y + 66 * s)}" fill="none" ${st} stroke-width="5"/><path d="M${n(x - 9 * s)} ${n(y + 66 * s)} l${S(-8)} 0 M${n(x + 9 * s)} ${n(y + 66 * s)} l${S(8)} 0" ${st} stroke-width="4"/>`;
  const A = {
    stand: `M${n(x - 15 * s)} ${n(y + 4 * s)} L${n(x - 20 * s)} ${n(y + 32 * s)} M${n(x + 15 * s)} ${n(y + 4 * s)} L${n(x + 20 * s)} ${n(y + 32 * s)}`,
    arms_out: `M${n(x - 15 * s)} ${n(y + 4 * s)} L${n(x - 44 * s)} ${n(y - 2 * s)} M${n(x + 15 * s)} ${n(y + 4 * s)} L${n(x + 44 * s)} ${n(y - 2 * s)}`,
    pull_left: `M${n(x - 15 * s)} ${n(y + 6 * s)} L${n(x - 36 * s)} ${n(y + 16 * s)} M${n(x + 15 * s)} ${n(y + 6 * s)} L${n(x - 30 * s)} ${n(y + 20 * s)}`,
    pull_right: `M${n(x + 15 * s)} ${n(y + 6 * s)} L${n(x + 36 * s)} ${n(y + 16 * s)} M${n(x - 15 * s)} ${n(y + 6 * s)} L${n(x + 30 * s)} ${n(y + 20 * s)}`,
    sit: `M${n(x - 15 * s)} ${n(y + 4 * s)} L${n(x - 18 * s)} ${n(y + 30 * s)} M${n(x + 15 * s)} ${n(y + 4 * s)} L${n(x + 18 * s)} ${n(y + 30 * s)}`,
    lift: `M${n(x - 15 * s)} ${n(y + 4 * s)} L${n(x - 20 * s)} ${n(y - 26 * s)} M${n(x + 15 * s)} ${n(y + 4 * s)} L${n(x + 20 * s)} ${n(y - 26 * s)}`,
    box: `M${n(x - 15 * s)} ${n(y + 4 * s)} L${n(x - 6 * s)} ${n(y + 16 * s)} L${n(x - 2 * s)} ${n(y - 4 * s)} M${n(x + 15 * s)} ${n(y + 4 * s)} L${n(x + 24 * s)} ${n(y + 8 * s)} L${n(x + 30 * s)} ${n(y - 8 * s)}`,
    row: `M${n(x - 15 * s)} ${n(y + 6 * s)} L${n(x - 30 * s)} ${n(y + 24 * s)} M${n(x + 15 * s)} ${n(y + 6 * s)} L${n(x + 30 * s)} ${n(y + 24 * s)}`,
    point: `M${n(x - 15 * s)} ${n(y + 4 * s)} L${n(x - 20 * s)} ${n(y + 32 * s)} M${n(x + 15 * s)} ${n(y + 4 * s)} L${n(x + 42 * s)} ${n(y - 10 * s)}`,
  };
  return `<g class="ap-cbody">${legs}<path d="${A[pose] || A.stand}" fill="none" ${st} stroke-width="4.5"/>${torso}</g>`;
}
function tag(x, y, text, rot = 0) {
  if (!text) return '';
  const t = String(text).toUpperCase().slice(0, 28);
  const w = Math.max(40, t.length * 7.2 + 14);
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${rot})"><rect x="${n(-w / 2)}" y="-10" width="${n(w)}" height="20" rx="2" fill="${CREAM}" ${st} stroke-width="1.6"/><text text-anchor="middle" y="5" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-size="12" font-weight="600" fill="${INK}" letter-spacing="0.5">${esc(t)}</text></g>`;
}
const ground = (y, x0 = 0, x1 = 400) => `<path d="M${x0} ${y} H${x1}" ${st}/>` + Array.from({ length: 14 }, (_, i) => `<path d="M${x0 + 10 + i * ((x1 - x0) / 14)} ${y + 4} l-6 6" ${st} stroke-width="1"/>`).join('');

const DRAW = {
  tightrope(c, L) {
    return `<path d="M0 120 Q200 150 400 120" ${st}/><path d="M20 120 V300 M380 120 V300" ${st} stroke-width="5"/>`
      + `<path d="M110 176 L290 142" ${st} stroke-width="3"/>` + body(200, 160, 1, 'arms_out') + head(c[0], 200, 150, 78)
      + tag(80, 100, L.rope) + `<path d="M60 290 Q200 250 340 290" fill="none" ${st} stroke-dasharray="6 5"/><text x="200" y="285" text-anchor="middle" font-size="11" font-family="Courier Prime, monospace" fill="${INK}">(no net)</text>`;
  },
  seesaw(c, L) {
    return ground(270) + `<path d="M170 270 L200 222 L230 270 Z" fill="${hatch('c')}" ${st}/><path d="M50 238 L350 206" ${st} stroke-width="6"/>`
      + body(95, 172, 0.85, 'sit') + head(c[0], 95, 163, 64) + body(305, 150, 0.85, 'sit') + head(c[1], 305, 141, 64) + tag(200, 252, L.fulcrum);
  },
  budget_axe(c, L) {
    return ground(270) + `<rect x="230" y="232" width="120" height="38" rx="16" fill="${CREAM}" ${st}/><ellipse cx="350" cy="251" rx="10" ry="19" fill="${hatch('c')}" ${st}/>`
      + body(150, 168, 1, 'lift') + head(c[0], 150, 158, 76) + `<path d="M130 116 L196 54" ${st} stroke-width="5"/><path d="M186 40 Q222 52 206 82 L190 66 Z" fill="${CREAM}" ${st}/>` + tag(210, 30, L.axe, -8) + tag(290, 220, L.log || 'programs');
  },
  the_long_wait(c, L) {
    return ground(270) + `<rect x="250" y="70" width="90" height="200" fill="${CREAM}" ${st}/><circle cx="330" cy="170" r="4" fill="${INK}"/>` + tag(295, 100, L.door || 'PMO')
      + `<path d="M40 228 H220 M60 228 V270 M200 228 V270" ${st} stroke-width="4"/>` + body(130, 170, 0.9, 'sit') + head(c[0], 130, 160, 70, { expression: 'worried' })
      + `<g font-family="Courier Prime, monospace" font-size="11" fill="${INK}"><text x="40" y="60">Week 1</text><text x="40" y="78">Week 9</text><text x="40" y="96">Week 23...</text></g>`;
  },
  hot_potato(c, L) {
    return ground(270) + body(110, 172, 0.95, 'pull_right') + head(c[0], 110, 162, 70, { expression: 'worried' }) + body(290, 172, 0.95, 'pull_left') + head(c[1], 290, 162, 70, { expression: 'worried' })
      + `<ellipse cx="200" cy="150" rx="22" ry="15" fill="${CREAM}" ${st}/><path d="M188 128 q4 -10 0 -18 M200 126 q4 -10 0 -18 M212 128 q4 -10 0 -18" fill="none" ${st} stroke-width="1.4"/>` + tag(200, 186, L.potato);
  },
  calendar_countdown(c, L) {
    return ground(270) + `<rect x="220" y="50" width="140" height="160" fill="${CREAM}" ${st}/><rect x="220" y="50" width="140" height="34" fill="${hatch('c')}" ${st}/><text x="290" y="160" text-anchor="middle" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-size="72" font-weight="700" fill="${INK}">13</text>` + tag(290, 230, L.date)
      + body(120, 172, 1, 'point') + head(c[0], 120, 162, 76);
  },
  gas_pump(c, L) {
    return ground(270) + `<rect x="250" y="100" width="70" height="170" rx="6" fill="${CREAM}" ${st}/><rect x="260" y="115" width="50" height="40" fill="${hatch('c')}" ${st}/><path d="M320 150 Q350 150 350 200 L350 230" fill="none" ${st} stroke-width="4"/>` + tag(285, 82, L.price || '18¢')
      + body(150, 170, 1, 'point') + head(c[0], 150, 160, 76, { expression: 'grin' });
  },
  rowboat(c, L) {
    return `<path d="M0 240 Q50 230 100 240 T200 240 T300 240 T400 240" fill="none" ${st}/><path d="M60 214 Q200 280 340 214 Z" fill="${CREAM}" ${st}/>` + tag(200, 236, L.boat)
      + body(140, 160, 0.8, 'row') + head(c[0], 140, 152, 62) + body(260, 160, 0.8, 'lift') + head(c[1], 260, 152, 62, { expression: 'worried' })
      + `<path d="M110 186 L60 236 M170 186 L222 236" ${st} stroke-width="3"/>`;
  },
  tug_of_war(c, L) {
    return ground(270) + `<path d="M70 196 Q200 214 330 196" fill="none" ${st} stroke-width="4"/>` + `<path d="M196 196 V214" ${st}/>` + tag(200, 230, L.rope)
      + body(90, 166, 0.9, 'pull_right') + head(c[0], 84, 156, 70, { expression: 'frown' }) + body(310, 166, 0.9, 'pull_left') + head(c[1], 316, 156, 70, { expression: 'frown' });
  },
  crystal_ball(c, L) {
    return `<rect x="150" y="236" width="140" height="34" fill="${CREAM}" ${st}/><circle cx="220" cy="200" r="38" fill="${CREAM}" ${st}/><path d="M198 186 q10 -18 26 -12" fill="none" ${st} stroke-width="1.4"/>` + tag(220, 200, L.ball)
      + body(110, 170, 1, 'point') + head(c[0], 110, 160, 76);
  },
  open_door(c, L) {
    return ground(270) + `<rect x="240" y="60" width="100" height="210" fill="${CREAM}" ${st}/><path d="M240 60 L200 80 L200 250 L240 270" fill="${hatch('c')}" ${st}/>` + tag(290, 92, L.door)
      + body(120, 170, 1, 'stand') + head(c[0], 120, 160, 76, { expression: 'worried' });
  },
  snowball(c, L) {
    return `<path d="M0 280 L400 140" ${st}/><circle cx="250" cy="152" r="44" fill="${CREAM}" ${st}/>` + tag(250, 152, L.snowball)
      + body(165, 172, 0.95, 'pull_right') + head(c[0], 160, 162, 70, { expression: 'worried' });
  },
  phone_booth(c, L) {
    return ground(270) + `<rect x="130" y="40" width="140" height="230" fill="${CREAM}" ${st}/><rect x="146" y="70" width="108" height="140" fill="none" ${st} stroke-width="1.4"/>` + tag(200, 30, L.booth || 'TELEPHONE')
      + body(200, 170, 0.9, 'point') + head(c[0], 200, 160, 72) + `<path d="M240 130 q10 -6 14 6" fill="none" ${st}/>`;
  },
  report_card(c, L) {
    return ground(270) + `<rect x="220" y="80" width="140" height="150" fill="${CREAM}" ${st}/><g font-family="Courier Prime, monospace" font-size="12" fill="${INK}"><text x="232" y="104">REPORT CARD</text><text x="232" y="130">Economics ... C</text><text x="232" y="150">Arithmetic .. D</text><text x="232" y="170">Diplomacy ... B</text><text x="232" y="196">Conduct ..... ?</text></g>` + tag(290, 246, L.teacher)
      + body(120, 172, 1, 'stand') + head(c[0], 120, 162, 76, { expression: 'worried' });
  },
  lifeboat(c, L) {
    return `<path d="M0 240 Q50 228 100 240 T200 240 T300 240 T400 240" fill="none" ${st}/><path d="M40 210 Q200 290 360 210 Z" fill="${CREAM}" ${st}/>` + tag(200, 232, L.boat)
      + [0, 1, 2].map((i) => (c[i] ? body(110 + i * 90, 160, 0.7, i === 1 ? 'lift' : 'stand') + head(c[i], 110 + i * 90, 152, 58, { expression: 'worried' }) : '')).join('');
  },
  boxing_ring(c, L) {
    return `<path d="M20 270 H380 M20 270 V170 M380 270 V170 M20 190 H380 M20 220 H380" ${st}/>`
      + body(130, 168, 0.95, 'box') + head(c[0], 130, 158, 72, { expression: 'frown' }) + body(270, 168, 0.95, 'box') + head(c[1], 270, 158, 72, { expression: 'frown' }) + tag(200, 70, L.belt || 'TITLE');
  },
  house_of_cards(c, L) {
    let cards = '';
    [[150, 230], [190, 230], [230, 230], [170, 190], [210, 190], [190, 150]].forEach(([x, y], i) => { cards += `<path d="M${x} ${y + 40} L${x + 16} ${y} L${x + 32} ${y + 40}" fill="none" ${st}/>${i === 5 ? '' : ''}`; });
    return ground(270) + cards + `<path d="M150 230 H264 M170 190 H244" ${st}/>` + tag(206, 130, L.card) + body(330, 170, 0.9, 'point') + head(c[0], 330, 160, 70, { expression: 'worried' });
  },
  ship_of_state(c, L) {
    return `<path d="M0 250 Q50 238 100 250 T200 250 T300 250 T400 250" fill="none" ${st}/><path d="M40 210 L360 210 L320 250 L80 250 Z" fill="${CREAM}" ${st}/><path d="M200 210 V60 M200 70 L300 120 L200 170" fill="none" ${st}/>` + tag(200, 230, L.ship)
      + `<circle cx="120" cy="190" r="18" fill="none" ${st}/>` + body(120, 150, 0.75, 'lift') + head(c[0], 120, 142, 60) + (c[1] ? body(270, 150, 0.75, 'point') + head(c[1], 270, 142, 60, { expression: 'smug' }) : '');
  },
  snakes_and_ladders(c, L) {
    let grid = '';
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) grid += `<rect x="${60 + i * 56}" y="${20 + j * 50}" width="56" height="50" fill="${(i + j) % 2 ? '#fff' : hatch('c')}" ${st} stroke-width="1"/>`;
    return grid + `<path d="M110 260 L170 40 M130 260 L190 40" ${st} stroke-width="3"/>` + Array.from({ length: 8 }, (_, i) => `<path d="M${n(113 + i * 7.6)} ${n(232 - i * 27.5)} H${n(133 + i * 7.6)}" ${st} stroke-width="2"/>`).join('')
      + `<path d="M290 50 C340 90 230 130 290 170 S240 240 300 260" fill="none" ${st} stroke-width="8"/>` + tag(140, 30, L.ladder) + tag(300, 280, L.snake) + body(230, 150, 0.7, 'stand') + head(c[0], 230, 142, 60, { expression: 'worried' });
  },
  hockey_faceoff(c, L) {
    return `<ellipse cx="200" cy="250" rx="180" ry="30" fill="none" ${st}/><circle cx="200" cy="250" r="22" fill="none" ${st} stroke-width="1.4"/><ellipse cx="200" cy="250" rx="7" ry="3" fill="${INK}"/>` + tag(200, 286, L.puck)
      + body(120, 162, 0.9, 'pull_right') + head(c[0], 120, 152, 70, { expression: 'frown' }) + `<path d="M150 190 L196 240 L210 240" fill="none" ${st} stroke-width="4"/>`
      + body(280, 162, 0.9, 'pull_left') + head(c[1], 280, 152, 70, { expression: 'frown' }) + `<path d="M250 190 L204 240 L190 240" fill="none" ${st} stroke-width="4"/>`;
  },
  canoe_one_paddle(c, L) {
    return `<path d="M0 246 Q50 236 100 246 T200 246 T300 246 T400 246" fill="none" ${st}/><path d="M40 226 Q200 262 360 226 Q200 246 40 226 Z" fill="${CREAM}" ${st}/>` + tag(200, 268, L.canoe)
      + body(120, 168, 0.75, 'row') + head(c[0], 120, 160, 58) + `<path d="M96 186 L70 250" ${st} stroke-width="3"/><ellipse cx="68" cy="254" rx="5" ry="11" fill="${CREAM}" ${st}/>`
      + body(280, 168, 0.75, 'stand') + head(c[1], 280, 160, 58, { expression: 'smug' });
  },
};

/**
 * cartoon(cartoonView, { width, mode: 'caricature' }) -> svg
 * cartoonView (ARCH §8.2): { sceneId, cast: [{who, label}], props, caption, outletName, signature }.
 * Always caricatures (pen-and-ink), even in Photos mode.
 */
export function cartoon(view, opts = {}) {
  const v = view || {};
  const scene = SCENES.find((s) => s.id === v.sceneId) || SCENES[0];
  const cast = (v.cast || []).map((c) => c && (c.who || c)).filter(Boolean);
  const labels = {};
  const castLabels = (v.cast || []).map((c) => c && c.label).filter(Boolean);
  scene.labelSlots.forEach((slot, i) => { labels[slot] = (v.labels && v.labels[slot]) || castLabels[i] || (v.props && v.props[slot]) || ''; });
  const id = uid('ct') + hash(JSON.stringify([scene.id, cast.map((c) => c.id || c.name)])).toString(36);
  const W = opts.width || 400;
  const caption = v.caption || '';
  const capLines = wrap(caption, 52);
  const H = 300 + 18 + capLines.length * 17 + 10;
  const sig = v.signature || SIGS[hash(String(v.outletName || '')) % SIGS.length];
  SUITS = cast.map((c) => CLOTH[(c.v === 1 ? c : lookFor(c)).outfitColor] || CLOTH.navy); suitIdx = 0;
  const inner = (DRAW[scene.id] || DRAW.tightrope)(cast, labels).replace(/url\(#ch\)/g, `url(#${id}h)`);
  const t = `Editorial cartoon${v.outletName ? ' from ' + v.outletName : ''}: ${scene.title}. ${caption}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 ${H}" width="${W}" height="${Math.round((W * H) / 400)}" class="ap-cartoon" role="img" aria-label="${esc(t)}"><title>${esc(t)}</title>`
    + `<defs><pattern id="${id}h" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="${ACCENT}"/></pattern><clipPath id="${id}k"><rect x="4" y="4" width="392" height="292"/></clipPath></defs>`
    + `<rect width="400" height="${H}" fill="${PAPER}"/>`
    + `<g clip-path="url(#${id}k)"><rect x="4" y="4" width="392" height="292" fill="#a9cfe0"/>`
    + Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; const b = a + Math.PI / 24; return `<path d="M330 70 L${n(330 + Math.cos(a) * 520)} ${n(70 + Math.sin(a) * 520)} L${n(330 + Math.cos(b) * 520)} ${n(70 + Math.sin(b) * 520)} Z" fill="#c4dfe9"/>`; }).join('')
    + `<circle cx="330" cy="70" r="34" fill="#f6c453"/><circle cx="330" cy="70" r="34" fill="none" stroke="#e9a93a" stroke-width="4"/><path d="M4 236 H396 V296 H4 Z" fill="#cfe0b4" opacity="0.7"/></g>`
    + `<rect x="4" y="4" width="392" height="292" fill="none" stroke="${INK}" stroke-width="3"/>`
    + `<g class="ap-cartoon-art">${inner}</g>`
    + `<text x="388" y="290" text-anchor="end" font-family="'Courier Prime', monospace" font-style="italic" font-size="12" fill="${INK}">${esc(sig)}</text>`
    + capLines.map((l, i) => `<text x="200" y="${318 + i * 17}" text-anchor="middle" font-family="Newsreader, Georgia, serif" font-style="italic" font-size="15" fill="${INK}">${esc(l)}</text>`).join('')
    + `</svg>`;
}

// Invented cartoonists' signatures, one per paper (chosen by the outlet's name).
const SIGS = ['by "Kip"', '— Dunphy', 'Marcotte ’79', '— Halloran', 'Sid B.', 'Lafleche', '— Tibbs', 'Moreau ’79'];

function wrap(text, max) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > max) { if (cur) lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}
