// Live events as scenes (owner feedback 7 Dec): Question Period watched exchange by exchange with the player's own
// turn; a leadership race (platforms, delegates, the trail, debates, convention night ballot by ballot); the campaign
// trail and the leaders' debate; the nomination meeting; election night coming in from east to west. Every scene
// reveals itself a step at a time: the player waits, watches, and acts when their turn comes.
import { S, g, st, W, art, esc, toast, weekOfLabel, inWeekOf, who } from '../core.js';
import { shareBars, ridingRows } from './elections.js';
import { partyTag, seatsWord, dayLabel, partyName } from '../bridge.js';
import { seatBar, seatLegend } from '../kit/forum.js';
import { sunburst } from '../kit/delight.js';
import { motionReduced } from '../kit/motion.js';
// a staged reveal starts at its final state when motion is reduced (style bible 9)
const startAt = (end) => (motionReduced() ? end : 0);
import { confirmDialog } from '../kit/dialog.js';
import { houseBoard, partyNames, partyLeaders, countUp, swingNoise, partyHead } from '../kit/board.js';
import { PARTY_TINT } from '../forum/boardhead.js';
import { ridingMapSlot, mapTabs, mountMapTabs } from '../kit/ridingmap.js';

const step = {}; // how far each scene has been revealed, by scene key
const sign = (n) => `${n > 0 ? '+' : ''}${n}`;
const fx = (list) => ((list || []).length ? `<p class="ui-live-fx">${list.map((e) => `<span class="ui-chip ${e.amount >= 0 ? 'ui-chip--pmb' : 'ui-chip--whip'}">${esc(e.label)} ${esc(sign(e.amount))}</span>`).join(' ')}</p>` : '');
const face = (w, size = 'sm') => { try { return w ? art.face(w, { size }) : ''; } catch { return ''; } };
const dot = (p) => (p ? `<i class="ui-dot ui-dot--${esc(p)}"></i>` : '');
const opts = (list, action, { chosen = null, data = '' } = {}) => `<div class="ui-live-opts">${list.map((o) => `<button type="button" class="ui-live-opt${chosen === o.id ? ' is-on' : ''}" data-action="${action}" data-id="${esc(o.id)}"${data} aria-pressed="${chosen === o.id}"><b>${esc(o.label)}</b>${o.preview ? `<span>${esc(o.preview)}</span>` : ''}${o.text ? `<q>${esc(o.text)}</q>` : ''}</button>`).join('')}</div>`;
const back = '<p class="ui-more-link"><a href="#live">Everything that is on ›</a> · <a href="#house">The House ›</a></p>';

export function render({ sub, args }) {
  if (sub === 'qp') return qp(args[0]);
  if (sub === 'race') return race(args[0]);
  if (sub === 'campaign') return campaign();
  if (sub === 'nomination') return nomination();
  if (sub === 'seat') return seat();
  if (sub === 'by') return byElection(args[0]);
  if (sub === 'night') return night(args[0]);
  if (sub === 'civic') return civic();
  if (sub === 'senate') return senate();
  return index();
}

/** The "on now" list (also drawn in the side panel and on the House hub). */
export function liveList(items, { empty = '' } = {}) {
  if (!items.length) return empty;
  return `<ul class="ui-live-list">${items.map((x) => `<li class="${x.urgent ? 'is-urgent' : ''}"><a href="${esc(x.href)}"><b>${x.urgent ? '<span class="ui-live-dot" aria-hidden="true"></span>' : ''}${esc(x.label)}</b><span>${esc(x.note)}</span></a></li>`).join('')}</ul>`;
}
function index() {
  const items = g().live();
  const races = g().races().filter((r) => r.status !== 'open');
  return `<section class="ui-live"><header class="ui-pagehead"><p class="ui-kicker">${esc(weekOfLabel(st().week))}</p><h1>On now</h1><p>The events you can walk into this week: watch them as they happen, and take your turn when it comes.</p></header>
  <div class="ui-panel">${liveList(items, { empty: '<p class="ui-dim">Nothing is on this week: the House is not sitting, and no race, campaign or nomination is under way. The next sitting brings Question Period back.</p>' })}</div>
  <div class="ui-panel"><h2>Seen already</h2><p class="ui-more-link"><a href="#results">Election results ›</a> · <a href="#polls">The polling brief ›</a> · <a href="#convention">The party conventions ›</a>${races.map((r) => ` · <a href="#race/${esc(r.id)}">${esc(r.partyName)} convention ›</a>`).join('')}</p></div></section>`;
}

// ------------------------------------------------------------------------------------------------ Question Period
function exchange(x, { done = null, of = 0 } = {}) {
  const mine = x.mine && done;
  return `<article class="ui-live-ex${x.mine ? ' is-mine' : ''}${x.lead ? ' is-lead' : ''}" id="qp-${x.i}">${of ? `<p class="pr-hn-no">Question ${x.i + 1} of ${of}</p>` : ''}
  <div class="ui-live-turn ui-live-turn--q">${face(x.asker)}<div><p class="ui-live-who">${dot(x.asker?.party)}<b>${esc(x.asker?.name || '')}</b>${x.mine === 'ask' ? ' (you)' : x.mine === 'direct' ? ' (asking for you)' : ''} <small>${esc(x.askerTitle)}${x.standFor && x.mine !== 'direct' ? `, for ${esc(x.standFor)}, who has no seat` : ''}</small> <span class="ui-chip ui-chip--question">${esc(x.topic)}</span></p><blockquote>${esc(x.q || '')}</blockquote></div></div>
  <div class="ui-live-turn ui-live-turn--a">${face(x.minister)}<div><p class="ui-live-who">${dot(x.minister?.party)}<b>${esc(x.minister?.name || '')}</b>${x.mine === 'answer' ? ' (you)' : x.mine === 'defend' ? ' (answering for you)' : ''} <small>${esc(x.ministerTitle)}${x.minStandFor && x.mine !== 'defend' ? `, for ${esc(x.minStandFor)}, who has no seat` : ''}</small></p><blockquote>${esc(x.a || '')}</blockquote></div></div>
  ${mine ? `<div class="ui-live-result"><p><b>${done.won === true ? 'It worked.' : done.won === false ? 'It did not come off.' : 'Done.'}</b> ${esc(done.text)}</p>${fx(done.effects)}</div>` : ''}</article>`;
}
/** The Question Periods of this turn (this week's, and next week's in a two-week turn), to move between. */
function qpWeekTabs(sc) {
  if (!sc.weeks || (sc.weeks.length < 2 && sc.weeks.every((w) => w.current))) return '';
  return `<nav class="ui-chips ui-qp-weeks" aria-label="The Question Periods of this turn">${sc.weeks.map((w) => `<a class="ui-pill ui-pill--sm${w.current ? ' is-on' : ''}" href="${esc(w.href)}" data-week="${w.week}"${w.current ? ' aria-current="page"' : ''}>${esc(dayLabel(w.week, w.day))}${w.done ? ' · done' : ''}</a>`).join('')}</nav>`;
}
function qp(weekArg) {
  const sc = g().live('qp', weekArg != null && weekArg !== '' ? +weekArg : null);
  if (!sc.sitting) return `<section class="ui-live">${qpWeekTabs(sc)}${sc.seat ? `<div class="ui-panel"><p class="ui-help">${esc(sc.seat.note)} <a href="${esc(sc.seat.href)}">A seat in the House ›</a></p></div>` : ''}<header class="ui-pagehead"><p class="ui-kicker"><a href="#house">The House</a></p><h1>Question Period</h1><p>${esc(sc.why)}${sc.nextWeek ? ` The House is back ${esc(inWeekOf(sc.nextWeek))}.` : ''}</p></header><div class="ui-panel"><p class="ui-help">When the House sits, Question Period can be watched here as it happens: forty-five minutes, question by question, with your own turn in it.</p><a class="ui-btn" href="#board/qp">Past Question Periods on the board ›</a></div>${back}</section>`;
  const key = `qp-${sc.week}`;
  const N = sc.exchanges.length;
  const T = sc.turn;
  const watchTurn = T.kind === 'watch';
  // returning after your turn: everything stands revealed
  let n = step[key] ?? (sc.done ? N : 0);
  if (sc.done && !watchTurn) n = Math.max(n, T.index + 1);
  if (!sc.done && n > T.index) n = T.index;
  n = Math.min(N, n);
  step[key] = n;
  const myTurn = !sc.done && n === T.index;
  const nth = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh'][T.index] || 'late';
  const place = T.index >= N ? 'Your part comes when the hour is over.' : T.kind === 'direct' ? `Your party's question is ${nth} on the Speaker's list; you choose it, and your House leader puts it.` : T.kind === 'defend' ? `The ${nth} question is for the Prime Minister; you choose the answer, and your deputy gives it.` : `You are ${nth} on the Speaker's list.`;
  const seatHint = sc.seat ? `<div class="ui-panel"><p class="ui-help">${art.icon('ballot_box', { size: 18 })} ${esc(sc.seat.note)} <a href="${esc(sc.seat.href)}">A seat in the House ›</a></p></div>` : '';
  const order = `<ol class="ui-live-order" aria-label="The order of questions">${sc.order.map((o, i) => `<li class="${i < n ? 'is-done' : ''}${i === n ? ' is-now' : ''}${o.mine ? ' is-mine' : ''}">${dot(o.party)}${esc(o.mine === 'ask' ? 'You' : (o.name || '').split(' ').slice(-1)[0])}${o.mine === 'answer' ? ' (you answer)' : o.mine === 'back' ? ' (your moment)' : o.mine === 'direct' ? ' (your question)' : o.mine === 'defend' ? ' (your answer)' : ''}${i < n ? '<span class="ui-sr"> (heard)</span>' : ''}</li>`).join('')}</ol>`;
  let foot;
  if (myTurn) {
    foot = `<div class="ui-panel ui-live-yours g-stock stock--canary pr-qp-turn" id="qp-turn"><h2>${art.icon('microphone', { size: 20 })} ${watchTurn ? 'Your move' : T.kind === 'direct' || T.kind === 'defend' ? 'Your call, from the gallery' : 'Your turn'}</h2><p>${esc(T.prompt)}</p>${opts(T.options, 'qp-act', { data: ` data-week="${sc.week}"` })}${sc.writeHref ? `<p class="ui-help">You are on the roster ${sc.ahead ? 'next' : 'this'} week. <a href="${esc(sc.writeHref)}">Write your question in your own words, for the Gallery to judge ›</a></p>` : ''}</div>`;
  } else if (n < N) {
    foot = `<div class="ui-tray-acts ui-live-next"><button type="button" class="ui-btn ui-btn--gold" data-action="live-next" data-key="${esc(key)}">${n === 0 ? 'The Speaker calls the first question ›' : n === T.index - 1 && !sc.done ? 'Next question (then you) ›' : 'Next question ›'}</button><button type="button" class="ui-btn" data-action="live-skip" data-key="${esc(key)}" data-to="${sc.done ? N : T.index}">${sc.done ? 'Read to the end' : watchTurn ? 'Skip to the end of the hour' : 'Skip to your turn'}</button></div>`;
  } else {
    const other = (sc.weeks || []).find((w) => !w.current && !w.done);
    foot = `<div class="ui-panel"><p><b>The Speaker: "Orders of the day."</b> Question Period is over for ${sc.ahead ? 'that day' : 'this week'}.</p>${sc.done && watchTurn ? `<div class="ui-live-result"><p>${esc(sc.done.text)}</p>${fx(sc.done.effects)}</div>` : ''}<div class="ui-tray-acts">${other ? `<a class="ui-btn ui-btn--gold" href="${esc(other.href)}">${other.week > sc.week ? 'Next week\'s Question Period' : 'This week\'s Question Period'} (${esc(other.day)}) ›</a>` : ''}<a class="ui-btn" href="#board/qp">Talk about it on the board</a><a class="ui-btn" href="#house">The House</a></div></div>`;
  }
  const shownRev = sc.exchanges.slice(0, n).map((x) => exchange(x, { done: sc.done, of: N })).reverse().join('');
  return `<section class="ui-live ui-qp g-studio sb-stage sb-watch" data-week="${sc.week}">${qpWeekTabs(sc)}<header class="ui-pagehead"><p class="ui-kicker"><a href="#house">The House</a> · ${esc(dayLabel(sc.week, sc.day, { year: true }))} · 2:15 p.m.</p><h1>Question Period, live${sc.ahead ? ': next week' : ''}</h1><p>${sc.ahead ? 'This turn covers two weeks, so next week\'s Question Period is played now. ' : ''}You are here as ${esc(sc.roleLabel)}. ${sc.done ? `You have had your turn ${sc.ahead ? 'that' : 'this'} week.` : esc(place)}</p></header>
  ${qpStage(sc, n)}
  <div class="ui-panel ui-live-orderbox"><h2>The Speaker's list</h2>${order}<p class="ui-dim">${n} of ${N} questions heard.</p></div>
  ${foot}
  ${n === 0 ? `<div class="ui-panel"><p>The bells stop. The Speaker takes the Chair, prayers are read, the galleries fill. ${sc.floor ? 'You are in your seat.' : 'You find a place on the bench and lean forward.'}</p></div>` : ''}
  ${n ? `<div class="pr-hansard"><p class="pr-hn-head">Hansard · Oral Questions${n > 1 ? ' · the latest first' : ''}</p><div class="ui-live-stream" aria-live="polite">${shownRev}</div></div>` : '<div class="ui-live-stream" aria-live="polite"></div>'}${seatHint}${back}</section>`;
}
/**
 * The floor of the House as one strip at the top of Question Period: the member asking and the minister answering
 * (the last exchange heard, or the first to come), the Speaker between them with no party tag, and ONE noise meter
 * that swings (anim setHeckle) as each exchange lands.
 */
