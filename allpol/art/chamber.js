// The House of Commons chamber, Centre Block, 1979 (ARCH §9.5; research chamber-1979.md §10), top-down: the
// Speaker in the Chair, the Table and Clerks, the Mace (crown to the government), facing green benches, galleries,
// the Bar. Plan units: a across (0 west..600 east), b down the room (0 Speaker..900 door). Landscape (default)
// turns it 90° anticlockwise: Speaker left, government (his right) along the bottom. Never mirrored. Seating
// follows the research fill rule; the exact 1979 chart is plausible, not verified [D].
import { esc, n, hash, PARTY } from './util.js';
import { renderCaricature } from './caricature.js';
import { lookFor } from './faces.js';

const ROWS = 6, PER_ROW = 26, SIDE_CAP = ROWS * PER_ROW;
const C = {
  wall: '#cdbb94', wallLine: '#a8946a', gallery: '#24472f', carpet: '#2e5b3c', aisle: '#356846', oak: '#8a5a2b',
  oakDark: '#5c3a18', oakLight: '#a77543', brass: '#c9a23a', cream: '#f4ebd0', gown: '#17171c', ink: '#141820',
};
const HEAD = ['#2a1d14', '#4a3222', '#6b4a2e', '#8d8d8d', '#bfbfbf', '#1b1b1b', '#7a4a26', '#a77b4f'];

/** Chair centre of seat k (1 = nearest the Speaker) in row r (1 = front) on a side, in plan units. */
function seatPlan(side, r, k) {
  const b = 130 + (k - 0.5) * 25 + (k > 14 ? 10 : 0);
  const a = side === 'government' ? 221 - (r - 1) * 32 - 22.5 : 379 + (r - 1) * 32 + 22.5;
  return [a, b];
}

/**
 * Lay members out on the benches. Returns Map(mpId -> {side, row, k}) for every non-Speaker seat in `seats`.
 * Parties fill blocks column-major (seat 1 to 26, rows 1 to 6 within a column), each new party starting a fresh
 * column. Within a block the first member (the leader) takes row 1 at seat 11 (the largest party on each side)
 * or the block's first column; the rest fill outward by row then distance from that anchor. Overflow beyond a
 * side's 156 places takes the far end of the other side.
 */
export function layoutSeats(seats) {
  const out = new Map();
  const free = { government: new Set(), opposition: new Set() };
  for (const side of ['government', 'opposition']) for (let k = 1; k <= PER_ROW; k++) for (let r = 1; r <= ROWS; r++) free[side].add(r * 100 + k);
  const overflow = [];
  for (const side of ['government', 'opposition']) {
    const list = seats.filter((s) => s.side === side);
    const parties = [];
    for (const s of list) { let p = parties.find((x) => x.party === (s.party || 'OTH')); if (!p) parties.push(p = { party: s.party || 'OTH', members: [] }); p.members.push(s); }
    let col = 1;
    parties.forEach((p, pi) => {
      const need = p.members.length;
      const block = [];
      for (let k = col; k <= PER_ROW && block.length < need; k++) for (let r = 1; r <= ROWS && block.length < need; r++) block.push([r, k]);
      const lastCol = block.length ? block[block.length - 1][1] : col - 1;
      col = lastCol + 1;
      const anchor = pi === 0 ? Math.min(11, Math.max(block[0] ? block[0][1] : 1, lastCol)) : (block[0] ? block[0][1] : 1);
      block.sort((x, y) => x[0] - y[0] || Math.abs(x[1] - anchor) - Math.abs(y[1] - anchor) || (x[1] > anchor) - (y[1] > anchor) || x[1] - y[1]);
      p.members.forEach((m, i) => {
        const slot = block[i];
        if (!slot) { overflow.push([m, side]); return; }
        free[side].delete(slot[0] * 100 + slot[1]);
        out.set(m.mpId, { side, row: slot[0], k: slot[1] });
      });
    });
  }
  for (const [m, side] of overflow) {
    const order = [side, side === 'government' ? 'opposition' : 'government'];
    let placed = false;
    for (const sd of order) {
      const cand = [...free[sd]].sort((x, y) => (y % 100) - (x % 100) || Math.floor(y / 100) - Math.floor(x / 100));
      if (cand.length) { const c = cand[0]; free[sd].delete(c); out.set(m.mpId, { side: sd, row: Math.floor(c / 100), k: c % 100, overflow: true }); placed = true; break; }
    }
    if (!placed) out.set(m.mpId, null);
  }
  out.free = free;
  return out;
}

