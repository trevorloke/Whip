// Elections and polling (owner feedback 7 Dec): election night results (general and by-elections) with the seat bar,
// the province map, vote and swing bars, seats changing hands, notable results, the player's riding ballot and a
// debrief for every party; the campaign desk; and the polling brief (national, regions, leaders, issues, advice).
import { seatsWord, ordinalNum, partyTag, partyName } from '../bridge.js';
import { S, g, st, W, art, esc, toast, weekOfLabel, inWeekOf, who } from '../core.js';
import { seatLegend, seatBar } from '../kit/forum.js';
import { confirmDialog } from '../kit/dialog.js';
import { venuePicture } from '../kit/liveslots.js';
import { pollHero } from '../kit/pollhero.js';
import { houseBoard, partyNames } from '../kit/board.js';
import { ridingMapSlot, mapTabs, mountMapTabs } from '../kit/ridingmap.js';
import { once } from '../kit/motion.js';

// every party by its name in state.parties, the four of 1979 and any that emerge (bridge partyName)
const PN = (k) => partyName(st(), k, 'long');
const PL = (k) => partyName(st(), k, 'plural');
const sign = (n) => `${n > 0 ? '+' : ''}${n}`;

export function render({ sub, args }) {
  if (sub === 'polls') return polls();
  return results(args[0], args[1]);
}

/** Horizontal share bars: rows [{party, pct, delta?}]. */
export function shareBars(rows, { max = null, mine = null } = {}) {
  const m = max || Math.max(50, Math.ceil(Math.max(0, ...rows.map((r) => +r.pct || 0)) / 10) * 10);
  return `<p class="ui-sb-scale">Scale: 0 to ${m}%</p><ul class="ui-sharebars">${rows.map((r) => `<li class="${r.party === mine ? 'is-mine' : ''}"><span class="ui-sb-name"><i class="ui-dot ui-dot--${esc(r.party)}"></i>${esc(r.label || PN(r.party) || r.party)}</span><span class="ui-sb-track"><span class="ui-seg--${esc(r.party)}" style="width:${Math.max(0.5, ((r.pct || 0) / m) * 100).toFixed(1)}%"></span></span><b>${esc(r.pct)}%</b>${r.delta != null ? (+r.delta ? `<small class="${r.delta > 0 ? 'is-up' : 'is-down'}">${r.delta > 0 ? '▲ +' : '▼ −'}${esc(Math.abs(r.delta))}<span class="ui-sr">${r.delta > 0 ? ' up' : ' down'}</span></small>` : '<small class="is-level">– no change</small>') : ''}</li>`).join('')}</ul>`;
}

// A candidate's name opens their file: every candidate is a person who can be met, called and written about.
function candLink(c, rid) {
  if (c.id === st().player.id) return `<b>${esc(c.name)}</b>`;
  return c.id ? `<a href="#person/${esc(c.id)}">${esc(c.name)}</a>` : `<button type="button" class="ui-linkbtn" data-action="meet-cand" data-rid="${esc(c.rid || rid || '')}" data-party="${esc(c.party)}" data-name="${esc(c.name)}" title="Open their file: meet, call or interview them">${esc(c.name)}</button>`;
}
function ballotTable(b, rid = null) {
  return `<table class="ui-table ui-ballot"><thead><tr><th>Candidate</th><th>Party</th><th>Votes</th><th>%</th></tr></thead><tbody>${b.map((c, i) => `<tr class="${i === 0 ? 'is-win' : ''}"><td>${candLink(c, rid)}${c.incumbent ? ' <small>(incumbent)</small>' : c.ran ? ` <small>(ran ${c.ran === 1 ? 'once' : `${c.ran} times`} before)</small>` : ''}${i === 0 ? ' ✓' : ''}</td><td><i class="ui-dot ui-dot--${esc(c.party)}"></i>${esc(partyTag(c.party))}</td><td>${esc(c.votes.toLocaleString('en-CA'))}</td><td>${esc(c.pct)}</td></tr>`).join('')}</tbody></table>`;
}