function qpStage(sc, n) {
  const x = sc.exchanges[Math.max(0, n - 1)];
  if (!x) return '';
  let speaker = null;
  try { speaker = g().view('chamber')?.speaker || null; } catch { speaker = null; }
  const heat = n ? Math.round(+x.heat || 0) : 0;
  const prev = n > 1 ? Math.round(+sc.exchanges[n - 2].heat || 0) : 0;
  const strip = art.stageStrip({
    left: { who: x.asker, party: x.asker?.party, role: x.askerTitle || 'Asking' },
    right: { who: x.minister, party: x.minister?.party, role: x.ministerTitle || 'Answering' },
    chair: { who: speaker, label: 'The Speaker', role: speaker ? 'Mr. Speaker' : 'In the Chair' },
    noise: heat, dial: true, lit: n ? 'right' : 'left',
  });
  return `<div class="g-studio sb-stage pr-qp-stage" data-heat="${heat}" data-from="${prev}" data-qpstep="${sc.week}:${n}"><p class="pr-qp-now">${n ? `Question ${n} of ${sc.exchanges.length} · ${esc(x.topic || '')}` : 'The first question'}</p>${strip}</div>`;
}

// ------------------------------------------------------------------------------------------------ a leadership race
function candidateCard(c, sc) {
  const m = sc.mine;
  return `<article class="ui-live-cand${c.player ? ' is-mine' : ''}">${face(c.who, 'md')}<div><h3>${c.player ? esc(c.name) : `<a href="#person/${esc(c.id)}">${esc(c.name)}</a>`}${c.player ? ' (you)' : ''}${c.rising ? ' <span class="ui-chip">new face</span>' : ''}${m.endorsed === c.id ? ' <span class="ui-chip ui-chip--gm">your endorsement</span>' : ''}</h3>
  <p class="ui-live-slogan">"${esc(c.platform.slogan)}"</p><p class="ui-dim">${esc(c.platform.base)} · ${esc(c.platform.strength)}</p>
  <ul>${c.platform.planks.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
  <p><b>${esc(c.delegates.toLocaleString('en-CA'))}</b> delegates committed · ${esc(c.share)}% of declared support</p>
  ${c.endorsers.length ? `<p class="ui-dim">Endorsed by ${esc(c.endorsers.slice(0, 6).join(', '))}${c.endorsers.length > 6 ? ` and ${c.endorsers.length - 6} more` : ''}.</p>` : ''}
  <div class="ui-tray-acts">${m.canEndorse && !c.player ? `<button type="button" class="ui-btn ui-btn--small" data-action="race-endorse" data-id="${esc(c.id)}">Endorse</button>` : ''}${!c.player ? `<a class="ui-btn ui-btn--small" href="#person/${esc(c.id)}">${m.press ? 'Interview' : 'Talk to the candidate'}</a>` : ''}</div></div></article>`;
}
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
/** A candidate in a race view, by id or by name (ballots name the dropped and whom they walk to). */
const candOf = (sc, key) => (sc.candidates || []).find((c) => c.id === key || c.name === key) || null;
const whoCand = (sc, key) => { const c = candOf(sc, key); if (c?.who) return c.who; try { return c?.id ? who(c.id) : null; } catch { return null; } };
/**
 * Convention night: each ballot is one raceBar scaled to the leader with a fixed rope at 50 per cent and the faces
 * riding the bars; the candidate dropped walks (face and name) to the one they endorse; the winner gets the face,
 * the rosette, the final ballot counting up, and the sunburst once.
 */