/**
 * chamber(chamberView, { highlight?, showStanding?, names?: {mpId: name}, title?, orientation?: 'landscape'|'portrait',
 *   committee?: bool, size? }) -> svg
 * Each member's seat: <g class="ap-seat" data-mp data-party data-side data-row data-seat>; the Speaker's seat has
 * data-side="speaker". animateDivision() stands them row by row and fills [data-count="yeas"|"nays"] and the
 * .ap-division-banner.
 */
export function chamber(view, opts = {}) {
  const v = view || {};
  const seats = v.seats || [];
  const land = opts.orientation !== 'portrait';
  const W = land ? 900 : 600, H = land ? 600 : 900;
  // plan -> screen
  const P = (a, b) => (land ? [b, 600 - a] : [a, b]);
  const box = (a0, a1, b0, b1) => { const [x0, y0] = P(a0, b0), [x1, y1] = P(a1, b1); return { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }; };
  const rect = (a0, a1, b0, b1, attrs) => { const r = box(a0, a1, b0, b1); return `<rect x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" ${attrs}/>`; };
  const at = (a, b) => { const [x, y] = P(a, b); return `${n(x)} ${n(y)}`; };
  const text = (a, b, t, attrs = '', rot = 0) => { const [x, y] = P(a, b); return `<text transform="translate(${n(x)} ${n(y)})${rot ? ` rotate(${rot})` : ''}" ${attrs}>${esc(t)}</text>`; };
  const uid = 'ch' + hash(JSON.stringify(seats.map((s) => s.mpId)) + land).toString(36);

  const speakerSeat = seats.find((s) => s.side === 'speaker') || null;
  const lay = layoutSeats(seats.filter((s) => s.side === 'government' || s.side === 'opposition'));
  const standing = opts.showStanding && v.division ? standingSet(v.division) : null;
  const names = opts.names || {};
  const sideName = { government: 'government side', opposition: 'opposition side' };
  const rowName = (r) => (r === 1 ? 'front row' : ['', 'front', 'second', 'third', 'fourth', 'fifth', 'back'][r] + ' row');

  const L = [];
  // 1. room: wall, side galleries, carpet with a faint lattice
  L.push(`<defs><pattern id="${uid}-lat" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H24M0 0V24" stroke="#fff" stroke-width="1" opacity="0.06"/></pattern>`
    + `<pattern id="${uid}-hx" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V4" stroke="${C.cream}" stroke-width="1.4"/></pattern></defs>`);
  L.push(`<rect width="${W}" height="${H}" fill="${C.wall}"/>`);
  L.push(rect(10, 590, 10, 890, `fill="${C.gallery}"`));
  L.push(rect(28, 572, 30, 870, `fill="${C.carpet}"`) + rect(28, 572, 30, 870, `fill="url(#${uid}-lat)"`));
  // stained-glass windows, six to a long wall
  const jewel = ['#7a2b3a', '#2b4f7a', '#8a6a1c', '#2b6a4f', '#5a2b7a', '#7a4a1c'];
  for (let i = 0; i < 6; i++) {
    const b = 150 + i * 120;
    for (const a0 of [1.5, 590.5]) L.push(rect(a0, a0 + 8, b - 18, b + 18, `rx="3" fill="${jewel[i]}" stroke="${C.wallLine}" stroke-width="1.2" opacity="0.85"`));
  }
  // gallery balustrades along the long walls
  L.push(rect(26, 28, 30, 870, `fill="${C.brass}" opacity="0.5"`) + rect(572, 574, 30, 870, `fill="${C.brass}" opacity="0.5"`));
  // end galleries: press gallery over the Speaker (north), the Speaker's gallery at the door (south)
  L.push(rect(28, 572, 10, 30, `fill="#1c3a26"`) + rect(28, 572, 870, 890, `fill="#1c3a26"`));
  const lab = `font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-size="10" letter-spacing="2" fill="${C.cream}" text-anchor="middle"`;
  // the room's own labels are drawn small in the plan, so they are hidden there and set as the HTML key under it
  L.push(text(300, 23, 'PRESS GALLERY', lab, land ? -90 : 0).replace('<text', '<text class="ap-ch-lab"'));
  L.push(text(300, 883, "SPEAKER'S GALLERY", lab, land ? -90 : 0).replace('<text', '<text class="ap-ch-lab"'));
  // side labels, in the side galleries (players will not know the convention)
  const side = `font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-size="11" font-weight="700" letter-spacing="2.4" text-anchor="middle"`;
  L.push(text(18, 470, "GOVERNMENT · SPEAKER'S RIGHT", `${side} fill="#f6d27a"`, land ? 0 : -90).replace('<text', '<text class="ap-ch-lab" dominant-baseline="middle"'));
  L.push(text(582, 470, "OPPOSITION · SPEAKER'S LEFT", `${side} fill="#f6d27a"`, land ? 0 : 90).replace('<text', '<text class="ap-ch-lab" dominant-baseline="middle"'));
  // main door in the south wall
  L.push(rect(280, 320, 890, 900, `fill="#3a2815"`));
  // 2. aisle runner, from the dais to the Bar
  L.push(rect(225, 375, 112, 812, `fill="${C.aisle}"`));
  // 3. the Speaker's dais and chair
  for (let i = 0; i < 3; i++) L.push(rect(255 - i * 4, 345 + i * 4, 40 + i * 2, 112 + i * 4, `rx="3" fill="${['#b48a55', '#a07644', '#8c6436'][i]}"`).replace('<rect', '<rect class="ap-dais"'));
  L.push(rect(266, 334, 34, 104, `rx="4" fill="#5b3a1c" stroke="${C.brass}" stroke-width="1.5"`));
  L.push(rect(270, 330, 46, 100, `rx="3" fill="${opts.committee ? 'none' : '#2f6b45'}" stroke="${opts.committee ? C.cream : '#1d4a2f'}" stroke-width="${opts.committee ? 1.5 : 1}"${opts.committee ? ' stroke-dasharray="3 2"' : ''}`));
  L.push(`<circle cx="${P(300, 40)[0]}" cy="${P(300, 40)[1]}" r="9" fill="${C.brass}" stroke="#7a5a12" stroke-width="1.2"/><circle cx="${P(300, 40)[0]}" cy="${P(300, 40)[1]}" r="4" fill="#7a2b3a"/>`);
  // the Speaker, in the black gown with white bands
  if (!opts.committee && v.speaker) {
    const look = { ...lookFor(v.speaker), outfit: 'gown', outfitColor: 'black', tie: 'none', prop: 'none' };
    const fig = renderCaricature(look, { size: 52, crop: false, bust: true, background: null, label: false, title: false, idPrefix: uid + 'sp', expression: 'neutral' });
    const [cx, cy] = P(300, 74);
    L.push(`<g class="ap-speaker" transform="translate(${n(cx - 26)} ${n(cy - 33)})">${fig.replace(/^<svg /, '<svg x="0" y="0" ')}</g>`);
  } else if (!opts.committee) {
    L.push(figure(P(300, 74), C.gown, 9));
  }
  const spk = speakerSeat ? (v.speaker && v.speaker.name ? v.speaker.name : names[speakerSeat.mpId] || '') : '';
  L.push(rect(246, 354, 116.5, 129, `rx="2" fill="#1c3a26"`)); // the label's own plate: gold lettering never stands on the oak of the dais
  L.push(text(300, 124, opts.committee ? 'IN COMMITTEE' : (v.speaker && v.speaker.gender === 'f' ? 'MADAM SPEAKER' : 'MR. SPEAKER'),
    `font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-size="9" letter-spacing="1.6" fill="#f6d27a" text-anchor="middle"`, land ? -90 : 0).replace('<text', '<text class="ap-speaker-label ap-ch-lab"'));
  // pages on the dais steps
  for (const a of [244, 356]) for (const b of [104, 118]) L.push(figure(P(a, b), '#1f2a44', 5.5, true));
  // 4. the Table, with the Clerk and four Clerks-at-the-Table
  L.push(rect(262, 338, 132, 250, `rx="3" fill="${C.oak}" stroke="${C.oakDark}" stroke-width="2"`).replace('<rect', '<rect class="ap-table-of-house"'));
  L.push(rect(270, 330, 140, 242, `rx="2" fill="#6e4520"`));
  for (const [a, b] of [[300, 128], [254, 165], [254, 205], [346, 165], [346, 205]]) L.push(figure(P(a, b), C.gown, a === 300 ? 7.5 : 6.5, false, true));
  // papers and books on the Table
  for (const [a, b, c] of [[284, 160, '#efe6cf'], [316, 176, '#efe6cf'], [292, 196, '#7a2b3a'], [308, 214, '#2b4f7a']]) L.push(rect(a - 6, a + 6, b - 5, b + 5, `fill="${c}" opacity="0.9"`));
  // the Mace: crosswise on the Table, crown at the government (west) end; under the Table in committee
  const maceB = opts.committee ? 258 : 238;
  const [m0x, m0y] = P(276, maceB), [m1x, m1y] = P(330, maceB);
  L.push(`<g class="ap-mace"${opts.committee ? ' opacity="0.45"' : ''}><path d="M${n(m0x)} ${n(m0y)} L${n(m1x)} ${n(m1y)}" stroke="${C.brass}" stroke-width="3.4" stroke-linecap="round"${opts.committee ? ' stroke-dasharray="4 2"' : ''}/>`
    + `<circle cx="${n(m0x)}" cy="${n(m0y)}" r="6.5" fill="#e3b54a" stroke="#7a5a12" stroke-width="1.2"/><path d="M${at(268, maceB - 4)} L${at(264, maceB)} L${at(268, maceB + 4)}" fill="none" stroke="#7a5a12" stroke-width="1.4"/>`
    + `<circle cx="${n(m1x)}" cy="${n(m1y)}" r="2.6" fill="#e3b54a"/></g>`);
  // 5. benches: desks per row segment, then the seats
  for (const sd of ['government', 'opposition']) {
    for (let r = 1; r <= ROWS; r++) {
      const fill = mixHex(C.oak, '#c8a070', (r - 1) * 0.07);
      const [a0, a1] = sd === 'government' ? [221 - (r - 1) * 32 - 17, 221 - (r - 1) * 32] : [379 + (r - 1) * 32, 379 + (r - 1) * 32 + 17];
      for (const [b0, b1] of [[130, 480], [490, 790]]) L.push(rect(a0, a1, b0, b1, `rx="3" fill="${fill}" stroke="${C.oakDark}" stroke-width="1.2"`));
    }
  }
  // empty places, outline only
  for (const sd of ['government', 'opposition']) for (const key of lay.free[sd]) {
    const [a, b] = seatPlan(sd, Math.floor(key / 100), key % 100);
    const [x, y] = P(a, b);
    L.push(`<rect class="ap-empty" x="${n(x - (land ? 8 : 5.5))}" y="${n(y - (land ? 5.5 : 8))}" width="${land ? 16 : 11}" height="${land ? 11 : 16}" rx="3" fill="none" stroke="${C.cream}" stroke-width="0.8" opacity="0.35"/>`);
  }
  const seatG = [];
  const badgeOff = (sd) => { const da = sd === 'government' ? 14 : -14; return land ? [0, -da] : [da, 0]; };
  const yes = (dx, dy) => `<g class="ap-yes" transform="translate(${n(dx)} ${n(dy)})"><circle r="4.6" fill="${C.cream}" stroke="${C.ink}" stroke-width="0.8"/><path d="M-2.4 0.2 L-0.6 2 L2.6 -2" fill="none" stroke="${C.ink}" stroke-width="1.5" stroke-linecap="round"/></g>`;
  const no = (dx, dy) => `<g class="ap-no" transform="translate(${n(dx)} ${n(dy)})"><circle r="4.6" fill="${C.ink}" stroke="${C.cream}" stroke-width="0.8"/><path d="M-2 -2 L2 2 M2 -2 L-2 2" stroke="${C.cream}" stroke-width="1.5" stroke-linecap="round"/></g>`;
  let meAt = null;
  for (const s of seats) {
    if (s.side === 'speaker') continue;
    const pos = lay.get(s.mpId);
    if (!pos) continue;
    const [a, b] = seatPlan(pos.side, pos.row, pos.k);
    const [x, y] = P(a, b);
    const col = PARTY[s.party] ? PARTY[s.party].color : '#7d8696';
    const me = s.isPlayer || (opts.highlight && opts.highlight === s.mpId);
    if (me) meAt = { x, y, side: pos.side };
    const st = standing ? standing.get(s.mpId) : null;
    const name = names[s.mpId];
    const label = `${name ? name + ', ' : ''}${PARTY[s.party] ? PARTY[s.party].tag : s.party || 'Independent'}, ${rowName(pos.row)}, seat ${pos.k}, ${sideName[pos.side]}${me ? ' (you)' : ''}`;
    const [bx, by] = badgeOff(pos.side);
    const w = land ? 16 : 11, h = land ? 11 : 16;
    seatG.push(`<g class="ap-seat${me ? ' is-me' : ''}${st ? ' is-standing is-counted is-' + st : ''}" data-mp="${esc(s.mpId || '')}" data-party="${esc(s.party || '')}" data-side="${esc(s.side)}" data-row="${esc(s.row != null ? s.row : pos.row)}" data-seat="${pos.side === 'government' ? 'gov' : 'opp'}-${pos.row}-${pos.k}" transform="translate(${n(x)} ${n(y)})">`
      + `<rect class="ap-chair" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="3" fill="${col}" stroke="${C.cream}" stroke-width="1.2"/>`
      + (s.party === 'SC' ? `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="3" fill="url(#${uid}-hx)" opacity="0.55"/>` : '')
      + `<circle class="ap-member" r="3.7" fill="${HEAD[hash(s.mpId || '') % HEAD.length]}" stroke="${C.ink}" stroke-width="0.8"/>`
      + yes(bx, by).replace('class="ap-yes"', `class="ap-yes" opacity="${st === 'yea' ? 1 : 0}"`)
      + no(bx, by).replace('class="ap-no"', `class="ap-no" opacity="${st === 'nay' ? 1 : 0}"`)
      + `<title>${esc(label)}</title></g>`);
  }
  // the Speaker's own seat element, for animation and tests (votes only to break a tie)
  if (speakerSeat) {
    const [x, y] = P(300, 108);
    seatG.push(`<g class="ap-seat ap-seat--speaker" data-mp="${esc(speakerSeat.mpId || '')}" data-party="${esc(speakerSeat.party || '')}" data-side="speaker" data-row="0" transform="translate(${n(x)} ${n(y)})"><circle class="ap-member" r="2.5" fill="${C.brass}" opacity="0"/><title>${esc((spk ? spk + ', ' : '') + 'the Speaker (votes only to break a tie)')}</title></g>`);
  }
  L.push(`<g class="ap-benches">${seatG.join('')}</g>`);
  // 6. the Bar, the Sergeant-at-Arms
  const [b0x, b0y] = P(225, 800), [b1x, b1y] = P(375, 800);
  L.push(`<path d="M${n(b0x)} ${n(b0y)} L${n(b1x)} ${n(b1y)}" stroke="#b8913a" stroke-width="3.5"/><circle cx="${n(b0x)}" cy="${n(b0y)}" r="3.5" fill="#b8913a"/><circle cx="${n(b1x)}" cy="${n(b1y)}" r="3.5" fill="#b8913a"/>`);
  L.push(figure(P(300, 826), C.gown, 7, false, false, true));
  const small = `font-family="Archivo, Arial, sans-serif" font-size="8.5" fill="${C.cream}" text-anchor="middle"`;
  L.push(text(300, 846, 'SERGEANT-AT-ARMS', small, land ? -90 : 0).replace('<text', '<text class="ap-ch-lab"'));
  L.push(text(300, 812, 'THE BAR', small, land ? -90 : 0).replace('<text', '<text class="ap-ch-lab"'));
  L.push(text(300, 262, opts.committee ? 'MACE BELOW THE TABLE' : 'THE TABLE · THE MACE', small, land ? -90 : 0).replace('<text', '<text class="ap-ch-lab"'));
  // 7. the player's seat
  if (meAt) {
    const da = meAt.side === 'government' ? -1 : 1;
    const [tx, ty] = land ? [meAt.x, meAt.y + (da > 0 ? -18 : 20)] : [meAt.x + da * 20, meAt.y + 3];
    L.push(`<g class="ap-me" pointer-events="none"><circle class="ap-me-ring" cx="${n(meAt.x)}" cy="${n(meAt.y)}" r="11" fill="none" stroke="#f6d27a" stroke-width="2.2"/>`
      + `<g transform="translate(${n(tx)} ${n(ty)})"><rect x="-24" y="-13" width="48" height="26" rx="2" fill="#f6d27a" stroke="${C.ink}" stroke-width="1"/><text y="5" text-anchor="middle" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-weight="700" font-size="15" letter-spacing="1" fill="${C.ink}">YOU</text></g></g>`);
  }
  // 8. the Clerk's tally card, in the aisle below the Table
  if (v.division) {
    const r = v.division.result || {};
    const yeas = standing ? r.yeas || 0 : 0, nays = standing ? r.nays || 0 : 0;
    const [cx, cy] = P(300, land ? 690 : 600);
    const cw = 132, chh = 78;
    const big = `text-anchor="middle" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-weight="700" font-size="19" letter-spacing="1"`;
    L.push(`<g class="ap-division-count" transform="translate(${n(cx)} ${n(cy)})"><rect x="${-cw / 2}" y="${-chh / 2}" width="${cw}" height="${chh}" rx="6" fill="${C.cream}" stroke="${C.ink}" stroke-width="2"/>`
      + `<text y="${-chh / 2 + 14}" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="1" fill="#3a2a1e">THE CLERK'S COUNT</text>`
      + `<text y="4" ${big} fill="#2f6b3a">YEAS <tspan data-count="yeas">${esc(yeas)}</tspan></text><text y="28" ${big} fill="#9a2530">NAYS <tspan data-count="nays">${esc(nays)}</tspan></text>`
      + `</g>`);
  }
  const banner = standing && v.division && v.division.result ? staticBanner(v.division, W, H) : '';
  L.push(`<g class="ap-division-banner" aria-live="polite">${banner}</g>`);

  const gov = seats.filter((s) => s.side === 'government').length, opp = seats.filter((s) => s.side === 'opposition').length;
  const t = opts.title || `The House of Commons: government ${gov} on the Speaker's right, opposition ${opp} on his left${speakerSeat ? ', the Speaker in the Chair' : ''}. The layout is plausible, not a verified 1979 seating chart.`;
  const px = typeof opts.size === 'number' ? opts.size : null;
  const key = opts.key === false ? '' : `<ul class="ap-chamber-key"><li><b>At the head:</b> ${opts.committee ? 'the Chair' : `${v.speaker && v.speaker.gender === 'f' ? 'Madam' : 'Mr.'} Speaker`}, with the Press Gallery above</li><li><b>On the Speaker's right:</b> the government benches</li><li><b>On the Speaker's left:</b> the opposition benches</li><li><b>Between them:</b> the Table and the mace; the Bar and the Sergeant-at-Arms at the far end</li></ul>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="ap-chamber ap-chamber--${land ? 'landscape' : 'portrait'}"${px ? ` width="${px}" height="${Math.round((px * H) / W)}"` : ''} role="img" aria-label="${esc(t)}"><title>${esc(t)}</title>${L.join('')}</svg>${key}`;
}

