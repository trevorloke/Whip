// The House: the hub (seats, votes to come, divisions taken, your QP slot), the chamber drawn top-down, vote night
// (the whip's line, the Créditistes, the tally band, your vote, then members rising row by row), and the Pulse
// (polls, the map, the seat count, the parties).
import { seatsWord, ordinalNum, lineWords } from '../bridge.js';
import { S, g, st, W, art, esc, toast, touch, who, weekOfLabel, PARTY } from '../core.js';
import { dayLabel } from '../bridge.js';
import { sunburst } from '../kit/delight.js';
import { once } from '../kit/motion.js';
import { liveList } from './live.js';
import { pollHero } from '../kit/pollhero.js';
import { houseBoard } from '../kit/board.js';
import { econStrip } from '../kit/econ.js';
import { vpSheet, rebelsOf, namesOf } from '../kit/division.js';

export function render({ sub, args }) {
  if (sub === 'chamber') return chamberPage();
  if (sub === 'vote') return voteNight(args[0]);
  if (sub === 'pulse') return pulse();
  return hub();
}

// ------------------------------------------------------------------------------------------------ the hub
function hub() {
  const s = st();
  const h = g().view('house');
  const gov = h.government;
  const divs = [...(s.house.divisions || [])].reverse().slice(0, 8);
  return `<section class="ui-house g-studio sb-stage sb-watch"><header class="ui-pagehead"><p class="ui-kicker">${h.sitting ? 'The House sits' : 'Recess'} · ${esc(weekOfLabel(s.week))}</p><h1>The House of Commons</h1><p>${gov.minority ? 'A minority Parliament' : 'A majority Parliament'}: ${esc(gov.pm?.name || '')} (${esc(PARTY[gov.party]?.name || gov.party)}) governs with ${h.seats[gov.party]} of 282 seats. ${(() => { const vac = +(h.seats?.vacant || 0); const filled = 282 - vac; return vac > 0 ? `With ${vac} ${vac === 1 ? 'seat' : 'seats'} vacant, ${Math.floor(filled / 2) + 1} makes a majority.` : '142 makes a majority.'; })()}</p></header>
  <section class="ui-commons pr-commons"><div class="g-studio sb-stage sb-house-board"><h2>The House of Commons · ${ordinalNum(s.parliament || 31)} Parliament</h2>${houseBoard(h.seats, { prev: lastGeneralSeats(s) })}</div><div class="ui-chamber-svg ui-chamber-svg--hub">${chamberArt()}</div><p class="ui-more-link"><a href="#chamber">The chamber, full size ›</a></p></section>
  ${(() => { const on = g().live(); return on.length ? `<div class="ui-panel ui-live-hub"><h2>${art.icon('microphone', { size: 20 })} On now</h2>${liveList(on)}</div>` : ''; })()}
  ${s.player.position && s.player.position !== 'mp' ? `<p class="ui-panel ui-gallery-note">${art.icon('eye', { size: 18 })} You do not sit in the House. ${h.sitting ? `<a href="#qp">Take a seat in the ${s.player.position === 'media' ? 'Press Gallery' : s.player.position === 'senator' ? 'Senators\' gallery' : 'public gallery'} and watch Question Period ›</a>` : 'When it sits, you can watch Question Period from the gallery.'} The votes belong to the members.</p>` : ''}
  <div class="ui-house-grid">
  ${orderPaper(h, s)}
  ${confidencePanel()}
  ${billsPanel(h)}
  <div class="ui-panel"><h2>Divisions taken</h2>${divs.length ? `<ul class="ui-divs">${divs.map((d) => `<li><a href="#vote/${esc(d.id)}">${art.stamp(d.yeas > d.nays ? 'CARRIED' : 'NEGATIVED', { tone: d.yeas > d.nays ? '#2f8a4c' : '#cf2a2f', size: 70 })}<span><b>${esc(d.title || d.motion || '')}</b> ${d.yeas}–${d.nays} · ${esc(weekOfLabel(d.week))}${d.playerVote ? ` · you voted ${esc(d.playerVote)}` : ''}</span></a></li>`).join('')}</ul>` : '<p class="ui-dim">None yet this Parliament.</p>'}</div></div>
  <p class="ui-more-link"><a href="#board/division">Recorded divisions ›</a> · <a href="#qp">Question Period, live ›</a> · <a href="#board/qp">The QP board ›</a> · <a href="#pulse">Polls and the map ›</a> · <a href="#polls">The polling brief ›</a> · <a href="#results">Election results ›</a></p></section>`;
}

