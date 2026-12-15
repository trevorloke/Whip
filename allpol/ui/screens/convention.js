// A party's policy convention (owner, 7 Dec): one page from the call to the morning after. The calendar of every
// party's convention; the bid for the host city (the cities, their people, the tally board of the national
// executive); the resolutions book; the count for and against the leader; then the three days, one beat on screen at
// a time, the leader's speech line by line, and the secret ballot counted region by region against the 50 and 70
// lines. Finished beats fold to a line. Every button acts, or says why it cannot.
import { S, g, st, art, esc, toast, weekOfLabel, who } from '../core.js';
import { venuePicture } from '../kit/liveslots.js';
import { PARTY_TINT } from '../forum/boardhead.js';
import { partyHead, countUp } from '../kit/board.js';
import { CITY_BY_ID } from '../../engine/rules/conventions.js';

const step = {};      // how far a count (or a roll call) has been revealed, by key
const drafts = {};    // what the player has typed, by composer key (kept across re-renders)
const open = {};      // which composer or picker is open
const again = () => { S.keepScroll = true; S.render(); };
const say = (r, okKind = 'info') => toast(r.ok ? esc(r.text || 'Done.') : esc(r.error || 'Not possible.'), { kind: r.ok ? okKind : 'error', ms: 6200 });
const num = (n) => Number(n).toLocaleString('en-CA');
const face = (id, size = 'sm') => { try { const w = id ? who(id) : null; return w ? art.face(w, { size }) : ''; } catch { return ''; } };
const back = '<p class="ui-more-link"><a href="#convention">Every party\'s convention ›</a> · <a href="#live">Everything that is on ›</a></p>';
const BAND_CHIP = { out: '<span class="ui-chip ui-chip--whip">Out</span>', weak: '<span class="ui-chip ui-chip--leaked">Under 70</span>', safe: '<span class="ui-chip ui-chip--pmb">Confirmed</span>' };
const paras = (list) => (list || []).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('');
const btn = (label, action, data = {}, { cls = '', disabled = null } = {}) => `<button type="button" class="ui-btn ${cls}" data-action="${action}"${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}${disabled ? ` aria-disabled="true" data-why="${esc(disabled)}"` : ''}>${esc(label)}</button>`;
const opt = (o, action, data = {}) => `<button type="button" class="ui-live-opt" data-action="${action}" data-id="${esc(o.id)}"${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}><b>${esc(o.label)}</b>${o.preview ? `<span>${esc(o.preview)}</span>` : ''}</button>`;

export function render({ args }) {
  if (!args[0]) return index();
  const sc = g().convention(args[0]);
  if (!sc || sc.none) return index();
  return page(sc);
}

// ------------------------------------------------------------------------------------------------ the calendar
function index() {
  const cal = g().convention('__none__').calendar || [];
  const card = (c) => `<li class="ui-cv-cal${c.mine ? ' is-mine' : ''}"><div class="ui-cv-cal-head">${art.emblem(c.party, { size: 26 })}<h2>${c.id ? `<a href="#convention/${esc(c.id)}">${esc(c.name)}</a>` : esc(c.name)}${c.mine ? ' <span class="ui-chip ui-chip--gm">Your party</span>' : ''}</h2></div>
    <p class="ui-cv-when"><b>${c.firm ? esc(c.dates) : `About ${esc(weekOfLabel(c.week))}`}</b>${c.host ? ` · ${esc(c.host)}, ${esc(c.hall)}` : c.firm ? ' · the city is not yet chosen' : ''}</p>
    <p>${esc(c.stage)}${c.next && c.next.step !== 'convention' ? `; next, ${esc(c.next.label)}${c.next.weeks ? ` in ${esc(c.next.weeks)} week${c.next.weeks === 1 ? '' : 's'}` : ' this week'}` : c.weeksLeft != null ? `; ${c.weeksLeft ? `${esc(c.weeksLeft)} week${c.weeksLeft === 1 ? '' : 's'} away` : 'this week'}` : ''}. ${esc(num(c.delegates))} delegates${c.small ? ' (a smaller convention)' : ''}.</p>
    ${c.bidders.length ? `<p class="ui-dim">Bidding: ${esc(c.bidders.join(', '))}.</p>` : ''}${c.postponed ? `<p class="ui-dim">Put back from ${esc(weekOfLabel(c.postponed.from))}: ${esc(c.postponed.why)}.</p>` : ''}
    ${c.last ? `<p class="ui-dim">Last time: <a href="#convention/${esc(c.last.id)}">${esc(c.last.host || 'held')}, ${esc(weekOfLabel(c.last.week))}</a>${c.last.approval != null ? `; the leader had ${esc(c.last.approval)} per cent` : ''}.</p>` : ''}
    ${c.id ? `<p><a class="ui-btn ui-btn--small${c.mine ? ' ui-btn--gold' : ''}" href="#convention/${esc(c.id)}">${c.status === 'live' || c.weeksLeft === 0 ? 'Go to the convention' : c.mine ? 'Your party\'s convention' : 'Follow it'}</a></p>` : ''}</li>`;
  return `<section class="ui-live ui-cv"><header class="ui-pagehead"><p class="ui-kicker">${esc(weekOfLabel(st().week))}</p><h1>The party conventions</h1><p>Every party meets every two years, each on its own calendar and in a city that has bid for it: three days of resolutions, the leader's speech, and the delegates' secret ballot on the leader. At 50 per cent or less a leader is out; under 70, a leader usually goes.</p></header>
  <ul class="ui-cv-cals">${cal.map(card).join('')}</ul><p class="ui-more-link"><a href="#live">Everything that is on ›</a> · <a href="#house">The House ›</a></p></section>`;
}

// ------------------------------------------------------------------------------------------------ one convention
function page(sc) {
  const held = sc.status === 'held';
  const head = partyHead(sc.party, { kicker: `Policy convention · ${esc(sc.stage)}`, title: `The ${esc(sc.partyName)} convention${sc.host ? `, ${esc(sc.host.name)}` : ''}`, sub: `${esc(sc.dates)}${sc.host ? ` · ${esc(sc.host.hall)}` : ''} · ${esc(num(sc.delegates))} delegates${held ? '' : sc.weeksLeft ? ` · ${esc(sc.weeksLeft)} week${sc.weeksLeft === 1 ? '' : 's'} away` : ' · this weekend'}`, extra: `<p class="ui-cv-role">${esc(sc.role.label)}.</p>` });
  const steps = `<ol class="ui-cv-steps" aria-label="The steps to the convention">${sc.steps.map((x) => `<li class="${x.done ? 'is-done' : ''}${!x.done && x.week === st().week ? ' is-now' : ''}"><b>${esc(x.label)}</b><small>${esc(weekOfLabel(x.week))}</small></li>`).join('')}</ol>`;
  const post = sc.postponed.length ? `<p class="ui-cv-note">Put back from ${esc(weekOfLabel(sc.postponed[sc.postponed.length - 1].from))}: ${esc(sc.postponed[sc.postponed.length - 1].why)}.</p>` : '';
  const parts = [];
  if (sc.live) parts.push(liveBlock(sc));
  if (sc.vote && (!sc.live || countDone(sc))) parts.push(resultBlock(sc));
  if (held) parts.push(afterBlock(sc));
  if (!held && (sc.estimate || sc.org)) parts.push(countBlock(sc));
  if (sc.book) parts.push(bookBlock(sc));
  if (sc.bid && (sc.bid.bids.length || sc.status === 'called')) parts.push(bidBlock(sc));
  if (sc.news.length) { const nw = [...sc.news].reverse(); parts.push(`<div class="ui-panel"><h2>On the wire</h2><details class="ui-cv-more"><summary><small>${esc(weekOfLabel(nw[0].week))}</small> ${esc(nw[0].text)}${nw.length > 1 ? ` <span class="ui-dim">(+${nw.length - 1} earlier)</span>` : ''}</summary><ul class="ui-live-trail">${nw.slice(1).map((n) => `<li><small>${esc(weekOfLabel(n.week))}</small> ${esc(n.text)}</li>`).join('')}</ul></details></div>`); }
  return `<section class="ui-live ui-cv" data-conv="${esc(sc.id)}">${hallPlate(sc)}${head}${post}${held ? '' : steps}${parts.join('')}${back}</section>`;
}