function debriefs(d, mine) {
  return `<div class="ui-debriefs">${Object.entries(d || {}).sort(([a], [b]) => (b === mine) - (a === mine)).map(([k, x]) => `<div class="ui-debrief${k === mine ? ' is-mine' : ''}">${art.emblem(k, { size: 28 })}<div><p><b>${esc(x.feedback)}</b></p><p class="ui-dim">Advice: ${esc(x.advice)}</p></div></div>`).join('')}</div>`;
}

// ------------------------------------------------------------------------------------------------ results
function results(arg, pick = null) {
  const list = g().view('elections');
  if (!list.length) return `<section class="ui-panel ui-shortnote"><h1>Election results</h1><p>No writ has been returned since you took your seat. When a general election or a by-election is counted, the return for every riding is filed here.</p><p>Until then the polling brief says where the parties stand.</p><p class="ui-tray-acts"><a class="ui-btn ui-btn--gold" href="#polls">The polling brief</a><a class="ui-btn" href="#live">On now</a></p></section>`;
  const i = Math.min(list.length - 1, Math.max(0, +arg || 0));
  const e = list[i];
  if (pick && e.ballots?.[pick]) lookRid = pick;
  const mine = st().player.party;
  const nav = archiveNav(list, i);
  if (e.kind === 'by') {
    const byNames = partyNames(e.ballot.map((c) => c.party).concat(e.formerParty ? [e.formerParty] : []));
    const ballot = e.ballot.map((c) => ({ ...c, who: c.id ? who(c.id) : null, player: c.id === st().player.id }));
    return `<section class="ui-results ui-results--by g-record sb-stage sb-watch"><header class="ui-pagehead ui-pagehead--poster"><p class="ui-kicker">By-election · ${esc(e.name)} (${esc(e.prov)})</p><h1>${esc(e.headline)}</h1><p>${esc(e.reading)}</p></header>${nav}
    <div class="ui-wrap-grid"><div class="ui-panel"><h2>The ballot</h2>${art.ridingCard({ id: e.ridingId, name: e.name, prov: e.prov, ballot, prev: e.formerParty ? { winner: e.formerParty } : null, margin: e.margin, marginVotes: e.marginVotes ?? marginOf(e.ballot), names: byNames, cand: (c) => candLink(c, e.ridingId), heading: 'h3' })}${e.playerWon != null ? `<p><b>${e.playerWon ? 'You won. You take your seat when the House next sits.' : 'You lost this one. <a href="#nomination">Choose what comes next: run here again, go home, or go back to your old work ›</a>'}</b></p>` : ''}</div>
    <div class="ui-panel"><h2>Swing since ${esc(e.swingSince || '1979')}</h2>${voteMeters(e.ballot.map((c) => [c.party, c.pct]), e.swing, byNames)}<p class="ui-dim" data-margin>Margin: ${esc(marginText(e.margin, e.marginVotes ?? marginOf(e.ballot)))}.</p></div></div>
    ${e.debrief ? `<div class="ui-panel"><h2>What it means for each party</h2>${debriefs(e.debrief, mine)}</div>` : summaryNote()}</section>`;
  }
  const names = partyNames(Object.keys({ ...e.seats, ...(e.prevSeats || {}), ...(e.vote || {}) }));
  const NM = (k) => names[k] || PN(k) || k;
  const PROV = Object.fromEntries(art.PROVINCES);
  const gains = Object.entries(e.gains || {}).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  const chip = (p) => `<span class="sb-chip" style="--m:${art.markOf(p)}">${esc(NM(p))}</span>`;
  const changes = e.changes.slice(0, 40).map((c) => `<li class="sb-ft"><span class="sb-ft-r"><b>${esc(c.name)}</b> <small>${esc(PROV[c.prov] || c.prov)}</small></span><span class="sb-ft-chips">${chip(c.from)}<span class="sb-ft-arrow" aria-hidden="true">→</span><span class="ui-sr"> to </span>${chip(c.to)}</span><small class="sb-ft-n">${c.loser ? `${esc(c.loser)} defeated · ` : ''}margin ${esc(pts(c.margin))} points</small></li>`).join('');
  return `<section class="ui-results g-record sb-stage sb-watch"><header class="ui-pagehead ui-pagehead--poster"><p class="ui-kicker">Election night · ${esc(weekOfLabel(e.week))} · the ${esc(ordinalNum(e.parliament))} Parliament · <a href="#night/${i}">Watch the night unfold ›</a></p><h1>${esc(e.headline)}</h1><p>Turnout ${esc(e.turnout)}%. ${seatsWord(esc(e.changed ?? e.changes.length))} changed hands.${e.oldGov && e.oldGov !== e.government ? ` A change of government: the ${esc(PL(e.oldGov))} are out.` : ''}</p></header>${hqPlate(e)}${nav}
  <div class="g-record sb-stage sb-results-board"><h2>The new House</h2>${houseBoard(e.seats, { prev: e.prevSeats || null, vote: e.vote })}</div>
  <div class="ui-wrap-grid sb-results-grid"><div class="ui-panel"><h2>The popular vote</h2>${voteMeters(Object.entries(e.vote).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]), e.swing, names)}<p class="ui-dim">The tick marks the last election; the change is beside the share.</p></div>
  <div class="ui-panel"><h2>Province by province</h2>${art.provinceBars({ provs: e.provs, home: e.mine ? W().ridingById[e.mine.id]?.prov : null, names: Object.fromEntries(Object.entries(names).map(([k, v]) => [k, v])) })}</div></div>
  ${e.mine ? `<div class="ui-panel ui-myriding"><h2>Your riding</h2>${card(e, e.mine.id, { was: e.mine.was, margin: e.mine.margin })}</div>` : ''}
  <div class="ui-wrap-grid sb-results-grid"><div class="ui-panel"><h2>Notable results</h2>${e.notable.length ? `<ul>${e.notable.map((n) => `<li class="${n.held ? '' : 'is-down'}">${esc(n.text)}</li>`).join('')}</ul>` : '<p class="ui-dim">No big names fell.</p>'}${e.close ? `<h3>The closest races</h3><ul>${e.close.map((c) => `<li>${esc(c.name)} <small>${esc(PROV[c.prov] || c.prov)}</small>: ${esc(NM(c.winner))} by ${esc(pts(c.margin))} points</li>`).join('')}</ul>` : ''}</div>
  <div class="ui-panel"><h2>Seats changing hands</h2>${gains.length ? `<p class="sb-ft-net">${gains.map(([k, n]) => `<span>${esc(NM(k))} <b>${n > 0 ? '▲ +' : '▼ −'}${Math.abs(n)}</b></span>`).join('')}</p>` : ''}<ul class="sb-ft-list">${changes}</ul>${(e.changed ?? e.changes.length) > Math.min(40, e.changes.length) ? `<p class="ui-dim">And ${(e.changed ?? e.changes.length) - Math.min(40, e.changes.length)} more.</p>` : ''}</div></div>
  ${e.ballots ? anyRiding(e, i) : ''}
  ${e.debrief ? `<div class="ui-panel"><h2>The verdict for each party</h2>${debriefs(e.debrief, mine)}</div>` : summaryNote()}</section>`;
}
/** The popular vote as the one meter per party: the share on a 0 to 100 scale, last time's tick, the change. */
function voteMeters(rows, swing = {}, names = {}) {
  return `<div class="sb-votemeters">${rows.map(([k, v]) => { const d = swing?.[k]; const last = d != null ? (v - d) / 100 : null; return art.meter(v / 100, { label: names[k] || PN(k) || k, valueText: `${(+v).toFixed(1)}%`, delta: d, last, party: k }); }).join('')}</div>`;
}
const pts = (m) => (Number(m) || 0).toFixed(1);
const marginOf = (rows) => (rows && rows.length > 1 ? (rows[0].votes || 0) - (rows[1].votes || 0) : 0);
/** "12.3 points (4,321 votes)": one decimal, and in votes. */
const marginText = (m, votes) => `${pts(m)} points${votes ? ` (${Number(votes).toLocaleString('en-CA')} votes)` : ''}`;
const summaryNote = () => '<p class="ui-dim ui-panel">An older election: the archive keeps its summary (the seats, the vote, the provinces and your riding). The full night is kept for the latest few.</p>';
/**
 * A riding's ballot from the election's stored ballots (one count of the votes for every panel), with the people's
 * files from the player's riding report where it has them; the player's own riding report when ballots are gone.
 */