/**
 * The Order Paper for the weeks of this turn (owner feedback: both weeks' House business up front): each sitting day's
 * recorded divisions and Question Period, this week and next, with the whip's line and what the member has settled.
 */
function orderPaper(h, s) {
  const op = h.orderPaper || [];
  const mp = !s.player.position || s.player.position === 'mp';
  const two = op.length > 1 && op.some((w) => w.ahead && w.sitting && w.inTurn);
  const item = (x) => {
    if (x.kind === 'business') return `<li class="is-business" data-week="${x.week}" data-sub="${esc(x.sub)}"><div><small>${esc(x.dateLabel)}</small><span>${esc(x.text)}.</span></div></li>`;
    if (x.kind === 'vote') {
      const lw = lineWords(x.line || 'free').short;
      const what = x.confidence ? 'A confidence vote · ' : x.voteKind === 'opposition' ? 'An allotted day · ' : x.voteKind === 'bill' ? `Government bill, ${x.stage === 'third' ? 'third' : 'second'} reading · ` : '';
      return `<li class="is-vote${x.confidence ? ' is-confidence' : ''}${x.voteKind === 'opposition' ? ' is-opposition' : ''}" data-week="${x.week}" data-line="${esc(x.line || 'free')}"><a href="#vote/${esc(x.id)}"><small>${esc(x.dateLabel)}</small><b>${esc(x.motion)}</b><span>${what}${mp ? `The whip: ${esc(lw)} · ${x.playerVote ? `You: ${esc(x.playerVote)}` : 'Not yet decided'}` : 'The members decide'}</span></a></li>`;
    }
    return `<li class="is-qp" data-week="${x.week}"><a href="${esc(x.href || '#qp')}"><small>${esc(x.dateLabel)}</small><b>Question Period${x.slot ? (x.slot.maiden ? ': your maiden question' : ': your question') : ''}</b><span>${x.slot ? `To ${esc(x.slot.minister?.name || 'the minister')} on ${esc(x.slot.file)}${x.slot.written ? ', written and ready' : ''}. ` : ''}${x.done ? 'You have taken your turn on the floor.' : mp ? 'Your turn on the floor is still to come.' : 'Watch it from the gallery.'}</span></a></li>`;
  };
  const slots = op.flatMap((w) => w.items.filter((x) => x.kind === 'qp' && x.slot && !x.slot.written));
  return `<div class="ui-panel ui-orderpaper"><h2>${art.icon('ballot_box', { size: 20 })} The Order Paper</h2>${opStrip(op, s)}${two ? (mp ? '<p class="ui-help">This turn covers two weeks. Settle both weeks\' votes and take both Question Periods before you end it.</p>' : '<p class="ui-help">This turn covers two weeks: both weeks\' business in the House is below.</p>') : ''}
  ${op.map((w) => `<h3>${w.ahead ? 'Next week' : 'This week'} · ${esc(weekOfLabel(w.week))}</h3>${w.ahead && w.sitting && !w.inTurn ? '<p class="ui-dim">Next week opens a turn of its own; its business is on the paper now.</p>' : ''}${!w.sitting ? `<p class="ui-dim">${s.flags?.campaign ? 'Parliament is dissolved.' : 'The House does not sit.'}</p>` : w.items.length ? `<ul class="ui-votes" data-week="${w.week}">${w.items.map(item).join('')}</ul>` : '<p class="ui-dim">No business on the paper.</p>'}`).join('')}
  ${slots.map((x) => `<p>${art.icon('microphone', { size: 16 })} ${x.slot.maiden ? 'Your maiden question' : 'Your question'}, ${esc(x.dateLabel)}: to ${art.nameTag(x.slot.minister)} on ${esc(x.slot.file)}. <a href="${esc(x.slot.writeHref)}">Write it ›</a></p>`).join('')}
  ${h.maidenSpeechOffered && !h.maiden.speech && mp ? `<p>${art.icon('mace', { size: 16 })} The whip has offered you a slot for your maiden speech. <a href="#compose/commons/maiden_speech">Write it ›</a></p>` : ''}</div>`;
}

/** The seats each party won at the last general election, for the change on the board (none before one is held). */
function lastGeneralSeats(s) {
  const e = [...(s.elections || [])].reverse().find((x) => x.kind === 'general');
  return e?.seats ? { ...e.seats } : null;
}
const OP_MARK = { vote: 'Vote', qp: 'Questions', business: 'Business' };
/**
 * The Order Paper as a two-week strip: Monday to Friday of each week of the paper, today marked, each day's business
 * as a word (a vote, Question Period, the rest of the business). The full list follows beneath it.
 */