// ------------------------------------------------------------------------------------------------ the three days
const DAYS = ['Friday', 'Saturday', 'Sunday'];
function debate(lines) {
  return `<div class="ui-cv-debate">${(lines || []).map((l) => (l.stage ? `<p class="ui-cv-stage">${esc(l.text)}</p>` : `<div class="ui-cv-mic is-${esc(l.side)}">${face(l.npcId)}<div><p class="ui-live-who"><b>${l.npcId ? `<a href="#person/${esc(l.npcId)}">${esc(l.name)}</a>` : esc(l.name)}</b> <small>${esc(l.role)} · ${l.mic === 'mover' ? 'the mover' : `microphone ${esc(l.mic)}, ${l.side === 'for' ? 'for' : 'against'}`}</small></p><blockquote>${esc(l.text)}</blockquote></div></div>`)).join('')}</div>`;
}
function regionRows(rows) {
  return `<ul class="ui-cv-regions">${rows.map((r) => { const t = r.yes + r.no || 1; return `<li><span class="ui-cv-rname">${esc(r.region)}</span><span class="ui-cv-rbar" role="img" aria-label="${esc(r.yes)} for, ${esc(r.no)} against"><i style="width:${((r.yes / t) * 100).toFixed(1)}%"></i></span><b>${esc(r.yes)}–${esc(r.no)}</b></li>`; }).join('')}</ul>`;
}
function floorResult(R) {
  if (!R) return '';
  return `<div class="ui-live-result ui-cv-result"><p><b>${esc(R.no)}: ${R.carried ? 'carried' : 'lost'}</b>, ${esc(num(R.yes))} to ${esc(num(R.nay))} (${esc(R.pct)} per cent${R.need > 50 ? '; two-thirds needed' : ''})</p>
    <p class="ui-cv-split${R.atOdds ? ' is-odds' : ''}"><span>Members <b>${esc(Math.round(R.members))}%</b></span><span>Caucus <b>${esc(Math.round(R.caucus))}%</b></span>${R.atOdds ? '<span class="ui-chip ui-chip--whip">At odds</span>' : ''}</p>${regionRows(R.byRegion)}</div>`;
}
function speech(lines) { return `<div class="ui-cv-speech">${(lines || []).map((l) => `<p>${esc(l.text)} <em>${esc(l.react)}</em></p>`).join('')}</div>`; }
const countKey = (sc) => `cvcount-${sc.id}`;
function countDone(sc) { const n = sc.vote?.count?.length || 0; return (step[countKey(sc)] ?? (sc.live?.open ? 0 : n)) >= n; }
function voteBar(pct, { running = false } = {}) {
  const side = pct <= 50 ? 'out' : pct < 70 ? 'weak' : 'safe';
  return `<div class="ui-cv-bar is-${side}" role="img" aria-label="${esc(pct)} per cent approve; the leader is out at 50 or less and safe at 70"><span class="ui-cv-fill" style="width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%"></span><i class="ui-cv-tick" style="left:50%"><b>50</b></i><i class="ui-cv-tick" style="left:70%"><b>70</b></i></div><p class="ui-cv-figure"><b class="sb-num sb-cv-big" data-count="${esc(pct.toFixed(1))}" data-places="1">${esc(pct.toFixed(1))}</b> <span>per cent approve${running ? ' so far' : ''}</span></p>`;
}
function countReveal(sc, count) {
  const key = countKey(sc), n = Math.min(count.length, step[key] ?? (sc.live?.open ? 0 : count.length));
  step[key] = n;
  const shown = count.slice(0, n);
  const last = shown[shown.length - 1];
  const rows = shown.map((c) => `<li class="ui-live-ballot ui-cv-count"><span class="ui-cv-rname">${esc(c.region)}</span><b>${esc(num(c.approve))} to ${esc(num(c.disapprove))}</b><small>running ${esc(c.running.toFixed(1))}</small></li>`).join('');
  return `<div class="ui-cv-countbox">${voteBar(last ? last.running : 0, { running: n < count.length })}<ul class="ui-cv-counts">${rows}</ul>
    ${n < count.length ? `<div class="ui-tray-acts ui-live-next"><button type="button" class="ui-btn ui-btn--gold" data-action="cv-count" data-key="${esc(key)}">${n === 0 ? 'The first region is read ›' : 'The next region ›'}</button><button type="button" class="ui-btn" data-action="cv-count" data-key="${esc(key)}" data-to="${count.length}">Skip to the result</button></div>` : ''}</div>`;
}
function beatBody(sc, b) {
  let h = '';
  if (b.lines && /^plenary/.test(b.id)) h += debate(b.lines);
  if (b.id === 'speech' && b.lines) h += speech(b.lines);
  if (b.rooms) h += b.rooms.map((r) => `<h4>${esc(r.title)}</h4><ul class="ui-cv-list">${r.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`).join('');
  if (b.suites) h += b.suites.map((s) => `<h4>${esc(s.label)}</h4><p>${esc(s.text)}</p>`).join('');
  if (b.you) h += `<p class="ui-cv-you">${esc(b.you)}</p>`;
  if (b.id === 'ballot' && b.count) h += countReveal(sc, b.count);
  if (b.id !== 'ballot' || countDone(sc)) h += paras(b.paras);
  if (b.result) h += floorResult(b.result);
  if (b.results?.length) h += `<ul class="ui-cv-list">${b.results.map((x) => `<li><b>${esc(x.no)}</b> ${esc(x.title)}: ${x.carried ? 'carried' : 'lost'}, ${esc(x.pct)} per cent${x.atOdds ? ' <span class="ui-chip ui-chip--whip">Caucus at odds</span>' : ''}${x.leader === false ? ' <span class="ui-chip ui-chip--leaked">A defeat for the leader</span>' : ''}</li>`).join('')}</ul>`;
  return h;
}
function composer(key, { label, hint, words, draftAction, submitAction, data = {}, submit = 'Deliver it' }) {
  const d = Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
  return `<div class="ui-cv-composer"><label for="${esc(key)}"><b>${esc(label)}</b></label>${hint ? `<p class="ui-help">${esc(hint)}</p>` : ''}<textarea id="${esc(key)}" class="ui-cv-text" rows="8" data-draft="${esc(key)}" placeholder="${esc(words ? `${words[0]} to ${words[1]} words` : '')}">${esc(drafts[key] || '')}</textarea>
    <div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--gold" data-action="${submitAction}" data-key="${esc(key)}"${d}>${esc(submit)}</button><button type="button" class="ui-btn" data-action="${draftAction}" data-key="${esc(key)}"${d}>Ask for a staff draft</button></div></div>`;
}
function currentBeat(sc) {
  const c = sc.live.current, id = sc.id;
  let h = `<div class="ui-panel ui-live-yours ui-cv-now" id="cv-now"><h2>${esc(c.title)}</h2>${paras(c.paras)}`;
  if (c.lines) h += debate(c.lines);
  if (c.res) h += `<p class="ui-cv-resline"><b>${esc(c.res.no)}</b>: that the party resolve to ${esc(c.res.clause)}. <span class="ui-dim">${esc(c.res.leader)}; ${esc(c.res.lean.toLowerCase())}, ${esc(c.res.caucusLean)}.</span></p>`;
  if (c.estimate) h += estimateCard(c.estimate);
  if (c.help) h += `<p class="ui-help">${esc(c.help)}</p>`;
  if (c.id === 'workshops' && c.rooms) {
    h += c.rooms.map((r) => `<h3>${esc(r.title)}</h3>${r.items.map((x) => { const o = c.options.find((y) => y.id === x.id); return `<div class="ui-cv-res"><p><b>${esc(x.no)}</b> ${esc(x.title)} <small class="ui-dim">${esc(x.sponsor)}</small></p><p class="ui-cv-clause">To ${esc(x.clause)}.</p><p class="ui-dim">${esc(x.leader)}; ${esc(x.lean.toLowerCase())}, ${esc(x.caucusLean)}.</p>${o ? `<div class="ui-tray-acts">${o.acts.map((a) => btn(a.label, 'cv-beat', { conv: id, id: `${x.id}:${a.id}` }, { cls: 'ui-btn--small' })).join('')}</div>` : ''}</div>`; }).join('')}`).join('');
  } else if (c.pick) {
    const sel = open[`pick-${id}`] || [];
    h += `<div class="ui-live-opts">${c.options.map((o) => `<button type="button" class="ui-live-opt${sel.includes(o.id) ? ' is-on' : ''}" data-action="cv-pick" data-conv="${esc(id)}" data-id="${esc(o.id)}" aria-pressed="${sel.includes(o.id)}"><b>${esc(o.label)}</b><span>${esc(o.preview)}</span></button>`).join('')}</div><div class="ui-tray-acts">${btn(sel.length ? `Go up to ${sel.length === 1 ? 'that suite' : 'those two suites'} ›` : 'Choose a suite or two', 'cv-beat', { conv: id, id: sel.join(',') }, { cls: 'ui-btn--gold', disabled: sel.length ? null : 'Choose a suite or two first.' })}</div>`;
  } else if (c.speech) {
    const stance = open[`stance-${id}`] || null;
    h += `<p class="ui-help">On the floor this weekend the leadership won ${esc(c.speech.floor.wins)} and lost ${esc(c.speech.floor.losses)}${c.speech.floor.lost.length ? ` (lost on ${esc(c.speech.floor.lost.join(', '))})` : ''}.</p><div class="ui-live-opts">${c.speech.stances.map((o) => `<button type="button" class="ui-live-opt${stance === o.id ? ' is-on' : ''}" data-action="cv-stance" data-conv="${esc(id)}" data-id="${esc(o.id)}" aria-pressed="${stance === o.id}"><b>${esc(o.label)}</b><span>${esc(o.preview)}</span></button>`).join('')}</div>`;
    h += composer(`cv-speech-${id}`, { label: 'Your speech to the convention', hint: `${c.speech.words[0]} to ${c.speech.words[1]} words, in paragraphs: the hall reacts to each one. It is judged like any major piece of writing.`, words: c.speech.words, draftAction: 'cv-draft', submitAction: 'cv-write', data: { conv: id, what: 'speech' }, submit: 'Give the speech' });
    h += `<div class="ui-tray-acts">${btn('Deliver the staff\'s draft as it stands', 'cv-beat', { conv: id, id: stance || '' }, { disabled: stance ? null : 'Choose how to meet what the convention did first.' })}</div>`;
  } else if (c.options.length) {
    const writing = open[`write-${id}`];
    if (writing) { const o = c.options.find((x) => x.id === writing); h += composer(`cv-floor-${id}-${c.id}`, { label: o ? o.label : 'At the microphone', hint: 'Sixty to two hundred words of your own, judged; the hall hears every one.', words: [60, 200], draftAction: 'cv-draft', submitAction: 'cv-write', data: { conv: id, what: 'floor', act: writing }, submit: 'Go to the microphone' }) + `<div class="ui-tray-acts">${btn('Speak from the note instead', 'cv-beat', { conv: id, id: writing })}${btn('Back', 'cv-open', { key: `write-${id}`, val: '' })}</div>`; }
    else {
      const one = (o) => (o.regions ? `<div class="ui-live-opt ui-cv-optgroup"><b>${esc(o.label)}</b><span>${esc(o.preview)}</span><div class="ui-tray-acts">${o.regions.map((r) => btn(r.label, 'cv-beat', { conv: id, id: o.id, region: r.id }, { cls: 'ui-btn--small' })).join('')}</div></div>` : o.write ? `<div class="ui-live-opt ui-cv-optgroup"><b>${esc(o.label)}</b><span>${esc(o.preview)}</span><div class="ui-tray-acts">${btn('Write it yourself', 'cv-open', { key: `write-${id}`, val: o.id }, { cls: 'ui-btn--small ui-btn--gold' })}${btn('Speak from this note', 'cv-beat', { conv: id, id: o.id }, { cls: 'ui-btn--small' })}</div></div>` : opt(o, 'cv-beat', { conv: id }));
      const firstTwo = c.options.slice(0, 2), rest = c.options.slice(2);
      h += `<div class="ui-live-opts">${firstTwo.map(one).join('')}</div>${rest.length ? `<details class="ui-cv-more"${open[`more-${id}-${c.id}`] ? ' open' : ''}><summary>More ways (${rest.length})</summary><div class="ui-live-opts">${rest.map(one).join('')}</div></details>` : ''}`;
    }
  }
  if (c.press) h += `<div class="ui-cv-press"><h3>The press room</h3><div class="ui-tray-acts">${c.press.act ? btn(c.press.act.label, 'cv-act', { conv: id, act: 'work' }, { cls: 'ui-btn--small', disabled: c.press.act.done ? 'You have worked this hour already.' : null }) : ''}${c.press.file ? btn(c.press.file.label, 'cv-act', { conv: id, act: 'file' }, { cls: 'ui-btn--small ui-btn--gold', disabled: c.press.file.done ? 'You have filed today.' : null }) : ''}</div></div>`;
  if (c.react && c.react.options.length) h += `<div class="ui-cv-press"><h3>From outside the hall</h3><div class="ui-live-opts">${c.react.options.map((o) => opt(o, 'cv-react', { conv: id })).join('')}</div></div>`;
  else if (c.react?.done) h += '<p class="ui-dim">You have had your say on today.</p>';
  const tail = [];
  if (c.next) tail.push(`<button type="button" class="ui-btn ui-btn--gold" data-action="cv-next" data-conv="${esc(id)}">${esc(c.next.label)}</button>`);
  if (c.pass) tail.push(`<button type="button" class="ui-btn" data-action="cv-beat" data-conv="${esc(id)}" data-id="pass">${esc(c.pass.label)}</button>`);
  h += `<div class="ui-tray-acts ui-live-next">${tail.join('')}</div></div>`;
  return h;
}
function liveBlock(sc) {
  const L = sc.live, id = sc.id;
  let h = '';
  const day = L.day ?? (L.over ? 2 : 0);
  const pips = `<span class="ui-cv-pips" aria-hidden="true">${DAYS.map((d, i) => `<i class="${i < day || L.over ? 'is-done' : i === day ? 'is-now' : ''}"></i>`).join('')}</span>`;
  if (L.strip) h += `<div class="ui-cv-strip">${pips}<b>${esc(L.strip)}</b><span class="ui-cv-mood">The hall is ${esc(L.moodWord)}</span></div>`;
  if (L.attendOptions) {
    h += `<div class="ui-panel ui-live-yours" id="cv-now"><h2>${art.icon('ballot_box', { size: 20 })} Will you go?</h2><p>Nothing is booked for you. The convention is in ${esc(sc.host.name)} this weekend; going costs the days and the trip, out of this week's hours.</p><div class="ui-live-opts">${L.attendOptions.map((o) => `<button type="button" class="ui-live-opt" data-action="cv-attend" data-conv="${esc(id)}" data-id="${esc(o.id)}"${o.ok ? '' : ` aria-disabled="true" data-why="${esc(o.why)}"`}><b>${esc(o.label)}${o.hours ? ` · ${esc(o.hours)} h` : ''}</b><span>${esc(o.ok ? o.preview : o.why)}</span></button>`).join('')}</div><p class="ui-help">If you stay away the convention goes on without you, and the party notices who was not there.</p></div>`;
  }
  const done = L.beats.map((b, i) => { const last = i === L.beats.length - 1 && !L.current; const body = beatBody(sc, b); return `<details class="ui-cv-beat"${last || (b.id === 'ballot' && !countDone(sc)) || open[`beat-${id}-${b.id}`] ? ' open' : ''} data-beat="${esc(b.id)}"><summary><span class="ui-cv-day">${esc(b.dayName)}</span> <b>${esc(b.title)}</b> <span class="ui-cv-sum">${b.id === 'ballot' && !countDone(sc) ? 'The count is being read.' : esc(b.summary || '')}</span></summary><div class="ui-cv-beatbody">${body}</div></details>`; }).join('');
  if (L.current) h += currentBeat(sc);
  if (done) h += `<div class="ui-panel ui-cv-beats"><h2>${L.over ? 'The three days' : 'So far'}</h2>${done}</div>`;
  if (L.closed) h += `<p class="ui-cv-note">${esc(L.closed)}</p>`;
  if (L.warn && L.current) h += `<p class="ui-cv-note">${esc(L.warn)}</p>`;
  return h;
}
function estimateCard(e) {
  return `<div class="ui-cv-estimate"><p><b>${esc(e.who)} put it at ${esc(e.lo)} to ${esc(e.hi)} per cent.</b> <span class="ui-dim">Out at 50 or less; under 70, a leader usually resigns.</span></p><div class="ui-cv-bar ui-cv-bar--range" role="img" aria-label="Estimated between ${esc(e.lo)} and ${esc(e.hi)} per cent"><span class="ui-cv-range" style="left:${esc(e.lo)}%;width:${Math.max(2, e.hi - e.lo)}%"></span><i class="ui-cv-tick" style="left:50%"><b>50</b></i><i class="ui-cv-tick" style="left:70%"><b>70</b></i></div>
    <ul class="ui-cv-reasons">${e.reasons.map((r) => `<li class="is-${r.sign === '+' ? 'up' : 'down'}"><b>${esc(r.sign)}</b> ${esc(r.text)}${r.size === 'large' ? ' <small>(large)</small>' : ''}</li>`).join('')}</ul></div>`;
}

