// The Extra and the newsmagazine cover (style bible 10, 11). Pure string functions on newsprint stock.
//  extraEdition(x): the paper's election Extra. A banner headline across the page, the seat bar with the majority
//    notch (party marks are the fill with an ink keyline; no figure sits inside a mark: each party's seats are set
//    beside its mark in ink), the leaders' drawn heads in a row, and the squares of the House by region (seatGrid)
//    in newsprint inks. A visually hidden table carries the same figures.
//  magazineCover(x): a 4:5 cover. The nameplate on a solid band above, three cover lines on a solid band below,
//    and between them the cover plate when the manifest lists a file, else a typographic cover on a spot field.
import { esc } from '../util.js';
import { face } from '../faces.js';
import { masthead } from './masthead.js';
import { partyOrder, partyFull, markOf, seatGrid, byRegion } from '../board.js';
import { plate, plateInfo } from '../plates.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const sign = (d) => (d > 0 ? `+${d}` : d < 0 ? `−${Math.abs(d)}` : '0');
const tri = (d) => (d > 0 ? '▲' : d < 0 ? '▼' : '');

/** The Extra's banner line, from the figures: '<Party> win a majority' or '<Party> to form a minority'. */
export function extraHeadline({ government, majority, names = {} } = {}) {
  if (!government) return 'The country has voted';
  const n = partyFull(government, names);
  const pl = /s$/i.test(n) ? n : `${n}s`;
  const who = /^(Liberal|New Democratic|Progressive Conservative|Social Credit)$/.test(n) ? ({ Liberal: 'Liberals', 'New Democratic': 'New Democrats', 'Progressive Conservative': 'Tories', 'Social Credit': 'Creditistes' })[n] : pl;
  return `${who} ${majority ? 'win a majority' : 'to form a minority'}`;
}

/**
 * extraEdition({ outlet, date, dateLine, seats, prevSeats, total, majority (seat count), isMajority, government,
 *   leaders: {party: Who}, ridings: [{id, name, prov, party}], names, mine (riding id), headline?, deck?, href? })
 */