function conventionNight(sc) {
  const key = `conv-${sc.id}`;
  const B = sc.ballots;
  const n = Math.min(B.length, step[key] ?? startAt(B.length));
  step[key] = n;
  const shown = B.slice(0, n).map((b, i) => {
    const rows = b.results.map((r, j) => ({ who: whoCand(sc, r.id || r.name), label: `${r.name}${r.player ? ' (you)' : ''}`, party: sc.party, value: Number(r.votes).toLocaleString('en-CA'), pct: +r.share, mine: !!r.player, expression: i === B.length - 1 ? (j === 0 ? 'grin' : 'frown') : undefined }));
    const drop = b.dropped ? `<p class="sb-walk"><span class="sb-walk-f">${face(whoCand(sc, b.dropped))}</span><span><b>${esc(b.dropped)}</b> is last and is dropped from the ballot.</span>${b.to ? `<span class="sb-walk-arrow" aria-hidden="true">→</span><span class="sb-walk-f">${face(whoCand(sc, b.to))}</span><span>${esc(b.note || `Most of those delegates walk to ${b.to}.`)}</span>` : b.note ? `<span>${esc(b.note)}</span>` : ''}</p>` : '';
    return `<div class="ui-live-ballot sb-ballot"><h3>The ${ORD[i] || 'next'} ballot</h3>${art.raceBar({ rows, scaleTo: 'leader', line: { at: 50, label: '50% wins' }, caption: `The ${ORD[i] || 'next'} ballot, share of the delegates`, faces: true })}
    ${i === B.length - 1 ? `<p><b>${esc(b.results[0].name)} has a majority of the convention.</b></p>` : `${drop}<p class="ui-dim">The floor is in motion: signs change hands, organizers run between the boxes.</p>`}</div>`;
  }).join('');
  const more = n < B.length;
  const last = B[B.length - 1]?.results?.[0];
  const won = !more ? `<div class="ui-live-result sb-winner" data-convwin="${esc(sc.id)}"><span class="sb-winner-face">${(() => { try { return sc.winner.who ? art.face(sc.winner.who, { size: 128, expression: 'grin' }) : ''; } catch { return ''; } })()}</span><span class="sb-winner-rosette">${art.emblem(sc.party, { variant: 'rosette', size: 72 })}</span><div><p class="sb-winner-k">The new leader of the ${esc(sc.partyName)}</p><p class="sb-winner-n"><b>${esc(sc.winner.name)}${sc.winner.player ? ' (you)' : ''}</b></p><p class="sb-winner-v"><b class="sb-num" data-count="${last ? +last.votes : 0}">${last ? +last.votes : 0}</b> delegates on the ${ORD[B.length - 1] || 'last'} ballot</p></div></div>` : '';
  return `<div class="ui-panel ui-live-convention"><h2>${art.icon('ballot_box', { size: 20 })} Convention night</h2><p>${esc(sc.delegates.total.toLocaleString('en-CA'))} delegates on the floor; ${esc(sc.delegates.toWin.toLocaleString('en-CA'))} needed to win.${sc.speechNote ? ` ${esc(sc.speechNote)}` : ''}</p>
  ${won}${shown}${more ? `<div class="ui-tray-acts ui-live-next"><button type="button" class="ui-btn ui-btn--gold" data-action="live-next" data-key="${esc(key)}">${n === 0 ? 'The first ballot is counted ›' : 'The next ballot ›'}</button><button type="button" class="ui-btn" data-action="live-skip" data-key="${esc(key)}" data-to="${B.length}">Skip to the result</button></div>` : ''}</div>`;
}
/** The convention hall as a duotone band in the party's tint (drawn until a picture lands; empty halls only). */
const hallBand = (party) => { const tint = PARTY_TINT[party]; return `<div class="sb-plateband">${art.plate('event-convention-hall', { ratio: '4:1', className: 'pl-head', eager: true, sizes: '(max-width: 760px) 100vw, 1200px', ...(tint ? { treatment: 'duotone', party: tint } : {}) })}</div>`; };
function race(id) {
  const sc = g().live('race', id || null);
  if (!sc) return `<section class="ui-live"><div class="ui-panel"><h1>Leadership races</h1><p>No party is choosing a leader now. When one does, the whole race is here: the candidates and their platforms, the delegate count, the debates and convention night.</p></div>${back}</section>`;
  const open = sc.status === 'open';
  const m = sc.mine;
  const D = sc.delegates;
  const tracker = `<div class="ui-panel sb-delegates"><h2>The delegate count</h2>${art.raceBar({ rows: [...sc.candidates].sort((a, b) => b.delegates - a.delegates).map((c) => ({ who: c.who, label: `${c.name}${c.player ? ' (you)' : ''}`, party: sc.party, value: c.delegates.toLocaleString('en-CA'), pct: (c.delegates / Math.max(1, D.total)) * 100, mine: !!c.player })), scaleTo: 'leader', line: { at: 50, label: '50% wins' }, caption: 'Delegates committed, share of the convention' })}${D.undecided ? `<p class="sb-pool"><b class="sb-num">${esc(D.undecided.toLocaleString('en-CA'))}</b> <span>undecided: ${esc(Math.round((D.undecided / Math.max(1, D.total)) * 100))} per cent of the floor, still to be won</span></p>` : ''}<p class="ui-dim">${esc(D.total.toLocaleString('en-CA'))} delegates will vote; ${esc(D.toWin.toLocaleString('en-CA'))} wins it. If no one has a majority, the last candidate drops off and the convention votes again.</p></div>`;
  let yours = '';
  if (open) {
    const bits = [];
    if (m.canRun) bits.push('<p><button type="button" class="ui-btn ui-btn--gold" data-action="race-run">Run for the leadership</button> <span class="ui-help">You need friends in caucus (Caucus 35). It is exhausting, and everyone will know your name.</span></p>');
    if (m.actions.length) bits.push(`<h3>This week on the trail</h3>${m.acted ? '<p class="ui-ok">You have done your work on the race this week. More next week.</p>' : opts(m.actions, 'race-act', { data: ` data-race="${esc(sc.id)}"` })}`);
    if (m.debate) bits.push(`<h3>The debate ${m.debate.week === st().week ? 'this week' : 'next week'}</h3><p class="ui-help">How will you fight it? The debate is held when the week ends.</p>${opts(m.debate.options, 'race-plan', { chosen: m.debate.chosen, data: ` data-race="${esc(sc.id)}" data-kind="debate"` })}`);
    if (m.convention) bits.push(`<h3>Your convention plan</h3><p class="ui-help">Your speech to the hall before the first ballot:</p>${opts(m.convention.speeches, 'race-plan', { chosen: m.convention.speech, data: ` data-race="${esc(sc.id)}" data-kind="speech"` })}<p class="ui-help">If you are dropped from the ballot, whose box do you walk to? Most of your delegates will follow.</p><div class="ui-tray-acts">${m.convention.others.map((o) => `<button type="button" class="ui-btn ui-btn--small${m.convention.ifOut === o.id ? ' ui-btn--gold' : ''}" data-action="race-plan" data-race="${esc(sc.id)}" data-kind="ifout" data-id="${esc(o.id)}" aria-pressed="${m.convention.ifOut === o.id}">${esc(o.name)}</button>`).join('')}</div>`);
    if (m.candidate && !bits.length) bits.push('<p class="ui-dim">You are a candidate. Your next move opens when the week does.</p>');
    if (!m.inParty && !m.press) bits.push('<p class="ui-dim">Another party\'s race: you can watch every step of it, and its new leader is the one you will face.</p>');
    if (m.inParty && !m.candidate && !m.canEndorse && m.endorsedName && !m.actions.length) bits.push(`<p class="ui-dim">You have endorsed ${esc(m.endorsedName)}.</p>`);
    if (m.canEndorse) bits.push('<p class="ui-help">Endorse a candidate from their card below. Delegates follow members with friends; the winner remembers who was with them, and so does the loser.</p>');
    yours = bits.length ? `<div class="ui-panel ui-live-yours"><h2>${art.icon('star', { size: 20 })} Your part in it</h2>${bits.join('')}</div>` : '';
  }
  const cal = `<div class="ui-panel"><h2>The calendar</h2><ol class="ui-campaign-cal">${sc.debates.map((d) => `<li class="${d.done ? 'is-done' : ''}${d.thisWeek ? ' is-now' : ''}"><b>All-candidates debate ${d.n}</b> <small>${esc(weekOfLabel(d.week))}</small>${d.done ? `<br><span class="ui-dim">Won by ${esc(d.winner)}. In order: ${esc(d.order.join(', '))}.</span>` : ''}</li>`).join('')}<li class="${open ? (sc.weeksLeft === 0 ? 'is-now' : '') : 'is-done'}"><b>The convention</b> <small>${esc(weekOfLabel(sc.conventionWeek))}</small></li></ol></div>`;
  const byWeek = [...new Set(sc.events.map((e) => e.week))].sort((a, b) => b - a);
  const trail = `<div class="ui-panel"><h2>On the trail</h2>${sc.events.length ? `<ul class="ui-live-trail sb-log">${byWeek.map((w, i) => { const ev = sc.events.filter((e) => e.week === w); return ev.length === 1 ? `<li class="is-${esc(ev[0].kind)}"><small>${esc(weekOfLabel(w))}</small> ${esc(ev[0].text)}</li>` : `<li><details${i === 0 ? ' open' : ''}><summary><small>${esc(weekOfLabel(w))}</small> ${esc(ev[0].text.split(/(?<=[.!?])\s/)[0])}${ev.length > 1 ? ` <span class="ui-dim">(+${ev.length - 1} more)</span>` : ''}</summary><ul>${ev.map((e) => `<li class="is-${esc(e.kind)}">${esc(e.text)}</li>`).join('')}</ul></details></li>`; }).join('')}</ul>` : '<p class="ui-dim">The candidates have just declared. The first tour stops and endorsements come this week.</p>'}</div>`;
  const head = partyHead(sc.party, { kicker: `Leadership · ${open ? (sc.weeksLeft ? `convention in ${esc(sc.weeksLeft)} week${sc.weeksLeft === 1 ? '' : 's'}` : 'the convention votes this week') : 'decided'}`, title: `The ${esc(sc.partyName)} chooses a leader`, sub: open ? `${sc.candidates.length} candidates, ${esc(D.total.toLocaleString('en-CA'))} delegates, one convention.` : `${esc(sc.winner?.name || '')} won on the ${ORD[sc.ballots.length - 1] || 'last'} ballot.` });
  return `<section class="ui-live ui-race-page">${hallBand(sc.party)}${head}
  ${!open && sc.ballots.length ? conventionNight(sc) : ''}${yours}${open ? tracker : ''}
  <div class="ui-panel"><h2>The candidates</h2><div class="ui-live-cands">${sc.candidates.map((c) => candidateCard(c, sc)).join('')}</div></div>
  <div class="ui-wrap-grid">${cal}${trail}</div>${back}</section>`;
}