// ------------------------------------------------------------------------------------------------ the result and what follows
function resultBlock(sc) {
  const v = sc.vote, am = sc.aftermath;
  let h = `<div class="ui-panel ui-cv-vote"><h2>${art.icon('ballot_box', { size: 20 })} The vote on ${esc(sc.leader.name || 'the leader')} ${BAND_CHIP[v.band]}</h2>${voteBar(v.pct)}<p><b>${esc(num(v.approve))}</b> approve, <b>${esc(num(v.disapprove))}</b> disapprove; ${esc(v.spoiled)} spoiled. ${esc(v.bandLabel)}.</p>
    <p class="ui-cv-split${Math.abs(v.members.pct - v.caucus.pct) >= 8 ? ' is-odds' : ''}"><span>Members <b>${esc(v.members.pct)}%</b></span><span>Caucus <b>${esc(v.caucus.pct)}%</b></span></p>
    <ul class="ui-cv-regions">${v.count.map((c) => { const t = c.approve + c.disapprove || 1; return `<li><span class="ui-cv-rname">${esc(c.region)}</span><span class="ui-cv-rbar" role="img" aria-label="${esc(c.approve)} approve, ${esc(c.disapprove)} disapprove"><i style="width:${((c.approve / t) * 100).toFixed(1)}%"></i></span><b>${esc(c.approve)}–${esc(c.disapprove)}</b></li>`; }).join('')}</ul>
    ${v.reasons.length ? `<details class="ui-cv-more"><summary>Why it came out this way</summary><ul class="ui-cv-reasons">${v.reasons.map((r) => `<li class="is-${r.sign === '+' ? 'up' : 'down'}"><b>${esc(r.sign)}</b> ${esc(r.text)}</li>`).join('')}</ul></details>` : ''}${v.yours ? `<p class="ui-dim">Your own ballot: ${esc(v.yours)}.</p>` : ''}</div>`;
  if (am) {
    h += `<div class="ui-panel${am.choice ? ' ui-live-yours' : ''}" id="cv-after"><h2>What followed</h2>${sc.live?.beats?.some((b) => b.id === 'after') && !am.choice ? `<p>${esc({ out: 'The leader is out; an interim leader leads the party and a leadership race is open.', resigns: 'The leader will step down; a leadership race is open.', stays: 'The leader stays, weakened.', consulting: 'The leader is consulting, and will say within a fortnight.', confirmed: 'The leader is confirmed.' }[am.decision] || '')}${am.challengers.length && am.decision !== 'confirmed' ? ` Named in the corridors: ${esc(am.challengers.join(', '))}.` : ''}</p>` : paras(am.text)}${am.raceId ? `<p><a class="ui-btn ui-btn--small" href="#race/${esc(am.raceId)}">The leadership race ›</a></p>` : ''}`;
    if (am.choice) h += `<h3>Your decision</h3>${am.choice.advice.map((a) => `<blockquote class="ui-cv-advice"><p>${esc(a.text)}</p><footer>${esc(a.who)}, ${esc(a.role)}</footer></blockquote>`).join('')}<div class="ui-live-opts">${am.choice.options.map((o) => opt(o, 'cv-decide', { conv: sc.id })).join('')}</div><p class="ui-help">Nobody decides this for you. Until you do, you are the leader.</p>`;
    h += '</div>';
  }
  return h;
}
function afterBlock(sc) {
  let h = '';
  if (sc.followups?.length) h += `<div class="ui-panel"><h2>Work the convention left you</h2>${sc.followups.map((f) => `<div class="ui-cv-res"><p><b>${esc(f.title)}</b>${f.done ? ' <span class="ui-chip ui-chip--pmb">Done</span>' : f.late ? ' <span class="ui-chip">Lapsed</span>' : ` <small class="ui-dim">${esc(f.hours)} h · ${esc(f.weeksLeft)} week${f.weeksLeft === 1 ? '' : 's'} left</small>`}</p><p>${esc(f.done ? f.done.text : f.text)}</p>${f.done || f.late ? '' : `<div class="ui-tray-acts">${f.choose ? `${btn(f.kind === 'answer' ? 'Change course' : 'Adopt it as the party\'s position', 'cv-follow', { conv: sc.id, id: f.id, choice: 'adopt' }, { cls: 'ui-btn--small ui-btn--gold' })}${btn(f.kind === 'answer' ? 'Stand firm' : 'Refuse', 'cv-follow', { conv: sc.id, id: f.id, choice: 'refuse' }, { cls: 'ui-btn--small' })}` : btn('Take it on', 'cv-follow', { conv: sc.id, id: f.id }, { cls: 'ui-btn--small ui-btn--gold' })}</div>`}</div>`).join('')}</div>`;
  if (sc.lines?.length) h += `<div class="ui-panel"><h2>What the party now stands for</h2><p class="ui-help">Resolutions the convention carried are the party's line: what the caucus is expected to hold, what the whip enforces, and the next platform.</p><ul class="ui-cv-list">${sc.lines.map((l) => `<li><b>${esc(l.title)}</b> (${esc(l.pct)} per cent${l.bound ? ', binding' : ''}): to ${esc(l.text)}.${l.public ? ` <span class="ui-dim">In the polls: ${l.public.pts >= 0 ? 'a gain' : 'a loss'} among ${esc(l.public.among)}.</span>` : ''}${l.ignored ? ' <span class="ui-chip ui-chip--whip">Ignored by the leader</span>' : l.honoured ? ' <span class="ui-chip ui-chip--pmb">Acted on</span>' : ''}${l.plank ? ` <span class="ui-dim">Plank written by ${esc(l.plank)}.</span>` : ''}</li>`).join('')}</ul></div>`;
  if (sc.memory?.length) h += `<div class="ui-panel"><h2>Who will remember</h2><ul class="ui-cv-list">${sc.memory.map((m) => `<li class="is-${m.feeling > 0 ? 'up' : 'down'}"><b>${esc(m.name)}</b>, ${esc(m.role)}: you ${esc(m.what)}.</li>`).join('')}</ul></div>`;
  if (sc.absent) h += '<p class="ui-cv-note">You were not there, and the riding presidents noticed the empty chair.</p>';
  return h;
}

