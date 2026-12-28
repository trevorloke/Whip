// The Big Board (style bible 3, 6, 8, 9): the studio's data kit for everything the player watches. Pure string
// functions: each returns HTML (with any SVG inside drawn as marks only, never as text, so nothing renders under
// 12px at any width), carries an aria-label, and has a text or visually hidden table equivalent. Colour means party:
// a party is its real logo on a white square plus its full name, never a letter code, and a value never sits
// inside a party-coloured mark (the numeral is set beside the mark in the ground's own text colour).
// Classes: sb-* (ui/styles/studio.css). Marks take var(--party-<id>-mark), which is the fill on paper and the studio
// mark at night and on the studio; a party founded in play has the same variable (ui/app.js syncParties).
import { esc, PARTY } from './util.js';
import { face } from './faces.js';
import { logo, emblem } from './emblems.js';
import { glyph } from './icons.js';
import { heckleMeter } from './juice.js';

const ORDER = ['PC', 'LIB', 'NDP', 'SC'];
const n1 = (v) => (Math.round(Number(v) * 10) / 10).toFixed(1);
const num = (v) => Number(v || 0).toLocaleString('en-CA');
/** The parties of a count in the board's order: the four of 1979, any founded in play, Other last. */
export const partyOrder = (s) => [...ORDER, ...Object.keys(s || {}).filter((k) => !ORDER.includes(k) && !['OTH', 'IND', 'vacant'].includes(k)).sort(), ...(s && 'IND' in s ? ['IND'] : []), 'OTH'];
/** A party's full name (never a letter code). */
export const partyFull = (p, names = {}) => names[p] || (p === 'OTH' ? 'Independent and other' : p === 'IND' ? 'Independent' : p === 'vacant' ? 'Vacant' : PARTY[p]?.name || String(p || 'Independent'));
/** The CSS colour of a party's mark on whatever ground it stands on. */
export const markOf = (p) => (p === 'vacant' || p == null ? 'var(--sb-vacant, #8A8FA3)' : `var(--party-${String(p).replace(/[^A-Za-z0-9_-]/g, '')}-mark, ${PARTY[p]?.color || '#5D6675'})`);
const mk = (p) => `sb-m--${esc(p || 'none')}`;
/** The party's real logo on its white square, or the drawn badge of a party that has no logo. */
export function partyMark(p, size = 28) {
  if (!p || p === 'vacant' || p === 'OTH' || p === 'IND') return `<span class="sb-logo sb-logo--none" aria-hidden="true" style="--sz:${size}px"></span>`;
  if (!PARTY[p]) return `<span class="sb-logo sb-logo--none" aria-hidden="true" style="--sz:${size}px"></span>`;
  const l = logo(p, { size });
  return `<span class="sb-logo" style="--sz:${size}px">${l || emblem(p, { size })}</span>`;
}
const delta = (d, { unit = '', places = 0 } = {}) => {
  if (d == null || Number.isNaN(+d)) return '';
  const abs = places ? Math.abs(+d).toFixed(places) : Math.abs(Math.round(+d));
  // a change that rounds to nothing is no change: a dash in the secondary ink, no triangle, no colour
  const v = Number(abs) === 0 ? 0 : +d;
  if (!v) return '<span class="sb-delta sb-delta--level">– no change</span>';
  const word = v > 0 ? 'up' : 'down';
  return `<span class="sb-delta sb-delta--${v > 0 ? 'up' : 'down'}"><span aria-hidden="true">${v > 0 ? '▲' : '▼'}</span> ${v > 0 ? '+' : '−'}${abs}${unit}<span class="sb-sr"> ${word}</span></span>`;
};
export { delta as deltaText };
const sr = (caption, head, rows) => `<div class="sb-sr"><table><caption>${esc(caption)}</caption><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
const faceOf = (who, size, expression) => { try { return who ? face(who, { size, name: false }) : ''; } catch { return ''; } };

// ------------------------------------------------------------------------------------------------ lowerThird
/** lowerThird({kicker, title, sub, party, onAir}) → the caption band across the foot of a broadcast. */
export function lowerThird({ kicker = '', title = '', sub = '', party = null, onAir = false } = {}) {
  return `<div class="sb-lower ${mk(party)}" role="group" aria-label="${esc([onAir ? 'On air' : '', kicker, title].filter(Boolean).join(': '))}">`
    + `<p class="sb-lower-k">${onAir ? glyph('bc_onair', { size: 14, word: 'On air' }) : ''}${kicker ? `<span>${esc(kicker)}</span>` : ''}</p>`
    + `<p class="sb-lower-t">${esc(title)}</p>${sub ? `<p class="sb-lower-s">${esc(sub)}</p>` : ''}</div>`;
}

// ------------------------------------------------------------------------------------------------ bigNumber
/** bigNumber({value, label, delta, unit, party}) → one large tabular numeral with its label and its change. */
export function bigNumber({ value = 0, label = '', delta: d = null, unit = '', party = null, places = 0 } = {}) {
  const v = places ? Number(value).toFixed(places) : num(value);
  return `<div class="sb-big ${mk(party)}${party ? ' has-mark' : ''}" role="group" aria-label="${esc(`${label}: ${v}${unit}`)}"><span class="sb-big-l">${esc(label)}</span>`
    + `<b class="sb-num" data-count="${esc(value)}" style="min-width:${String(v).length + unit.length}ch">${esc(v)}${esc(unit)}</b>${delta(d, { unit: unit === '%' ? '' : unit, places })}</div>`;
}

// ------------------------------------------------------------------------------------------------ the seat bar
/**
 * seatBar({seats, total, majority, label}) → the 40px stacked bar: one segment per party (no numeral inside), the
 * majority notch, and 'N for a majority' set outside the bar. Classes keep the old .ui-seatbar/.ui-seg names.
 */
export function seatStack(seats, { total = null, majority = null, names = {} } = {}) {
  const s = seats || {};
  const parts = [...partyOrder(s).filter((p) => s[p] > 0).map((p) => [p, s[p]]), ...(s.vacant > 0 ? [['vacant', s.vacant]] : [])];
  const T = total || parts.reduce((a, [, c]) => a + c, 0) || 282;
  const maj = majority || Math.floor(T / 2) + 1;
  const open = Math.max(0, T - parts.reduce((a, [, c]) => a + c, 0));
  const words = parts.map(([p, c]) => `${partyFull(p, names)} ${c}`).join(', ') + (open ? `, ${open} not yet decided` : '');
  const at = (maj / T) * 100;
  return `<div class="sb-seatwrap"><p class="sb-maj-note" style="--at:${at.toFixed(2)}%">${glyph('bc_majority', { size: 14, word: `${maj} for a majority` })}</p>`
    + `<div class="sb-seatbar ui-seatbar" role="img" aria-label="${esc(`${words}; ${maj} for a majority`)}">${parts.map(([p, c]) => `<span class="ui-seg ui-seg--${esc(p)} sb-seg" style="flex:${c};--m:${markOf(p)}" data-party="${esc(p)}" data-seats="${c}"></span>`).join('')}${open ? `<span class="sb-seg sb-seg--open" style="flex:${open}" data-open="${open}"></span>` : ''}`
    + `<i class="sb-notch" style="left:${at.toFixed(2)}%" aria-hidden="true"></i></div></div>`;
}

// ------------------------------------------------------------------------------------------------ seatBoard
/**
 * seatBoard({seats, prev, total, majority, leaders, vote, names, mine, counting}) → party tiles over the seat bar.
 * A tile: the logo on its white square, the full name, the leader's face, the seats as a numeral (counting up
 * when the page animates it), the change against `prev` and the vote share.
 */
export function seatBoard({ seats = {}, prev = null, total = 282, majority = 142, leaders = {}, vote = null, names = {}, mine = null, expressions = {} } = {}) {
  const s = seats || {};
  const ps = partyOrder({ ...s, ...(prev || {}) }).filter((p) => (s[p] || 0) > 0 || (prev?.[p] || 0) > 0);
  const tiles = ps.map((p) => {
    const L = leaders[p];
    const ch = prev ? (s[p] || 0) - (prev[p] || 0) : null;
    return `<li class="sb-ptile ${mk(p)}${p === mine ? ' is-mine' : ''}" style="--m:${markOf(p)}">`
      + `<div class="sb-ptile-id">${partyMark(p, 32)}<span class="sb-ptile-name">${esc(partyFull(p, names))}</span></div>`
      + `<div class="sb-ptile-body">${L ? `<span class="sb-ptile-face">${faceOf(L, 56, expressions[p])}</span>` : ''}<div class="sb-ptile-figs"><b class="sb-num sb-ptile-n" data-count="${s[p] || 0}" style="min-width:3ch">${s[p] || 0}</b><span class="sb-ptile-u">seat${(s[p] || 0) === 1 ? '' : 's'}</span>${ch != null ? delta(ch) : ''}${vote && vote[p] != null ? `<span class="sb-ptile-v">${n1(vote[p])}% of the vote</span>` : ''}</div></div>`
      + `${L?.name ? `<p class="sb-ptile-leader">${esc(L.name)}</p>` : ''}</li>`;
  }).join('');
  const label = `The House of Commons, ${total} seats: ${ps.map((p) => `${partyFull(p, names)} ${s[p] || 0}`).join(', ')}. ${majority} for a majority.`;
  return `<section class="sb-board" aria-label="${esc(label)}"><ul class="sb-ptiles">${tiles}</ul>${seatStack(s, { total, majority, names })}`
    + sr(`Seats in a House of ${total}`, ['Party', 'Seats', ...(prev ? ['Change'] : []), ...(vote ? ['Vote'] : [])], ps.map((p) => [partyFull(p, names), String(s[p] || 0), ...(prev ? [`${(s[p] || 0) - (prev[p] || 0) >= 0 ? '+' : ''}${(s[p] || 0) - (prev[p] || 0)}`] : []), ...(vote ? [`${n1(vote[p] || 0)}%`] : [])]))
    + '</section>';
}

// ------------------------------------------------------------------------------------------------ seatGrid
/** The regions east to west, as the night counts them. */
export const REGIONS = [['Atlantic', ['NL', 'PE', 'NS', 'NB']], ['Quebec', ['QC']], ['Ontario', ['ON']], ['The Prairies', ['MB', 'SK', 'AB']], ['British Columbia', ['BC']], ['The North', ['YT', 'NT']]];
/** Group ridings [{id, name, prov, party, called}] by region, east to west. */
export function byRegion(ridings) {
  return REGIONS.map(([name, provs]) => ({ name, provs, ridings: ridings.filter((r) => provs.includes(r.prov)).sort((a, b) => provs.indexOf(a.prov) - provs.indexOf(b.prov) || String(a.name).localeCompare(b.name)) })).filter((g) => g.ridings.length);
}
/**
 * seatGrid({regions:[{name, ridings:[{id, name, party, called, fresh}]}], href, mine, names}) → one square per riding,
 * grouped east to west; each square is a link to its riding. An uncalled seat is an empty square; a fresh one flips in.
 */
export function seatGrid({ regions = [], href = (id) => `#riding/${id}`, mine = null, names = {} } = {}) {
  const all = regions.flatMap((g) => g.ridings);
  const called = all.filter((r) => r.called !== false);
  const groups = regions.map((g) => {
    const cnt = {};
    for (const r of g.ridings) if (r.called !== false) cnt[r.party] = (cnt[r.party] || 0) + 1;
    const line = partyOrder(cnt).filter((p) => cnt[p]).map((p) => `${partyFull(p, names)} ${cnt[p]}`).join(', ');
    return `<div class="sb-grid-g"><h4 class="sb-grid-h">${esc(g.name)} <span>${g.ridings.length}</span></h4><p class="sb-grid-sq">${g.ridings.map((r, k) => {
      const c = r.called !== false;
      return `<a class="sb-sq${c ? '' : ' is-open'}${c && r.fresh ? ' is-new' : ''}${r.id === mine ? ' is-mine' : ''}" href="${esc(href(r.id))}" style="--m:${c ? markOf(r.party) : 'transparent'}${c && r.fresh ? `;--i:${k}` : ''}" aria-label="${esc(`${r.name}: ${c ? partyFull(r.party, names) : 'not yet called'}`)}" tabindex="-1" data-rid="${esc(r.id)}" data-party="${esc(c ? r.party : '')}"></a>`;
    }).join('')}</p><p class="sb-grid-line">${esc(line || 'Nothing called yet')}</p></div>`;
  }).join('');
  return `<section class="sb-grid" aria-label="${esc(`${called.length} of ${all.length} ridings called, by region`)}">${groups}</section>`;
}