// ------------------------------------------------------------------------------------------------ the campaign
const CITY_PROV = { Halifax: 'NS', Moncton: 'NB', 'Quebec City': 'QC', Montreal: 'QC', Sherbrooke: 'QC', 'Trois-Rivières': 'QC', Ottawa: 'ON', Toronto: 'ON', Hamilton: 'ON', London: 'ON', Sudbury: 'ON', 'Thunder Bay': 'ON', Winnipeg: 'MB', Regina: 'SK', Saskatoon: 'SK', Calgary: 'AB', Edmonton: 'AB', Vancouver: 'BC', Victoria: 'BC', "St. John's": 'NL', Charlottetown: 'PE', Whitehorse: 'YT', Yellowknife: 'NT' };
/** The leaders' tour stops of one week as party-coloured pins on the map of Canada, with the stops listed in words. */
function tourMap(stops) {
  const pins = stops.map((t) => ({ prov: CITY_PROV[t.city] || 'ON', color: (PARTY_MARK[t.party] || '#8791A3'), label: `${t.name} in ${t.city}` }));
  return `<figure class="sb-tourmap"><div class="sb-tourmap-svg">${art.provinceMap({ provinces: {} }, { labels: false, pins, title: 'Where the leaders were this week' })}</div><figcaption><ul>${stops.map((t) => `<li><i class="sb-pin" style="--m:${PARTY_MARK[t.party] || '#8791A3'}" aria-hidden="true"></i><b>${esc(t.name)}</b>${t.player ? ' (you)' : ''} in ${esc(t.city)}</li>`).join('')}</ul></figcaption></figure>`;
}
const PARTY_MARK = { PC: '#5B8BE6', LIB: '#E0444A', NDP: '#EF8B1D', SC: '#3FA862', OTH: '#8791A3' };
/** The debate as the studio: lecterns with faces in a row, the one speaking lit, and the score round by round. */
function debateStage(d, n, leaders) {
  const R = d.rounds.slice(0, n);
  const cur = R[R.length - 1];
  const speaking = cur ? (cur.lines.find((l) => l.best) || cur.lines[cur.lines.length - 1]) : null;
  const people = leaders.map((l) => ({ ...l, lit: speaking && speaking.party === l.party }));
  const wins = Object.fromEntries(leaders.map((l) => [l.party, R.filter((r) => r.lines.some((x) => x.best && x.party === l.party)).length]));
  return `<div class="g-studio sb-stage sb-debate"><p class="pr-qp-now">${cur ? `Round ${R.length} of ${d.rounds.length} · ${esc(cur.topic)}` : 'Before the first question'}</p>
  <ol class="sb-lecterns">${people.map((l) => `<li class="sb-lectern${l.lit ? ' is-lit' : ''}" style="--m:${PARTY_MARK[l.party] || '#8791A3'}"><span class="sb-lectern-face">${face(l.who, 'md')}</span><b>${esc(l.name)}</b><span>${esc(partyName(st(), l.party, "long") || l.partyName)}</span>${l.lit ? '<em>Speaking</em>' : ''}</li>`).join('')}</ol>
  <table class="sb-scorestrip"><caption>Rounds won</caption><thead><tr><th scope="col">Leader</th>${d.rounds.map((_, i) => `<th scope="col">${i + 1}</th>`).join('')}<th scope="col">Won</th></tr></thead><tbody>${leaders.map((l) => `<tr><th scope="row">${esc(l.name)}</th>${d.rounds.map((r, i) => `<td>${i < n ? (r.lines.some((x) => x.best && x.party === l.party) ? '<span class="sb-tick">●</span><span class="ui-sr">won</span>' : '<span class="sb-off" aria-hidden="true">·</span><span class="ui-sr">no</span>') : ''}</td>`).join('')}<td><b>${wins[l.party]}</b></td></tr>`).join('')}</tbody></table></div>`;
}
function campaign() {
  const sc = g().live('campaign');
  if (!sc) return `<section class="ui-live"><div class="ui-panel"><h1>The campaign trail</h1><p>No general election is under way. When the writ drops, the leaders' tours and the televised debate are here to follow, or to fight.</p><p class="ui-more-link"><a href="#results">Election results ›</a> · <a href="#polls">The polling brief ›</a></p></div>${back}</section>`;
  const d = sc.debate, m = sc.mine;
  const key = `debate-${sc.pollingWeek}`;
  let debate = '';
  if (d.state === 'done') {
    const N = d.rounds.length;
    const n = Math.min(N, step[key] ?? startAt(N));
    step[key] = n;
    debate = `<div class="ui-panel ui-live-debate"><div class="sb-plateband">${art.plate('event-debate-studio', { ratio: '4:1', className: 'pl-head', eager: true, sizes: '(max-width: 760px) 100vw, 1200px' })}</div><h2>${art.icon('microphone', { size: 20 })} The leaders' debate</h2><p>Two hours, one studio, every network.${d.style ? ' You were at one of the podiums.' : ''}</p>
    ${debateStage(d, n, sc.leaders)}
    ${d.rounds.slice(0, n).map((R, i) => `<div class="ui-live-round"><h3>Round ${i + 1}: ${esc(R.topic)}</h3>${R.lines.map((l) => `<div class="ui-live-turn${l.best ? ' is-best' : ''}${l.player ? ' is-mine' : ''}">${face(l.who)}<div><p class="ui-live-who">${dot(l.party)}<b>${esc(l.name)}</b>${l.player ? ' (you)' : ''}${l.best ? ' <span class="ui-chip ui-chip--gm">won the round</span>' : ''}</p><p>${esc(l.text)}</p></div></div>`).join('')}</div>`).join('')}
    ${n < N ? `<div class="ui-tray-acts ui-live-next"><button type="button" class="ui-btn ui-btn--gold" data-action="live-next" data-key="${esc(key)}">${n === 0 ? 'The moderator opens the debate ›' : 'The next round ›'}</button><button type="button" class="ui-btn" data-action="live-skip" data-key="${esc(key)}" data-to="${N}">Skip to the verdict</button></div>`
    : `<div class="ui-live-result"><p><b>The verdict:</b> ${esc(d.winner ? `${d.winner.name} won it.` : 'no clear winner.')}</p>${shareBars(Object.entries(d.effects).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ party: k, pct: Math.max(0, sc.leaders.find((l) => l.party === k)?.poll || 0), delta: v })), { mine: st().player.party })}<p class="ui-dim">Party standing after the debate; the small figure is what the night moved.</p></div>
    ${m.after ? `<h3>Your move tonight</h3>${opts(m.after, 'campaign-act')}` : m.spun ? '<p class="ui-ok">You have done your part on debate night.</p>' : ''}`}</div>`;
  } else if (d.state === 'tonight' || d.state === 'ahead') {
    debate = `<div class="ui-panel ui-live-debate"><h2>${art.icon('microphone', { size: 20 })} The leaders' debate</h2><p>${d.state === 'tonight' ? 'The debate is on air this week. End the turn to hear it, then come back here to watch it round by round.' : `In ${esc(d.weeksAway)} week${d.weeksAway === 1 ? '' : 's'}: the one night the whole country watches.`}</p>
    ${m.plan ? `<h3>You will be at a podium. How do you fight it?</h3>${opts(m.plan.options, 'campaign-plan', { chosen: m.plan.chosen })}` : m.role === 'press' ? '<p class="ui-help">You will be in the studio with the rest of the Gallery. Afterwards you can file your verdict.</p>' : '<p class="ui-help">Help prepare the leader from your plan (debate prep), and be ready for the spin room afterwards.</p>'}</div>`;
  }
  const weeks = [...new Set(sc.tour.map((t) => t.week))];
  return `<section class="ui-live ui-campaign-page"><header class="ui-pagehead"><p class="ui-kicker">General election · polling day ${esc(inWeekOf(sc.pollingWeek))}</p><h1>The campaign trail</h1><p>${sc.weeksLeft} week${sc.weeksLeft === 1 ? '' : 's'} to go.${m.role !== 'press' ? ` Your own work has added ${esc(sc.push)} points to the party nationally.` : ''}</p></header>
  <div class="ui-panel"><h2>The leaders</h2><div class="ui-live-leaders">${sc.leaders.map((l) => `<div class="ui-live-leader${l.player ? ' is-mine' : ''}">${face(l.who, 'md')}<p>${dot(l.party)}<b>${esc(l.name)}</b>${l.player ? ' (you)' : ''}</p><p class="ui-dim">${esc(partyName(st(), l.party, "long") || l.partyName)} · ${esc(l.poll)}% in the polls</p><p><span class="ui-chip ${l.momentum >= 0 ? 'ui-chip--pmb' : 'ui-chip--whip'}">campaign ${esc(sign(l.momentum))}</span></p></div>`).join('')}</div></div>
  ${debate}
  <div class="ui-panel"><h2>The leaders' tours</h2>${m.tour ? `<div class="ui-live-yours ui-panel"><h3>Your tour this week</h3>${m.tour.chosen ? `<p class="ui-ok">The bus is in ${esc(m.tour.chosen === 'BC' ? 'British Columbia' : m.tour.chosen)} this week.</p>` : `<p class="ui-help">You lead the party: where does the tour go?</p>${opts(m.tour.options, 'campaign-tour')}`}</div>` : ''}${weeks.length ? tourMap(sc.tour.filter((t) => t.week === Math.max(...weeks))) : ''}${weeks.map((w) => `<h3>${esc(weekOfLabel(w))}${w === st().week ? ' (this week)' : ''}</h3><ul class="ui-live-trail">${sc.tour.filter((t) => t.week === w).map((t) => `<li>${dot(t.party)}<b>${esc(t.name)}</b>${t.player ? ' (you)' : ''} in ${esc(t.city)}: ${esc(t.what)} (about ${esc(t.crowd.toLocaleString('en-CA'))} people).</li>`).join('')}</ul>`).join('')}
  ${sc.calendar.length ? `<h3>The campaign so far</h3><ul class="ui-live-trail">${sc.calendar.map((e) => `<li><small>${esc(weekOfLabel(e.week))}</small> ${esc(e.text)}</li>`).join('')}</ul>` : ''}</div>
  <p class="ui-more-link"><a href="#office">Put campaign work in your plan ›</a> · <a href="#polls">The polling brief ›</a> · <a href="#live">Everything that is on ›</a></p></section>`;
}