// ------------------------------------------------------------------------------------------------ the count before the convention
function countBlock(sc) {
  let h = '<div class="ui-panel"><h2>The count on the leader</h2>';
  if (sc.estimate) h += estimateCard(sc.estimate);
  const o = sc.org;
  if (o) {
    h += `<h3>${o.leader ? 'Your own organising' : 'Organise for the leader, or against'}</h3><p class="ui-help">Four hours on the telephone to one region's delegates moves the vote by a third of a point to a point. ${o.leader ? '' : 'Quiet work counts for six-tenths and may be found out. '}Your part so far: <b>${o.total >= 0 ? '+' : '−'}${esc(Math.abs(o.total))}</b> (at most ${esc(o.cap)} either way).${o.exposed ? ' <b>You have been seen.</b>' : ''}</p>`;
    if (o.open && o.left) {
      const side = open[`org-${sc.id}`] || 'save', quiet = !!open[`orgq-${sc.id}`];
      h += `<div class="ui-tray-acts">${btn('For the leader', 'cv-open', { key: `org-${sc.id}`, val: 'save' }, { cls: `ui-btn--small${side === 'save' ? ' ui-btn--gold' : ''}` })}${o.leader ? '' : btn('Against the leader', 'cv-open', { key: `org-${sc.id}`, val: 'sink' }, { cls: `ui-btn--small${side === 'sink' ? ' ui-btn--gold' : ''}` })}${o.leader ? '' : btn(quiet ? 'Quietly: on' : 'Quietly: off', 'cv-open', { key: `orgq-${sc.id}`, val: quiet ? '' : '1' }, { cls: 'ui-btn--small' })}</div><div class="ui-tray-acts">${o.regions.map((r) => btn(`Telephone ${r.label} (${o.hours} h)`, 'cv-org', { conv: sc.id, side, region: r.id, quiet: quiet ? '1' : '' }, { cls: 'ui-btn--small' })).join('')}</div><p class="ui-dim">${esc(o.left)} more this week.</p>`;
    } else if (o.why) h += `<p class="ui-dim">${esc(o.why)}</p>`;
    if (o.acts.length) h += `<ul class="ui-cv-list">${o.acts.map((a) => `<li>${esc(weekOfLabel(a.week))}: ${a.side === 'save' ? 'for' : 'against'} the leader in ${esc(a.region)}${a.quiet ? ', quietly' : ''} (${esc(a.pts)}).</li>`).join('')}</ul>`;
  }
  return `${h}</div>`;
}