// ------------------------------------------------------------------------------------------------ seatArc
/**
 * Seat positions of a true hemicycle: rows of dots on concentric half-rings, the outer rows holding more.
 * Returns [{x, y, r}] in a 0..W, 0..H box, ordered left to right by angle (so parties fill from the left).
 */
export function arcLayout(n, { W = 400, rows = null } = {}) {
  const R = rows || Math.max(3, Math.min(12, Math.round(Math.sqrt(n / 4))));
  const r0 = 0.38;
  const radii = Array.from({ length: R }, (_, i) => r0 + ((1 - r0) * i) / Math.max(1, R - 1));
  const sum = radii.reduce((a, b) => a + b, 0);
  let counts = radii.map((r) => Math.floor((n * r) / sum));
  let left = n - counts.reduce((a, b) => a + b, 0);
  for (let i = R - 1; left > 0; i = (i - 1 + R) % R, left--) counts[i]++;
  const cx = W / 2, rad = W / 2 - 8, cy = rad + 8;
  const dot = Math.max(1.6, Math.min(7, (rad * (1 - r0)) / R / 2.4));
  const pts = [];
  radii.forEach((r, i) => {
    const k = counts[i];
    for (let j = 0; j < k; j++) {
      const a = Math.PI - (k === 1 ? Math.PI / 2 : (Math.PI * j) / (k - 1));
      pts.push({ x: cx + rad * r * Math.cos(a), y: cy - rad * r * Math.sin(a), a, r: dot });
    }
  });
  pts.sort((p, q) => q.a - p.a || p.y - q.y);
  return { pts, W, H: cy + dot + 4 };
}
/**
 * seatArc(seats, {total, majority, order, highlightParty, size, colours}) → svg: a true hemicycle of dots, the
 * parties filled from the left in `order`, with the majority marked; a visually hidden table beside it. Pass
 * `colours: {seatIndex: party}` (for a division: yea, nay, away) to colour dot by dot instead.
 */
