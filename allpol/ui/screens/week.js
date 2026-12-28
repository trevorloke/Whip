// The week's wrap (Saturday's front page revealed, the ledger counted up, the commentariat, gossip, milestones),
// fast-forward through a quiet recess, and the end of the slice (the December 1979 confidence vote: the government
// falls or survives), with the scorecard.
import { INST_BY_ID, sentences } from '../bridge.js';
import { S, g, st, W, art, esc, toast, touch, weekOfLabel, who, inWeekOf } from '../core.js';
import { meterLabel } from '../forum/actions.js';
import { freezeWeek } from '../forum/boards.js';
import { seatLegend, seatBar } from '../kit/forum.js';
import { bigMoment } from '../kit/delight.js';
import { pollsPanel } from './elections.js';
import { openWaiting } from '../kit/waiting.js';
import { curtain } from '../kit/stage.js';
import { inView } from '../kit/director.js';
import { awayReport, instructionsPanel, onAidesAction } from '../kit/away.js';
import { peoplePanel } from '../kit/people.js';
import { balanceFrontPages } from '../kit/frontpage.js';

export function render({ sub, args }) {
  if (sub === 'ff') return ffPage(args[0] === 'report');
  if (sub === 'end') return ending();
  return wrap(+args[0] || st().week);
}

// ------------------------------------------------------------------------------------------------ the wrap
/**
 * The turn's event, if it had one: a general election, a budget or a party convention. -> {kind, plate, kicker,
 * title, deck, party} or null. The wrap then takes that event's plate band and lower third, and its deck names it.
 */