// ------------------------------------------------------------------------------------------------ the nomination
function countBars(mine, theirs, rival) {
  const m = Math.max(1, mine, theirs);
  return `<ul class="ui-sharebars"><li class="is-mine"><span class="ui-sb-name">You</span><span class="ui-sb-track"><span class="ui-seg--${esc(st().player.party)}" style="width:${((mine / m) * 100).toFixed(1)}%"></span></span><b>${esc(mine)}</b></li><li><span class="ui-sb-name">${esc(rival)}</span><span class="ui-sb-track"><span class="ui-seg--OTH" style="width:${((theirs / m) * 100).toFixed(1)}%"></span></span><b>${esc(theirs)}</b></li></ul>`;
}
function nomination() {
  const sc = g().live('nomination');
  if (!sc) return `<section class="ui-live"><div class="ui-panel"><h1>The nomination</h1><p>You have no nomination to fight. A candidate who chooses a riding their own party holds must first beat the sitting member at a meeting of the riding association.</p></div>${back}</section>`;
  const head = (k, t, p) => `<header class="ui-pagehead"><p class="ui-kicker">${esc(k)}</p><h1>${esc(t)}</h1><p>${p}</p></header>`;
  if (sc.kind === 'beaten') {
    const r = sc.result || {};
    return `<section class="ui-live">${head(sc.election === 'by' ? 'The by-election' : 'The general election', `${r.mp || 'Your opponent'} takes ${sc.riding}`, `${r.winner ? `The ${esc(partyTag(r.winner))} win it by ${esc(r.margin)} points.` : ''} You lost this one. Nothing is lost for good: choose what comes next.`)}
    <div class="ui-panel">${art.stamp('DEFEATED', { tone: '#cf2a2f', size: 120 })}</div><div class="ui-panel ui-live-yours"><h2>What now?</h2>${opts(sc.options, 'nom-act')}</div>${back}</section>`;
  }
  if (sc.kind === 'stayed') return `<section class="ui-live">${head('The candidate', `Still the candidate in ${sc.riding}`, `${sc.holder ? `${esc(sc.holder)}${sc.against ? ` (${esc(partyTag(sc.against))})` : ''} holds the seat now.` : 'The seat is held by another party.'} You stayed on to fight it again at the general election.`)}<div class="ui-panel"><p class="ui-help">Build your name in the riding now: the organisation you built is the start of the next campaign.</p><div class="ui-tray-acts"><a class="ui-btn ui-btn--gold" href="#office">To your office</a><a class="ui-btn" href="#polls">The polling brief</a></div></div>${back}</section>`;
  if (sc.kind === 'acclaimed') return `<section class="ui-live">${head('The nomination', `Acclaimed in ${sc.riding}`, 'No one in your own party holds this seat, and no one else sought the nomination. You are the candidate. The fight is the election itself.')}<div class="ui-panel"><p class="ui-help">Build your name in the riding now: door-knocking, the riding association, local appearances. When an election or by-election is called, campaign activities open in your plan.</p><div class="ui-tray-acts"><a class="ui-btn ui-btn--gold" href="#office">To your office</a><a class="ui-btn" href="#polls">The polling brief</a></div></div>${back}</section>`;
  if (sc.kind === 'won' || sc.kind === 'lost') {
    const r = sc.result || { mine: 0, theirs: 0, rival: 'the member' };
    const won = sc.kind === 'won';
    return `<section class="ui-live">${head('The nomination meeting', won ? `You are the candidate in ${sc.riding}` : `${r.rival} keeps the nomination in ${sc.riding}`, esc(r.note || ''))}
    <div class="ui-panel"><h2>The count</h2>${countBars(r.mine, r.theirs, r.rival)}<p>${won ? `The returning officer reads the numbers twice because the hall will not be quiet. ${r.sitting ? `${esc(r.rival)} crosses the floor to shake your hand; it takes a while.` : ''} The party's name goes beside yours on the ballot.` : `Close is not a word that appears on a ballot. ${esc(r.rival)} thanks the members, and you, by name.`}</p>${art.stamp(won ? 'NOMINATED' : 'DEFEATED', { tone: won ? '#2f8a4c' : '#cf2a2f', size: 130 })}</div>
    ${won ? `<div class="ui-panel"><p class="ui-help">Now the election. Keep the new members you signed: they are your canvassers.</p><a class="ui-btn ui-btn--gold" href="#office">To your office</a></div>` : `<div class="ui-panel ui-live-yours"><h2>What now?</h2>${opts([{ id: 'another', label: 'Look for another riding', preview: 'Give this one up. You can choose a new riding from your office when you are ready.' }, ...(sc.canAgain ? [{ id: 'again', label: 'Contest this nomination again', preview: 'A new Parliament, a new meeting. Start signing up members.' }] : [])], 'nom-act')}${sc.canAgain ? '' : '<p class="ui-dim">The association will not meet again on this until after the next general election. You can stay and build here, or look elsewhere.</p>'}</div>`}${back}</section>`;
  }
  return `<section class="ui-live ui-nom">${head(`The nomination · ${sc.riding} (${sc.prov})`, sc.tonight ? 'The meeting is this week' : `The meeting is in ${sc.weeksLeft} week${sc.weeksLeft === 1 ? '' : 's'}`, `${sc.rival.sitting ? `${esc(sc.rival.name)} holds this seat for your party and wants to keep it.` : `${esc(sc.rival.name)}, a local party figure, wants the nomination too.`} The members of the riding association decide, by secret ballot, ${esc(inWeekOf(sc.meetingWeek))}.`)}
  <div class="ui-panel"><h2>Where it stands</h2><div class="ui-live-turn">${face(sc.rival.who, 'md')}<div>${countBars(sc.estimate.mine, sc.estimate.theirs, sc.rival.name)}</div></div><p class="ui-dim">Your organizer's estimate of votes on the night. ${esc(sc.members)} members before the contest began; you have signed up <b>${esc(sc.signed)}</b> new ones. New members vote for whoever signed them; long-time members lean to ${esc(sc.rival.sitting ? 'the sitting member' : 'the name they know')} unless you win them over.</p></div>
  <div class="ui-panel ui-live-yours"><h2>${art.icon('star', { size: 20 })} This week</h2>${sc.actsLeft ? `<p class="ui-help">${sc.actsLeft} push${sc.actsLeft === 1 ? '' : 'es'} left this week.</p>${opts(sc.actions, 'nom-act')}` : '<p class="ui-ok">Two pushes done this week. More next week.</p>'}
  <h3>Your speech on the night</h3>${opts(sc.speeches, 'nom-speech', { chosen: sc.speech })}${sc.tonight ? '<p><a class="ui-btn ui-btn--gold" href="#office/end">End the turn and hold the meeting ›</a></p>' : ''}</div>
  ${sc.log.length ? `<div class="ui-panel"><h2>So far</h2><ul class="ui-live-trail">${sc.log.map((l) => `<li><small>${esc(weekOfLabel(l.week))}</small> ${esc(l.text)}</li>`).join('')}</ul></div>` : ''}${back}</section>`;
}

// ------------------------------------------------------------------------------------------------ every by-election
const ROLE_WORD = { candidate: 'You are the candidate', worker: 'Work for your party\'s candidate', press: 'Cover it for your paper', watcher: 'Go and watch' };
const CAUSE_WORD = { death: 'died in office', appointment: 'was appointed and left the House', resignation: 'resigned the seat', vacancy: 'left the seat' };
function byElection(rid) {
  const sc = g().live('by', rid || null);
  const head = (k, t, p) => `<header class="ui-pagehead"><p class="ui-kicker">${k}</p><h1>${esc(t)}</h1><p>${p}</p></header>`;
  if (!sc) return `<section class="ui-live"><div class="ui-panel"><h1>By-elections</h1><p>No by-election is under way. When a seat falls vacant the government calls a by-election within six months, often several on one day; each one appears here and in what is on.</p><p class="ui-more-link"><a href="#results">Past results ›</a></p></div>${back}</section>`;
  const others = sc.others.length ? `<p class="ui-chips">${sc.others.map((o) => `<a class="ui-btn ui-btn--small" href="#by/${esc(o.ridingId)}">${esc(o.name)}</a>`).join('')}</p>` : '';
  if (sc.kind === 'held') return byNight(sc, others);
  const m = Math.max(1, ...sc.estimate.map((e) => e.share));
  const slate = sc.candidates.map((c) => `<li>${dot(c.party)}${c.player ? `<b>${esc(c.name)}</b> (you)` : c.id ? `<a href="#person/${esc(c.id)}">${esc(c.name)}</a>` : esc(c.name)} <span class="ui-dim">${esc(partyTag(c.party))}${c.runs?.length ? `, ran ${c.runs.length === 1 ? 'once' : `${c.runs.length} times`} before` : ', a first run'}</span></li>`).join('');
  return `<section class="ui-live ui-nom">${head(`By-election · ${esc(sc.riding)} (${esc(sc.prov)})`, sc.tonight ? 'Polling day is this week' : `Polling day in ${sc.weeksLeft} week${sc.weeksLeft === 1 ? '' : 's'}`, `${sc.former ? `${esc(sc.former)}${sc.formerParty ? ` (${esc(partyTag(sc.formerParty))})` : ''} ${esc(CAUSE_WORD[sc.cause] || 'left the seat')}.` : 'The seat is vacant.'} Polling day is ${esc(inWeekOf(sc.pollingWeek))}.`)}${others}
  <div class="ui-wrap-grid"><div class="ui-panel"><h2>On the ballot</h2><ul class="ui-slate">${slate}</ul>${sc.canContest ? `<p><button type="button" class="ui-btn ui-btn--gold" data-action="by-act" data-id="run" data-rid="${esc(sc.ridingId)}">Stand here for your party</button></p><p class="ui-help">You would give up what you do now for the campaign; if you lose, you can go back to it.</p>` : ''}</div>
  <div class="ui-panel"><h2>Where it stands</h2><ul class="ui-sharebars">${sc.estimate.map((e) => `<li class="${e.mine ? 'is-mine' : ''}"><span class="ui-sb-name">${dot(e.party)}${esc(partyTag(e.party))}</span><span class="ui-sb-track"><span class="ui-seg--${esc(e.party)}" style="width:${((e.share / m) * 100).toFixed(1)}%"></span></span><b>${esc(e.share)}%</b></li>`).join('')}</ul><p class="ui-dim">The organisers' estimate if the vote were held today.${sc.role === 'worker' ? ` You have given ${esc(sc.hours)} hours to the campaign.` : sc.role === 'candidate' ? ` Your own campaign has added ${esc(sc.push)} points.` : ''}</p></div></div>
  <div class="ui-panel ui-live-yours"><h2>${art.icon('star', { size: 20 })} ${esc(ROLE_WORD[sc.role])}</h2>${sc.actsLeft ? `<p class="ui-help">${sc.actsLeft} day${sc.actsLeft === 1 ? '' : 's'} in the riding left this week.</p>${opts(sc.actions, 'by-act', { data: ` data-rid="${esc(sc.ridingId)}"` })}` : '<p class="ui-ok">Two days in the riding this week. More next week.</p>'}${sc.tonight ? '<p><a class="ui-btn ui-btn--gold" href="#office/end">End the turn and count the votes ›</a></p>' : ''}</div>
  ${sc.log.length ? `<div class="ui-panel"><h2>The campaign so far</h2><ul class="ui-live-trail">${sc.log.map((l) => `<li><small>${esc(weekOfLabel(l.week))}</small> ${esc(l.text)}</li>`).join('')}</ul></div>` : ''}${back}</section>`;
}

/**
 * A by-election night: the same stage at small scale. One riding card counting poll by poll (a quarter of the polls
 * a step), then the stamp, one line on what the seat does to the House, and the full result.
 */
const BY_STEPS = 4;
function byNight(sc, others) {
  const list = g().view('elections');
  const e = sc.resultIndex != null ? list[sc.resultIndex] : null;
  const key = `by-${sc.ridingId}-${e?.week ?? ''}`;
  const n = Math.min(BY_STEPS, step[key] ?? startAt(BY_STEPS));
  step[key] = n;
  const done = n >= BY_STEPS;
  const names = partyNames([...(e?.ballot || []).map((c) => c.party), sc.winner, sc.formerParty].filter(Boolean));
  const PN = (k) => names[k] || partyName(st(), k, 'long') || k;
  const frac = done ? 1 : n / BY_STEPS;
  const polls = 120;
  // counting: the votes are the counted part of each candidate's total
  const ballot = (e?.ballot || []).map((c) => {
    return { ...c, who: c.id ? who(c.id) : null, votes: Math.round((c.votes || 0) * frac) };
  });
  const counted = done ? `All ${polls} polls reporting` : n ? `${Math.round(polls * frac)} of ${polls} polls reporting` : 'No polls reporting yet';
  const cardHtml = e && n ? art.ridingCard({ id: sc.ridingId, name: sc.riding, prov: sc.prov, ballot, prev: done && sc.formerParty ? { winner: sc.formerParty } : null, margin: done ? e.margin : null, marginVotes: done ? e.marginVotes : null, names, counted, heading: 'h3', final: done }) : '';
  const gained = sc.formerParty && sc.formerParty !== sc.winner;
  const houseLine = (() => {
    const parties = (g().view('pulse').parties || []).filter((x) => x.seats);
    const gov = st().government?.party;
    const gp = parties.find((x) => x.id === gov);
    const w = parties.find((x) => x.id === sc.winner);
    return `${gained ? `A gain for the ${PN(sc.winner)}` : `${PN(sc.winner)} hold`}: they now have ${w?.seats ?? '?'} seats of 282.${gp ? ` The government has ${gp.seats}; ${gp.seats >= 142 ? 'its majority stands' : `it is ${142 - gp.seats} short of a majority`}.` : ''}`;
  })();
  const lower = art.lowerThird({ kicker: `By-election · ${sc.riding} (${PROV_NAME[sc.prov] || sc.prov})`, title: done ? `${sc.mp || PN(sc.winner)} wins for the ${PN(sc.winner)}` : 'The polls have closed', sub: done ? `By ${sc.margin} points${gained ? `, a seat taken from the ${PN(sc.formerParty)}` : ''}.` : counted, party: done ? sc.winner : null, onAir: !done });
  const keys = done
    ? `<div class="ui-tray-acts sb-night-keys">${sc.resultIndex != null ? `<a class="ui-btn ui-btn--gold" href="#results/${esc(sc.resultIndex)}">The full result: every candidate, the swing, what it means for each party ›</a>` : ''}<a class="ui-btn" href="#house">The House</a></div>`
    : `<div class="ui-tray-acts ui-live-next sb-night-keys"><button type="button" class="ui-btn ui-btn--gold" data-action="live-next" data-key="${esc(key)}">${n === 0 ? 'The first polls ›' : 'More polls ›'}</button><button type="button" class="ui-btn" data-action="live-skip" data-key="${esc(key)}" data-to="${BY_STEPS}">Skip to the result</button></div>`;
  return `<section class="ui-live ui-nom ui-bynight">`
    + `<div class="sb-plateband">${art.plate('inst-elections', { ratio: '4:1', className: 'pl-head', eager: true, sizes: '(max-width: 760px) 100vw, 1200px' })}</div>`
    + `<div class="g-studio sb-stage sb-night sb-by">${lower}${n === 0 ? `<p class="sb-night-open">The returning officer has the ballot boxes. ${esc(polls)} polls to count in ${esc(sc.riding)}.</p>` : ''}${cardHtml ? `<section class="sb-panel" style="--m:${art.markOf(done ? sc.winner : null)}">${cardHtml}</section>` : ''}`
    + `${done ? `<div class="g-stock stock--bond sb-by-result"><p class="sb-by-k">Declared by the returning officer</p>${art.stamp(gained ? 'GAIN' : 'HELD', { tone: gained ? 'red' : 'green', size: 120 })}<p class="sb-by-line" data-by-line>${esc(houseLine)}</p></div>` : ''}${keys}</div>`
    + `${sc.log.length ? `<div class="ui-panel"><h2>The campaign</h2><ul class="ui-live-trail">${sc.log.map((l) => `<li><small>${esc(weekOfLabel(l.week))}</small> ${esc(l.text)}</li>`).join('')}</ul></div>` : ''}${others}${back}</section>`;
}

// ------------------------------------------------------------------------------------------------ a seat for a leader
const WILL = { willing: ['Willing', 'ui-chip--pmb'], reluctant: ['Reluctant', 'ui-chip--question'], no: ['Will not', 'ui-chip--whip'] };
function seat() {
  const sc = g().live('seat');
  const head = (k, t, p) => `<header class="ui-pagehead"><p class="ui-kicker">${esc(k)}</p><h1>${esc(t)}</h1><p>${p}</p></header>`;
  if (!sc) return `<section class="ui-live"><div class="ui-panel"><h1>A seat in the House</h1><p>This is where a party leader who holds no seat finds one: a colleague in a safe riding steps aside, a by-election is called, and the leader fights it. You have no need of it now.</p></div>${back}</section>`;
  if (sc.kind === 'won') return `<section class="ui-live">${head('The by-election', `You are the member for ${sc.riding}`, `You won it by ${esc(sc.margin)} points. The Sergeant-at-Arms will show you to your desk.`)}<div class="ui-panel">${art.stamp('ELECTED', { tone: '#2f8a4c', size: 130 })}<p>From the next sitting you rise in Question Period yourself. Your House leader looks relieved.</p><div class="ui-tray-acts"><a class="ui-btn ui-btn--gold" href="#qp">Question Period</a><a class="ui-btn" href="#house">The House</a></div></div>${back}</section>`;
  if (sc.kind === 'campaign') {
    const m = Math.max(1, ...sc.estimate.map((e) => e.share));
    return `<section class="ui-live ui-nom">${head(`By-election · ${sc.riding} (${sc.prov})`, sc.tonight ? 'Polling day is this week' : `Polling day in ${sc.weeksLeft} week${sc.weeksLeft === 1 ? '' : 's'}`, `${esc(sc.former || 'A colleague')} gave up this seat so that you could enter the House. Now you have to win it, ${esc(inWeekOf(sc.pollingWeek))}. ${esc(sc.moodNote)}`)}
    <div class="ui-panel"><h2>Where it stands</h2><ul class="ui-sharebars">${sc.estimate.map((e) => `<li class="${e.mine ? 'is-mine' : ''}"><span class="ui-sb-name">${dot(e.party)}${esc(e.party)}${e.mine ? ' (you)' : ''}</span><span class="ui-sb-track"><span class="ui-seg--${esc(e.party)}" style="width:${((e.share / m) * 100).toFixed(1)}%"></span></span><b>${esc(e.share)}%</b></li>`).join('')}</ul><p class="ui-dim">Your organizer's estimate if the vote were held today, before the surprises of the night. Your own campaign has added <b>${esc(sc.push)}</b> points so far. Hours you put into campaign work in your plan count too.</p></div>
    <div class="ui-panel ui-live-yours"><h2>${art.icon('star', { size: 20 })} This week in ${esc(sc.riding)}</h2>${sc.actsLeft ? `<p class="ui-help">${sc.actsLeft} push${sc.actsLeft === 1 ? '' : 'es'} left this week.</p>${opts(sc.actions, 'seat-act')}` : '<p class="ui-ok">Two pushes done this week. More next week.</p>'}${sc.tonight ? '<p><a class="ui-btn ui-btn--gold" href="#office/end">End the turn and count the votes ›</a></p>' : ''}</div>
    ${sc.log.length ? `<div class="ui-panel"><h2>So far</h2><ul class="ui-live-trail">${sc.log.map((l) => `<li><small>${esc(weekOfLabel(l.week))}</small> ${esc(l.text)}</li>`).join('')}</ul></div>` : ''}<p class="ui-more-link"><a href="#office">Put campaign work in your plan ›</a> · <a href="#qp">Question Period ›</a></p>${back}</section>`;
  }
  const rows = sc.options.map((o) => `<article class="ui-live-cand">${face(o.member, 'md')}<div><h3>${esc(o.name)} <small>(${esc(o.prov)})</small></h3><p>Held by <a href="#person/${esc(o.memberId)}">${esc(o.memberName)}</a> <span class="ui-chip ${WILL[o.willing][1]}">${WILL[o.willing][0]}</span></p><p class="ui-dim">${esc(o.preview)}</p><p class="ui-help">${esc(o.cost)}</p>
    <div class="ui-tray-acts">${o.willing === 'no' ? '' : `<button type="button" class="ui-btn ui-btn--small ui-btn--gold" data-action="seat-ask" data-id="${esc(o.ridingId)}"${sc.askedThisWeek ? ' disabled' : ''}>Ask ${esc(o.memberName.split(' ').slice(-1)[0])} to step aside</button>`}<a class="ui-btn ui-btn--small" href="#person/${esc(o.memberId)}">Talk first</a></div></div></article>`).join('');
  return `<section class="ui-live">${head(`${sc.partyName} · the leader`, 'A seat in the House', esc(sc.why))}
  ${sc.lost ? `<div class="ui-panel"><p><b>You lost the by-election in ${esc(sc.lost.riding)}</b> by ${esc(sc.lost.margin)} points. The party is a seat down and its leader is still in the gallery. You can try again in another riding; the caucus will be harder to persuade.</p></div>` : ''}
  <div class="ui-panel"><h2>How it is done</h2><p>A colleague in a safe riding resigns, the by-election is called at once, and you are the candidate. It costs you: a favour owed to the member who went, grumbling in caucus and in the party about a parachute, and a seat put at risk. Then you have five weeks to win over a riding that did not choose you.</p><p class="ui-help">Until then you direct Question Period from the gallery: you choose the line and your House leader${sc.pm ? ' or deputy' : ''} delivers it. <a href="#qp">Question Period ›</a></p></div>
  ${sc.campaign ? '' : `<div class="ui-panel ui-live-yours"><h2>${art.icon('star', { size: 20 })} Your party's safest seats</h2>${sc.askedThisWeek ? '<p class="ui-ok">You have had that conversation once this week. Ask again next week.</p>' : '<p class="ui-help">One such conversation a week. A willing member costs less than a reluctant one.</p>'}<div class="ui-live-cands">${rows || '<p class="ui-dim">Your party holds no seat it could offer you. Stand in a riding at the next general election.</p>'}</div></div>`}
  ${sc.called.length ? `<div class="ui-panel"><h2>Or a seat already vacant</h2><ul class="ui-live-trail">${sc.called.map((b) => `<li><b>${esc(b.name)}</b>: a by-election is called, polling day ${esc(inWeekOf(b.pollingWeek))}. <a href="#polls">Stand there ›</a></li>`).join('')}</ul></div>` : ''}${back}</section>`;
}

// ------------------------------------------------------------------------------------------------ a mayor's or provincial member's own election
function civic() {
  const sc = g().live('civic');
  const head = (k, t, p) => `<header class="ui-pagehead"><p class="ui-kicker">${esc(k)}</p><h1>${esc(t)}</h1><p>${p}</p></header>`;
  if (!sc) return `<section class="ui-live"><div class="ui-panel"><h1>Your election</h1><p>A mayor or a provincial member faces the voters on a calendar of their own. You hold no such office.</p></div>${back}</section>`;
  const council = sc.council ? `<div class="ui-panel" data-civic-council><h2>Council</h2><ul class="ui-live-trail">${sc.council.map((m) => `<li><b>${esc(m.name)}</b> <small>${esc(m.ward)}</small> <span class="ui-chip ${m.lean === 'with you' ? 'ui-chip--pmb' : m.lean === 'against you' ? 'ui-chip--whip' : 'ui-chip--question'}">${esc(m.lean)}</span>${m.fresh ? ' <small>newly elected</small>' : ''}</li>`).join('')}</ul></div>` : '';
  if (sc.kind === 'ahead') return `<section class="ui-live" data-civic="ahead">${head(sc.mayor ? 'City hall' : 'The legislature', sc.title, `Polling day is ${esc(inWeekOf(sc.week))}, ${esc(sc.weeksLeft)} weeks away. The campaign opens five weeks before it.`)}${back}</section>`;
  if (sc.kind === 'night') {
    const r = sc.result;
    return `<section class="ui-live" data-civic="night">${head(`${sc.title} · ${esc(weekOfLabel(r.week))}`, r.won ? 'You won' : 'You lost', `${esc(r.share)} per cent for you against ${esc(r.rival)}. ${esc(r.council || r.seats || '')}${r.government ? `; the government is ${esc(r.government)}.` : '.'}`)}
    <div class="ui-panel">${art.stamp(r.won ? 'ELECTED' : 'DEFEATED', { tone: r.won ? '#2f8a4c' : '#a33', size: 130 })}</div>${council}${back}</section>`;
  }
  const bar = `<ul class="ui-sharebars"><li class="is-mine"><span class="ui-sb-name">You</span><span class="ui-sb-track"><span class="ui-seg--mine" style="width:${esc(sc.estimate.mine)}%"></span></span><b>${esc(sc.estimate.mine)}%</b></li><li><span class="ui-sb-name">${esc(sc.rival)}</span><span class="ui-sb-track"><span class="ui-seg--rival" style="width:${esc(sc.estimate.theirs)}%"></span></span><b>${esc(sc.estimate.theirs)}%</b></li></ul>`;
  const acts = sc.actions.map((a) => ({ id: a.id, label: `${a.label}${a.done ? ' (done this week)' : ''}`, preview: `${a.note} ${a.hours} h${a.cost ? `, $${a.cost.toLocaleString('en-CA')}` : ''}.` }));
  return `<section class="ui-live ui-nom" data-civic="campaign">${head(sc.mayor ? `${sc.place} · the municipal election` : `${sc.place} · the provincial election`, sc.tonight ? 'Polling day is this week' : `Polling day in ${sc.weeksLeft} week${sc.weeksLeft === 1 ? '' : 's'}`, `You against ${esc(sc.rival)}.`)}
  <div class="ui-panel"><h2>Where it stands</h2>${bar}<p class="ui-dim">Your campaign manager's count if the vote were held today.</p></div>
  <div class="ui-panel ui-live-yours"><h2>${art.icon('star', { size: 20 })} This week</h2>${opts(acts, 'civic-act')}${sc.tonight ? '<p><a class="ui-btn ui-btn--gold" href="#office/end">End the turn and count the votes ›</a></p>' : ''}</div>
  ${council}${sc.log.length ? `<div class="ui-panel"><h2>The campaign so far</h2><ul class="ui-live-trail">${sc.log.map((l) => `<li><small>${esc(weekOfLabel(l.week))}</small> ${esc(l.text)}</li>`).join('')}</ul></div>` : ''}${back}</section>`;
}

// ------------------------------------------------------------------------------------------------ the Red Chamber
function senate() {
  const sc = g().live('senate');
  if (!sc) return `<section class="ui-live"><div class="ui-panel"><h1>The Senate</h1><p>The Red Chamber is for senators. You can watch its bills on the Order Paper.</p></div>${back}</section>`;
  const head = `<header class="ui-pagehead ui-pagehead--poster"><p class="ui-kicker">The Senate · ${esc(sc.division ? `the division of ${sc.division}, ${sc.prov}` : sc.prov)}</p><h1>The Red Chamber</h1><p>${sc.sitting ? 'The Senate sits this week.' : 'The Senate stands adjourned; the committees and the letters do not.'} ${esc(sc.hoursThisWeek)} h of Senate work this week, ${esc(sc.hoursTotal)} h in all.</p></header>`;
  const qp = `<div class="ui-panel" data-senate-qp><h2>${art.icon('microphone', { size: 20 })} Question Period</h2><p class="ui-help">Questions go to ${esc(sc.leader)}, Leader of the Government in the Senate. One a week, 2 h.</p>${!sc.sitting ? '<p class="ui-dim">Not while the Senate is adjourned.</p>' : sc.qp.asked ? '<p class="ui-ok">You have put your question this week.</p>' : opts(sc.qp.topics.map((t) => ({ id: t.id, label: t.title, preview: t.file ? `The ${t.file} file.` : 'The bill before the Senate.' })), 'senate-qp')}</div>`;
  const bills = `<div class="ui-panel" data-senate-bills><h2>${art.icon('scroll', { size: 20 })} Third reading</h2>${sc.bills.length ? sc.bills.map((b) => `<article class="ui-live-cand"><div><h3>Bill ${esc(b.id)}: ${esc(b.title)}</h3>${b.amended ? '<p class="ui-chip ui-chip--question">Amended by the Senate</p>' : ''}${b.mine ? `<p class="ui-ok">Your say: ${esc(b.mine)}.</p>` : opts(b.options, 'senate-vote', { data: ` data-bill="${esc(b.id)}"` })}</div></article>`).join('') : '<p class="ui-dim">No Commons bill is before the Senate this week. They come up from the House after third reading there.</p>'}</div>`;
  const c = sc.committee;
  const com = `<div class="ui-panel" data-senate-committee><h2>${art.icon('gavel', { size: 20 })} The Standing Committee on ${esc(c.name)}</h2><p>Chaired by ${esc(c.chair)}. The study: <b>${esc(c.study)}</b>, ${esc(c.hearings)} of ${esc(c.need)} hearings held.</p>${c.witnesses.length ? `<ul class="ui-live-trail">${c.witnesses.map((w) => `<li>${esc(w.name)}, ${esc(w.from)}</li>`).join('')}</ul>` : ''}${c.done ? '<p class="ui-ok">The committee has met this week.</p>' : `<div class="ui-tray-acts">${c.canReport ? '<button type="button" class="ui-btn ui-btn--gold" data-action="senate-com" data-id="report">Write and table the report (5 h)</button>' : '<button type="button" class="ui-btn" data-action="senate-com" data-id="hearing">Sit for a hearing (4 h)</button>'}</div>`}${c.reports.length ? `<h3>Reports tabled</h3><ul class="ui-live-trail">${c.reports.map((r) => `<li><small>${esc(weekOfLabel(r.week))}</small> ${esc(r.title)}</li>`).join('')}</ul>` : ''}</div>`;
  const L = sc.letters;
  const letters = `<div class="ui-panel" data-senate-letters><h2>${art.icon('envelope', { size: 20 })} Letters from ${esc(L.list[0]?.where || sc.prov)}</h2><ul class="ui-live-trail">${L.list.map((x) => `<li>From ${esc(x.from)}</li>`).join('')}</ul>${L.done ? '<p class="ui-ok">Answered this week.</p>' : '<button type="button" class="ui-btn" data-action="senate-letters">Answer them (2 h)</button>'} <span class="ui-dim">${esc(L.answered)} answered in all.</span></div>`;
  const log = sc.log.length ? `<div class="ui-panel"><h2>Lately</h2><ul class="ui-live-trail">${sc.log.map((l) => `<li><small>${esc(weekOfLabel(l.week))}</small> ${esc(l.text)}</li>`).join('')}</ul></div>` : '';
  return `<section class="ui-live ui-senate" data-senate>${head}${bills}${qp}${com}${letters}${log}${back}</section>`;
}

// ------------------------------------------------------------------------------------------------ election night
// The night on the studio ground (Big Board item 5): the lower third, five time zones that close as the steps
// advance, the seat board counting up against dissolution, the 282 squares (a Map tab beside them), three calls per
// region, the player's riding as a race bar, and at the end the declared line, the winner's face, the swingometer and
// the new House. Every riding figure comes from the same place as #results (ridingRows, e.ridings), so both agree.
const NIGHT = [['Atlantic Canada', ['NL', 'PE', 'NS', 'NB'], '8:00 p.m. Atlantic'], ['Quebec', ['QC'], '8:00 p.m. Eastern'], ['Ontario', ['ON'], '8:00 p.m. Eastern'], ['The Prairies', ['MB', 'SK', 'AB'], '8:00 p.m. Mountain'], ['British Columbia and the North', ['BC', 'YT', 'NT'], '8:00 p.m. Pacific']];
const PROV_NAME = Object.fromEntries(art.PROVINCES);
const seatsTo = (e, n) => { const run = {}; for (const [, provs] of NIGHT.slice(0, n)) for (const p of provs) for (const [k, v] of Object.entries(e.provs[p]?.seats || {})) run[k] = (run[k] || 0) + v; return run; };
function night(arg) {
  const list = g().view('elections');
  const idx = arg != null && list[+arg]?.kind === 'general' ? +arg : list.findIndex((e) => e.kind === 'general');
  const e = list[idx];
  if (!e) return `<section class="ui-live"><div class="ui-panel"><h1>Election night</h1><p>No general election has been held in this game yet.</p></div>${back}</section>`;
  const key = `night-${e.week}`;
  const n = Math.min(NIGHT.length, step[key] ?? startAt(NIGHT.length));
  step[key] = n;
  const done = n >= NIGHT.length;
  const closed = new Set(NIGHT.slice(0, n).flatMap(([, p]) => p));
  const fresh = new Set(n ? NIGHT[n - 1][1] : []);
  const run = done ? e.seats : seatsTo(e, n);
  const before = n ? seatsTo(e, n - 1) : {};
  const names = partyNames(Object.keys({ ...e.seats, ...(e.prevSeats || {}) }));
  const PN = (k) => names[k] || partyName(st(), k, 'long') || k;
  const order = Object.entries(e.seats).sort((a, b) => b[1] - a[1]);
  const winner = order[0]?.[0] || null;
  const majority = (order[0]?.[1] || 0) >= 142;
  const declaredWords = winner ? `${PN(winner)}: ${majority ? 'a majority government' : 'the most seats, a minority'}` : 'The House is decided';
  const total = Object.values(run).reduce((a, b) => a + b, 0);
  // lower third and the five time zones
  const lower = art.lowerThird({ kicker: `Election night · ${weekOfLabel(e.week)}`, title: done ? 'The results are in' : 'The polls are closing', sub: done ? `All 282 seats declared. Turnout ${e.turnout}%.` : `${total} of 282 seats decided.`, party: done ? winner : null, onAir: true });
  const zones = `<ol class="sb-zones" aria-label="Time zones">${NIGHT.map(([label, , clock], i) => `<li class="sb-zone${i < n ? ' is-closed' : ''}${i === n - 1 ? ' is-now' : ''}">${art.glyph('bc_polls_closed', { size: 14, word: label })}<small>${i < n ? 'Polls closed' : `Polls close ${esc(clock)}`}</small></li>`).join('')}</ol>`;
  // the board
  // change against dissolution: the whole House at the end, while counting only the seats decided so far
  const prevRun = {};
  if (!done) for (const r of Object.values(W().ridingById)) if (closed.has(r.prov)) { const was = e.ridings?.[r.id]?.[1] || e.ridings?.[r.id]?.[0]; if (was) prevRun[was] = (prevRun[was] || 0) + 1; }
  const board = houseBoard(run, { prev: done ? e.prevSeats || null : n ? prevRun : null, vote: done ? e.vote : null, expressions: done && winner ? { [winner]: 'grin' } : {} });
  // the squares and the map
  const rs = Object.values(W().ridingById);
  const grid = art.seatGrid({ regions: art.byRegion(rs.map((x) => ({ id: x.id, name: x.name, prov: x.prov, party: e.ridings?.[x.id]?.[0] || 'OTH', called: closed.has(x.prov), fresh: fresh.has(x.prov) && !done }))), href: (id) => `#results/${idx}/${id}`, mine: e.mine?.id || null, names });
  const map = ridingMapSlot('night-map', { data: (id) => { const r = W().ridingById[id]; const h = e.ridings?.[id]; return h && r && closed.has(r.prov) ? { party: h[0], prevParty: h[1], marginPct: h[2] } : null; }, theme: 'studio', title: 'The ridings called so far', onPick: (id) => { location.hash = `#results/${idx}/${id}`; } });
  // three calls from the region just closed
  const calls = n && !done ? (() => {
    const provs = NIGHT[n - 1][1];
    const gains = (e.changes || []).filter((c) => provs.includes(c.prov)).slice(0, 3).map((c) => ({ name: c.name, prov: PROV_NAME[c.prov] || c.prov, party: c.to, from: c.from }));
    const close = (e.close || []).filter((c) => provs.includes(c.prov) && !gains.some((x) => x.name === c.name)).slice(0, 3 - gains.length).map((c) => ({ name: c.name, prov: PROV_NAME[c.prov] || c.prov, party: c.winner, text: `${PN(c.winner)} by ${(+c.margin || 0).toFixed(1)} points` }));
    return art.callStrip([...gains, ...close], { names, title: `Calls in ${NIGHT[n - 1][0]}` });
  })() : '';
  // the player's riding, once its polls have closed
  let yours = '';
  const myProv = e.mine?.id ? W().ridingById[e.mine.id]?.prov : null;
  if (e.mine && closed.has(myProv)) {
    const rows = ridingRows(e, e.mine.id);
    const me = st().player.id;
    const w0 = rows[0];
    const gain = w0 && e.mine.was && e.mine.was !== w0.party;
    const ribbon = w0 ? `<p class="sb-ribbon${gain ? ' is-gain' : ''}" style="--m:${art.markOf(w0.party)}">${art.glyph(gain ? 'bc_gain' : 'bc_hold', { size: 16, word: gain ? `${PN(w0.party)} gain from ${PN(e.mine.was)}` : `${PN(w0.party)} hold` })}</p>` : '';
    yours = `<section class="sb-panel sb-night-yours" style="--m:${art.markOf(w0?.party)}"><h2>Your riding: ${esc(e.mine.name)}</h2>${ribbon}${art.raceBar({ rows: rows.map((c) => ({ who: c.id ? who(c.id) : null, label: c.name, party: c.party, value: (c.votes || 0).toLocaleString('en-CA'), pct: c.pct, mine: c.id === me, note: PN(c.party), href: c.id ? `#person/${c.id}` : null })), scaleTo: 'leader', unit: '%', caption: `${e.mine.name}, every candidate`, names })}</section>`;
  }
  // the end of the night
  const end = done ? (() => {
    const L = partyLeaders()[winner];
    const second = order[1]?.[0];
    const sw = second ? ((+e.swing?.[winner] || 0) - (+e.swing?.[second] || 0)) / 2 : 0;
    return `<div class="sb-night-end">${art.declared({ party: winner, words: declaredWords, names })}`
      + `<div class="sb-night-pair"><div class="sb-night-winner">${L ? `<span class="sb-night-face">${face128(L)}</span>` : ''}${art.PARTY[winner] ? `<span class="sb-winner-rosette sb-night-rosette">${art.emblem(winner, { variant: 'rosette', size: 56 })}</span>` : ''}<p><b>${esc(L?.name || PN(winner))}</b><span>${esc(majority ? `${PN(winner)} majority, ${e.seats[winner]} seats` : `${PN(winner)}, ${e.seats[winner]} seats`)}</span></p></div>`
      + `${second ? art.swingometer({ a: winner, b: second, swing: sw, names }) : ''}</div>`
      + `<section class="sb-panel"><h2>The new House</h2>${art.seatArc(e.seats, { total: 282, majority: 142, names })}</section></div>`;
  })() : '';
  const keys = done
    ? `<div class="ui-tray-acts sb-night-keys"><a class="ui-btn ui-btn--gold" href="#results/${idx}">The full results, riding by riding ›</a><a class="ui-btn" href="#house">The new House</a></div>`
    : `<div class="ui-tray-acts ui-live-next sb-night-keys"><button type="button" class="ui-btn ui-btn--gold" data-action="live-next" data-key="${esc(key)}">${n === 0 ? 'The first results ›' : `${esc(NIGHT[n][0])} ›`}</button><button type="button" class="ui-btn" data-action="live-skip" data-key="${esc(key)}" data-to="${NIGHT.length}">Skip to the result</button></div>`;
  const opening = n === 0 ? '<p class="sb-night-open">The studio lights are on, the anchors have their binders, and the first polls close in Newfoundland. The results come in from east to west.</p>' : '';
  return `<section class="ui-live ui-night" data-night="${esc(key)}" data-step="${n}" data-from='${esc(JSON.stringify(before))}'>`
    + `<div class="g-studio sb-stage sb-night"><div class="sb-plateband sb-plateband--slim">${art.plate('event-election-night', { ratio: '6:1', className: 'pl-head', eager: true, sizes: '(max-width: 760px) 100vw, 1200px' })}</div>${lower}${zones}<div class="sb-night-cols"><div class="sb-night-main">${opening}${board}${end}</div>`
    + `<div class="sb-night-side">${calls}<section class="sb-panel"><h2>Riding by riding</h2>${mapTabs('night-ridings', { gridHtml: grid, mapHtml: map, wide: false })}</section>${yours}${keys}</div></div></div>${back}</section>`;
}
const face128 = (w) => { try { return art.face(w, { size: 128, frame: 'round', expression: 'grin' }); } catch { return ''; } };

// ------------------------------------------------------------------------------------------------ wiring
const again = () => { S.keepScroll = true; S.render(); };
const say = (r, okKind = 'info') => toast(r.ok ? esc(r.text || 'Done.') : esc(r.error || 'Not possible.'), { kind: r.ok ? okKind : 'error', ms: 5200 });
export function mount(root) {
  const nt = root.querySelector('[data-night]');
  if (nt) {
    mountMapTabs(root);
    let from = {};
    try { from = JSON.parse(nt.dataset.from || '{}'); } catch { from = {}; }
    for (const t of nt.querySelectorAll('.sb-ptile')) { const p = [...t.classList].find((c) => c.startsWith('sb-m--'))?.slice(6); const el = t.querySelector('.sb-num[data-count]'); if (el && p) el.dataset.from = String(from[p] || 0); }
    countUp(nt, `${nt.dataset.night}:${nt.dataset.step}`);
    if (+nt.dataset.step >= NIGHT.length) { const b = nt.querySelector('.sb-declared b'); sunburst('DECLARED', { moment: 'declared', key: `night:${nt.dataset.night}`, tone: 'gold', sub: b ? b.textContent : '' }); }
  }
  const cw = root.querySelector('[data-convwin]');
  if (cw) { countUp(cw, `convwin:${cw.dataset.convwin}`); sunburst('A NEW LEADER', { moment: 'leader', key: `cv:${cw.dataset.convwin}`, tone: 'gold', sub: cw.querySelector('.sb-winner-n')?.textContent || '' }); }
  const qs = swingNoise(root);
  // bring the newest step into view (the page keeps its scroll between steps)
  const el = (qs && !root.querySelector('#qp-turn') ? qs : null) || root.querySelector('#qp-turn') || [...root.querySelectorAll('.ui-live-ex, .ui-live-ballot, .ui-live-round, .sb-night-keys')].pop();
  if (el && S.liveScroll) { S.liveScroll = false; try { el.scrollIntoView({ block: 'center', behavior: document.documentElement.classList.contains('is-reduced') ? 'auto' : 'smooth' }); } catch { /* old browsers */ } }
}
export async function onAction(act, el) {
  if (act === 'live-next') { step[el.dataset.key] = (step[el.dataset.key] ?? 0) + 1; S.liveScroll = true; again(); return true; }
  if (act === 'live-skip') { step[el.dataset.key] = +el.dataset.to || 99; S.liveScroll = true; again(); return true; }
  if (act === 'qp-act') {
    const r = g().liveAct('qp', el.dataset.id, el.dataset.week || null);
    if (!r.ok) { say(r); return true; }
    if (r.won === true) toast('Hear, hear! The House heard that one.', { kind: 'milestone', ms: 4200 });
    S.liveScroll = true; again(); return true;
  }
  if (act === 'race-act') { const r = g().liveAct('race', el.dataset.id, null, el.dataset.race); say(r, 'milestone'); again(); return true; }
  if (act === 'race-plan') { say(g().liveAct('race', el.dataset.kind, el.dataset.id, el.dataset.race)); again(); return true; }
  if (act === 'campaign-plan') { say(g().liveAct('campaign', 'plan', el.dataset.id)); again(); return true; }
  if (act === 'campaign-tour') { say(g().liveAct('campaign', 'tour', el.dataset.id), 'milestone'); again(); return true; }
  if (act === 'campaign-act') { say(g().liveAct('campaign', el.dataset.id), 'milestone'); again(); return true; }
  if (act === 'nom-act') { const r = g().liveAct('nomination', el.dataset.id); say(r, 'milestone'); if (r.ok && el.dataset.id === 'another') { location.hash = '#office'; return true; } again(); return true; }
  if (act === 'seat-ask') { const r = g().liveAct('seat', 'ask', el.dataset.id); say(r, 'milestone'); again(); return true; }
  if (act === 'by-act') {
    let r = g().liveAct('by', el.dataset.id, el.dataset.rid);
    // moving from a riding already chosen drops the candidacy there: the player confirms it first
    if (!r.ok && r.confirm) { if (!(await confirmDialog({ title: 'Stand here instead?', body: r.error, confirm: 'Stand here', cancel: 'Stay put', danger: true }))) return true; r = g().liveAct('by', 'run-confirm', el.dataset.rid); }
    say(r, 'milestone'); again(); return true;
  }
  if (act === 'senate-qp') { say(g().liveAct('senate', 'qp', el.dataset.id), 'milestone'); again(); return true; }
  if (act === 'senate-vote') { say(g().liveAct('senate', 'vote', el.dataset.bill, el.dataset.id), 'milestone'); again(); return true; }
  if (act === 'senate-com') { say(g().liveAct('senate', el.dataset.id), 'milestone'); again(); return true; }
  if (act === 'senate-letters') { say(g().liveAct('senate', 'letters')); again(); return true; }
  if (act === 'civic-act') { say(g().liveAct('civic', el.dataset.id), 'milestone'); again(); return true; }
  if (act === 'seat-act') { const r = g().liveAct('seat', el.dataset.id); say(r, 'milestone'); again(); return true; }
  if (act === 'nom-speech') { say(g().liveAct('nomination', 'speech', el.dataset.id)); again(); return true; }
  return false;
}