export function seatArc(seats, opts = {}) {
  const s = seats || {};
  const order = opts.order || [...partyOrder(s), 'vacant'];
  const parts = order.map((k) => [k, Math.max(0, Number(s[k]) || 0)]).filter(([, c]) => c > 0);
  const total = opts.total || parts.reduce((a, [, c]) => a + c, 0) || 1;
  const maj = opts.majority || Math.floor(total / 2) + 1;
  const { pts, W, H } = arcLayout(total, { W: 400 });
  const seq = parts.flatMap(([k, c]) => Array(c).fill(k));
  while (seq.length < total) seq.push('vacant');
  const names = opts.names || {};
  const hl = opts.highlightParty;
  const dots = pts.map((p, i) => {
    const k = opts.colours?.[i] || seq[i];
    const fill = opts.fills?.[k] || markOf(k);
    return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r.toFixed(2)}" style="fill:${fill}" data-party="${esc(k)}" data-i="${i}"${hl && hl !== k ? ' opacity="0.45"' : ''}/>`;
  }).join('');
  const label = opts.label || `The House of Commons as a hemicycle, ${total} seats: ${parts.map(([k, c]) => `${partyFull(k, names)} ${c}`).join(', ')}. ${maj} for a majority.`;
  const px = opts.size ? (typeof opts.size === 'number' ? opts.size : { sm: 200, md: 300, lg: 420 }[opts.size] || 300) : null;
  return `<figure class="sb-arc"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H.toFixed(0)}" class="ap-hemi sb-arc-svg"${px ? ` width="${px}" height="${Math.round((px * H) / W)}"` : ''} role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>`
    + `${dots}<path d="M${W / 2} 4V${(H - 2).toFixed(0)}" stroke="currentColor" stroke-width="1.4" stroke-dasharray="3 3" opacity=".7"/></svg>`
    + `<figcaption class="sb-arc-cap">${parts.map(([k, c]) => `<span><i style="--m:${opts.fills?.[k] || markOf(k)}"></i>${esc(partyFull(k, names))} <b>${c}</b></span>`).join('')}</figcaption>`
    + sr('Seats in the House', ['Party', 'Seats'], parts.map(([k, c]) => [partyFull(k, names), String(c)])) + '</figure>';
}