// ------------------------------------------------------------------------------------------------ the resolutions book
function resItem(x) {
  const st2 = { killed: 'Died in the workshop', merged: 'Merged into a composite', carried: 'Carried', defeated: 'Lost', out: 'Not on the order paper' }[x.status] || (x.plenary ? 'Saturday\'s plenary' : '');
  return `<li class="ui-cv-res${x.mine ? ' is-mine' : ''}"><p><b>${x.no ? `${esc(x.no)} ` : ''}${esc(x.title)}</b>${x.mine ? ' <span class="ui-chip ui-chip--gm">Yours</span>' : ''}${st2 ? ` <span class="ui-chip${x.status === 'carried' ? ' ui-chip--pmb' : x.status === 'defeated' || x.status === 'killed' ? ' ui-chip--whip' : ''}">${esc(st2)}</span>` : ''}${x.result ? ` <small>${esc(x.result.pct)}%</small>` : ''}</p><p class="ui-cv-clause">To ${esc(x.clause)}.</p><p class="ui-dim">Moved by ${x.sponsorId ? `<a href="#person/${esc(x.sponsorId)}">${esc(x.sponsor)}</a>` : esc(x.sponsor)} · ${esc(x.kindLabel)} · ${esc(x.leader)}; ${esc(x.lean.toLowerCase())}, ${esc(x.caucusLean)}.</p></li>`;
}
function bookBlock(sc) {
  const b = sc.book, id = sc.id;
  let h = `<div class="ui-panel"><h2>${b.paper ? 'The order paper' : 'The resolutions book'}</h2><p class="ui-help">${b.paper ? `${b.items.length} resolutions reach the floor; ${b.out} others were referred to the national council.` : `${b.count} resolutions filed so far. The resolutions committee decides which reach the floor.`}</p>`;
  if (b.acts.write) {
    const key = open[`resfile-${id}`] || b.acts.write.files[0]?.id, dir = open[`resdir-${id}`] || 'further';
    const f = b.acts.write.files.find((x) => x.id === key) || b.acts.write.files[0];
    h += `<div class="ui-cv-yours"><h3>Write a resolution of your own</h3><p class="ui-help">${esc(b.acts.write.hours)} hours. It is judged like any other writing; a strong text is likelier to reach the floor and to carry.</p><label for="cv-resfile"><b>The file</b></label><select id="cv-resfile" data-change="cv-resfile" data-conv="${esc(id)}">${b.acts.write.files.map((x) => `<option value="${esc(x.id)}"${x.id === f.id ? ' selected' : ''}>${esc(x.title)}</option>`).join('')}</select><p class="ui-dim">${esc(f.line)}.</p>
      <div class="ui-live-opts">${f.dirs.map((d) => `<button type="button" class="ui-live-opt${dir === d.id ? ' is-on' : ''}" data-action="cv-open" data-key="resdir-${esc(id)}" data-val="${esc(d.id)}" aria-pressed="${dir === d.id}"><b>${esc(d.label)}</b><span>That the party resolve ${esc(d.text)}.</span></button>`).join('')}</div>
      ${composer(`cv-res-${id}`, { label: 'Your text', hint: 'Sixty to three hundred words: the whereas clauses and the resolution.', words: [60, 300], draftAction: 'cv-draft', submitAction: 'cv-write', data: { conv: id, what: 'resolution', file: f.id, dir }, submit: 'File it' })}</div>`;
  } else if (b.acts.writeWhy) h += `<p class="ui-dim">${esc(b.acts.writeWhy)}</p>`;
  if (b.mine && b.committee.length && (b.acts.lobby || b.acts.lobbyWhy)) h += `<div class="ui-cv-yours"><h3>A place on the order paper</h3><p class="ui-help">The committee ranks every text. A call costs two hours; three calls is the limit.</p><div class="ui-tray-acts">${b.committee.map((m) => btn(`${m.name} (${m.region})`, 'cv-act', { conv: id, act: 'res-lobby', arg: m.key }, { cls: 'ui-btn--small', disabled: m.lobbied ? `You have spoken to ${m.name}.` : b.acts.lobby ? null : b.acts.lobbyWhy || 'Three calls is the limit.' })).join('')}</div></div>`;
  const shown = b.items.slice(0, b.paper ? 99 : 12);
  const list = b.mine && !shown.some((x) => x.id === b.mine.id) ? [b.mine, ...shown] : shown;
  h += `<ul class="ui-cv-reslist">${list.map(resItem).join('')}</ul>${!b.paper && b.items.length > 12 ? `<p class="ui-dim">And ${b.items.length - 12} more in the book.</p>` : ''}</div>`;
  return h;
}