export function turnEvent(w, s = st()) {
  const weeks = w.turnWeeks || [w.week];
  const lo = Math.min(...weeks), hi = Math.max(...weeks);
  const inTurn = (x) => x != null && x >= lo && x <= hi;
  if (w.election) {
    const won = !!w.election.playerWon;
    return { kind: 'election', plate: won ? 'event-election-night' : 'event-hq-concession', kicker: 'Election night', title: w.election.headline || 'The country has voted', deck: `The general election: ${w.election.headline || 'the country has voted'}.` };
  }
  const conv = (s.conventions?.list || []).find((c) => c.status === 'held' && inTurn(c.week));
  if (conv) {
    const pn = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' }[conv.party] || s.parties?.[conv.party]?.name || '';
    const t = conv.kind === 'leadership' ? `The ${pn} leadership convention` : `The ${pn} policy convention`;
    const leader = conv.leaderAtVote && conv.leaderAtVote === s.player?.id ? 'You' : conv.leaderName || 'The leader', v = conv.vote;
    const result = v?.pct == null ? '' : ` ${leader} had the approval of ${v.pct} per cent of the delegates${v.band === 'out' ? ` and ${leader === 'You' ? 'are' : 'is'} out as leader` : ''}.`;
    return { kind: 'convention', plate: conv.party === s.player?.party ? 'event-hq-victory' : 'event-convention-hall', kicker: 'Convention weekend', title: t, deck: `${t}${conv.host?.name ? `, in ${conv.host.name}` : ''}.${result}`, party: conv.party };
  }
  const C = s.house?.conf || {};
  const budget = (C.history || []).find((h) => h.kind === 'budget' && inTurn(h.week)) || (C.budgets || []).find((b) => inTurn(b.tabled)) || (s.flags?.december_vote_held && inTurn(28) ? { week: 28 } : null);
  if (budget) return { kind: 'budget', plate: 'event-budget', kicker: 'Budget night', title: budget.lost ? 'The budget is defeated' : 'The budget', deck: budget.lost ? 'Budget fortnight: the House voted the budget down.' : 'Budget fortnight: the Minister of Finance rose in the House.' };
  return null;
}
/** The three or four meters that moved most this turn, as big numbers counting up from where they stood. */
/** An obituary's picture: the print the paper holds, else the name object (the name is then not set again). */
const obitFace = (w) => art.printOf(w, { size: 'xl' }) || art.face(w, { size: 'xl' });
// what is better when it is lower
const WORSE = /^(stress|rumour|evidence)$|\.liability$/;
function turnNumbers(ledger) {
  const rows = (ledger || []).filter((l) => l.path !== 'whip' && Number.isFinite(+l.after)).map((l) => ({ l, d: Math.round((l.after - l.before) * 10) / 10 }))
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 4);
  // a ruled table, typed: what it is, where it stood, where it stands, and the change
  return rows.map(({ l, d }) => `<tr class="sb-wrapnum" data-from="${Math.round(l.before)}" data-to="${Math.round(l.after)}"><th scope="row">${esc(l.label || meterLabel(l.path))}</th><td class="sb-was">${Math.round(l.before)}</td><td><b class="sb-num" data-count="${Math.round(l.after)}">${Math.round(l.after)}</b></td><td><span class="sb-moved is-${!d ? 'level' : (d > 0) !== WORSE.test(l.path) ? 'up' : 'down'}">${d > 0 ? '+' : d < 0 ? '\u2212' : ''}${d ? Math.abs(d) : 'no change'}</span></td></tr>`).join('');
}
/** The one thing that needs the player now: a party matter waiting, else the first item on the desk, else next turn. */
function needsYou(w, d) {
  const p = w.party?.pending?.[0];
  if (p) return { text: p.text, href: p.href, label: 'Open it' };
  const desk = (() => { try { return g().view('intray'); } catch { return null; } })();
  const it = desk?.slips?.[0] || desk?.letters?.[0] || null;
  if (it?.subject) return { text: `${it.from?.name ? `${it.from.name}: ` : ''}${it.subject}`, href: '#intray', label: 'To your in-tray' };
  if (w.nextWeekTeaser) return { text: w.nextWeekTeaser, href: '#office', label: 'Plan the turn' };
  return null;
}
const LEANS = /^(?:It|He|She|They|This|That|These|Those|Its|His|Her|Their|Both|Each|Neither|Which|But|And|So|Then)\b/, REPORTS = /^(?:Mr|Mrs|Ms|Miss|The (?:minister|government|opposition|leader))\b.*\b(?:says?|said|promises|promised|insists?|answers?)\b/i;
/** The Commentariat as column heads: each columnist's drawn head and name, the column in roman, one line pulled out. */
function commentariat(list) {
  const cols = (list || []).filter((c) => c.kind !== 'cartoon' && String(c.text || '').trim()).slice(0, 3);
  if (!cols.length) return '';
  return `<section class="np-comm" aria-labelledby="comm-h"><h2 id="comm-h" class="np-comm-h">The Commentariat</h2><div class="np-comm-cols">${cols.map((c) => {
    const v = (W().voices || []).find((x) => x.voice_id === c.voice_id);
    const by = v?.bylineNpcId ? (() => { try { return who(v.bylineNpcId); } catch { return null; } })() : null;
    const outlet = (W().outlets || []).find((x) => x.id === v?.outlet)?.name || '';
    const paras = String(c.text || '').split(/\n+/).map((t) => t.trim()).filter(Boolean);
    // a line of the columnist's own, without figures, and not the first one, which stands right below it; best one that
    // needs no sentence before it and does not report what somebody else says
    const lines = paras.flatMap((t) => sentences(t)).slice(1).filter((x) => x.length >= 40 && x.length <= 140 && !/["\d]/.test(x)).sort((a, b) => b.length - a.length);
    const pull = lines.find((x) => !LEANS.test(x) && !REPORTS.test(x)) || lines[0] || '';
    return `<article class="np-col">${by ? art.face(by, { size: 'md', frame: 'news' }) : ''}<h3 class="np-col-by">${esc(by?.name || voiceName(c.voice_id) || 'A columnist')}${outlet ? `<span>${esc(outlet)}</span>` : ''}</h3>${pull ? `<blockquote class="np-pull"><p>${esc(pull)}</p></blockquote>` : ''}${paras.map((t) => `<p>${esc(t)}</p>`).join('')}</article>`;
  }).join('')}</div></section>`;
}