export function ridingRows(e, rid) {
  const rows = e.ballots?.[rid];
  const known = rid === e.mine?.id ? Object.fromEntries((e.mine.ballot || []).map((c) => [c.party, c])) : {};
  if (!rows) return (e.mine?.id === rid && e.mine.ballot) || [];
  const r = W().ridingById[rid];
  const cast = Math.round((r?.electors || 40000) * (r?.turnoutPct || 70) / 100);
  return rows.map(([party, name, pct, votes]) => ({ party, name, pct, votes: votes ?? Math.round(cast * pct / 100), rid, id: known[party]?.name === name ? known[party].id : null, incumbent: known[party]?.incumbent || false, ran: known[party]?.ran || 0 }));
}
/** The archive, by Parliament: each Parliament's general election and the by-elections held in it. */
function archiveNav(list, i) {
  const groups = new Map();
  list.forEach((x, j) => { const key = x.parliament || 0; if (!groups.has(key)) groups.set(key, []); groups.get(key).push([x, j]); });
  const keys = [...groups.keys()].sort((a, b) => b - a);
  // one segmented control per Parliament: the elections side by side in one ruled box, the one shown filled
  const seg = (k) => { const items = groups.get(k).sort((a, b) => (a[0].kind === 'general' ? -1 : 0) - (b[0].kind === 'general' ? -1 : 0) || b[0].week - a[0].week); return `<div class="sb-segctl" role="group" aria-label="${k ? `Elections of the ${esc(ordinalNum(k))} Parliament` : 'Earlier elections'}"><span class="sb-segctl-k">${k ? `The ${esc(ordinalNum(k))} Parliament` : 'Earlier'}</span><span class="sb-segctl-row">${items.map(([x, j]) => `<a class="sb-segctl-b${j === i ? ' is-on' : ''}" href="#results/${j}"${j === i ? ' aria-current="page"' : ''}>${esc(x.kind === 'general' ? `General, ${weekOfLabel(x.week)}` : `${x.name}, ${weekOfLabel(x.week)}`)}</a>`).join('')}</span></div>`; };
  const cur = keys.find((k) => groups.get(k).some(([, j]) => j === i)) ?? keys[0];
  const rest = keys.filter((k) => k !== cur);
  return `<div class="ui-archive" data-archive>${seg(cur)}${rest.length ? `<details class="ui-archive-parl"><summary>Earlier Parliaments <span class="ui-dim">${rest.length}</span></summary>${rest.map(seg).join('')}</details>` : ''}</div>`;
}
// Every riding's ballot, with every candidate by name (the latest election keeps them all): the 282 squares and the
// riding map as two tabs, a search box, and one riding card for the riding chosen (it opens on the player's own).
let lookRid = null;
/** One riding as a card: every candidate with a face, votes, share, the margin and the swing. One count of the votes. */
function card(e, rid, { was = null, margin = null } = {}) {
  const r = W().ridingById[rid] || {};
  const rows = ridingRows(e, rid);
  const ballot = rows.map((c) => ({ ...c, who: c.id ? who(c.id) : { id: `cand-${rid}-${c.party}`, name: c.name, party: c.party, kind: 'generated', gender: '?' }, player: c.id === st().player.id }));
  const prevWinner = was ?? e.ridings?.[rid]?.[1] ?? null;
  return art.ridingCard({ id: rid, name: r.name || e.mine?.name || rid, prov: r.prov || '', ballot, prev: prevWinner ? { winner: prevWinner } : null, margin: margin ?? e.ridings?.[rid]?.[2] ?? null, marginVotes: marginOf(rows) || null, swing: e.swing, cand: (c) => candLink(c, rid), heading: 'h3' });
}
function anyRiding(e, i = 0) {
  const rs = Object.values(W().ridingById).sort((a, b) => a.prov.localeCompare(b.prov) || a.name.localeCompare(b.name));
  if (!lookRid || !e.ballots[lookRid]) lookRid = e.mine?.id && e.ballots[e.mine.id] ? e.mine.id : rs[0].id;
  const holder = (id) => e.ridings?.[id] || null;
  const grid = art.seatGrid({ regions: art.byRegion(rs.map((x) => ({ id: x.id, name: x.name, prov: x.prov, party: holder(x.id)?.[0] || 'OTH' }))), href: (id) => `#results/${i}/${id}`, mine: e.mine?.id || null });
  const map = ridingMapSlot('results-map', { data: (id) => { const h = holder(id); return h ? { party: h[0], prevParty: h[1], marginPct: h[2] } : null; }, theme: 'chrome', title: 'Who won each riding', onPick: pickRiding });
  return `<div class="ui-panel ui-anyriding"><h2>Riding by riding</h2><p class="ui-help">Every candidate in every riding is a person. Choose a riding on the squares or the map, or find it by name; a name on the ballot opens that person's file, win or lose.</p>`
    + mapTabs('results-ridings', { gridHtml: grid, mapHtml: map })
    + `<label class="ui-field sb-find"><span>Find a riding</span><input class="k-line" type="search" list="results-riding-names" data-find-riding autocomplete="off" placeholder="Name of a riding"></label><datalist id="results-riding-names">${rs.map((x) => `<option value="${esc(x.name)}"></option>`).join('')}</datalist>`
    + `<div class="sb-riding-pick" data-riding-pick>${card(e, lookRid)}</div></div>`;
}
/** Show one riding's card in the 'Riding by riding' panel without losing the reader's place. */
function pickRiding(rid) {
  lookRid = rid;
  S.keepScroll = true;
  Promise.resolve(S.render()).then(() => document.querySelector('[data-riding-pick]')?.scrollIntoView({ block: 'nearest' }));
}
function slateList(cs) {
  return cs.length ? `<ul class="ui-slate">${cs.map((c) => `<li><i class="ui-dot ui-dot--${esc(c.party)}"></i>${candLink(c, c.rid)} <span class="ui-dim">${esc(partyTag(c.party))}${c.incumbent ? ', the sitting member' : c.player ? ', you' : c.runs?.length ? `, ran ${c.runs.length === 1 ? 'once' : `${c.runs.length} times`} before` : ', a first run'}</span></li>`).join('')}</ul>` : '';
}