// ------------------------------------------------------------------------------------------------ the bid
function bidBlock(sc) {
  const b = sc.bid, id = sc.id, a = b.acts;
  let h = `<div class="ui-panel" id="cv-bid"><h2>The host city</h2>`;
  if (b.award) {
    const key = `cvaward-${id}`;
    h += `<p><b>${esc(b.award.winner)}</b> won the convention${b.award.runnerUp ? ` over ${esc(b.award.runnerUp)}` : ''}${b.award.tip ? `; the leader's office had favoured ${esc(b.award.tip)}` : ''}.</p>${b.award.rounds.map((r) => `<div class="ui-cv-round"><h3>Ballot ${esc(r.n)}</h3><ul class="ui-cv-regions">${r.tally.map((t) => `<li><span class="ui-cv-rname">${esc(t.city)}</span><span class="ui-cv-rbar"><i style="width:${((t.votes / Math.max(1, r.tally.reduce((s, x) => s + x.votes, 0))) * 100).toFixed(1)}%"></i></span><b>${esc(t.votes)}</b></li>`).join('')}</ul>${r.tally.some((t) => t.who.length) ? `<details class="ui-cv-more"${open[key] ? ' open' : ''}><summary>The roll, name by name</summary>${r.tally.map((t) => (t.who.length ? `<p><b>${esc(t.city)}</b></p><ul class="ui-cv-list">${t.who.map((m) => `<li>${esc(m.name)}, ${esc(m.role)}: ${esc(m.reason)}.</li>`).join('')}</ul>` : '')).join('')}</details>` : ''}${r.dropped ? `<p class="ui-dim">${esc(r.dropped)} is dropped.</p>` : ''}${r.note ? `<p class="ui-dim">${esc(r.note)}</p>` : ''}</div>`).join('')}`;
  } else if (!b.bids.length) h += `<p>${esc(a.why || 'Bids open soon.')}</p>`;
  // the player's part
  const mine = b.bids.find((x) => x.mine && ['lead', 'join'].includes(x.mine.role));
  const yours = [];
  if (a.start) yours.push(`<div class="ui-live-opts">${opt({ id: a.start.act, label: a.start.label, preview: a.start.preview }, 'cv-act', { conv: id, act: a.start.act })}</div>`);
  else if (a.startWhy && a.can) yours.push(`<p class="ui-dim">${esc(a.startWhy)}</p>`);
  if (mine && a.can) {
    if (a.tasks.length) yours.push(`<h3>Line it up for ${esc(mine.name)}</h3><div class="ui-live-opts">${a.tasks.map((t) => `<button type="button" class="ui-live-opt${t.done ? ' is-on' : ''}" data-action="cv-act" data-conv="${esc(id)}" data-act="task" data-arg="${esc(t.id)}"${t.done ? ' aria-disabled="true" data-why="That is already lined up."' : t.closed ? ' aria-disabled="true" data-why="The visitors have been and gone: only the money can still move."' : ''}><b>${esc(t.label)}${t.done ? ' ✓' : ` · ${esc(t.hours)} h`}</b><span>${esc(t.preview)}</span></button>`).join('')}</div><p class="ui-dim">${esc(mine.mine.actsLeft)} more this week.</p>`);
    if (a.pitch) yours.push(composer(`cv-pitch-${id}`, { label: `The pitch for ${mine.name}`, hint: 'A hundred and fifty to four hundred words to the national executive: the hall, the rooms, the money, and why this city. It is judged; three hours.', words: [150, 400], draftAction: 'cv-draft', submitAction: 'cv-write', data: { conv: id, what: 'pitch' }, submit: 'Send the pitch' }));
    else if (mine.mine.pitchBand) yours.push(`<p class="ui-ok">The pitch is in.</p>`);
    if (a.stops) { const sel = open[`stops-${id}`] || a.stops.chosen || []; yours.push(`<h3>The visitors' day</h3><p class="ui-help">Two members of the executive spend a day in town. Choose three stops: each one pays if you lined it up, and goes wrong if you did not.</p><div class="ui-tray-acts">${a.stops.options.map((s) => `<button type="button" class="ui-btn ui-btn--small${sel.includes(s.id) ? ' ui-btn--gold' : ''}" data-action="cv-stop" data-conv="${esc(id)}" data-id="${esc(s.id)}" aria-pressed="${sel.includes(s.id)}">${esc(s.label)}</button>`).join('')}</div><div class="ui-tray-acts">${btn(a.stops.chosen.length === 3 && sel.join() === a.stops.chosen.join() ? 'The itinerary is set' : 'Set the itinerary', 'cv-act', { conv: id, act: 'stops', arg: sel.join(',') }, { cls: 'ui-btn--small ui-btn--gold', disabled: sel.length === 3 ? null : 'Choose three stops.' })}</div>`); }
  }
  if (a.tip) yours.push(`<h3>The leader's preference</h3><p class="ui-help">Your representative on the executive will vote as you say. Loyal members follow; the others count it against the city. If your city loses, it costs you standing.</p><div class="ui-tray-acts">${b.bids.filter((x) => x.status !== 'cut').map((x) => btn(x.name, 'cv-act', { conv: id, act: 'tip', arg: x.city }, { cls: `ui-btn--small${a.tip.chosen === x.city ? ' ui-btn--gold' : ''}` })).join('')}${btn('No preference', 'cv-act', { conv: id, act: 'tip', arg: 'none' }, { cls: `ui-btn--small${a.tip.chosen === null ? ' ui-btn--gold' : ''}` })}</div>`);
  if (a.vote) yours.push(`<h3>Your vote on the executive</h3>${a.vote.open ? `<div class="ui-tray-acts">${b.bids.filter((x) => x.status === 'short').map((x) => btn(x.name, 'cv-act', { conv: id, act: 'vote', arg: x.city }, { cls: `ui-btn--small${a.vote.chosen === x.city ? ' ui-btn--gold' : ''}` })).join('')}</div><p class="ui-help">You may change it until the ballots are counted. If you mark nothing, you abstain.</p>` : '<p class="ui-dim">You vote once the shortlist is drawn.</p>'}`);
  if (a.cover !== undefined && b.role.press) yours.push(`<div class="ui-tray-acts">${btn('File on the contest (3 h)', 'cv-act', { conv: id, act: 'cover' }, { cls: 'ui-btn--small ui-btn--gold', disabled: a.can ? (a.cover ? null : 'You have filed on the contest this week.') : a.why || 'Not now.' })}</div>`);
  if (yours.length) h += `<div class="ui-cv-yours"><h3>${art.icon('star', { size: 18 })} Your part in it</h3>${yours.join('')}</div>`;
  // the cities
  if (b.bids.length) h += `<figure class="sb-tourmap sb-bidmap"><div class="sb-tourmap-svg">${art.provinceMap({ provinces: {} }, { labels: false, title: 'The cities bidding', pins: b.bids.map((x) => ({ prov: CITY_BY_ID[x.city]?.prov || 'ON', color: x.status === 'cut' ? '#8791A3' : x.mine ? '#F0BD4A' : '#5B8BE6', label: x.name })) })}</div><figcaption><ul>${b.bids.map((x) => `<li><i class="sb-pin" style="--m:${x.status === 'cut' ? '#8791A3' : x.mine ? '#F0BD4A' : '#5B8BE6'}" aria-hidden="true"></i><b>${esc(x.name)}</b>${x.status === 'cut' ? ' (cut)' : x.status === 'won' ? ' (the host)' : x.mine ? ' (yours)' : ''}</li>`).join('')}</ul></figcaption></figure>`;
  h += `<div class="ui-cv-bids">${b.bids.map((x) => {
    const acts = [];
    if (a.can && x.status !== 'cut' && !b.award) {
      if (a.back && !x.mine) acts.push(btn('Sign the letter for it (1 h)', 'cv-act', { conv: id, act: 'back', arg: x.city }, { cls: 'ui-btn--small' }));
      if (a.pledge) acts.push(btn('Pledge $20,000 (2 h)', 'cv-act', { conv: id, act: 'pledge', arg: x.city }, { cls: 'ui-btn--small' }));
      if (a.client) acts.push(btn(`Take ${x.hotel.replace(/^the /, '')} as a client (2 h)`, 'cv-act', { conv: id, act: 'client', arg: x.city }, { cls: 'ui-btn--small' }));
    }
    return `<article class="ui-cv-bid is-${esc(x.status)}${x.mine ? ' is-mine' : ''}"><h3>${esc(x.name)} ${{ cut: '<span class="ui-chip">Cut</span>', short: '<span class="ui-chip ui-chip--gm">Shortlisted</span>', won: '<span class="ui-chip ui-chip--pmb">The host</span>', lost: '<span class="ui-chip">Lost</span>', in: '' }[x.status] || ''}${x.mine ? ` <span class="ui-chip ui-chip--gm">${esc({ lead: 'You chair it', join: 'Your committee', back: 'You back it', client: 'Your client' }[x.mine.role])}</span>` : ''}</h3>
      <p>${esc(x.hall.replace(/^the /, 'The '))} (${esc(num(x.cap))} seats); ${esc(x.hotel)} and ${esc(num(x.rooms))} rooms; a guarantee of $${esc(num(x.guarantee))}.</p>
      <p class="ui-dim">${esc(x.chair.name)}, ${esc(x.chair.role)}; Mayor ${esc(x.people.mayor.name)}; ${esc(x.people.assoc.name)}, ${esc(x.people.assoc.role)}; ${esc(x.people.wing.name)}, ${esc(x.people.wing.role)}.</p>
      ${x.reasons.length ? `<p><b>The politics:</b> ${esc(x.reasons.join('; '))}.</p>` : ''}
      ${x.parts ? `<ul class="ui-cv-parts">${[['fit', 'Hall and rooms', 20], ['money', 'Money', 15], ['politics', 'Politics', 30], ['pitch', 'Pitch', 15], ['machine', 'Local machine', 10]].map(([k, l, m]) => `<li><span>${l}</span><span class="ui-cv-rbar"><i style="width:${Math.max(0, (x.parts[k] / m) * 100).toFixed(0)}%"></i></span><b>${esc(Math.round(x.parts[k]))}/${m}</b></li>`).join('')}</ul>` : ''}
      ${x.visit ? `<details class="ui-cv-more"><summary>The site visit${x.visit.good ? ': it went well' : x.visit.bad ? ': it went badly' : ''}</summary><ul class="ui-cv-list">${x.visit.stops.map((s) => `<li class="is-${s.ok ? 'up' : 'down'}">${esc(s.text)}</li>`).join('')}</ul></details>` : ''}
      ${x.mine?.outcome ? `<p class="ui-cv-you">${x.mine.outcome.won ? 'Your city won.' : `Your city was ${esc(x.mine.outcome.how || 'not chosen')}.`}</p>` : ''}${acts.length ? `<div class="ui-tray-acts">${acts.join('')}</div>` : ''}</article>`;
  }).join('')}</div>`;
  // the tally board
  if (b.board && !b.award) {
    const col = (firm, title) => { const ms = b.board.filter((m) => m.firm === firm); return `<div class="ui-cv-col"><h4>${title} <small>${ms.length}</small></h4>${ms.map((m) => `<div class="ui-cv-member${m.player ? ' is-mine' : ''}"><p><b>${esc(m.name)}</b> <small>${esc(m.role)}</small></p><p class="ui-dim">${m.firstName ? `${esc(m.firstName)}: ` : ''}${esc(m.reason)}${m.traded ? ' <span class="ui-chip ui-chip--gm">A word given</span>' : ''}</p>${a.lobby && !m.player ? `<div class="ui-tray-acts">${btn('Call (4 h)', 'cv-act', { conv: id, act: 'lobby', arg: m.key, arg2: mine?.city || b.bids.find((x) => x.mine)?.city || '' }, { cls: 'ui-btn--small', disabled: a.lobbyLeft ? null : 'Three calls to the executive a week is the limit before it becomes a story.' })}${a.trade ? btn('Trade a favour', 'cv-act', { conv: id, act: 'trade', arg: m.key, arg2: mine?.city || '' }, { cls: 'ui-btn--small', disabled: m.traded ? `${m.name} has already given a word on this.` : a.lobbyLeft ? null : 'Three calls a week is the limit.' }) : ''}</div>` : ''}</div>`).join('') || '<p class="ui-dim">Nobody.</p>'}</div>`; };
    h += `<h3>The national executive</h3><p class="ui-help">${b.board.length} members vote; the last city drops off each ballot until one has a majority. Where each stands today, and why:</p><div class="ui-cv-board">${col('for', 'Firm')}${col('leaning', 'Leaning')}${col('undecided', 'Undecided')}</div>`;
  }
  if (b.favours.length) h += `<p class="ui-dim">Favours you owe: ${b.favours.map((f) => `${esc(f.name)} (${esc(f.want)})`).join('; ')}.</p>`;
  return `${h}</div>`;
}

