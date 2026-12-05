// The House of Commons chamber (ARCH §9.5): the real facing-benches layout, drawn top-down with the
// Speaker's chair at the head. The government sits on the Speaker's right (screen left, since the Speaker
// faces down the chamber), the opposition faces it; the Table and the Mace stand between them.
// The exact 1979 seating chart is not verified [?]: seats are a plausible layout from house.seatPlan.
import { esc, n, PARTY } from './util.js';

const SEAT_DX = 19, SEAT_DY = 12.5, AISLE = 66, TOP = 92;

/**
 * chamber(chamberView, { highlight?: mpId, showStanding?: bool, names?: {mpId: name}, title? }) -> svg
 * Each seat: <g class="ap-seat" data-mp data-party data-side data-row>. animateDivision() works on these.
 */
export function chamber(view, opts = {}) {
  const seats = (view && view.seats) || [];
  const sides = { government: [], opposition: [] };
  let speaker = null;
  for (const s of seats) {
    if (s.side === 'speaker') speaker = s;
    else if (sides[s.side]) sides[s.side].push(s);
  }
  // rows: 1 = front bench (by the aisle). Columns run down the chamber from the Speaker.
  const maxCol = Math.max(10, ...seats.filter((s) => s.side !== 'speaker').map((s) => s.col || 0));
  const maxRow = Math.max(4, ...seats.filter((s) => s.side !== 'speaker').map((s) => s.row || 0));
  const W = 2 * (maxRow * SEAT_DX + 24) + AISLE;
  const cx = W / 2;
  const H = TOP + maxCol * SEAT_DY + 70;
  const standing = opts.showStanding && view.division ? standingSet(view.division) : null;
  const glyph = (s, x, y) => {
    const col = s.side === 'speaker' ? '#e3b54a' : PARTY[s.party] ? PARTY[s.party].color : '#7d8696';
    const me = s.isPlayer || (opts.highlight && opts.highlight === s.mpId);
    const st = standing ? standing.get(s.mpId) : null;
    const name = opts.names && opts.names[s.mpId];
    return `<g class="ap-seat${me ? ' is-me' : ''}${st ? ' is-standing is-' + st : ''}" data-mp="${esc(s.mpId || '')}" data-party="${esc(s.party || '')}" data-side="${esc(s.side)}" data-row="${esc(s.row)}" transform="translate(${n(x)} ${n(y)})">`
      + `<rect class="ap-desk" x="-7.5" y="-3.5" width="15" height="7" rx="1.5" fill="#6b4a2a" stroke="#3a2815" stroke-width="0.6"/>`
      + `<circle class="ap-member" cx="0" cy="0" r="4.2" fill="${col}" stroke="#141820" stroke-width="0.8"/>`
      + (me ? `<circle class="ap-me-ring" cx="0" cy="0" r="7.5" fill="none" stroke="#f6d27a" stroke-width="1.6"/>` : '')
      + `<title>${esc((name ? name + ' — ' : '') + (s.side === 'speaker' ? 'The Speaker (votes only to break a tie)' : (PARTY[s.party] ? PARTY[s.party].name : s.party || '')) + (me ? ' (you)' : ''))}</title></g>`;
  };
  const out = [];
  for (const [side, list] of Object.entries(sides)) {
    const dir = side === 'government' ? -1 : 1;
    list.forEach((s, i) => {
      const row = s.row || Math.floor(i / maxCol) + 1;
      const col = s.col || (i % maxCol) + 1;
      const x = cx + dir * (AISLE / 2 + 12 + (row - 1) * SEAT_DX);
      const y = TOP + (col - 1) * SEAT_DY;
      out.push(glyph(s, x, y));
    });
  }
  const tableY = TOP + 10, tableH = Math.min(120, maxCol * SEAT_DY * 0.45);
  const floor = `<rect x="${n(cx - AISLE / 2 + 4)}" y="${TOP - 18}" width="${AISLE - 8}" height="${n(maxCol * SEAT_DY + 30)}" fill="#2f6b45" opacity="0.55" rx="4"/>`;
  const table = `<rect class="ap-table-of-house" x="${n(cx - 13)}" y="${tableY}" width="26" height="${n(tableH)}" rx="3" fill="#7a5530" stroke="#3a2815"/>`
    + `<g class="ap-mace" transform="translate(${n(cx)} ${n(tableY + tableH * 0.55)})"><path d="M0 -26 L0 22" stroke="#e3b54a" stroke-width="3" stroke-linecap="round"/><circle cy="-28" r="5.5" fill="#e3b54a" stroke="#8a6a1c"/><path d="M-4 -33 L0 -38 L4 -33" fill="#e3b54a"/></g>`
    + `<text x="${n(cx)}" y="${n(tableY + tableH + 14)}" text-anchor="middle" font-size="8" fill="#ece6d8" font-family="Inter, sans-serif">Table · Mace</text>`;
  const chairY = TOP - 52;
  const chair = `<g class="ap-speaker-chair" transform="translate(${n(cx)} ${chairY})"><path d="M-18 22 V-6 Q-18 -20 0 -24 Q18 -20 18 -6 V22 Z" fill="#5b2a1a" stroke="#e3b54a" stroke-width="1.4"/><path d="M-12 -6 L0 -16 L12 -6" fill="none" stroke="#e3b54a" stroke-width="1.2"/>`
    + (speaker ? glyph({ ...speaker }, 0, 8).replace('class="ap-seat', 'class="ap-seat ap-seat--speaker') : '')
    + `</g><text x="${n(cx)}" y="${chairY + 36}" text-anchor="middle" font-size="9" fill="#f6d27a" font-family="Playfair Display, serif">Mr. Speaker</text>`;
  const lbl = (x, t, anchor) => `<text x="${n(x)}" y="${TOP - 22}" text-anchor="${anchor}" font-size="10" font-weight="700" letter-spacing="1.5" fill="#ece6d8" font-family="Oswald, sans-serif">${esc(t)}</text>`;
  const bar = `<path d="M${n(cx - AISLE / 2)} ${n(H - 34)} H${n(cx + AISLE / 2)}" stroke="#e3b54a" stroke-width="2"/><text x="${n(cx)}" y="${n(H - 20)}" text-anchor="middle" font-size="8" fill="#9aa3b2" font-family="Inter, sans-serif">The Bar</text>`;
  const counts = view.division
    ? `<g class="ap-division-count" transform="translate(0 ${n(H - 12)})"><text x="${n(cx - 40)}" text-anchor="end" font-size="13" font-weight="700" font-family="Oswald, sans-serif" fill="#f6d27a">Yeas <tspan data-count="yeas">${standing ? esc(view.division.result ? view.division.result.yeas : 0) : 0}</tspan></text><text x="${n(cx + 40)}" font-size="13" font-weight="700" font-family="Oswald, sans-serif" fill="#f19aa0">Nays <tspan data-count="nays">${standing ? esc(view.division.result ? view.division.result.nays : 0) : 0}</tspan></text></g>`
    : '';
  const gov = sides.government.length, opp = sides.opposition.length;
  const t = opts.title || `The House of Commons: government ${gov}, opposition ${opp}${speaker ? ', and the Speaker' : ''}. Layout is illustrative.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(W)} ${n(H)}" class="ap-chamber" role="img" aria-label="${esc(t)}"><title>${esc(t)}</title>`
    + `<rect width="${n(W)}" height="${n(H)}" rx="10" fill="#1d3a2a"/>`
    + `<rect x="6" y="6" width="${n(W - 12)}" height="${n(H - 12)}" rx="8" fill="none" stroke="#3f6b52" stroke-width="1"/>`
    + floor + chair + table + lbl(cx - AISLE / 2 - 8, 'GOVERNMENT', 'end') + lbl(cx + AISLE / 2 + 8, 'OPPOSITION', 'start')
    + `<g class="ap-benches">${out.join('')}</g>` + bar + counts
    + `<g class="ap-division-banner" aria-live="polite"></g></svg>`;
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