// ------------------------------------------------------------------------------------------------ the polling brief
export function pollsPanel(b, { full = false } = {}) {
  const mine = b.mine;
  const names = partyNames(b.national.map((n) => n.party));
  const NM = (k) => names[k] || PN(k) || k;
  const adv = Object.entries(b.advice).sort(([a], [c]) => (c === mine) - (a === mine));
  const head = `<h2>${full ? 'The national numbers' : 'The polling brief'}</h2><p class="ui-dim">${b.estimated ? 'No fresh polls: an estimate from the last ones.' : `${esc(b.nPolls)} polls in the average.`} Projected seats: ${Object.entries(b.seats).filter(([, n]) => n).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${esc(NM(k))} ${n}`).join(' · ')}.</p>
  ${shareBars(b.national.map((n) => ({ party: n.party, pct: n.pct, delta: n.change })), { mine })}`;
  if (!full) return `${head}<p class="ui-help"><b>Your strategists:</b> ${esc(b.advice[mine]?.text || '')}</p><a href="#polls">Regions, leaders, issues and advice for every party ›</a>`;
  const regions = art.smallMultiples({ panels: b.regions.map((r) => ({ title: r.region, lead: r.leader, rows: b.national.map((n) => ({ party: n.party, pct: +r.shares[n.party] || 0 })) })), names, caption: 'By region' });
  const leaders = `<div class="sb-leaders">${b.leaders.map((l) => { const w = l.id ? who(l.id) : null; const net = Math.round(l.approve - l.disapprove); return `<article class="sb-leader" style="--m:${art.markOf(l.party)}"><header>${w ? `<span class="sb-leader-face">${face96(w)}</span>` : ''}<div><h4>${l.id ? `<a href="#person/${esc(l.id)}">${esc(l.name)}</a>` : esc(l.name)}</h4><p class="sb-leader-p">${art.partyMark(l.party, 24)}<span>${esc(NM(l.party))}</span></p></div><b class="sb-leader-net ${net > 0 ? 'is-up' : net < 0 ? 'is-down' : ''}">${net > 0 ? '+' : net < 0 ? '−' : ''}${Math.abs(net)}<small>net</small></b></header>${art.diverging({ rows: [{ label: 'Approval', right: l.approve, left: l.disapprove }], max: 100, caption: `${l.name}: approve and disapprove` })}<p class="sb-leader-pm">Best prime minister: <b>${esc(l.bestPm)}%</b></p></article>`; }).join('')}</div>`;
  const issues = art.ranked({ rows: b.issues.map((i) => ({ label: i.title, value: +i.important || 0, party: i.owner, note: `Most trusted: ${NM(i.owner)} ${i.trust?.[i.owner] ?? ''}%` })), caption: 'The most important problem', names });
  return `<div class="sb-polls">${head}
  <h3>By region</h3>${regions}
  <h3>The leaders</h3>${leaders}
  <div class="sb-polls-two"><div><h3>The issues</h3>${issues}</div>
  <div><h3>Advice for each party</h3><div class="ui-debriefs">${adv.map(([k, a]) => `<div class="ui-debrief${k === mine ? ' is-mine' : ''}">${art.partyMark(k, 28)}<div><p><b>${esc(NM(k))}</b> · ${esc(a.seats)} projected seats</p><p>${esc(a.text)}</p></div></div>`).join('')}</div></div></div></div>`;
}
const face96 = (w) => { try { return art.face(w, { size: 56 }); } catch { return ''; } };

export function campaignPanel(c) {
  if (!c) return '';
  const cal = c.general ? `<ol class="ui-campaign-cal">${c.calendar.map((x) => `<li class="${x.done ? 'is-done' : ''}${x.now ? ' is-now' : ''}"><b>${esc(x.label)}</b> <small>${esc(x.weeksLeft)} wk${x.weeksLeft === 1 ? '' : 's'} out</small>${x.text ? `<br><span class="ui-dim">${esc(x.text)}</span>` : ''}</li>`).join('')}</ol>` : '';
  const by = c.byElections.map((b) => `<li><a href="#by/${esc(b.ridingId)}"><b>${esc(b.name)}</b></a>: polling day ${esc(inWeekOf(b.pollingWeek))}${b.playerCandidate ? ' · <b>you are the candidate</b>' : b.playerHours ? ` · you have given ${esc(b.playerHours)} h` : ''}${b.canContest ? ` <button type="button" class="ui-btn ui-btn--small" data-action="by-contest" data-id="${esc(b.ridingId)}">Run here</button>` : ''}${slateList(b.candidates || [])}</li>`).join('');
  return `<div class="ui-panel ui-campaign"><h2>${c.general ? `The campaign: ${esc(c.weeksLeft)} weeks to polling day` : 'By-elections'}</h2>${cal}${by ? `<ul>${by}</ul>` : ''}${(c.candidates || []).length ? `<h3>On the ballot in your riding</h3>${slateList(c.candidates)}` : ''}
  <p class="ui-help">Campaign activities are open in your plan: canvassing, local ads, the all-candidates debate, the leader's tour stop, endorsements, platform pitches, debate prep and get-out-the-vote.${c.general ? ` Your work has added ${esc(Math.round(c.push * 100) / 100)} points to the party nationally.` : ''}</p><p class="ui-more-link">${c.general ? '<a href="#campaign">The campaign trail: the tours and the leaders\' debate ›</a> · ' : ''}<a href="#polls">The polling brief ›</a></p></div>`;
}

function polls() {
  const b = g().view('polls');
  return `<section class="ui-polls g-record sb-stage sb-watch"><header class="ui-pagehead"><h1>The polling brief</h1><p>${esc(weekOfLabel(b.week))}. National, regional, leaders and issues, with what each party's strategists should do next.</p></header>
  ${campaignPanel(g().view('desk').campaign)}<div class="ui-panel ui-polls-hero"><h2>The polling average</h2>${pollHero('polls-hero')}</div><div class="ui-panel">${pollsPanel(b, { full: true })}</div><p class="ui-more-link"><a href="#pulse">The Pulse: poll chart and seat map ›</a> · <a href="#results">Election results ›</a></p></section>`;
}

export function mount(root) {
  mountMapTabs(root);
  // the seats that changed hands arrive one after another, once per results page in a session (style bible 9)
  const rows = root.querySelectorAll('.ui-results .sb-ft-list > li');
  if (rows.length && once(`results:${location.hash}`)) art.cascade(rows);
  root.querySelector('.ui-anyriding .sb-grid')?.addEventListener('click', (ev) => { const a = ev.target.closest('.sb-sq[data-rid]'); if (!a) return; ev.preventDefault(); pickRiding(a.dataset.rid); });
  root.querySelector('[data-find-riding]')?.addEventListener('change', (ev) => { const q = ev.target.value.trim().toLowerCase(); const r = Object.values(W().ridingById).find((x) => x.name.toLowerCase() === q) || Object.values(W().ridingById).find((x) => x.name.toLowerCase().startsWith(q)); if (r) pickRiding(r.id); });
}
export async function onAction(act, el) {
  if (act === 'meet-cand') { const r = g().meetCandidate(el.dataset.rid, el.dataset.party, el.dataset.name || null); if (r.ok) location.hash = `#person/${r.id}`; else toast(esc(r.error || 'Nobody of that name.'), { kind: 'warn' }); return true; }
  if (act === 'by-contest') { let r = g().contestBy(el.dataset.id); if (!r.ok && r.confirm && (await confirmDialog({ title: 'Contest this by-election?', body: r.why, confirm: 'Contest it', cancel: 'Stay put', danger: true }))) r = g().contestBy(el.dataset.id, { confirm: true }); toast(r.ok ? 'You are the candidate. Put campaign activities in your plan.' : esc(r.why || 'Not possible'), { kind: r.ok ? 'milestone' : 'error' }); S.keepScroll = true; S.render(); return true; }
  return false;
}

/** The winning party's headquarters on election night: a photograph of the empty room when one is held, else nothing. */
function hqPlate() {
  const p = venuePicture('event-hq-victory', { venue: 'ballroom', size: 'metropolis', night: true });
  return art.plate(p.id, { ratio: '3:1', className: 'pl-head', eager: true, sizes: '(max-width: 760px) 100vw, 1200px' });
}