function opStrip(op, s) {
  if (!op.length) return '';
  const week = (w) => {
    const days = [0, 1, 2, 3, 4].map((d) => {
      const its = w.items.filter((x) => x.at === d);
      const today = w.week === s.week && d === 0;
      const marks = its.map((x) => {
        const word = x.kind === 'vote' && x.confidence ? 'Confidence' : OP_MARK[x.kind] || 'Business';
        const href = x.kind === 'vote' ? `#vote/${x.id}` : x.kind === 'qp' ? x.href : null;
        const cls = `pr-opmark pr-opmark--${x.kind}${x.kind === 'vote' && x.confidence ? ' is-confidence' : ''}${x.kind === 'qp' && x.slot ? ' is-mine' : ''}`;
        return href ? `<a class="${cls}" href="${esc(href)}">${word}</a>` : `<span class="${cls}">${word}</span>`;
      });
      const label = String(dayLabel(w.week, d)).split(' ');
      return `<div class="pr-opday${today ? ' is-today' : ''}"${today ? ' aria-current="date"' : ''}><p class="pr-opdate"><span>${esc(label[0].slice(0, 3))}</span> <b>${esc(label[1])}</b>${today ? ' <em>Today</em>' : ''}</p>${marks.join('')}</div>`;
    }).join('');
    return `<div class="pr-opweek${w.sitting ? '' : ' is-off'}" aria-label="${esc(weekOfLabel(w.week))}"><p class="pr-opwk">${w.ahead ? 'Next week' : 'This week'}${w.sitting ? '' : ` · ${s.flags?.campaign ? 'dissolved' : 'not sitting'}`}</p><div class="pr-opdays">${days}</div></div>`;
  };
  return `<div class="pr-opstrip">${op.map(week).join('')}</div>`;
}

// ------------------------------------------------------------------------------------------------ confidence
const STANCE = { opposition: 'Would vote the government down', abstain: 'Would sit it out', government: 'Keeps the government in office' };
/**
 * The confidence of the House (owner feedback: minority governments live and die by play): where each opposition
 * party stands on a vote of confidence today and why, the agreements that keep a government in office, the next test,
 * and, for a member who can broker one, talks for a supply-and-confidence agreement.
 */