export function extraEdition(x = {}, opts = {}) {
  const o = x.outlet || {};
  const s = x.seats || {};
  const prev = x.prevSeats || null;
  const T = x.total || Object.values(s).reduce((a, b) => a + (+b || 0), 0) || 282;
  const maj = x.majority || Math.floor(T / 2) + 1;
  const names = x.names || {};
  const ps = partyOrder({ ...s, ...(prev || {}) }).filter((p) => (s[p] || 0) > 0);
  const head = x.headline || extraHeadline({ government: x.government, majority: x.isMajority, names });
  const gov = x.government ? partyFull(x.government, names) : '';
  const deck = x.deck || (gov ? `The ${gov} party takes ${plural(s[x.government] || 0, 'seat')} of ${T}; ${maj} were needed for a majority.` : '');
  const at = ((maj / T) * 100).toFixed(2);
  const words = ps.map((p) => `${partyFull(p, names)} ${s[p]}`).join(', ');
  const bar = `<div class="np-xbar" role="img" aria-label="${esc(`Seats won: ${words}. ${maj} for a majority.`)}">${ps.map((p) => `<span class="np-xseg" style="flex:${s[p]};--m:${markOf(p)}" data-party="${esc(p)}" data-seats="${s[p]}"></span>`).join('')}<i class="np-xnotch" style="left:${at}%" aria-hidden="true"></i></div>`
    + `<p class="np-xmaj" style="--at:${at}%">${maj} for a majority</p>`;
  const key = `<ul class="np-xkey">${ps.map((p) => { const d = prev ? (s[p] || 0) - (prev[p] || 0) : null; return `<li><i class="np-xmark" style="--m:${markOf(p)}" aria-hidden="true"></i><span class="np-xname">${esc(partyFull(p, names))}</span><b class="np-xn">${s[p]}</b>${d != null ? `<span class="np-xd">${tri(d) ? `<span aria-hidden="true">${tri(d)}</span> ` : ''}${sign(d)}</span>` : ''}</li>`; }).join('')}</ul>`;
  const L = x.leaders || {};
  const leaders = ps.filter((p) => L[p]).map((p) => `<figure class="np-xleader${p === x.government ? ' is-gov' : ''}">${face(L[p], { size: 'md', frame: 'news' })}<figcaption><b>${esc(L[p].name || '')}</b><span>${esc(partyFull(p, names))}, ${plural(s[p] || 0, 'seat')}</span></figcaption></figure>`).join('');
  const grid = (x.ridings || []).length ? `<div class="np-xgrid">${seatGrid({ regions: byRegion(x.ridings), href: x.ridingHref || ((id) => `#riding/${id}`), mine: x.mine || null, names })}</div>` : '';
  const table = `<div class="sb-sr"><table><caption>Seats won${prev ? ' and the change since the last House' : ''}</caption><thead><tr><th scope="col">Party</th><th scope="col">Seats</th>${prev ? '<th scope="col">Change</th>' : ''}</tr></thead><tbody>${ps.map((p) => `<tr><th scope="row">${esc(partyFull(p, names))}</th><td>${s[p]}</td>${prev ? `<td>${sign((s[p] || 0) - (prev[p] || 0))}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
  const more = x.href ? `<p class="np-acts"><a href="${esc(x.href)}">Full results, riding by riding</a></p>` : '';
  return `<article class="ap-paper ap-paper--full ap-paper--${esc(o.mastheadStyle || 'broadsheet_modern')} np-extra" lang="en" data-extra aria-label="${esc(`${o.name || 'The paper'}: Extra. ${head}`)}">`
    + masthead(o, { date: x.date, dateLine: x.dateLine, edition: 'Extra', price: x.price })
    + `<p class="np-xflag"><span>Extra</span><span>Election results</span></p>`
    + `<h2 class="np-xhl">${esc(head)}</h2>${deck ? `<p class="ap-deck np-xdeck">${esc(deck)}</p>` : ''}`
    + `<section class="np-xseats" aria-label="The new House">${bar}${key}</section>`
    + (leaders ? `<div class="np-xleaders">${leaders}</div>` : '')
    + grid + table + more + '</article>';
}

// ------------------------------------------------------------------------------------------------ the cover
/** Which cover plate a story wants: energy, unity or an election; null when none fits. */
const COVER_ISSUES = {
  'cover-energy': ['gas_tax', 'petro_can', 'oil_pricing', 'energy_security', 'energy', 'oil'],
  'cover-unity': ['referendum', 'constitution', 'west_alienation', 'unity', 'sovereignty', 'quebec'],
  'cover-election': ['election', 'by_election', 'byelection', 'leadership', 'convention', 'campaign'],
};
export function coverFor(story = {}) {
  const keys = [story.issueId, story.topic, String(story.kicker || '').toLowerCase()].filter(Boolean).map((k) => String(k).toLowerCase());
  for (const [id, list] of Object.entries(COVER_ISSUES)) if (keys.some((k) => list.includes(k))) return id;
  const h = String(story.headline || '').toLowerCase();
  if (/\b(oil|gas(oline)?|energy|pump)\b/.test(h)) return 'cover-energy';
  if (/\b(referendum|unity|constitution|sovereignty)\b/.test(h)) return 'cover-unity';
  if (/\b(election|vote|ballot|leadership|convention)\b/.test(h)) return 'cover-election';
  return null;
}
const SPOT = { 'cover-energy': 'ochre', 'cover-unity': 'blue', 'cover-election': 'red' };

/**
 * magazineCover({ outlet, date, dateLine, price, lead, lines: [three cover lines], cover? }, { size: 'full'|'thumb' })
 * The cover story's headline is the big line; the three cover lines are the issue's other stories.
 */
export function magazineCover(x = {}, opts = {}) {
  const o = x.outlet || {};
  const lead = x.lead || {};
  const id = x.cover || coverFor(lead);
  const file = id && plateInfo(id)?.file;
  const lines = (x.lines || []).filter(Boolean).slice(0, 3);
  const size = opts.size || 'full';
  const mid = file
    ? `<div class="np-cv-pic">${plate(id, { ratio: '4:5', treatment: 'plate', sizes: '(max-width: 640px) 100vw, 480px' })}</div><div class="np-cv-story"><p class="np-cv-hl">${esc(lead.headline || '')}</p></div>`
    : `<div class="np-cv-type np-cv-type--${esc(SPOT[id] || 'ochre')}">${lead.kicker ? `<p class="np-cv-kick">${esc(lead.kicker)}</p>` : ''}<p class="np-cv-hl">${esc(lead.headline || '')}</p>${lead.deck && size !== 'thumb' ? `<p class="np-cv-deck">${esc(lead.deck)}</p>` : ''}</div>`;
  return `<article class="ap-paper ap-paper--monthly_magazine ap-paper--${esc(size)} np-cover" lang="en" data-cover="${esc(id || '')}" aria-label="${esc(`${o.name || ''} cover: ${lead.headline || ''}`)}">`
    + `<div class="np-cv-top">${masthead(o, { date: x.date, dateLine: x.dateLine, price: x.price })}</div>`
    + mid
    + (lines.length && size !== 'thumb' ? `<ul class="np-cv-lines">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '')
    + '</article>';
}