// ------------------------------------------------------------------------------------------------ raceBar
/**
 * raceBar({rows:[{who, label, party, value, pct, mine, note}], scaleTo:'leader'|'total', line:{at, label}, unit,
 * caption}) → one bar per row, the value beside the bar (never inside it), the face riding at the bar's end. With
 * scaleTo 'leader' the axis runs to the leader (or the rope, whichever is further) and its end is labelled.
 */
export function raceBar({ rows = [], scaleTo = 'leader', line = null, unit = '%', caption = '', names = {}, faces = true } = {}) {
  const max = scaleTo === 'total' ? 100 : Math.max(line?.at || 0, ...rows.map((r) => +r.pct || 0)) * 1.08 || 1;
  const w = (p) => Math.max(0.6, Math.min(100, ((+p || 0) / max) * 100));
  const items = rows.map((r) => {
    const name = r.label || r.who?.name || partyFull(r.party, names);
    return `<li class="sb-race-row${r.mine ? ' is-mine' : ''}${r.out ? ' is-out' : ''}">`
      + `<span class="sb-race-who">${faces && r.who ? `<span class="sb-race-face">${faceOf(r.who, 40, r.expression)}</span>` : ''}<span class="sb-race-name">${r.mine ? '<span class="sb-hand" aria-hidden="true">☛</span> ' : ''}${r.href ? `<a href="${esc(r.href)}">${esc(name)}</a>` : esc(name)}${(r.note ?? (r.who ? partyFull(r.party, names) : '')) ? `<small>${esc(r.note ?? partyFull(r.party, names))}</small>` : ''}</span></span>`
      + `<span class="sb-race-track"><span class="sb-race-fill" style="width:${w(r.pct).toFixed(1)}%;--m:${markOf(r.party)}"></span></span>`
      + `<span class="sb-race-val"><b>${esc(r.value != null ? r.value : `${n1(r.pct)}`)}</b>${r.value != null && r.pct != null ? ` <small>${n1(r.pct)}${esc(unit)}</small>` : r.value == null ? esc(unit) : ''}</span></li>`;
  }).join('');
  const rope = line ? `<i class="sb-rope" style="left:${w(line.at).toFixed(1)}%" aria-hidden="true"></i><span class="sb-rope-l" style="left:${w(line.at).toFixed(1)}%">${esc(line.label || `${line.at}${unit}`)}</span>` : '';
  const axis = scaleTo === 'total' ? '0 to 100 per cent' : `scaled to ${n1(max)}${unit}`;
  return `<figure class="sb-race${line ? ' has-rope' : ''}" aria-label="${esc(caption || 'Standings')}"${line ? ` style="--rope-at:${w(line.at).toFixed(1)}%"` : ''}><div class="sb-race-axis"><span class="sb-race-scale">${esc(scaleTo === 'total' ? 'Scale: 0 to 100' : `Scale: 0 to ${Math.round(max)}`)}${esc(unit)}${line ? ` · <b class="sb-rope-key">${esc(line.label || `${line.at}${unit}`)}</b> at the line` : ''}</span><span class="sb-race-ropes">${rope}</span></div><ol class="sb-race-rows">${items}</ol>`
    + sr(caption || 'Standings', ['Name', 'Share'], rows.map((r) => [r.label || r.who?.name || partyFull(r.party, names), `${r.value != null ? `${r.value}, ` : ''}${n1(r.pct)}${unit}`]))
    + `${caption ? `<figcaption class="sb-race-cap">${esc(caption)} · ${esc(axis)}</figcaption>` : ''}</figure>`;
}