// ------------------------------------------------------------------------------------------------ wiring
export function mount(root) {
  for (const t of root.querySelectorAll('textarea[data-draft]')) t.addEventListener('input', () => { drafts[t.dataset.draft] = t.value; });
  for (const s of root.querySelectorAll('select[data-change="cv-resfile"]')) s.addEventListener('change', () => { open[`resfile-${s.dataset.conv}`] = s.value; again(); });
  for (const d of root.querySelectorAll('details.ui-cv-beat')) d.addEventListener('toggle', () => { const id = root.querySelector('.ui-cv')?.dataset.conv; if (id) open[`beat-${id}-${d.dataset.beat}`] = d.open; });
  const vote = root.querySelector('.ui-cv-vote');
  if (vote) countUp(vote, `cvvote:${root.querySelector('.ui-cv')?.dataset.conv || ''}`);
  const el = root.querySelector('#cv-now') || [...root.querySelectorAll('.ui-cv-count')].pop();
  if (el && S.liveScroll) { S.liveScroll = false; try { el.scrollIntoView({ block: 'start', behavior: document.documentElement.classList.contains('is-reduced') ? 'auto' : 'smooth' }); } catch { /* old browsers */ } }
}
const textOf = (key) => (document.getElementById(key)?.value ?? drafts[key] ?? '').trim();
export async function onAction(act, el) {
  if (!act.startsWith('cv-')) return false;
  if (el.getAttribute('aria-disabled') === 'true') { toast(esc(el.dataset.why || 'Not possible now.'), { kind: 'warn', ms: 5200 }); return true; }
  const d = el.dataset, id = d.conv;
  if (act === 'cv-count') { step[d.key] = d.to ? +d.to : (step[d.key] ?? 0) + 1; S.liveScroll = !d.to; again(); return true; }
  if (act === 'cv-open') { open[d.key] = d.val || ''; again(); return true; }
  if (act === 'cv-pick') { const k = `pick-${id}`; const cur = open[k] || []; open[k] = cur.includes(d.id) ? cur.filter((x) => x !== d.id) : [...cur, d.id].slice(-2); again(); return true; }
  if (act === 'cv-stop') { const k = `stops-${id}`; const cur = open[k] || g().convention(id).bid?.acts?.stops?.chosen || []; open[k] = cur.includes(d.id) ? cur.filter((x) => x !== d.id) : [...cur, d.id].slice(-3); again(); return true; }
  if (act === 'cv-stance') { open[`stance-${id}`] = d.id; again(); return true; }
  if (act === 'cv-attend') { const r = g().conventionAct(id, 'attend', d.id); say(r, 'milestone'); S.liveScroll = true; again(); return true; }
  if (act === 'cv-next') { const r = g().conventionAct(id, 'next'); if (!r.ok) say(r); if (r.beat === 'ballot') step[`cvcount-${id}`] = 0; S.liveScroll = true; again(); return true; }
  if (act === 'cv-beat') {
    if (!d.id) { toast('Choose first.', { kind: 'warn' }); return true; }
    const r = g().conventionAct(id, 'beat', d.id, d.region ? { region: d.region } : null);
    if (!r.ok) { say(r); return true; }
    open[`write-${id}`] = ''; open[`pick-${id}`] = [];
    if (r.beat === 'ballot') step[`cvcount-${id}`] = 0;
    S.liveScroll = true; again(); return true;
  }
  if (act === 'cv-act') { const r = g().conventionAct(id, d.act, d.arg || null, d.arg2 || null); say(r, 'milestone'); again(); return true; }
  if (act === 'cv-react') { const r = g().conventionAct(id, 'react', d.id); say(r, 'milestone'); again(); return true; }
  if (act === 'cv-org') { const r = g().conventionAct(id, 'org', d.side, { region: d.region, quiet: !!d.quiet }); say(r, 'milestone'); again(); return true; }
  if (act === 'cv-decide') { const r = g().conventionAct(id, 'decide', d.id); say(r, 'milestone'); again(); return true; }
  if (act === 'cv-follow') { const r = g().conventionAct(id, 'follow', d.id, d.choice || null); say(r, 'milestone'); again(); return true; }
  if (act === 'cv-draft') {
    const opts = d.what === 'resolution' ? { key: d.file, dir: d.dir } : d.what === 'floor' ? { act: d.act } : {};
    const text = g().conventionDraft(id, d.what, opts);
    if (!text) { toast('The staff have nothing to offer on this one.', { kind: 'warn' }); return true; }
    drafts[d.key] = text; again(); return true;
  }
  if (act === 'cv-write') {
    if (S.busy) return true;
    const text = textOf(d.key);
    const opts = d.what === 'resolution' ? { key: d.file, dir: d.dir } : d.what === 'floor' ? { act: d.act } : d.what === 'speech' ? { stance: open[`stance-${id}`] } : {};
    if (d.what === 'speech' && !opts.stance) { toast('Choose how to meet what the convention did first.', { kind: 'warn' }); return true; }
    S.busy = true; el.setAttribute('aria-busy', 'true');
    let r;
    try { r = await g().conventionWrite(id, d.what, text, opts); } finally { S.busy = false; }
    if (!r.ok) { say(r); again(); return true; }
    drafts[d.key] = ''; open[`write-${id}`] = '';
    const j = r.judged || {};
    toast(`${esc(r.text || 'Done.')}${j.weakest ? ` <span class="ui-dim">The judge: ${esc(j.weakest)}</span>` : ''}`, { kind: ['triumph', 'success'].includes(r.band) ? 'milestone' : 'info', ms: 8000 });
    S.liveScroll = true; again(); return true;
  }
  return false;
}

/** The convention hall (drawn until a picture lands), a duotone in the party's tint; empty halls only, no names on it. */
function hallPlate(sc) {
  const city = sc.host ? CITY_BY_ID[sc.host.id] : null;
  const cap = Number(city?.cap) || 5000;
  const venue = /arena|coliseum|stadium|gardens|forum|metro centre|auditorium/i.test(city?.hall || '') ? 'arena' : 'conference_hall';
  const p = venuePicture('event-convention-hall', { venue, size: cap >= 12000 ? 'metropolis' : cap >= 4000 ? 'city' : 'town', night: true });
  const tint = PARTY_TINT[sc.party];
  return art.plate(p.id, { ratio: '3:1', className: 'pl-head', eager: true, live: p.live, sizes: '(max-width: 760px) 100vw, 1200px', ...(tint ? { treatment: 'duotone', party: tint } : {}) });
}