/** A seated figure seen from above: shoulders and a head. Clerks get white bands, the Sergeant a sword. */
function figure([x, y], body, r, page = false, bands = false, sword = false) {
  return `<g transform="translate(${n(x)} ${n(y)})"><ellipse rx="${n(r)}" ry="${n(r * 0.8)}" fill="${body}" stroke="#0b0d12" stroke-width="0.8"/>`
    + (bands ? `<path d="M-1.4 ${n(r * 0.2)} v3 M1.4 ${n(r * 0.2)} v3" stroke="#f4ebd0" stroke-width="1.3"/>` : '')
    + (page ? `<path d="M${n(-r * 0.6)} ${n(r * 0.3)} h${n(r * 1.2)}" stroke="#f4ebd0" stroke-width="1"/>` : '')
    + (sword ? `<path d="M${n(r * 0.6)} ${n(-r)} l${n(r * 0.9)} ${n(r * 1.9)}" stroke="#c9a23a" stroke-width="1.4"/>` : '')
    + `<circle cy="${n(-r * 0.15)}" r="${n(r * 0.48)}" fill="#d8a67c" stroke="#0b0d12" stroke-width="0.6"/><path d="M${n(-r * 0.45)} ${n(-r * 0.3)} a${n(r * 0.48)} ${n(r * 0.48)} 0 0 1 ${n(r * 0.9)} 0" fill="#3a2a1e"/></g>`;
}