// ------------------------------------------------------------------------------------------------ ridingCard
/**
 * ridingCard({name, prov, ballot:[{name, party, votes, pct, who, href, incumbent, ran, player}], prev:{winner},
 * swing:{party: points}, margin, marginVotes, names, counted, heading, final}) → a riding's whole result (final false: still
 * counting, the leader 'leading' and nobody elected): the gain or hold
 * ribbon, every candidate with face, party, votes and share, the margin and the swing. The ballot is a real table.
 */
export function ridingCard({ name = '', prov = '', ballot = [], prev = null, swing = null, margin = null, marginVotes = null, names = {}, counted = null, heading = 'h3', cand = null, id = '', final = true } = {}) {
  const win = ballot[0];
  const gain = win && prev?.winner && prev.winner !== win.party;
  const H = /^h[2-4]$/.test(heading) ? heading : 'h3';
  const ribbon = win && !final ? glyph('bc_too_close', { size: 16, word: `${partyFull(win.party, names)} leading` }) : win ? (gain ? glyph('bc_gain', { size: 16, word: `${partyFull(win.party, names)} gain from ${partyFull(prev.winner, names)}` }) : prev?.winner ? glyph('bc_hold', { size: 16, word: `${partyFull(win.party, names)} hold` }) : glyph('bc_declared', { size: 16, word: `${partyFull(win.party, names)} win` })) : '';
  const mv = marginVotes ?? (ballot.length > 1 ? (ballot[0].votes || 0) - (ballot[1].votes || 0) : null);
  const mp = margin ?? (ballot.length > 1 ? (ballot[0].pct || 0) - (ballot[1].pct || 0) : null);
  const top = Math.max(1, ...ballot.map((c) => +c.pct || 0));
  const rows = ballot.map((c, i) => `<tr class="${i === 0 ? 'is-win' : ''}${c.player ? ' is-mine' : ''}" style="--m:${markOf(c.party)}"><td class="sb-bal-who">${c.who ? `<span class="sb-bal-face">${faceOf(c.who, 40, i === 0 ? 'grin' : 'frown')}</span>` : ''}<span>${cand ? cand(c) : c.href ? `<a href="${esc(c.href)}">${esc(c.name)}</a>` : esc(c.name)}${c.incumbent ? ' <small>(incumbent)</small>' : c.ran ? ` <small>(ran ${c.ran === 1 ? 'once' : `${c.ran} times`} before)</small>` : ''}${i === 0 && final ? ' <span class="sb-elected">elected</span>' : ''}</span></td>`
    + `<td class="sb-bal-party">${esc(partyFull(c.party, names))}</td><td class="sb-bal-n">${esc(num(c.votes))}</td><td class="sb-bal-pct"><span class="sb-bal-bar" aria-hidden="true"><i style="width:${(((+c.pct || 0) / top) * 100).toFixed(1)}%"></i></span>${esc(n1(c.pct))}</td></tr>`).join('');
  const sw = swing && win ? Object.entries(swing).filter(([, v]) => v != null && Math.abs(v) >= 0.05).sort((a, b) => b[1] - a[1]).slice(0, 4) : [];
  return `<article class="sb-riding${gain ? ' is-gain' : ''}"${id ? ` data-rid="${esc(id)}"` : ''} aria-label="${esc(`${name}${prov ? ` (${prov})` : ''}: ${win ? `${partyFull(win.party, names)} ${gain ? 'gain' : 'win'}` : 'no result'}`)}">`
    + `<header class="sb-riding-h"><${H}>${esc(name)}${prov ? ` <span>${esc(prov)}</span>` : ''}</${H}>${ribbon ? `<p class="sb-ribbon${gain ? ' is-gain' : ''}" style="--m:${markOf(win.party)}">${ribbon}</p>` : ''}</header>`
    + `<table class="sb-ballot ui-ballot"><thead><tr><th scope="col">Candidate</th><th scope="col">Party</th><th scope="col">Votes</th><th scope="col">Share</th></tr></thead><tbody>${rows}</tbody></table>`
    + `<p class="sb-riding-f">${mp != null && ballot.length > 1 ? `<span data-margin>Margin ${esc(n1(mp))} points${mv ? ` (${esc(num(mv))} votes)` : ''}</span>` : ''}${counted != null ? `<span>${esc(counted)}</span>` : ''}${sw.length ? `<span class="sb-swingline">${glyph('bc_swing', { size: 14, word: 'Swing' })} ${sw.map(([k, v]) => `${esc(partyFull(k, names))} ${v > 0 ? '+' : '−'}${esc(n1(Math.abs(v)))}`).join(' · ')}</span>` : ''}</p></article>`;
}