function confidencePanel() {
  const c = g().view('confidence');
  if (!c?.minority) return '';
  const n = c.count;
  const kind = { throne: 'the Address in Reply', budget: 'the budget', supply: 'the estimates', motion: 'a motion of non-confidence' };
  const row = (r) => `<li data-party="${esc(r.party)}" data-stance="${esc(r.stance)}"><div class="ui-conf-head"><b>${esc(r.name)}</b><span>${r.seats} seat${r.seats === 1 ? '' : 's'}</span><em>${esc(STANCE[r.stance] || r.stance)}</em></div>
    ${r.accord ? `<p class="ui-conf-accord">${art.icon('handshake', { size: 16 })} A supply-and-confidence agreement until ${esc(r.accord.untilLabel)}${r.accord.term ? `, for ${esc(r.accord.term)}` : ''}.</p>` : r.legacy ? '<p class="ui-dim">The Créditistes deal one member at a time: their votes follow the Deal.</p>' : `<p class="ui-dim">${esc(r.reasons.join('; '))}.</p>`}
    ${r.canTalk ? `<div class="ui-conf-talk"><label>Offer <select data-terms="${esc(r.party)}">${r.terms.length ? r.terms.map((t) => `<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('') : '<option value="">no bill: votes for time</option>'}</select></label><button type="button" class="ui-btn" data-action="seek-accord" data-party="${esc(r.party)}">Open talks</button><small>The odds: ${odds(r.odds)}</small></div>` : r.cool ? '<p class="ui-dim">Talks broke off lately: give it a few weeks.</p>' : ''}</li>`;
  return `<div class="ui-panel ui-confidence"><h2>${art.icon('people', { size: 20 })} The confidence of the House</h2>
  <p>The ${esc(c.govName)} government has ${c.govSeats} seats of ${c.total}. On a vote of confidence it needs more members behind it than against it. As the parties stand today: <b>${n.forGov}</b> for, <b>${n.against}</b> against, ${n.sitting} sitting it out: <b class="ui-conf-verdict" data-survives="${n.survives}">it would ${n.survives ? 'survive' : 'fall'}</b>.</p>
  ${c.nextVote ? `<p>${art.icon('ballot_box', { size: 16 })} The next test: <a href="#vote/${esc(c.nextVote.id)}">${esc(c.nextVote.motion)}</a>, ${esc(weekOfLabel(c.nextVote.week))}.</p>` : `<p class="ui-dim">No vote of confidence is on the Order Paper. The estimates, the budget and the opposition's own motions bring them.</p>`}
  <ul class="ui-conflist">${c.rows.map(row).join('')}</ul>
  ${c.own ? (c.own.signed ? '<p>Your party keeps the government in office under its agreement.</p>' : c.own.cool ? '<p class="ui-dim">You made the offer lately; the Prime Minister\'s office has not called back.</p>' : `<p><button type="button" class="ui-btn" data-action="seek-accord" data-party="${esc(c.own.party)}">Offer the government your members' votes on confidence</button> <small class="ui-dim">The odds: ${odds(c.own.odds)}</small></p>`) : ''}
  <p class="ui-help">${esc(c.role.why)}</p>
  ${c.history.length ? `<p class="ui-dim">Lately: ${c.history.slice(-3).map((x) => `${kind[x.kind] || 'confidence'}, ${x.survived ? 'survived' : 'defeated'} ${x.yeas}–${x.nays} (${esc(weekOfLabel(x.week))})`).join('; ')}.</p>` : ''}</div>`;
}
const odds = (p) => (p == null ? 'unknown' : p >= 0.6 ? 'good' : p >= 0.35 ? 'even' : p >= 0.15 ? 'poor' : 'long');

// ------------------------------------------------------------------------------------------------ the bills
const STAGE_SHORT = { first: '1st', second: '2nd', committee: 'Cttee', report: 'Report', third: '3rd', senate: 'Senate', assent: 'Assent' };
const cap = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
/**
 * A bill's stages as a seven-stop line, first reading to Royal Assent: stops passed are filled, a lost one is crossed,
 * and a marker moves along the line to the stop it waits at. Short names on phones, full stage names from 1000px.
 */
export function billPips(b) {
  const at = Math.max(0, b.stages.findIndex((x) => x.current || x.lost));
  const last = b.stages.reduce((n, x, i) => (x.done ? i : n), -1);
  const pos = b.stages.some((x) => x.current || x.lost) ? at : last;
  const now = b.stages[at];
  return `<div class="pr-billline" style="--at:${Math.max(0, pos)};--n:${b.stages.length - 1}"><ol class="ui-stagepips pr-stops" aria-label="The stages of Bill ${esc(b.id)}${now && (now.current || now.lost) ? `: ${now.lost ? 'lost at' : 'now at'} ${esc(now.words)}` : ''}">${b.stages.map((x) => `<li class="${x.done ? 'is-done' : ''}${x.lost ? ' is-lost' : ''}${x.current ? ' is-now' : ''}" title="${esc(cap(x.words))}${x.week ? `: ${esc(weekOfLabel(x.week))}` : ''}${x.yeas != null ? ` (${x.yeas}–${x.nays})` : ''}"><i aria-hidden="true"></i><span class="pr-stop-s">${esc(STAGE_SHORT[x.stage])}</span><span class="pr-stop-l">${esc(cap(x.words))}</span></li>`).join('')}</ol>${pos >= 0 && b.status !== 'law' && b.status !== 'died' ? '<span class="pr-billmark" aria-hidden="true"></span>' : ''}</div>`;
}
/** Where a bill stands, in a sentence. */
export function billStatus(b) {
  if (b.status === 'law') return 'Law: Royal Assent given.';
  if (b.status === 'defeated') { const l = b.stages.find((x) => x.lost); return `Defeated at ${l?.words || 'a reading'}${l?.yeas != null ? `, ${l.yeas} to ${l.nays}` : ''}.`; }
  if (b.status === 'died') return 'Died on the Order Paper when Parliament was dissolved.';
  if (b.status === 'notice') return `On notice: first reading ${b.next?.dateLabel ? `on ${b.next.dateLabel}` : 'this week'}.`;
  if (b.held) return `Waiting for ${b.atWords}: the government has not called it, because on party lines it would lose.`;
  if (b.next?.onPaper) return `${cap(b.atWords)}${b.next.dateLabel ? ` on ${b.next.dateLabel}` : ' this week'}.`;
  if (b.at === 'committee') return `Before ${b.committee}.`;
  if (b.at === 'senate') return 'Before the Senate.';
  return `Waiting for ${b.atWords}.`;
}
function billsPanel(h) {
  const B = h.bills || { active: [], recent: [] };
  if (!B.active.length && !B.recent.length) return '';
  const row = (b) => `<li data-bill="${esc(b.id)}" data-status="${esc(b.status)}"><p><b>Bill ${esc(b.id)}</b>, ${esc(b.title)}${b.minister ? ` <small>(${esc(b.minister.name)})</small>` : ''}</p>${billPips(b)}<p class="ui-dim">${esc(billStatus(b))}</p></li>`;
  return `<div class="ui-panel ui-bills"><h2>${art.icon('scroll', { size: 20 })} Bills before Parliament</h2><p class="ui-help">The ${esc(ordinalNum(B.parliament))} Parliament. A bill goes through each stage once, in order: first reading, second reading, committee, report stage, third reading, the Senate, Royal Assent.</p>${B.active.length ? `<ul class="ui-billlist">${B.active.map(row).join('')}</ul>` : '<p class="ui-dim">No government bill is before the House.</p>'}${B.recent.length ? `<h3>Lately</h3><ul class="ui-billlist">${B.recent.map(row).join('')}</ul>` : ''}<p class="ui-more-link"><a href="#board/bills">The bills on the forum ›</a></p></div>`;
}

// ------------------------------------------------------------------------------------------------ the chamber
/** Phones get the chamber stood on end (Speaker at the top), desktops the landscape plan. */
export const chamberOrientation = () => { try { return globalThis.matchMedia?.('(max-width: 640px)').matches ? 'portrait' : 'landscape'; } catch { return 'landscape'; } };
const chamberOpts = (extra = {}) => ({ highlight: st().player.id, orientation: chamberOrientation(), ...extra });
function chamberArt() {
  // the hub shows the seats only: no Clerk's count reading 0–0 when no division is being taken
  try { return art.chamber({ ...g().view('chamber'), division: null }, chamberOpts({ title: 'The House of Commons, 1979' })); } catch { return ''; }
}
function chamberPage() {
  const c = g().view('chamber');
  return `<section class="ui-chamber"><header class="ui-pagehead"><h1>The chamber</h1><p>A Westminster chamber: the Speaker in the Chair, the government on the Speaker's right, the opposition facing across the aisle and the Table. Your seat is marked.${c.division && (c.division.title || c.division.motion) ? ` The last division: ${esc(c.division.title || c.division.motion)}.` : ''}</p></header><div class="ui-chamber-svg" data-chamber>${art.chamber(c, chamberOpts({ title: 'The House of Commons, 1979', showStanding: !!c.division }))}</div>${c.division ? '<button type="button" class="ui-btn ui-btn--gold" data-action="replay-division">Replay the last division</button>' : ''}<p class="ui-dim">The exact 1979 seating chart is a plausible layout, not a verified one.</p></section>`;
}

// ------------------------------------------------------------------------------------------------ vote night
const VOTE_DAY = { 'V-1979-12-13': 'Thursday 13 December 1979' };
// The set piece as the Commons does it (Standing Orders, no lobbies): bells, the whips, the Speaker, members rising.
function ceremony(v) {
  const mover = v.id === 'V-1979-12-13' ? 'Bob Rae, who moved the subamendment,' : 'The mover';
  const fell = v.confidence && v.result?.survived === false;
  const steps = [
    ['bell', 'The division bells ring through the Centre Block. Members come in from the lobbies, the Parliamentary Restaurant and the West Block.'],
    ['handshake', 'The party whips walk up the aisle together, bow to the Speaker and take their seats. The Speaker rises: "Call in the members."'],
    ['scroll', `The Clerk reads the motion. "All those in favour of the motion will please rise." ${mover} rises first; then the members behind, row by row, as the Clerk calls each name.`],
    ['ballot_box', '"All those opposed will please rise." The front bench rises first, then each row behind it, the Clerk calling every name.'],
    ['microphone', v.result ? `The Clerk reads the numbers: yeas, ${v.result.yeas}; nays, ${v.result.nays}. "I declare the motion ${v.result.yeas > v.result.nays ? 'carried' : 'lost'}."` : 'The Clerk reads the numbers and the Speaker declares the result.'],
    ['star', fell ? 'The opposition benches erupt in desk-thumping. On the government side, members sit very still.' : 'Desk-thumping on the government benches; the opposition files out.'],
  ];
  return `<ol class="ui-ceremony">${steps.map(([ic, t]) => `<li>${art.icon(ic, { size: 18 })}<span>${esc(t)}</span></li>`).join('')}</ol>`;
}
function voteNight(id) {
  const s = st();
  const v = id ? g().view(`vote:${id}`) : null;
  if (!v) return `<section class="ui-panel"><p>No such vote.</p><a href="#house">The House</a></section>`;
  // the whip's line for this member, from the engine (house.partyLine): the same line the whip's notice gives
  const lineWord = lineWords(v.whip.line).short;
  const whipText = v.whip.line === 'free' ? `No whip instructs you: a free vote on ${v.motion}.` : v.whip.line === 'abstain' ? `${v.confidence ? 'THREE-LINE WHIP. ' : ''}Members will stay in their seats and ABSTAIN on: ${v.motion}.` : `${v.confidence ? 'THREE-LINE WHIP. ' : ''}Members will vote ${lineWord.toUpperCase()} on: ${v.motion}.`;
  const done = !!v.result;
  const socred = v.socred?.members || [];
  if (done) {
    const carried = v.result.yeas > v.result.nays;
    const fell = v.confidence && v.result.survived === false;
    const seq = v.chamber?.division?.sequence || null;
    const rec = (st().house.divisions || []).find((d) => d.id === v.id) || {};
    const byParty = rec.byParty ? Object.entries(rec.byParty).map(([party, r]) => ({ party, yeas: r.yea || 0, nays: r.nay || 0, absent: (r.absent || 0) + (r.abstain || 0) })) : [];
    const sheet = vpSheet({ number: rec.no != null ? String(rec.no) : '', motion: v.motion, when: VOTE_DAY[v.id] || v.dateLabel || weekOfLabel(v.week), yeas: v.result.yeas, nays: v.result.nays, carried, fell, byParty, names: seq ? namesOf(seq) : null, rebels: seq ? rebelsOf(seq) : [], playerVote: v.playerVote || null, lineWord, free: v.whip.line === 'free' });
    return `<section class="ui-votenight is-done${v.confidence ? ' is-confidence' : ''}${fell ? ' is-fell' : ''}"><p class="ui-kicker"><a href="#house">The House</a> · ${esc(VOTE_DAY[v.id] || v.dateLabel || weekOfLabel(v.week))}</p><h1>${esc(v.motion)}</h1>
    <div class="sb-plateband">${art.plate('event-division-lobby', { ratio: '4:1', className: 'pl-head', eager: true, sizes: '(max-width: 760px) 100vw, 1200px' })}</div>
    ${sheet}
    <div class="ui-chamber-svg" data-chamber data-vote="${esc(v.id)}">${v.chamber ? art.chamber(v.chamber, chamberOpts()) : ''}</div>
    <details class="ui-panel ui-ceremony-box"${v.confidence ? ' open' : ''}><summary>How the House divided</summary>${ceremony(v)}</details>
    <div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--gold" data-action="replay-division">Watch the members rise again</button><button type="button" class="ui-btn" data-action="skip-division" hidden>Skip</button><a class="ui-btn" href="#board/division">The Division Lobby</a></div></section>`;
  }
  return `<section class="ui-votenight${v.confidence ? ' is-confidence' : ''}" data-line="${esc(v.whip.line)}"><p class="ui-kicker"><a href="#house">The House</a> · ${v.confidence ? 'A confidence vote' : v.kind === 'opposition' ? 'An allotted day' : 'A recorded division'} · ${esc(VOTE_DAY[v.id] || v.dateLabel || weekOfLabel(v.week))}</p><h1>${esc(v.motion)}</h1>
  ${v.text ? `<blockquote class="ui-motion-text">${esc(v.text)}</blockquote>` : ''}
  ${v.stakes ? `<p class="ui-stakes">${esc(v.stakes)}</p>` : ''}
  ${billBox(v)}
  <div class="ui-chamber-svg ui-chamber-svg--vote">${(() => { try { return art.chamber({ ...(v.chamber || g().view('chamber')), division: null }, chamberOpts({ title: 'Where the members will rise' })); } catch { return ''; } })()}</div>
  <div class="ui-vote-grid"><div class="ui-panel">${art.envelope({ kind: 'whip', lines: v.confidence ? 3 : 1, text: whipText, time: weekOfLabel(v.week), from: v.whip.from || undefined })}${v.whip.hours ? `<p class="ui-dim">Your whip duty this sitting: ${v.whip.hours} h.</p>` : ''}</div>
  <div class="ui-panel"><h2>The arithmetic</h2>${arithmetic(v)}${v.confidence ? `<p>${esc(v.tally?.text || '')}</p>${art.heckleMeter(Math.min(100, Math.max(0, 50 + (v.tally?.dealScore || 0) / 2)), { label: 'How close' })}` : ''}
  ${socred.length && (v.confidence || v.arithmetic?.rows?.some((r) => r.party === 'SC')) ? `<h3>The Créditistes (${socred.length})</h3>${art.faceStack(socred, { size: 'sm', max: 6 })}<p class="ui-dim">A deal with Social Credit looks <b>${esc(v.socred?.scoreBand || 'unlikely')}</b>.${(v.socred?.terms || []).length ? ` Terms: ${esc(v.socred.terms.join('; '))}.` : ''}</p><p><a href="#person/${esc(W().partyLeaders?.SC || '')}">Talk to ${esc(who(W().partyLeaders?.SC)?.name || 'their leader')} ›</a></p>` : ''}</div></div>
  <div class="ui-panel ui-yourvote"><h2>Your vote</h2><div class="ui-vote-buttons" role="group" aria-label="Your vote">${['yea', 'nay', 'abstain', 'absent'].map((c) => `<button type="button" class="ui-btn ui-vbtn ui-vbtn--${c}${v.playerVote === c ? ' ui-btn--gold' : ''}${c === v.whip.line ? ' is-line' : ''}" data-action="cast-vote" data-vote="${esc(v.id)}" data-choice="${c}" aria-pressed="${v.playerVote === c}">${{ yea: 'Rise for the yeas', nay: 'Rise for the nays', abstain: 'Stay seated (abstain)', absent: 'Stay away' }[c]}${c === v.whip.line ? ' <i>(the line)</i>' : ''}</button>`).join('')}</div>
  ${v.playerVote ? `<p class="ui-ok">You will vote <b>${esc(v.playerVote)}</b>.${v.whip.line !== 'free' && v.playerVote !== v.whip.line ? ' Off the line: the whip will remember it.' : ''} The division is taken ${v.ahead ? `next week, on ${esc(v.dateLabel || '')}` : 'when the week ends'}.</p>` : v.whip.line === 'free' ? '<p class="ui-dim">No whip instructs you: this is a free vote. If you do not decide, you are recorded as abstaining.</p>' : '<p class="ui-dim">If you do not decide, you vote with the line.</p>'}
  <a class="ui-btn ui-btn--gold" href="#office/end">End the turn and take the division ›</a></div></section>`;
}

/** The bill a division is about: its stages so far, and who moves it. */
function billBox(v) {
  const b = v.bill;
  if (!b) return '';
  return `<div class="ui-panel ui-billbox" data-bill="${esc(b.id)}"><h2>${art.icon('scroll', { size: 18 })} Bill ${esc(b.id)}, ${esc(b.title)}</h2>${b.minister ? `<p>Moved by ${art.nameTag(b.minister.id ? who(b.minister.id) || b.minister : b.minister)}, ${esc(b.minister.title || 'the minister')}.</p>` : ''}${billPips(b)}<p class="ui-dim">${esc(b.stages.filter((x) => x.done).map((x) => `${cap(x.words)}: ${weekOfLabel(x.week)}${x.yeas != null ? ` (${x.yeas}–${x.nays})` : ''}`).join(' · ') || 'Not yet read a first time.')}</p></div>`;
}
/** How the House divides on party lines, party by party (the House leader's count). */
function arithmetic(v) {
  const a = v.arithmetic;
  if (!a) return '';
  const word = { yea: 'Yea', nay: 'Nay', abstain: 'Abstain', free: 'Free vote' };
  return `<ul class="ui-arith">${a.rows.map((r) => `<li data-party="${esc(r.party)}" data-line="${esc(r.line)}"><span class="ui-arith-party">${esc(r.party)}</span><b>${r.seats}</b><span>${esc(word[r.line] || r.line)}</span></li>`).join('')}</ul><p>${esc(a.verdict)}</p>`;
}

// ------------------------------------------------------------------------------------------------ the pulse
function pulse() {
  const p = g().view('pulse');
  return `<section class="ui-pulse g-studio sb-stage sb-watch"><header class="ui-pagehead"><h1>The Pulse</h1><p>The polls, the map and the seat count, as the country stands this turn.</p></header>
  <div class="ui-panel ui-pulse-hero"><h2>The polling average</h2>${pollHero('pulse-hero')}<details><summary>The latest polls, one by one</summary>${art.pollList(p.poll)}</details></div>
  <div class="ui-panel"><h2>Seats by province</h2>${art.provinceBars({ provs: (p.map && p.map.provinces) || {}, home: W().ridingById[st().player.ridingId]?.prov })}</div>
  <div class="g-studio sb-stage sb-pulse-board"><h2>The parties</h2>${(() => { const seats = Object.fromEntries((p.parties || []).filter((x) => x.seats).map((x) => [x.id, x.seats])); const n = Object.values(seats).reduce((a, b) => a + b, 0); if (n < 282) seats.vacant = 282 - n; return houseBoard(seats); })()}</div>
  ${p.economy ? `<div class="ui-panel"><h2>The economy</h2>${econStrip(p.economy)}</div>` : ''}${(p.drivers || []).length ? `<div class="ui-panel"><h2>What moved the numbers</h2><ul>${p.drivers.map((d) => `<li>${esc(typeof d === 'string' ? d : d.label || d.text || '')}</li>`).join('')}</ul></div>` : ''}</section>`;
}
// ------------------------------------------------------------------------------------------------ wiring
let abort = null;
async function play(root) {
  const box = root.querySelector('[data-chamber]');
  const svg = box?.querySelector('svg');
  if (!svg) return;
  let div = null;
  const vid = box.dataset.vote;
  const vv = vid ? g().view(`vote:${vid}`) : null;
  div = vv?.chamber?.division || g().view('chamber').division || null;
  if (!div && vv?.result) div = { result: { yeas: vv.result.yeas, nays: vv.result.nays }, sequence: [] };
  if (!div) return;
  abort?.abort?.();
  abort = new AbortController();
  const skip = root.querySelector('[data-action="skip-division"]');
  if (skip) skip.hidden = false;
  const stampEl = root.querySelector('[data-stamp]');
  if (stampEl) stampEl.style.visibility = 'hidden';
  const counts = root.querySelectorAll('[data-count-up]');
  try { await art.animateDivision(svg, div, { pace: 1, signal: abort.signal, onCount: (t) => { if (counts[0]) counts[0].textContent = t.yeas; if (counts[1]) counts[1].textContent = t.nays; } }); } catch { /* aborted */ }
  if (counts[0]) counts[0].textContent = String(div.result?.yeas ?? counts[0].dataset.countUp);
  if (counts[1]) counts[1].textContent = String(div.result?.nays ?? counts[1].dataset.countUp);
  if (stampEl) { stampEl.style.visibility = ''; stampEl.classList.add('is-stamped'); }
  if (skip) skip.hidden = true;
  if (vv?.result && !abort.signal.aborted) {
    const carried = vv.result.yeas > vv.result.nays;
    const fell = vv.confidence && vv.result.survived === false;
    // a government falling earns the sunburst; any other division is a routine result and gets a strip instead
    if (fell) { if (stampEl) art.shake(stampEl); sunburst('Defeated!', { moment: 'fallen', tone: 'red', key: `vote:${vid}`, sub: `Yeas ${vv.result.yeas} · Nays ${vv.result.nays}` }); }
    else if (once(`vote-toast:${vid}`)) toast(`${carried ? 'Carried' : 'Negatived'}: yeas ${esc(vv.result.yeas)}, nays ${esc(vv.result.nays)}.`, { kind: carried ? 'milestone' : 'info', ms: 4200 });
  }
}
const autoplayed = new Set();
export function mount(root, { sub, args }) {
  if (sub === 'vote' && args[0] && !autoplayed.has(args[0]) && root.querySelector('.ui-votenight.is-done')) { autoplayed.add(args[0]); play(root); }
}
export async function onAction(act, el) {
  if (act === 'replay-division') { play(document.getElementById('ui-root')); return true; }
  if (act === 'skip-division') { abort?.abort?.(); return true; }
  if (act === 'seek-accord') {
    const party = el.dataset.party, term = document.querySelector(`select[data-terms="${party}"]`)?.value || null;
    const r = g().seekAccord(party, term); touch();
    toast(esc(r.ok === false ? r.error || 'Not now.' : r.text), { kind: r.signed ? 'info' : 'warn' });
    S.keepScroll = true; S.render(); return true;
  }
  if (act === 'cast-vote' && S.route.name === 'vote') { const r = g().setVote(el.dataset.vote, el.dataset.choice); touch(); if (r.offLine) toast('Off the line. The whip will hear of it.', { kind: 'warn' }); S.keepScroll = true; S.render(); return true; }
  return false;
}
