// One live instrument per institution board (style bible 6 and batch 6): under the banner and the seal, the one thing
// the room is for, drawn from the room's own record. The Bank's rate as a staircase with this week's dot and the
// economy's tiles; the Court's bench as nine chairs; Government House's calendar as an engraved card; Elections
// Canada's writ calendar and the spending limit; the Auditor General's ledger; the departures board at Uplands.
// Every graphic carries its text equivalent. Pure string functions over the room view.
import { esc, art, weekOfLabel } from '../core.js';
import { econStrip } from '../kit/econ.js';
import { room } from './institutions.js';

const money = (n) => `$${Math.round(n).toLocaleString('en-CA')}`;
const cap = (s) => String(s || '').replace(/^./, (m) => m.toUpperCase());
const shortWeek = (w) => weekOfLabel(w).replace(/^Week of /, '').replace(/ \d{4}$/, '');

/** The room's reference figure of a kind (the 'at a glance' post), or null. */
function figOf(id, kind) {
  const v = room(id);
  for (const t of v?.threads || []) for (const p of t.posts || []) if (p.fig?.kind === kind) return p.fig;
  return null;
}
const frame = (id, title, body, note = '') => `<section class="pr-instr pr-instr--${esc(id)}" aria-label="${esc(title)}"><h2 class="pr-instr-h">${esc(title)}</h2>${body}${note ? `<p class="pr-instr-note">${note}</p>` : ''}</section>`;

// ------------------------------------------------------------------------------------------------ the Bank
function bank() {
  const f = figOf('bank', 'bank');
  if (!f) return '';
  const H = f.hist || [];
  // one point per date on the axis (two readings in one turn share a label): the later one stands
  const pts = H.map((h) => ({ v: h.rate, label: shortWeek(h.week) })).filter((p, i, a) => i === a.length - 1 || p.label !== a[i + 1].label);
  // drawn at the width it is shown, so its 12px labels stay 12px: one for phones, one for the desk
  const chart = pts.length > 1 ? `<div class="pr-instr-w pr-instr-w--narrow">${art.stepLine({ points: pts, width: 358, height: 150, title: 'Bank Rate', unit: '%', places: 2 })}</div><div class="pr-instr-w pr-instr-w--wide">${art.stepLine({ points: pts, width: 720, height: 180, title: 'Bank Rate', unit: '%', places: 2 })}</div>` : '';
  const move = f.now.move ? `${f.now.move > 0 ? '▲ up' : '▼ down'} ${Math.abs(f.now.move).toFixed(2)} this week` : 'unchanged this week';
  const first = pts.length > 1 ? '' : '<p class="pr-instr-first">The first reading this turn: the chart starts with the next announcement.</p>';
  return frame('bank', 'The Bank Rate', `<p class="pr-instr-big"><b>${(+f.now.rate).toFixed(2)}%</b><span>${esc(move)}</span></p>${chart}${first}${econStrip(f.now, H)}`);
}

// ------------------------------------------------------------------------------------------------ the Court
/** benchArc(seats) -> svg: nine chairs on a shallow arc, the Chief Justice's in the middle and taller, an empty seat
 *  drawn in outline. No text inside; the list below names each judge. */
export function benchArc(seats) {
  const n = seats.length;
  const W = 400, H = 112, cx = W / 2, cy = 334, R = 300;
  // order: the Chief Justice in the middle, the rest by seniority outward, alternating sides
  const order = new Array(n);
  const mid = Math.floor(n / 2);
  seats.forEach((s, i) => { const k = i === 0 ? mid : mid + (i % 2 ? -Math.ceil(i / 2) : Math.ceil(i / 2)); order[Math.max(0, Math.min(n - 1, k))] = s; });
  const chairs = order.map((s, i) => {
    if (!s) return '';
    const a = (-90 + (i - (n - 1) / 2) * 8) * Math.PI / 180;
    const x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
    const big = s.cj ? 1.25 : 1;
    const g = `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((i - (n - 1) / 2) * 8).toFixed(1)}) scale(${big})">`;
    const path = 'M-11 -30h22v24h4v8h-4v14h-4v-14h-14v14h-4v-14h-4v-8h4Z';
    return s.vacant ? `${g}<path d="${path}" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/></g>` : `${g}<path d="${path}" fill="currentColor"/>${s.cj ? '<rect x="-6" y="-26" width="12" height="4" fill="var(--stock, #FBF8EF)"/>' : ''}</g>`;
  }).join('');
  const label = `The bench: ${seats.filter((s) => !s.vacant).length} judges sitting${seats.some((s) => s.vacant) ? `, ${seats.filter((s) => s.vacant).length} seat${seats.filter((s) => s.vacant).length > 1 ? 's' : ''} vacant` : ''}`;
  return `<svg class="pr-bench" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}">${chairs}</svg>`;
}
function court() {
  const f = figOf('court', 'court');
  if (!f) return '';
  const seats = [...f.bench, ...f.vacancies.map((v) => ({ vacant: true, ...v }))].slice(0, 9);
  const list = seats.map((s) => s.vacant ? `<li class="is-vacant"><b>Vacant</b><span>${esc(s.seat)} seat, was ${esc(s.from)}</span></li>` : `<li${s.cj ? ' class="is-cj"' : ''}><b>${esc(s.title)}</b><span>${esc(s.seat)} · since ${s.since} · retires by ${s.retires}</span></li>`).join('');
  return frame('court', 'The bench', `${benchArc(seats)}<ol class="pr-bench-list">${list}</ol>`);
}