// ------------------------------------------------------------------------------------------------ swingometer
/**
 * swingometer({a, b, swing, max, names}) → the two-party swing dial: the needle leans toward the party the vote
 * swung to. `swing` is in points toward `a` (negative toward `b`). Marks only in the drawing; the words beneath.
 */
export function swingometer({ a = 'PC', b = 'LIB', swing = 0, max = 10, names = {} } = {}) {
  const v = Math.max(-max, Math.min(max, +swing || 0));
  const ang = (v / max) * 80; // degrees from upright, toward a on the left
  const cx = 160, cy = 150, R = 130;
  const seg = (from, to, p) => { const f = ((from - 90) * Math.PI) / 180, t = ((to - 90) * Math.PI) / 180; return `<path d="M${cx} ${cy}L${(cx + R * Math.cos(f)).toFixed(1)} ${(cy + R * Math.sin(f)).toFixed(1)}A${R} ${R} 0 0 1 ${(cx + R * Math.cos(t)).toFixed(1)} ${(cy + R * Math.sin(t)).toFixed(1)}Z" style="fill:${markOf(p)}"/>`; };
  const ticks = Array.from({ length: 9 }, (_, i) => { const d = ((-80 + i * 20 - 90) * Math.PI) / 180; return `<path d="M${(cx + (R - 14) * Math.cos(d)).toFixed(1)} ${(cy + (R - 14) * Math.sin(d)).toFixed(1)}L${(cx + R * Math.cos(d)).toFixed(1)} ${(cy + R * Math.sin(d)).toFixed(1)}" stroke="currentColor" stroke-width="2"/>`; }).join('');
  const toward = v > 0 ? a : v < 0 ? b : null;
  const words = toward ? `A swing of ${n1(Math.abs(v))} points to the ${partyFull(toward, names)}` : 'No swing between the two';
  return `<figure class="sb-swing" aria-label="${esc(`Swingometer: ${words}, between the ${partyFull(a, names)} and the ${partyFull(b, names)}`)}"><svg viewBox="0 0 320 160" aria-hidden="true" class="sb-swing-svg">`
    + `${seg(-90, 0, a)}${seg(0, 90, b)}<circle cx="${cx}" cy="${cy}" r="${R - 34}" class="sb-swing-hub"/>${ticks}`
    + `<g class="sb-swing-needle" style="--a:${(-ang).toFixed(1)}deg"><path d="M${cx - 4} ${cy}L${cx} ${cy - R + 6}L${cx + 4} ${cy}Z" fill="currentColor"/><circle cx="${cx}" cy="${cy}" r="9" fill="currentColor"/></g></svg>`
    + `<figcaption><span class="sb-swing-a">${partyMark(a, 24)}${esc(partyFull(a, names))}</span><b>${glyph('bc_swing', { size: 16, word: words })}</b><span class="sb-swing-b">${esc(partyFull(b, names))}${partyMark(b, 24)}</span></figcaption></figure>`;
}

// ------------------------------------------------------------------------------------------------ declared
/** declared({party, words, names}) → the banner the night ends on. The words carry it; the colour is a bar. */
export function declared({ party = null, words = '', names = {} } = {}) {
  return `<div class="sb-declared ${mk(party)}" role="status" style="--m:${markOf(party)}">${party ? partyMark(party, 44) : ''}<p>${glyph('bc_declared', { size: 22, word: 'Declared' })}<b>${esc(words || `${partyFull(party, names)} declared`)}</b></p></div>`;
}