function wrap(week) {
  const s = st();
  let w = null;
  try { w = g().view(`wrap:${week}`); } catch { w = null; }
  if (!w) return `<section class="ui-panel"><p>No wrap for that week.</p><a href="#office">My Office</a></section>`;
  const current = s.phase === 'wrap' && week === s.week;
  const d = g().view('desk');
  const ledger = (w.ledger || []).map((l) => {
    const delta = Math.round((l.after - l.before) * 10) / 10;
    const whip = l.path === 'whip';
    return `<li class="ui-ledger-row ${delta >= 0 ? 'is-up' : 'is-down'}">${art.meter(whip ? (l.after + 100) / 200 : Math.max(0, l.after) / 100, { kind: 'bar', label: l.label || meterLabel(l.path), valueText: whip ? (Math.round(l.after) < 0 ? `${-Math.round(l.after)} owed to the Whip` : `${Math.round(l.after)} in credit`) : null, countFrom: whip ? null : l.before, last: whip ? (l.before + 100) / 200 : Math.max(0, l.before) / 100, delta })}<ul>${ledgerReasons(l.reasons)}</ul></li>`;
  }).join('');
  const ms = (w.milestones || []);
  const ev = turnEvent({ ...w, week });
  const nums = turnNumbers(w.ledger);
  const need = current ? needsYou(w, d) : null;
  const advice = String(w.advice || '').split(/\n+/).filter(Boolean);
  // back from several weeks away: the summary tells of all of them, the numbers and the ledger of the last one
  const away = current && !w.turnWeeks ? g().awayReport?.() : null, back = away?.mode === 'ff' && away.to === week && away.weeks.length > 1;
  // an event turn is named first; what the player did in it follows, as on any other turn
  const decks = [ev?.deck, w.summary].filter(Boolean);
  if (!decks.length) decks.push(w.turnWeeks ? 'A working fortnight on the Hill.' : 'A working week on the Hill.');
  const nextKey = current ? `<button type="button" class="ui-btn ui-btn--gold" data-action="next-week">${s.ending ? 'What happens now ›' : 'On to the next turn ›'}</button>` : `<a class="ui-btn" href="#office">Back to the office</a>`;
  return `<section class="ui-wrap" data-week="${week}"${current ? ' data-current' : ''}${ev ? ` data-event="${ev.kind}"` : ''}>
  <div class="ui-wrap-first">
  <header class="ui-pagehead"><p class="ui-kicker">The turn in review</p><h1>${esc(weekOfLabel(week))}</h1>${decks.map((t) => `<p class="ui-wrap-deck">${esc(t)}</p>`).join('')}</header>
  ${ev ? `${art.plateBand('ui-wrap-band', ev.plate, { ratio: '4:1', alt: '' })}${art.lowerThird({ kicker: ev.kicker, title: ev.title, party: ev.party || null })}` : ''}
  ${nums ? `<section class="g-stock stock--bond sb-wrapnums" aria-labelledby="nums-h"><h2 id="nums-h">The ${w.turnWeeks ? 'fortnight' : back ? 'last week' : 'week'} in numbers</h2><table class="sb-wrapnums-row"><thead><tr><td></td><th scope="col">Was</th><th scope="col">Now</th><th scope="col">Change</th></tr></thead><tbody>${nums}</tbody><tfoot><tr><th scope="row" colspan="3">Net movement</th><td>${w.net >= 0 ? '+' : '−'}${Math.abs(Math.round((w.net || 0) * 10) / 10)}</td></tr></tfoot></table></section>` : ''}
  ${peoplePanel(w.people)}
  ${need ? `<aside class="ui-wrap-need" aria-label="Needs you"><p class="ui-kicker">Needs you</p><p>${esc(need.text)}</p><a href="${esc(need.href)}">${esc(need.label)} ›</a></aside>` : ''}
  ${advice.length ? `<aside class="ui-gm-word ui-wrap-gm" aria-label="A private word from the Game Master"><p class="ui-kicker">For you alone</p><h2>A private word from the Game Master</h2>${advice.map((t) => `<p>${esc(t)}</p>`).join('')}<p class="ui-more-link"><a href="#thread/gm-word-${week}">Kept in Ask the GM, to reread ›</a></p></aside>` : ''}
  <div class="ui-wrap-key">${nextKey}${current && d.canFastForward && !s.ending ? `<a class="ui-btn" href="#ff">${s.week < 19 ? 'Skip to the Throne Speech' : 'Fast-forward the recess'}</a>` : ''}</div>
  ${current && !d.canFastForward && !s.ending ? ffHint() : ''}
  </div>
  ${w.ending ? `<div class="ui-panel ui-ending-teaser">${art.stamp(w.ending.title || 'THE END', { tone: '#cf2a2f', size: 180 })}<p>${esc(w.ending.text || '')}</p></div>` : ''}
  <section class="ui-wrap-ledger" aria-labelledby="ledger-h"><h2 id="ledger-h">The ledger</h2><ul class="ui-ledger-list">${ledger || '<li class="ui-dim">A quiet turn: nothing moved.</li>'}</ul>${w.doorstep ? `<p><b>On the doorstep:</b> ${esc(w.doorstep)}</p>` : ''}</section>
  ${commentariat(w.commentary)}
  ${w.reveal ? `<section class="ui-wrap-paper" aria-label="Saturday's front page"><div class="ui-fold is-folded" data-reveal data-fold>${art.frontPage(w.reveal, { size: 'full', noCartoon: true })}</div><p class="ui-fold-acts"><button type="button" class="ui-btn ui-btn--ink" data-action="wrap-open-paper" aria-expanded="false">Open the paper</button> <a href="#news/${week}">All of Saturday's papers ›</a></p></section>` : ''}
  ${w.party ? `<div class="ui-panel ui-party-turn"><h2>You and the parties this turn</h2>${w.party.lines.length ? `<ul>${w.party.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}${w.party.pending.length ? `<p><b>Waiting on you:</b> ${w.party.pending.map((x) => `<a href="${esc(x.href)}">${esc(x.text)}</a>`).join(' ')}</p>` : ''}<p class="ui-more-link"><a href="#party">Your party page ›</a></p></div>` : ''}
  ${w.chapter ? `<div class="ui-panel ui-chapter-note"><h2>${esc(w.chapter.title)}</h2><p>${esc(w.chapter.text)}</p><p class="ui-help">The game goes on from here.</p></div>` : ''}
  ${w.election ? `<div class="ui-panel ui-election-note"><h2>The country has voted</h2><p><b>${esc(w.election.headline || '')}</b></p>${seatLegend(w.election.seats || {}, { mine: s.player.party })}${seatBar(w.election.seats || {}, { total: 282, majority: 142 })}<p>${w.election.playerWon ? 'You are in the new Parliament.' : 'You are not in the new Parliament; the next campaign starts now.'}</p><div class="ui-tray-acts"><a class="ui-btn ui-btn--gold" href="#night">Watch election night unfold ›</a><a class="ui-btn" href="#results/0">The full results ›</a></div></div>` : ''}
  ${(w.elections || []).filter((e) => e.kind === 'by').map((e) => `<div class="ui-panel ui-election-note"><h2>By-election night</h2><p>${esc(e.headline)}</p><a class="ui-btn" href="#results">The full result ›</a></div>`).join('')}
  ${current ? `<div class="ui-panel">${pollsPanel(g().view('polls'))}</div>` : ''}
  ${w.turnWeeks ? `<p class="ui-help">This turn covered two weeks, ${esc(w.turnWeeks.map((x) => inWeekOf(x).replace(/^in /, '')).join(' and '))}.</p>` : ''}
  <div class="ui-wrap-grid">
  ${(w.gossip || []).length ? `<div class="ui-panel">${art.gossipColumn({ title: 'Gallery Gossip', columnist: s.press.feed[week]?.gossip?.columnist, items: w.gossip })}</div>` : ''}
  ${w.worldDesk ? `<div class="ui-panel"><h2>The world desk</h2><p>${esc(w.worldDesk)}</p></div>` : ''}
  ${(w.institutions || []).length ? `<div class="ui-panel ui-inst-news"><h2>Around the institutions</h2><ul>${w.institutions.map((x) => `<li${x.urgent ? ' class="is-urgent"' : ''}><a href="#board/${esc(x.board)}">${esc(INST_BY_ID[x.board]?.name || x.board)}</a>: ${esc(x.text)}</li>`).join('')}</ul></div>` : ''}
  ${(w.work || []).length ? `<div class="ui-panel ui-work-told"><h2>Your own work this turn</h2>${w.work.map((x) => `<div class="ui-req"><b>${esc(x.label)}</b> <span class="ui-chip">${x.band === 'strong' ? 'went very well' : x.band === 'fine' ? 'went well enough' : 'went badly'}</span><p>${esc(x.narration)}</p></div>`).join('')}</div>` : ''}
  ${(w.sources || []).length ? `<div class="ui-panel ui-sources"><h2>How your sources took it</h2><ul>${w.sources.map((x) => `<li class="${x.how === 'faithful' ? 'is-up' : 'is-down'}"><b>${esc(x.name)}</b>: ${esc(x.line)} <span class="ui-dim">“${esc(x.said)}”</span></li>`).join('')}</ul></div>` : ''}
  ${w.applause?.lines?.length ? `<div class="ui-panel ui-applause-report"><h2>Hear, hear!</h2><p class="ui-dim">Applause is public, so it counts a little: for the author, for the side and for the issue.</p><ul>${w.applause.lines.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
  ${w.debrief ? `<div class="ui-panel"><h2>The debrief</h2><p>${esc(typeof w.debrief === 'string' ? w.debrief : w.debrief.text || '')}</p></div>` : ''}
  ${ms.length ? `<div class="ui-panel"><h2>Milestones</h2>${art.badgeShelf(ms)}</div>` : ''}</div>
  ${current && w.nextWeekTeaser ? `<p class="ui-teaser">${esc(w.nextWeekTeaser)}</p>` : ''}</section>`;
}
// one line per cause (the same cause twice is summed), no internal tags, the small change folded into one line
function ledgerReasons(reasons = []) {
  const by = new Map();
  for (const r of reasons) {
    const label = String(r.label || '').replace(/^\[[^\]]*\]\s*/, '').replace(/^(file|groups)\./, '').replace(/_/g, ' ').trim() || 'Other';
    by.set(label, (by.get(label) || 0) + (Number(r.amount) || 0));
  }
  const rows = [...by].filter(([, a]) => Math.abs(a) >= 0.05).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const fmt = (a) => `${a >= 0 ? '+' : ''}${Math.round(a * 10) / 10}`;
  const top = rows.slice(0, 6).map(([lab, a]) => `<li>${esc(lab)} <i>${fmt(a)}</i></li>`).join('');
  const rest = rows.slice(6);
  return top + (rest.length ? `<li class="ui-dim">${rest.length} smaller item${rest.length > 1 ? 's' : ''} <i>${fmt(rest.reduce((n, [, a]) => n + a, 0))}</i></li>` : '');
}
/** Why the fast-forward is not offered, when the reason is one the player can change (a call their aides may not take). */
function ffHint() {
  let v = null;
  try { v = g().view('ff'); } catch { return ''; }
  if (!v?.blocked || /House sits/.test(v.blocked)) return '';
  return `<p class="ui-help ui-ff-hint">Fast-forward is not offered yet: ${esc(v.blocked)} <a href="#office/aides">Change what stops the clock ›</a></p>`;
}
function voiceName(id) { const v = (W().voices || []).find((x) => x.voice_id === id); if (!v) return ''; const n = v.bylineNpcId ? who(v.bylineNpcId)?.name : null; const o = (W().outlets || []).find((x) => x.id === v.outlet)?.name; return [n, o].filter(Boolean).join(', ') || (v.kind === 'letter' ? 'A reader writes' : ''); }

// ------------------------------------------------------------------------------------------------ fast-forward
// #ff asks whether to run the weeks; #ff/report tells what they brought. The report has an address of its own, so it is
// still there when the page is drawn again (a phone is turned) or when the player comes back to it.
let ffRunning = false;
function ffPage(report) {
  const s = st(), on = s.phase === 'wrap';
  if (ffRunning) return '<section class="ui-ff"><header class="ui-pagehead"><h1>While you were away</h1><p>The weeks are going by.</p></header></section>';
  const v = g().view('ff');
  // nothing to tell (the page was reloaded since): the last turn in review tells it
  if ((report || !on) && !(v.weeks || []).length) return wrap(on ? s.week : s.lastWrap?.week ?? s.week);
  const I = v.instructions;
  const team = (I?.aides || []).map((a) => `${a.name}, your ${a.title}`);
  const teamLine = team.length > 1 ? `${team.slice(0, -1).join(', ')} and ${team[team.length - 1]}` : team[0] || 'Your aide';
  if (on && !report) {
    // offered once, open, the first time the player comes to the button; afterwards it is a folded line
    if (I && !I.seen) S.ffOffered = true;
    const to = v.until ? `to ${v.until.why} (${weekOfLabel(v.until.week)})` : 'through the recess';
    return `<section class="ui-ff"><header class="ui-pagehead"><h1>Fast-forward ${esc(to)}</h1><p>The quiet weeks run on your saved Standing Plan only. Nothing else is booked and no hour of yours is promised to anyone.</p>
    <p><b>Nobody is left on read.</b> ${esc(teamLine)} ${team.length > 1 ? 'answer' : 'answers'} what is waiting and what arrives, in your name: calls, letters, people at the door, invitations, lobbyists. What truly needs you is held with a holding reply, or stops the clock. You get a full report when you are back.</p></header>
    ${v.blocked ? `<div class="ui-panel ui-stop">${art.stamp('STOP', { tone: '#c0392b', size: 90 })}<p><b>It would stop at once:</b> ${esc(v.blocked)}</p><p class="ui-help">Deal with it first, or change what stops the clock below.</p></div>` : ''}
    ${I ? instructionsPanel(I, { offered: true, open: !I.seen || !!S.ffOffered }) : ''}
    <div class="ui-endbar"><a class="ui-btn" href="#wrap/${s.week}">Back</a><button type="button" class="ui-btn ui-btn--gold" data-action="run-ff">Run the weeks</button></div></section>`;
  }
  S.ffDone = false;
  // nothing has been run on since the player was last here: say so, and say where the days are spent
  if (s.phase !== 'wrap' && !v.stopReason && !(v.weeks || []).length && !v.away?.n) return `<section class="ui-ff"><header class="ui-pagehead"><h1>While you were away</h1></header>
  <div class="ui-panel ui-shortnote"><p>You have not been away. Nothing has been answered in your name, and no week has gone by without you.</p><p>When a turn ends and the weeks ahead are quiet, the turn report offers to run them on; what was done in your name is then set down here.</p>
  <p class="ui-tray-acts"><a class="ui-btn ui-btn--gold" href="#office">My Office</a>${s.week > 1 ? `<a class="ui-btn" href="#wrap/${s.week - 1}">The last turn report</a>` : ``}</p></div></section>`;
  const last = v.weeks[v.weeks.length - 1];
  return `<section class="ui-ff"><header class="ui-pagehead"><h1>While you were away</h1>${v.digest ? `<p>${esc(v.digest)}</p>` : ''}</header>
  ${v.stopReason ? `<div class="ui-panel ui-stop">${art.stamp('STOP', { tone: '#c0392b', size: 90 })}<p><b>Stopped:</b> ${esc(v.stopReason.text || v.stopReason.kind)}</p></div>` : ''}
  ${peoplePanel(v.people)}
  ${awayReport(v.away, { title: 'What was done in your name' })}
  <h2>The weeks, one by one</h2><ul class="ui-ffweeks">${v.weeks.map((w) => `<li><a href="#wrap/${w}">${esc(weekOfLabel(w))}</a></li>`).join('')}</ul>
  <div class="ui-endbar"><a class="ui-btn" href="#wrap/${last}">This week's wrap</a>${on ? '<button type="button" class="ui-btn ui-btn--gold" data-action="next-week">On to next week ›</button>' : '<a class="ui-btn ui-btn--gold" href="#office">My Office ›</a>'}</div></section>`;
}

// ------------------------------------------------------------------------------------------------ the ending
function ending() {
  const s = st();
  const e = s.ending ? g().view('ending') : null;
  if (!e) return `<section class="ui-panel"><p>The story is still being written.</p><a href="#index">The forum</a></section>`;
  const o = e.obituary;
  const death = e.kind === 'death';
  const record = (o?.record || []).map((r) => `<tr><th scope="row">${esc(r.label)}</th><td>${esc(r.value)}</td></tr>`).join('');
  const tributes = (e.tributes || []).map((t) => `<blockquote class="ui-quote ui-obit-tribute">${t.who ? art.face(t.who, { size: 'sm' }) : ''}<div><p>“${esc(t.text)}”</p><cite>${esc(t.name)}${t.who?.role ? `, ${esc(t.who.role)}` : ''}</cite></div></blockquote>`).join('');
  const goes = [e.vacates?.seat ? `The seat of ${esc(e.vacates.seat)} falls vacant; a by-election will be called, and a new character may contest it.` : '', e.vacates?.leader ? 'The party must choose a new leader: a race opens.' : '', e.vacates?.pm ? 'The country needs a new Prime Minister.' : ''].filter(Boolean);
  const before = (e.before || []).map((b) => `<li><b>${esc(b.name)}</b>${b.years ? ` (${esc(b.years)})` : ''}: ${esc(b.headline || (b.how === 'died' ? 'died' : 'retired'))} <span class="ui-dim">${esc(weekOfLabel(b.week))}</span></li>`).join('');
  return `<section class="ui-ending ui-obit ${death ? 'is-death' : 'is-retired'}">
  <article class="ui-obit-page"><header class="ui-obit-mast"><p class="ui-kicker">${esc(o?.paper || 'The papers')} · ${esc(o?.when || weekOfLabel(e.week))} · ${death ? 'Obituary' : 'A farewell'}</p><h1>${esc(e.title)}</h1><p class="ui-obit-dek">${esc(e.text)}</p></header>
  <div class="ui-obit-body"><figure class="ui-obit-face">${obitFace(e.who)}<figcaption>${art.printOf(e.who) ? `${esc(o?.name || e.who?.name || '')}${o?.years ? '<br>' : ''}` : ''}${o?.years ? `<span class="ui-dim">${esc(o.years)}</span>` : ''}</figcaption></figure>
  <div class="ui-obit-text">${(o?.paragraphs || [e.text]).map((t, i) => `<p${i === 0 ? ' class="ui-obit-lede"' : ''}>${esc(t)}</p>`).join('')}${o?.byline ? `<p class="ui-dim">${esc(o.byline)}</p>` : ''}</div></div></article>
  <div class="ui-ending-grid">
  ${record ? `<div class="ui-panel"><h2>The record</h2><table class="ui-table ui-obit-record"><tbody>${record}</tbody></table></div>` : ''}
  ${tributes ? `<div class="ui-panel"><h2>What they said</h2>${tributes}</div>` : ''}
  <div class="ui-panel"><h2>How ${death ? 'they' : 'you'} stood</h2><ul class="ui-bars">${(e.bars || []).map((b) => `<li class="ui-bar ui-bar--${esc(b.band)}">${art.meter(b.value / 100, { kind: 'bar', label: b.label, band: b.band })}</li>`).join('')}</ul></div>
  <div class="ui-panel"><h2>The House ${death ? 'they leave' : 'you leave'}</h2>${seatLegend(e.seats || {}, { mine: s.player.party })}${seatBar(e.seats || {}, { total: 282, majority: 142 })}</div></div>
  <div class="ui-panel"><h2>Milestones</h2>${g().milestones().length ? art.badgeShelf(g().milestones()) : '<p class="ui-dim">None.</p>'}</div>
  <div class="ui-panel ui-succession"><h2>Who picks up the story?</h2>
  <p>The world does not stop. The same Parliament, the same parties and people, the same papers and polls carry on, and everything ${esc(o?.name || 'this character')} did stays in the record and in people's memories. You choose a new character, of any party and any position, and step back in next week.</p>
  ${goes.length ? `<ul>${goes.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}
  <p class="ui-help">The in-tray, the cards in hand and open conversations belonged to ${esc(o?.name || 'the old character')}; they close. Staff, friends and rivals go on with their own lives, and your new character can meet any of them.</p>
  ${before ? `<h3>Those who came before</h3><ul class="ui-dim">${before}</ul>` : ''}
  <div class="ui-endbar"><a class="ui-btn" href="#news">Read the papers</a><button type="button" class="ui-btn" data-action="export-save">Export your save</button>${e.chosen ? `<button type="button" class="ui-btn" data-action="ending-cancel">Not yet: go back to ${esc(s.player.name)}</button>` : ''}<button type="button" class="ui-btn ui-btn--gold" data-action="death-successor">Choose a new character ›</button></div></div></section>`;
}

// ------------------------------------------------------------------------------------------------ wiring
const counted = new Set();
// a folded paper shows only what is wholly above the fold: any line of type cut by the fold is hidden, so no clipped
// half-line is left on the sheet (and nothing is read against the fold rule). A picture is cut by the fold, as on any
// folded paper, and a small head beside a line goes with its frame: neither leaves an empty box. A heading of the side
// column goes under with the last of its lines.
export function foldCut(fold) {
  if (!fold) return;
  fold.querySelectorAll('.is-under-fold').forEach((x) => x.classList.remove('is-under-fold'));
  if (!fold.classList.contains('is-folded')) return;
  const cut = fold.getBoundingClientRect().top + fold.clientHeight - 6, type = (el) => [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
  for (const el of fold.querySelectorAll('*')) {
    if (el.closest('.np-pic .pl, .ap-news-photo .ap-face')) continue;
    const own = el instanceof SVGElement ? el.tagName.toLowerCase() === 'svg' : type(el) || el.tagName === 'IMG';
    if (own && el.getBoundingClientRect().bottom > cut) (el.closest('.ap-face') || el).classList.add('is-under-fold');
  }
  for (const h of fold.querySelectorAll('.ap-fp-side h3, .ap-fp-side h4')) {
    const lines = [...h.parentElement.querySelectorAll('*')].filter((x) => x !== h && !h.contains(x) && type(x));
    if (lines.length && lines.every((x) => x.closest('.is-under-fold'))) h.classList.add('is-under-fold');
  }
}
let foldResize = false;
export function mount(root, { sub }) {
  // an election declared is one of the four big moments, once per wrap
  const wr = root.querySelector('.ui-wrap[data-current][data-event="election"]');
  if (wr) bigMoment('The country has voted.', { moment: 'declared', key: `wrap:${wr.dataset.week}`, sub: weekOfLabel(+wr.dataset.week) });
  // the turn in numbers counts up from where each meter stood, once per wrap
  root.querySelectorAll('.sb-wrapnum').forEach((el) => { const n = el.querySelector('.sb-num'); if (!n) return; const key = `${root.querySelector('.ui-wrap')?.dataset.week}:${el.dataset.to}`; if (counted.has(key)) return; counted.add(key); try { art.countUp(n, +el.dataset.from, +el.dataset.to); } catch { /* ignore */ } });
  // the two columns of the paper are evened out first (frontpage.js, again when the fonts are in and 150 ms after a
  // resize); what lies under the fold is told from where the lines stand then
  const cut = () => foldCut(document.querySelector('.ui-wrap [data-fold]'));
  if (root.querySelector('.ui-wrap [data-fold]')) balanceFrontPages(root);
  cut();
  document.fonts?.ready?.then(cut).catch(() => {});
  if (!foldResize) { foldResize = true; let t = 0; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(cut, 200); }); }
  root.querySelectorAll('[data-countup]').forEach((el) => { try { art.countUp(el, +el.dataset.from, +el.dataset.to); } catch { /* ignore */ } });
  const st0 = root.querySelector('.ui-ending-stamp[data-stamp-text]');
  if (st0) { const svg = art.stamp(st0.dataset.stampText, { tone: st0.dataset.stampTone, size: 240 }); try { art.stampOn(st0, svg, { defeat: st0.dataset.stampTone === 'red' }); } catch { st0.innerHTML = svg; } }
}
export async function onAction(act, el) {
  if (act === 'wrap-open-paper') {
    const fold = document.querySelector('.ui-wrap [data-fold]');
    if (!fold) return true;
    const open = fold.classList.toggle('is-folded') === false;
    el.setAttribute('aria-expanded', String(open));
    el.textContent = open ? 'Fold the paper' : 'Open the paper';
    foldCut(fold);
    if (open) { const fp = fold.querySelector('.ap-fp') || fold.firstElementChild; try { art.revealFrontPage(fp); } catch { /* ignore */ } }
    return true;
  }
  if (S.route?.name === 'ff' && await onAidesAction(act, el)) return true;
  if (act === 'death-successor') { S.successor = null; S.creation = null; location.hash = '#new'; return true; }
  if (act === 'ending-cancel') { const r = g().cancelEnding(); if (r.ok) { S.successor = null; S.creation = null; touch(); g().autosave(); location.hash = '#office'; } else toast(esc(r.error || 'Not possible.'), { kind: 'warn' }); return true; }
  if (act === 'next-week') {
    if (S.busy) return true;
    const s = st();
    if (s.ending) { location.hash = '#end'; return true; }
    if (s.phase !== 'wrap') { location.hash = '#index'; return true; }
    g().nextWeek();
    touch();
    const from = location.hash;
    await g().autosave?.();
    if (location.hash === from) location.hash = '#index'; // saving takes a moment: whoever has gone elsewhere meanwhile stays there
    return true;
  }
  if (act === 'run-ff') {
    if (S.busy) return true;
    S.busy = true; ffRunning = true; S.ffOffered = false; S.aidesOpen = false;
    await curtain(true);
    const wait = openWaiting({ kicker: 'Fast-forward', title: 'The quiet weeks go by', sub: 'Your Standing Plan runs and your aides answer in your name; it stops the moment something needs you.', readyText: 'You are needed again.', passText: (n) => `Week ${n} goes by.`, goLabel: 'See what happened ›' });
    inView().then(() => curtain(false));
    let ok = true;
    try {
      try { freezeWeek(); } catch { /* the forum keeps what it can */ }
      const r = await g().fastForward({ maxWeeks: 12, onProgress: (p) => wait.progress(p) });
      touch();
      // nothing ran (the very next week needs you): say why, and stay where you are, rather than report an empty absence
      if (!r?.weeks?.length) { ok = false; wait.close(); toast(`The weeks cannot run on without you: ${esc(String(r?.stopReason?.text || r?.stopReason || 'something next week needs you').replace(/\.$/, ''))}. Deal with it first, then fast-forward.`, { kind: 'warn', ms: 8000 }); S.busy = false; ffRunning = false; S.render(); return true; }
    } catch (e) { ok = false; wait.close(); toast(esc(e.message), { kind: 'error' }); }
    finally { S.busy = false; ffRunning = false; }
    if (ok) { history.replaceState(null, '', '#ff/report'); wait.ready(() => S.render()); return true; }
    S.render();
    return true;
  }
  if (act === 'export-save') { await exportSave(); return true; }
  return false;
}
export async function exportSave() {
  try {
    const blob = await g().exportFile();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `allpol-${st().player.name.replace(/\W+/g, '-').toLowerCase()}-week${st().week}.allpol`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch (e) { toast(`Export failed: ${esc(e.message)}`, { kind: 'error' }); }
}
