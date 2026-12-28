// The seating plan of the House of Commons, Centre Block, 1979 (ARCH §9.5; research chamber-1979.md §10), as the Clerk
// prints it: fine black ink on card, a desk for every place, tinted by party, the player's own ringed in pencil. It
// shows the Chair, the Table with the Mace (crown to the government), the facing desks, the galleries and the Bar;
// no figure is drawn. Plan units: a across (0 west..600 east), b down the room (0 Speaker..900 door). Landscape (default)
// turns it 90° anticlockwise: Speaker left, government (his right) along the bottom. Never mirrored. Seating
// follows the research fill rule; the exact 1979 chart is plausible, not verified [D].
import { esc, n, hash, PARTY } from './util.js';

const ROWS = 6, PER_ROW = 26, SIDE_CAP = ROWS * PER_ROW;
const C = { ink: '#1B1A17', faint: '#8C8371', paper: '#FBF8EF', cream: '#FBF8EF', pencil: '#4A4A4D' };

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
  const line = (a0, b0, a1, b1, attrs) => { const [x0, y0] = P(a0, b0), [x1, y1] = P(a1, b1); return `<path d="M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}" ${attrs}/>`; };
  const fine = `fill="none" stroke="${C.ink}" stroke-width="1"`;
  L.push(`<defs><pattern id="${uid}-hx" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V4" stroke="${C.cream}" stroke-width="1.4"/></pattern></defs>`);
  // 1. the room: its wall in a double rule, the door at the foot, the galleries ruled off
  L.push(rect(6, 594, 6, 894, `fill="none" stroke="${C.ink}" stroke-width="2.4"`) + rect(12, 588, 12, 888, fine));
  L.push(rect(272, 328, 886, 896, `fill="${C.paper}" stroke="none"`) + line(272, 884, 272, 896, `stroke="${C.ink}" stroke-width="2"`) + line(328, 884, 328, 896, `stroke="${C.ink}" stroke-width="2"`));
  L.push(line(12, 32, 588, 32, `${fine} stroke-dasharray="1 4"`) + line(12, 866, 588, 866, `${fine} stroke-dasharray="1 4"`));
  // the room's own words: set in the key under the plan, and printed on it where it is large enough to read them
  const lab = `font-family="Newsreader, Georgia, serif" font-size="17" fill="${C.ink}" text-anchor="middle"`;
  const word = (a, b, t, rot = 0, extra = '', at2 = lab) => L.push(text(a, b, t, at2, rot).replace('<text', `<text class="${`ap-ch-lab ${extra}`.trim()}"`));
  word(300, 27, 'PRESS GALLERY', land ? -90 : 0); word(300, 883, "SPEAKER'S GALLERY", land ? -90 : 0);
  word(land ? 20 : 22, 470, "GOVERNMENT · SPEAKER'S RIGHT", land ? 0 : -90); word(land ? 571 : 578, 470, "OPPOSITION · SPEAKER'S LEFT", land ? 0 : 90);
  // 2. the Chair, at the head of the room
  L.push(rect(262, 338, 40, 104, `fill="none" stroke="${C.ink}" stroke-width="1"`) + rect(272, 328, 46, 96, `class="ap-speakers-chair" fill="none" stroke="${C.ink}" stroke-width="2"${opts.committee ? ' stroke-dasharray="4 3"' : ''}`));
  word(land ? 295 : 300, land ? 71 : 76, 'Chair', 0, 'ap-speaker-label', lab.replace('17"', '15"'));
  // 3. the Table, and the Mace crosswise on it with its crown to the government; under it in committee
  L.push(rect(262, 338, 132, 250, `class="ap-table-of-house" ${fine}`) + rect(267, 333, 137, 245, `${fine} opacity=".6"`));
  const maceB = opts.committee ? 262 : 234;
  const [m0x, m0y] = P(276, maceB), [m1x, m1y] = P(326, maceB);
  L.push(`<g class="ap-mace"><path d="M${n(m0x)} ${n(m0y)} L${n(m1x)} ${n(m1y)}" stroke="${C.ink}" stroke-width="2"${opts.committee ? ' stroke-dasharray="4 2"' : ''}/><circle cx="${n(m0x)}" cy="${n(m0y)}" r="4.5" fill="${C.paper}" stroke="${C.ink}" stroke-width="1.6"/></g>`);
  word(land ? 288 : 300, land ? 184 : 190, 'The Table', 0);
  // 4. the numbers of the places down each side, every fifth, and of the rows
  const num = lab.replace('17"', '15"').replace(C.ink, '#4A4335');
  for (const k of [1, 5, 10, 15, 20, 25]) for (const sd of ['government', 'opposition']) { const [, b] = seatPlan(sd, 1, k); word(sd === 'government' ? 237 : 363, land ? b : b + 5, String(k), 0, 'ap-ch-num', num); }
  // empty places, outline only
  for (const sd of ['government', 'opposition']) for (const key of lay.free[sd]) {
    const [a, b] = seatPlan(sd, Math.floor(key / 100), key % 100);
    const [x, y] = P(a, b);
    L.push(`<rect class="ap-empty" x="${n(x - (land ? 8 : 5.5))}" y="${n(y - (land ? 5.5 : 8))}" width="${land ? 16 : 11}" height="${land ? 11 : 16}" fill="none" stroke="${C.faint}" stroke-width="0.8"/>`);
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
    if (me) meAt = { x, y, side: pos.side, row: pos.row, k: pos.k };
    const st = standing ? standing.get(s.mpId) : null;
    const name = names[s.mpId];
    const label = `${name ? name + ', ' : ''}${PARTY[s.party] ? PARTY[s.party].tag : s.party || 'Independent'}, ${rowName(pos.row)}, seat ${pos.k}, ${sideName[pos.side]}${me ? ' (you)' : ''}`;
    const [bx, by] = badgeOff(pos.side);
    const w = land ? 16 : 11, h = land ? 11 : 16;
    seatG.push(`<g class="ap-seat${me ? ' is-me' : ''}${st ? ' is-standing is-counted is-' + st : ''}" data-mp="${esc(s.mpId || '')}" data-party="${esc(s.party || '')}" data-side="${esc(s.side)}" data-row="${esc(s.row != null ? s.row : pos.row)}" data-seat="${pos.side === 'government' ? 'gov' : 'opp'}-${pos.row}-${pos.k}" transform="translate(${n(x)} ${n(y)})">`
      + `<rect class="ap-chair" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="${col}" stroke="${C.ink}" stroke-width="0.9"/>`
      + (s.party === 'SC' ? `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="url(#${uid}-hx)" opacity="0.55"/>` : '')
      + `<circle class="ap-member" r="3.2" fill="${C.paper}" stroke="${C.ink}" stroke-width="0.8"/>`
      + yes(bx, by).replace('class="ap-yes"', `class="ap-yes" opacity="${st === 'yea' ? 1 : 0}"`)
      + no(bx, by).replace('class="ap-no"', `class="ap-no" opacity="${st === 'nay' ? 1 : 0}"`)
      + `<title>${esc(label)}</title></g>`);
  }
  const spk = speakerSeat ? (v.speaker && v.speaker.name ? v.speaker.name : names[speakerSeat.mpId] || '') : '';
  // the Speaker's own seat element, for animation and tests (votes only to break a tie)
  if (speakerSeat) {
    const [x, y] = P(300, 108);
    seatG.push(`<g class="ap-seat ap-seat--speaker" data-mp="${esc(speakerSeat.mpId || '')}" data-party="${esc(speakerSeat.party || '')}" data-side="speaker" data-row="0" transform="translate(${n(x)} ${n(y)})"><circle class="ap-member" r="2.5" fill="${C.ink}" opacity="0"/><title>${esc((spk ? spk + ', ' : '') + 'the Speaker (votes only to break a tie)')}</title></g>`);
  }
  L.push(`<g class="ap-benches">${seatG.join('')}</g>`);
  // 5. the Bar of the House, and the Sergeant-at-Arms's place at it
  L.push(line(225, 806, 375, 806, `stroke="${C.ink}" stroke-width="2.4"`) + rect(292, 308, 822, 834, fine));
  word(300, 800, 'THE BAR', land ? -90 : 0); word(300, 858, 'SERGEANT-AT-ARMS', land ? -90 : 0);
  if (opts.committee) word(300, 282, 'MACE BELOW THE TABLE', land ? -90 : 0);
  // 6. the player's place, ringed in pencil: two passes of the hand
  if (meAt) {
    const { x, y } = meAt;
    const loop = (rx, ry, k) => `M${n(x - rx)} ${n(y + k)}C${n(x - rx - 1)} ${n(y - ry)} ${n(x + rx * 0.7)} ${n(y - ry - 3)} ${n(x + rx)} ${n(y - 1)}C${n(x + rx + 2)} ${n(y + ry)} ${n(x - rx * 0.6)} ${n(y + ry + 4)} ${n(x - rx + 1)} ${n(y - k - 3)}`;
    L.push(`<g class="ap-me" pointer-events="none"><path class="ap-me-ring" d="${loop(15, 13, 3)} ${loop(16.5, 14.5, -2)}" fill="none" stroke="${C.pencil}" stroke-width="2" stroke-linecap="round" opacity=".95"/></g>`);
  }
  // 8. the Clerk's tally card, in the aisle below the Table
  if (v.division) {
    const r = v.division.result || {};
    const yeas = standing ? r.yeas || 0 : 0, nays = standing ? r.nays || 0 : 0;
    const [cx, cy] = P(300, land ? 690 : 600);
    const cw = 132, chh = 78;
    const big = `text-anchor="middle" font-family="Archivo, 'Arial Narrow', sans-serif" font-stretch="75%" font-weight="700" font-size="19" letter-spacing="1"`;
    L.push(`<g class="ap-division-count" transform="translate(${n(cx)} ${n(cy)})"><rect x="${-cw / 2}" y="${-chh / 2}" width="${cw}" height="${chh}" fill="${C.cream}" stroke="${C.ink}" stroke-width="1.4"/>`
      + `<text y="${-chh / 2 + 14}" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="1" fill="#3a2a1e">THE CLERK'S COUNT</text>`
      + `<text y="4" ${big} fill="#2f6b3a">YEAS <tspan data-count="yeas">${esc(yeas)}</tspan></text><text y="28" ${big} fill="#9a2530">NAYS <tspan data-count="nays">${esc(nays)}</tspan></text>`
      + `</g>`);
  }
  const banner = standing && v.division && v.division.result ? staticBanner(v.division, W, H) : '';
  L.push(`<g class="ap-division-banner" aria-live="polite">${banner}</g>`);

  const gov = seats.filter((s) => s.side === 'government').length, opp = seats.filter((s) => s.side === 'opposition').length;
  const t = opts.title || `The House of Commons: government ${gov} on the Speaker's right, opposition ${opp} on his left${speakerSeat ? ', the Speaker in the Chair' : ''}. The layout is plausible, not a verified 1979 seating chart.`;
  const px = typeof opts.size === 'number' ? opts.size : null;
  const key = opts.key === false ? '' : `<ul class="ap-chamber-key"><li><b>At the head:</b> ${opts.committee ? 'the Chair' : `${v.speaker && v.speaker.gender === 'f' ? 'Madam' : 'Mr.'} Speaker`}, with the Press Gallery above</li><li><b>On the Speaker's right:</b> the government benches</li><li><b>On the Speaker's left:</b> the opposition benches</li><li><b>Between them:</b> the Table and the mace; the Bar and the Sergeant-at-Arms at the far end</li>${meAt ? `<li><b>Your place:</b> ringed in pencil, ${rowName(meAt.row)}, seat ${meAt.k}, on the ${sideName[meAt.side]}</li>` : ''}</ul>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="ap-chamber ap-chamber--${land ? 'landscape' : 'portrait'}"${px ? ` width="${px}" height="${Math.round((px * H) / W)}"` : ''} role="img" aria-label="${esc(t)}"><title>${esc(t)}</title>${L.join('')}</svg>${key}`;
}

/** Where a member sits, in words: "front row, seat 11, on the government side"; '' for the Speaker and for nobody. */
export function seatWords(view, mpId) {
  const seats = view?.seats || [];
  const p = layoutSeats(seats.filter((s) => s.side === 'government' || s.side === 'opposition')).get(mpId);
  if (!p) return '';
  return `${['', 'front', 'second', 'third', 'fourth', 'fifth', 'back'][p.row]} row, seat ${p.k}, on the ${p.side} side`;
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