// ------------------------------------------------------------------------------------------------ callStrip
/** callStrip(items:[{name, prov, party, from, text}]) → notable calls, stepping in one at a time. */
export function callStrip(items = [], { names = {}, title = 'Calls' } = {}) {
  if (!items.length) return '';
  return `<section class="sb-calls" aria-label="${esc(title)}"><h4 class="sb-calls-h">${glyph('bc_declared', { size: 14, word: title })}</h4><ol class="sb-calls-list">${items.slice(0, 8).map((c, i) => {
    const gain = c.from && c.from !== c.party;
    return `<li class="sb-call" style="--i:${i};--m:${markOf(c.party)}"><b>${esc(c.name)}</b>${c.prov ? ` <span class="sb-call-prov">${esc(c.prov)}</span>` : ''} <span class="sb-call-w">${esc(c.text || (gain ? `${partyFull(c.party, names)} gain from ${partyFull(c.from, names)}` : `${partyFull(c.party, names)} hold`))}</span></li>`;
  }).join('')}</ol></section>`;
}

// ------------------------------------------------------------------------------------------------ flapBoard
/** flapBoard({cols:[{key, label, width}], rows, caption}) → a departures-style board of fixed-width cells. */
export function flapBoard({ cols = [], rows = [], caption = '' } = {}) {
  const cell = (v, wch) => { const t = String(v ?? '').toUpperCase().slice(0, wch); return `<span class="sb-flap-c" style="--w:${wch}">${esc(t)}</span>`; };
  return `<table class="sb-flap ui-flap">${caption ? `<caption>${esc(caption)}</caption>` : ''}<thead><tr>${cols.map((c) => `<th scope="col">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr style="--i:${i}">${cols.map((c) => `<td>${cell(r[c.key], c.width || 10)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

// ------------------------------------------------------------------------------------------------ stageStrip
/**
 * stageStrip({left, right, chair, noise, names}) → the floor as a strip: two people facing (each {who, party, role}),
 * the chair between them with no party tag, and ONE noise meter (ap-meter--dial, driven by anim setHeckle).
 */
export function stageStrip({ left = null, right = null, chair = null, noise = null, names = {}, lit = null, dial = false } = {}) {
  const side = (x, where) => (x ? `<div class="sb-stage-p sb-stage-p--${where}${lit === where ? ' is-lit' : ''}" style="--m:${markOf(x.party)}">${x.who ? `<span class="sb-stage-face${where === 'right' ? ' is-flip' : ''}">${faceOf(x.who, 96, x.expression || 'shout')}</span>` : ''}<p><b>${esc(x.who?.name || x.label || '')}</b><span>${esc(x.role || '')}</span>${x.party ? `<span class="sb-stage-party">${esc(partyFull(x.party, names))}</span>` : ''}</p></div>` : '<div class="sb-stage-p"></div>');
  const z = noise == null ? null : Math.max(0, Math.min(100, +noise));
  const zone = z == null ? '' : z < 25 ? 'Quiet' : z < 50 ? 'Murmurs' : z < 80 ? 'Uproar' : 'Order!';
  return `<section class="sb-stagestrip" aria-label="${esc(`${left?.who?.name || left?.label || ''} and ${right?.who?.name || right?.label || ''}${chair ? `, ${chair.role || 'the chair'} presiding` : ''}`)}">${side(left, 'left')}`
    + `<div class="sb-stage-chair">${chair?.who ? `<span class="sb-stage-face">${faceOf({ ...chair.who, party: null }, 56)}</span>` : ''}<p><b>${esc(chair?.who?.name || chair?.label || '')}</b><span>${esc(chair?.role || '')}</span></p>${z != null && dial ? `<div class="sb-noise-dial" data-noise="${z}">${heckleMeter(z, { label: 'The noise in the House', width: 140 })}<b class="sb-noise-z">${esc(zone)}</b></div>` : z != null ? `<div class="sb-noise" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${z}" aria-label="The noise in the House: ${zone}"><span class="sb-noise-l">Noise</span><span class="sb-noise-t"><i style="width:${z}%"></i></span><b>${esc(zone)}</b></div>` : ''}</div>`
    + `${side(right, 'right')}</section>`;
}

// ------------------------------------------------------------------------------------------------ statTile
/** A small sparkline of marks only (no text): a polyline, the last point dotted. Step mode draws a staircase. */
export function sparkPath(values = [], { w = 120, h = 32, step = false } = {}) {
  const v = values.filter((x) => x != null && !Number.isNaN(+x)).map(Number);
  // a trend needs three readings: below that a sparkline is a flat line and a dot
  if (v.length < 3) return '';
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  if (hi === lo) return '';   // nothing moved: the tile's 'no change' says it, a flat line would not
  const X = (i) => 2 + ((w - 6) * i) / (v.length - 1), Y = (x) => h - 3 - ((h - 6) * (x - lo)) / span;
  let d = `M${X(0).toFixed(1)} ${Y(v[0]).toFixed(1)}`;
  for (let i = 1; i < v.length; i++) d += step ? `H${X(i).toFixed(1)}V${Y(v[i]).toFixed(1)}` : `L${X(i).toFixed(1)} ${Y(v[i]).toFixed(1)}`;
  return `<svg class="sb-spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="${X(v.length - 1).toFixed(1)}" cy="${Y(v[v.length - 1]).toFixed(1)}" r="3" fill="currentColor"/></svg>`;
}
/** statTile({label, value, unit, delta, spark, step, places, note}) → one figure with its change and its trend. */
export function statTile({ label = '', value = 0, unit = '', delta: d = null, spark = null, step = false, places = 1, note = '' } = {}) {
  const v = typeof value === 'number' ? value.toFixed(places) : String(value);
  return `<div class="sb-tile" role="group" aria-label="${esc(`${label}: ${v}${unit}${d != null ? `, ${d > 0 ? 'up' : d < 0 ? 'down' : 'no change'} ${Math.abs(d).toFixed(places)}` : ''}`)}"><span class="sb-tile-l">${esc(label)}</span><b class="sb-num">${esc(v)}<small>${esc(unit)}</small></b>${delta(d, { places })}${spark ? sparkPath(spark, { step }) : ''}${note ? `<span class="sb-tile-n">${esc(note)}</span>` : ''}</div>`;
}

// ------------------------------------------------------------------------------------------------ provinceBars
/** Province names, east to west (the order of every province list on the board). */
export const PROVINCES = [['NL', 'Newfoundland'], ['PE', 'Prince Edward Island'], ['NS', 'Nova Scotia'], ['NB', 'New Brunswick'], ['QC', 'Quebec'], ['ON', 'Ontario'], ['MB', 'Manitoba'], ['SK', 'Saskatchewan'], ['AB', 'Alberta'], ['BC', 'British Columbia'], ['YT', 'Yukon'], ['NT', 'Northwest Territories']];
/**
 * provinceBars({provs:{code:{seats:{P:n}, vote:{P:pct}}}, home, names, caption}) → twelve small stacked bars, east to
 * west, each the width of the province's seats on one scale (Ontario the longest), the seat count beside the bar and
 * the vote share in words beneath. HTML, so every label is real text at its real size; a hidden table equivalent.
 */
export function provinceBars({ provs = {}, home = null, names = {}, caption = 'Seats by province' } = {}) {
  const rows = PROVINCES.filter(([c]) => provs[c]);
  const max = Math.max(1, ...rows.map(([c]) => Object.values(provs[c].seats || {}).reduce((a, b) => a + (+b || 0), 0)));
  const body = rows.map(([c, name]) => {
    const P = provs[c], s = P.seats || {}, tot = Object.values(s).reduce((a, b) => a + (+b || 0), 0);
    const segs = partyOrder(s).filter((p) => s[p] > 0).map((p) => `<i class="sb-pb-seg" style="flex-grow:${s[p]};--m:${markOf(p)}" title="${esc(`${partyFull(p, names)}: ${s[p]}`)}"></i>`).join('');
    const seatWords = partyOrder(s).filter((p) => s[p] > 0).map((p) => `${partyFull(p, names)} ${s[p]}`).join(', ');
    const v = P.vote || {};
    const vote = partyOrder(v).filter((p) => (+v[p] || 0) >= 1).map((p) => `${shortParty(p, names)} ${Math.round(+v[p])}%`).join(' · ');
    return `<li class="sb-pb${c === home ? ' is-home' : ''}" data-prov="${esc(c)}"><span class="sb-pb-name">${esc(name)}${c === home ? ' <small>(yours)</small>' : ''}</span><span class="sb-pb-bar" style="width:${Math.round(Math.max(4, (100 * tot) / max) * 10) / 10}%" aria-hidden="true">${segs}</span><b class="sb-pb-n">${tot}</b><span class="sb-pb-seats">${esc(seatWords)}</span>${vote ? `<span class="sb-pb-vote">Vote: ${esc(vote)}</span>` : ''}</li>`;
  }).join('');
  const used = partyOrder(Object.assign({}, ...rows.map(([c]) => provs[c].seats || {})));
  return `<figure class="sb-provbars" aria-label="${esc(caption)}"><ol class="sb-pb-list">${body}</ol><figcaption class="sb-pb-cap">${esc(caption)}. Bars on one scale: the longest is ${max} seats.</figcaption>`
    + sr(caption, ['Province', ...used.map((p) => partyFull(p, names)), 'Seats'], rows.map(([c, name]) => [name, ...used.map((p) => String((provs[c].seats || {})[p] || 0)), String(Object.values(provs[c].seats || {}).reduce((a, b) => a + (+b || 0), 0))])) + '</figure>';
}
const SHORT_P = { PC: 'Conservative', LIB: 'Liberal', NDP: 'New Democrat', SC: 'Social Credit', OTH: 'Other' };
const shortParty = (p, names = {}) => names[p] || SHORT_P[p] || partyFull(p, names);