// ------------------------------------------------------------------------------------------------ Government House
function rideau() {
  const f = figOf('rideau', 'rideau');
  if (!f) return '';
  const rows = (f.next || []).slice(0, 5);
  return frame('rideau', 'At Government House', `<div class="pr-engraved g-stock stock--bond"><p class="pr-engraved-k">Engagements</p>${rows.length ? `<ul class="pr-engraved-list">${rows.map((x) => `<li><time>${esc(x.when)}</time><span>${esc(x.what)}</span></li>`).join('')}</ul>` : '<p class="pr-engraved-none">Nothing is on the Governor General\'s calendar this month.</p>'}</div>`);
}

// ------------------------------------------------------------------------------------------------ Elections Canada
function elections() {
  const f = figOf('elections', 'elections');
  if (!f) return '';
  const byes = f.byes || [];
  const writs = byes.length ? `<ul class="pr-writs">${byes.slice(0, 6).map((b) => `<li><b>${esc(b.riding)}</b><span>${esc(b.status === 'called' ? `Writ issued; polling ${b.when || 'date to come'}` : b.status === 'vacant' ? 'Seat vacant; no writ yet' : cap(b.status || ''))}</span></li>`).join('')}</ul>` : '<p class="pr-writs-none">No writ is out. Every seat in the House is filled.</p>';
  const limit = `<p class="pr-instr-big"><b>${money(f.limit)}</b><span>what a candidate may spend in ${f.riding ? esc(f.riding) : 'a riding'} of ${Number(f.electors).toLocaleString('en-CA')} electors</span></p>`;
  return frame('elections', 'The writ calendar', `<div class="pr-instr-two">${writs}<div class="pr-limit">${limit}</div></div>`);
}

// ------------------------------------------------------------------------------------------------ the Auditor General
function auditor() {
  const f = figOf('auditor', 'auditor');
  if (!f) return '';
  const rows = (f.rows || []).slice(0, 6);
  if (!rows.length) return frame('auditor', 'The ledger', '<p class="pr-ledger-none">Nothing in question this year.</p>');
  return frame('auditor', 'The ledger', `<div class="pr-ledger g-stock stock--bond"><table class="pr-ledger-t"><caption>${esc(`${money(f.total)} in question`)}</caption><thead><tr><th scope="col">Subject</th><th scope="col">Department</th><th scope="col" class="is-num">In question</th></tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${esc(cap(r.what))}</th><td>${esc(r.dept)}</td><td class="is-num">${money(r.amount)}</td></tr>`).join('')}</tbody></table></div>`);
}

// ------------------------------------------------------------------------------------------------ Uplands
function airport() {
  const f = figOf('airport', 'airport');
  if (!f || !(f.rows || []).length) return '';
  const rows = f.rows.slice(0, 8).map((r) => ({ when: r.when, flight: r.flight, dest: r.dest, status: r.status, hours: `${r.hours} h` }));
  const longest = Math.max(4, ...rows.map((r) => String(r.dest).length));
  const cols = [
    { key: 'flight', label: 'Flight', width: Math.max(6, ...rows.map((r) => String(r.flight).length)) },
    { key: 'dest', label: 'To', width: longest },
    { key: 'status', label: 'Status', width: Math.max(6, ...rows.map((r) => String(r.status).length)) },
    { key: 'when', label: 'When', width: Math.max(4, ...rows.map((r) => String(r.when).length)) },
    { key: 'hours', label: 'Hours', width: 5 },
  ];
  return frame('airport', 'Departures', `<div class="pr-flapwrap">${art.flapBoard({ cols, rows })}</div>`, 'Hours are the whole trip, door to door, out of your week of 112.');
}

const BY = { bank, court, rideau, elections, auditor, airport };
/** instrument(id) -> html: the board's one live instrument, or '' for a board without one. */
export function instrument(id) {
  try { return BY[id] ? BY[id]() : ''; } catch { return ''; }
}
export const INSTRUMENT_IDS = Object.freeze(Object.keys(BY));