function mixHex(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

function staticBanner(d, W, H) {
  const passed = d.result.yeas > d.result.nays;
  const col = passed ? '#2f7a3b' : '#b3262d';
  return `<g class="ap-banner-stamp" transform="translate(${W / 2} ${n(H * 0.45)}) rotate(-6)"><rect x="-110" y="-34" width="220" height="68" rx="6" fill="#f6f1e4" opacity="0.96" stroke="${col}" stroke-width="5"/><text y="6" text-anchor="middle" font-family="Archivo, 'Arial Black', sans-serif" font-weight="900" font-size="30" letter-spacing="3" fill="${col}">${passed ? 'CARRIED' : 'NEGATIVED'}</text><text y="24" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="10" fill="#3a2a1e">Yeas ${esc(d.result.yeas)} · Nays ${esc(d.result.nays)}</text></g>`;
}

function standingSet(division) {
  const m = new Map();
  for (const ph of division.sequence || []) for (const row of ph.rows || []) for (const id of row) m.set(id, ph.phase === 'yeas' ? 'yea' : 'nay');
  return m;
}

/** Text of a division result, for banners and screen readers. */
export function divisionText(division) {
  if (!division || !division.result) return '';
  const { yeas, nays } = division.result;
  const passed = yeas > nays;
  return `${division.motion ? division.motion + ': ' : ''}Yeas ${yeas}, Nays ${nays}. ${division.band === 'band' && division.bandText ? division.bandText + '. ' : ''}${passed ? 'Carried.' : 'Negatived.'}`;
}
