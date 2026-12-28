// My Office (the Desk): the diary, the five relationship bars, the week's hours (fixed blocks, the plan with steppers,
// presets, add an activity), the in-tray (phone slips, letters, cards, storylets, arcs to pitch), the conversation
// allowance, the game master's ink, the wire, and the end of the week with its progress steps.
import { campaignPanel } from './elections.js';
import { S, g, st, W, art, esc, toast, touch, weekOfLabel, turnOfLabel, who, plural, slipFrom, slipBody, slipSubject, slipOptions } from '../core.js';
import { ACTIVITIES, availableActivities, diaryFor, lowerKeep, properPlace, partyTag, weekLabel, isSitting, sitsIn, partyLine, dayLabel, hasColumn } from '../bridge.js';
import { composeHref } from './forum.js';
import { freezeWeek } from '../forum/boards.js';
import { openWaiting } from '../kit/waiting.js';
import { hoursLeft, planState, confirmPlan, takeSuggestion, suggestionHours } from '../forum/plan.js';
import { awayReport, instructionsPanel, routineButton, waitingCount, onAidesAction } from '../kit/away.js';
import { partyPanel } from './party.js';
import { confirmDialog } from '../kit/dialog.js';
import { ridingPicture } from '../kit/liveslots.js';
import { dayTimer } from '../kit/daytimer.js';
import { roomPlateId } from '../forum/places.js';

export function render({ args }) {
  if (S.route.name === 'intray') return intray();
  if (args[0] === 'end') return endWeekPage();
  if (args[0] === 'staff') return staffPage();
  if (args[0] === 'aides') return aidesPage();
  if (args[0] === 'away') return awayPage();
  return desk();
}

// ------------------------------------------------------------------------------------------------ the desk
/** One part of a standing bar, as words: numbers rounded, money in dollars, bands ("cold") as a word. Never NaN. */
/** An expected-effect range with its signs: "+2.5–3.7", "−16.8 to −25.2". */
export function rangeText(lo, hi) {
  const a = Number(lo), b = Number(hi);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return '';
  const f = (x) => `${x < 0 ? '−' : '+'}${Math.abs(x)}`;
  if (a >= 0 && b >= 0) return `+${Math.min(a, b)}–${Math.max(a, b)}`;
  if (a <= 0 && b <= 0) { const [s1, s2] = Math.abs(a) <= Math.abs(b) ? [a, b] : [b, a]; return `${f(s1)} to ${f(s2)}`; }
  return `${f(Math.min(a, b))} to ${f(Math.max(a, b))}`;
}
export function partText(p) {
  const v = p?.value;
  const label = String(p?.label || '');
  if (typeof v === 'number' && Number.isFinite(v)) return `${label} ${/\$/.test(label) || v > 1000 ? '$' + Math.round(v).toLocaleString('en-CA') : Math.round(v)}`;
  if (typeof v === 'string' && v.trim()) return `${label}: ${v.trim().replace(/_/g, ' ')}`;
  if (v && typeof v === 'object' && (v.label || v.band)) return `${label}: ${String(v.label || v.band).replace(/_/g, ' ')}`;
  return `${label}: —`;
}
function standBar(b) {
  if (b.none) return `<li class="ui-stand ui-band--low"><div><p class="ui-stand-head"><b>${esc(b.label)}</b></p><p class="ui-stand-parts"><span>${b.noneText ? esc(b.noneText) : 'No riding chosen: nothing accrues at home. <a href="#office">Choose one below ›</a>'}</span></p></div></li>`;
  const v = Math.max(0, Math.min(100, Number(b.value) || 0));
  return `<li class="ui-stand ui-band--${esc(b.band)}"><div>${art.meter(v / 100, { kind: 'bar', label: b.label, band: b.band })}<p class="ui-stand-parts">${(b.parts || []).map((x) => `<span>${esc(partText(x))}</span>`).join('')}</p></div></li>`;
}
// the turn's fortnight as one Day-Timer page (both weeks of a two-week turn; the plan runs in each)
function diaryTurn(s, d, days) {
  const two = (s.settings?.turnWeeks ?? 2) >= 2, posn = s.player.position || 'mp';
  const weeks = [{ label: two ? `First week: ${weekLabel(s.week)}` : weekLabel(s.week), days }];
  if (two) weeks.push({ label: `Second week: ${weekLabel(s.week + 1)}`, days: diaryFor(W(), s.week + 1, { sitting: sitsIn(s, W(), s.week + 1), member: posn === 'mp', caucus: (posn === 'mp' || posn === 'senator') && !['independent', 'suspended'].includes(s.membership?.status) && s.player.party !== 'OTH' && !s.flags?.campaign }) });
  return dayTimer(weeks, { today: s.date, title: 'The diary', note: two ? 'Your plan runs in both weeks; anything that needs you stops the turn after the first.' : '' });
}
function desk() {
  const s = st();
  const d = g().view('desk');
  if (d.phase === 'wrap') return `<section class="ui-panel"><h2>The turn is done.</h2><p>Read the turn in review before the next turn opens.</p><a class="ui-btn ui-btn--gold" href="#wrap/${s.week}">The week in review</a></section>`;
  const left = hoursLeft(d);
  const posn = s.player.position || 'mp';
  const days = diaryFor(W(), s.week, { sitting: d.sitting, member: posn === 'mp', caucus: (posn === 'mp' || posn === 'senator') && !['independent', 'suspended'].includes(s.membership?.status) && s.player.party !== 'OTH' && !s.flags?.campaign });
  const me = who(s.player.id);
  const intray = d.briefing.intray || {};
  const trayN = (intray.slips || 0) + (intray.letters || 0) + (intray.cards || 0);
  const P = officePanels();
  // the room the position works in, as a plate; the player's portrait framed on the name band beneath it
  const band = art.plate(roomPlateId(posn), { ratio: '4:1', className: 'pr-office-plate', eager: true, sizes: '(max-width: 760px) 100vw, 800px' });
  return `<section class="ui-office pr-desk"><header class="ui-office-head pr-officehead">${band}<div class="pr-nameband">${me ? `<span class="pr-frame">${art.face(me, { size: 96, frame: 'card' })}</span>` : ''}<div><p class="ui-kicker">${esc(d.dateLabel)} · ${esc(d.sessionLabel)}</p><h1>My Office</h1><p class="ui-office-who">${me?.name ? `<span class="m-brass"><span class="m-brass-cut">${esc(me.name)}</span></span> ` : ''}<span class="ui-office-role">${esc(me?.role || '')}</span></p><p class="ui-office-hours"><b>${esc(left)}</b> of ${esc(d.hours.budget)} hours free ${d.turnWeeks === 2 ? `a week, ${esc(d.hours.budget * 2)} across the turn` : 'this week'}</p></div><div class="pr-nameband-side">${ridingInset()}<a class="ui-office-tray" href="#intray">${art.icon('envelope', { size: 22 })}<b>${trayN}</b><span>in the in-tray</span></a></div></div></header>
  <div class="ui-office-grid pr-desk-grid">
    <div class="ui-office-main">
      ${planner(d, left)}
      ${d.campaign ? campaignPanel(d.campaign) : ''}
      <div class="ui-diary-wrap pr-planner-diary">${diaryTurn(s, d, days)}</div>
    </div>
    <div class="ui-office-side">
      <section class="ui-panel ui-panel--stand"><h2>Where you stand</h2><ul class="ui-stands">${d.bars.map(standBar).join('')}</ul></section>
      <section class="ui-panel pr-traybox"><h2>${art.icon('envelope', { size: 20 })} The in-tray</h2><p>${plural(intray.slips || 0, 'phone slip')}, ${plural(intray.letters || 0, 'letter')}, ${plural(intray.cards || 0, 'card')} on the desk.</p>${intrayPreview()}<div class="ui-tray-acts"><a class="ui-btn" href="#intray">Open the in-tray</a>${routineButton(waitingCount())}</div><div class="ui-allow">${art.meter(1 - d.allowance.used / Math.max(1, d.allowance.cap), { kind: 'bar', label: 'Conversations', showValue: true, valueText: `${d.allowance.cap - d.allowance.used} of ${d.allowance.cap} exchanges left` })}<a class="pr-link44" href="#pm">Messages ›</a></div></section>
      ${aidesMini()}
      ${d.wire.length ? art.wireStrip(d.wire.map((x) => (typeof x === 'string' ? { text: x } : x))) : ''}
    </div>
  </div>
  <details class="pr-drawer" open><summary><span class="pr-drawer-k">Do something</span><span class="pr-drawer-sub">Write, be seen, see the people at the door, run the office. Each costs hours.</span></summary>
    <div class="pr-drawer-grid"><section class="ui-panel ui-panel--write"><h2>${art.icon('quill', { size: 20 })} Write something</h2><p class="ui-help">Judged writing costs hours and moves the numbers. Your aide can read it first.</p><div class="ui-writes pr-tiles">${writeLinks(d)}</div></section>
    ${[...P.doingList.slice(0, 1), ...P.mainList.slice(0, 1), ...P.doingList.slice(1), ...P.mainList.slice(1)].join('')}</div>
  </details></section>`;
}
const WRITE_COL = { press_release: 'orange', so43: 'gold', qp_question: 'lib', maiden_speech: 'green', caucus_speech: 'pc', caucus_submission: 'sky', pitch_letter: 'plum' };
function writeLinks(d) {
  const s = st();
  const items = [['press_release', 'A press release', 'typewriter']];
  const pos = s.player.position || 'mp', mp = pos === 'mp';
  if (mp && d.sitting) items.push(['so43', 'An S.O. 43 statement', 'speech']);
  if (mp && s.house.qpRoster[s.week]) items.push(['qp_question', 'Your question in QP', 'microphone']);
  // next week's slot, in a two-week turn: written now, put when the day comes
  const nextQp = mp && g().runsOn?.() ? s.house.qpRoster?.[s.week + 1] : null;
  if (mp && s.house.maidenSpeechOffered && !s.player.maiden.speech) items.push(['maiden_speech', 'Your maiden speech', 'mace']);
  if (mp || pos === 'senator') items.push(['caucus_speech', 'A word in caucus', 'people']);
  if ((mp || pos === 'senator') && s.player.party === s.government?.party) items.push(['caucus_submission', 'A caucus committee submission', 'scroll']);
  if (pos === 'media') return [['news_story', 'A news story', 'newspaper'], ...(hasColumn(s) ? [['column', 'Your column', 'quill']] : [])].map(([k, l, ic]) => `<a class="ui-write ui-write--ink" href="${composeHref(k)}"><span class="ui-write-ic">${art.icon(ic, { size: 24 })}</span><span>${esc(l)}</span></a>`).join('');
  if (pos !== 'mp') items.push(['op_ed', 'An op-ed for a daily paper', 'quill']);
  items.push(['pitch_letter', 'A pitch letter to a minister', 'envelope']);
  return items.map(([k, l, ic]) => `<a class="ui-write ui-write--${WRITE_COL[k] || 'gold'}" href="${composeHref(k)}"><span class="ui-write-ic">${art.icon(ic, { size: 24 })}</span><span>${esc(l)}</span></a>`).join('')
    + (nextQp ? `<a class="ui-write ui-write--${WRITE_COL.qp_question}" href="#thread/qp-${s.week + 1}"><span class="ui-write-ic">${art.icon('microphone', { size: 24 })}</span><span>${esc(`Your question in QP next week (${dayLabel(s.week + 1, nextQp.day)})`)}</span></a>` : '');
}
const PRESET_IC = { ottawa: ['mace', 'An Ottawa week'], riding: ['lamp', 'A riding week'], campaign: ['ballot_box', 'Campaign mode'] };
function planner(d, left) {
  const avail = availableActivities(st(), W());
  const inPlan = new Set(d.hours.plan.map((a) => a.activityId));
  const addable = avail.filter((a) => a.available && !inPlan.has(a.id));
  const groups = [...new Set(addable.map((a) => a.group))];
  const ps = planState();
  const sugg = ps && !ps.confirmed && !d.hours.plan.length && ps.suggestion?.length && g().office().proposal?.status !== 'vetoed';
  const used = d.hours.plan.reduce((n, a) => n + a.hours, 0);
  const pct = (x) => Math.max(0, Math.min(100, (x / Math.max(1, d.hours.budget)) * 100)).toFixed(1);
  const fixedH = d.hours.fixed.filter((f) => f.accepted).reduce((n, f) => n + (Number(f.hours) || 0), 0);
  const talk = (st().player.hours.talkHours || 0) + (st().player.hours.cardHours || 0);
  return `<section class="ui-panel ui-planner"><h2>${art.icon('lamp', { size: 20 })} This turn's hours</h2>
  <div class="ui-hourbank" role="img" aria-label="${esc(`${left} of ${d.hours.budget} hours free; ${Math.round(used * 10) / 10} planned; ${fixedH} accepted`)}"><i class="ui-hb-fixed" style="width:${pct(fixedH)}%"></i><i class="ui-hb-plan" style="width:${pct(used)}%"></i><i class="ui-hb-talk" style="width:${pct(talk)}%"></i></div>
  <p class="ui-hourbank-key"><span><i class="ui-hb-free"></i><b>${esc(left)} h</b> free</span><span><i class="ui-hb-plan"></i>${Math.round(used * 10) / 10} h planned</span>${talk ? `<span><i class="ui-hb-talk"></i>${Math.round(talk * 10) / 10} h talking and cards</span>` : ''}${fixedH ? `<span><i class="ui-hb-fixed"></i>${fixedH} h accepted</span>` : ''}</p>
  ${d.hours.fixed.length ? `<div class="ui-invites pr-invites"><ul aria-label="Invitations: nothing is booked until you say yes">${d.hours.fixed.map((f) => `<li class="pr-invite g-stock stock--bond${f.accepted ? ' is-yes' : f.declined ? ' is-no' : ''}"><p class="pr-invite-k">${f.withDuty ? 'Comes with House duty' : 'An invitation: nothing is booked until you say yes'}</p><p class="pr-invite-what"><b>${esc(f.label)}</b> <span>${f.hours} h</span></p>${f.withDuty ? `<p class="pr-invite-rsvp">${f.accepted ? 'Booked' : 'Not needed'}</p>` : `<p class="pr-invite-btns"><button type="button" class="ui-pill${f.accepted ? ' is-on' : ''}" data-action="invite" data-block="${esc(f.id)}" data-yes="1" aria-pressed="${f.accepted}">I'll be there</button><button type="button" class="ui-pill${f.declined ? ' is-on' : ''}" data-action="invite" data-block="${esc(f.id)}" data-yes="0" aria-pressed="${f.declined}">Send regrets</button></p>`}</li>`).join('')}</ul></div>` : ''}
  ${sugg ? `<div class="ui-suggest"><span class="ui-suggest-stamp" data-stamp-in>${art.stamp('SUGGESTED', { tone: 'red', size: 104 })}</span><div><b>${g().office().hasOffice ? 'Your staff propose a week.' : 'A suggested week.'} Nothing is booked.</b><p>A proposal only (${suggestionHours()} h). Accept it, accept and then edit it, or veto it and plan your own. Hours you leave free become rest.</p>${propWhy()}<button type="button" class="ui-btn ui-btn--gold" data-action="plan-take">Accept</button> <button type="button" class="ui-btn" data-action="plan-take-edit">Accept and edit</button> <button type="button" class="ui-btn" data-action="plan-veto">Veto</button></div></div>` : ''}
  ${d.hours.plan.length ? `<ul class="ui-plan">${d.hours.plan.map((a) => `<li><div><b>${esc(a.label)}</b>${a.writes ? ' <span class="ui-chip">writes</span>' : ''}${(a.expected || []).length ? `<span class="ui-dim">${a.expected.map((e) => `${esc(meterWord(e.meter))} ${rangeText(e.lo, e.hi)}`).join(', ')}</span>` : ''}</div><div class="ui-stepper"><button type="button" class="ui-btn ui-btn--small" data-action="plan-step" data-act="${esc(a.activityId)}" data-d="${-a.step}" aria-label="Fewer hours on ${esc(a.label)}" ${a.hours - a.step < a.min ? 'disabled' : ''}>−</button><output>${a.hours} h</output><button type="button" class="ui-btn ui-btn--small" data-action="plan-step" data-act="${esc(a.activityId)}" data-d="${a.step}" aria-label="More hours on ${esc(a.label)}" ${a.hours + a.step > a.max || left < a.step ? 'disabled' : ''}>+</button><button type="button" class="ui-btn ui-btn--small" data-action="plan-remove" data-act="${esc(a.activityId)}" aria-label="Drop ${esc(a.label)}">×</button></div></li>`).join('')}</ul>` : (sugg ? '' : '<p class="ui-empty-plan">Nothing planned yet. Hours you leave free become rest at the end of the week.</p>')}
  ${addable.length ? `<label class="ui-field ui-addact"><span>Add an activity</span><select data-action="plan-add"><option value="">Choose…</option>${groups.map((gp) => `<optgroup label="${esc(gp)}">${addable.filter((a) => a.group === gp).map((a) => `<option value="${esc(a.id)}">${esc(a.label)} (${a.hours[0]}${a.hours[1] !== a.hours[0] ? `–${a.hours[1]}` : ''} h)</option>`).join('')}</optgroup>`).join('')}</select></label>` : ''}
  ${(() => { const locks = avail.filter((a) => !a.available && a.why && !/^(Members of Parliament only|not your job|not offered)$/.test(a.why)).slice(0, 4).map((a) => `<p class="ui-dim">${art.icon('lock', { size: 12 })} ${esc(a.label)}: ${esc(a.why)}</p>`).join(''); const pre = `<div class="ui-presets" role="group" aria-label="Presets"><span>Presets</span>${Object.entries(PRESET_IC).filter(([id]) => (st().player.position || 'mp') === 'mp' || (id === 'campaign' && st().player.position === 'candidate' && !st().player.ridingDeferred)).map(([id, [ic, l]]) => `<button type="button" class="ui-pill" data-action="preset" data-preset="${id}">${art.icon(ic, { size: 16 })} ${l}</button>`).join('')}${d.hours.plan.length ? '<button type="button" class="ui-pill" data-action="plan-clear">Clear the plan</button>' : ''}</div>`; return `<details class="pr-fold pr-planmore"><summary><span class="pr-fold-k">Presets</span><span class="pr-fold-sub">An Ottawa week, a riding week${locks ? '; what is closed this turn' : ''}</span></summary>${pre}${locks}</details>`; })()}</section>`;
}
const intSources = (P) => (S.intFind ? g().findPeople(S.intFind, 40) : []);
void 0;
const METER_WORD = { local: 'standing in the riding', association: 'the riding association', donors: 'donors', caucus: 'standing in caucus', whip: 'credit with the Whip', press: 'standing with the press', profile: 'national profile', partyBase: 'standing with the party base', fav: 'favourability', intl: 'standing abroad', stress: 'stress', health: 'health', family: 'time for family', rumour: 'rumour', evidence: 'evidence', nerve: 'nerve', members: 'association members', 'leader.loyalty': 'the leader\'s trust', 'leader.competence': 'the leader\'s opinion of your work', 'leader.liability': 'the leader\'s worry about you', 'money.personal': 'your own money', 'money.riding': 'the riding account', 'money.warChest': 'the war chest' };
const GROUP_WORD = { business: 'business', labour: 'labour', farmers: 'farmers', seniors: 'seniors', women: 'women\'s groups', youth: 'young voters', francophones: 'francophones', veterans: 'veterans', environment: 'environmental groups', ethnic: 'cultural communities', fishermen: 'fishermen', native: 'native organisations' };
const HOME_WORD = { mayor: 'standing in the city', mla: 'standing in the constituency', senator: 'standing at home', media: 'standing with readers', lobbyist: 'standing with clients', union: 'standing with the members', business: 'standing in the business community', staffer: 'standing with the party', organiser: 'standing with the party workers' };
const meterWord = (m) => (m === 'local' && HOME_WORD[st()?.player?.position]) || METER_WORD[m] || (/^prov\./.test(m) ? `standing in ${properPlace(String(m).slice(5))}` : /^groups\./.test(m) || GROUP_WORD[m] ? `standing with ${GROUP_WORD[String(m).replace(/^groups\./, '')] || String(m).replace(/^groups\./, '').replace(/_/g, ' ')}` : /^file\./.test(m) ? `command of the ${String(m).slice(5).replace(/_/g, ' ')} file` : String(m).replace(/^money\./, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_.]/g, ' ').toLowerCase());
function setPlan(next) {
  const r = g().setPlan(next.filter((a) => a.hours > 0).map((a) => ({ activityId: a.activityId, hours: a.hours })));
  if (r.ok !== false) confirmPlan();
  touch();
  if (!r.ok) toast(esc((r.errors || ['That plan does not fit.']).join(' ')), { kind: 'warn' });
  S.keepScroll = true; S.render();
}

// ------------------------------------------------------------------------------------------------ the in-tray
function intrayPreview() {
  const it = g().view('intray');
  const sl = it.slips.filter((x) => !x.answered).slice(0, 2);
  return sl.length ? `<div class="ui-slips ui-slips--mini">${sl.map((x) => { const f = slipFrom(x); return art.envelope({ kind: 'slip', from: f?.name, of: f?.role, who: f, text: slipSubject(x), callBack: true, time: x.lapseWeek ? `answer by week ${x.lapseWeek}` : '' }); }).join('')}</div>` : '';
}
/** A holding reply an aide sent, shown beside the thing it answers (which still waits for the player). */
function heldNote(h) {
  return h ? `<details class="ui-away-reply ui-heldnote"><summary>A holding reply went out in your name: ${esc(h.by)}, your ${esc(h.title)}</summary><blockquote class="ui-away-sent"><p>${esc(h.text || '')}</p><cite>Sent in your name by ${esc(h.by)}. It still waits for your own answer.</cite></blockquote></details>` : '';
}
/** My Office: who answers for the player, how, and the last report. Collapsed; never forced. */
function aidesMini() {
  let v = null, last = null;
  try { v = g().aideInstructions(); last = g().awayReport(); } catch { return ''; }
  if (!v) return '';
  return `${instructionsPanel(v, { open: false })}${last && last.n ? `<p class="ui-more-link"><a href="#office/away">${last.mode === 'ff' ? 'While you were away: the last report' : 'What your aide answered for you'} (${last.n}${last.needYou ? `, ${last.needYou} still need you` : ''}) ›</a></p>` : ''}`;
}
function aidesPage() {
  const v = g().aideInstructions();
  const last = g().awayReport();
  return `<section class="ui-office"><header class="ui-pagehead"><p class="ui-kicker"><a href="#office">My Office</a></p><h1>Your aides</h1><p>They answer in your name when you fast-forward, and whenever you ask them to take the routine ones. Tell them how; or leave it, and they will use their judgement.</p></header>
  ${instructionsPanel(v)}${last && last.n ? `<p class="ui-more-link"><a href="#office/away">The last report ›</a></p>` : ''}</section>`;
}
function awayPage() {
  const v = g().awayReport();
  return `<section class="ui-office"><p class="ui-kicker"><a href="#office">My Office</a> · <a href="#office/aides">Standing instructions</a></p>${awayReport(v) || '<section class="ui-panel"><p>Your aides have had nothing to report yet.</p></section>'}</section>`;
}
function intray() {
  const s = st();
  const it = g().view('intray');
  const slips = it.slips.map((x) => { const f = slipFrom(x); return `<article class="ui-tray-item${x.answered ? ' is-done' : ''}">${art.envelope({ kind: x.kind === 'invite' ? 'invitation' : 'slip', from: f?.name, of: f?.role, who: f, text: slipBody(x), callBack: true, urgent: x.lapseWeek && x.lapseWeek <= s.week, time: weekOfLabel(s.week) })}${heldNote(x.held)}<div class="ui-tray-acts">${x.answered ? `<p class="ui-ok">Answered: ${esc(optLabel(x, x.answered))}</p>` : slipOptions(x).map((o) => `<button type="button" class="ui-btn ui-btn--small${o.id === 'R-call' ? ' ui-btn--gold' : ''}" data-action="slip" data-slip="${esc(x.id)}" data-opt="${esc(o.id)}">${esc(optLabel(x, o.id, o.label))}</button>`).join('')}${x.kind === 'party' ? '<a class="ui-btn ui-btn--small" href="#party">Your party page ›</a>' : ''}${f?.id && !x.answered ? `<a class="ui-btn ui-btn--small" href="#person/${esc(f.id)}">Who is this?</a>` : ''}</div></article>`; }).join('');
  const letters = (it.letters || []).map((l) => `<article class="ui-tray-item" data-letter="${esc(l.id)}">${art.envelope({ kind: 'letter', from: l.from?.name || l.from, of: l.from?.role, to: who(s.player.id)?.name, who: l.from?.id ? l.from : null, text: l.text || l.subject })}<p class="ui-dim"><b>${esc(l.subject || '')}</b>${l.lapseWeek ? ` · answer by ${esc(weekOfLabel(l.lapseWeek).replace(/^Week of /, 'the week of '))}` : ''}</p>${heldNote(l.held)}<div class="ui-tray-acts">${(l.options || []).map((o) => `<button type="button" class="ui-btn ui-btn--small${/^L-(self|go)$/.test(o.id) ? ' ui-btn--gold' : ''}" data-action="letter" data-id="${esc(l.id)}" data-opt="${esc(o.id)}">${esc(o.label)}</button>`).join('')}${l.from?.id ? `<a class="ui-btn ui-btn--small" href="#person/${esc(l.from.id)}">Who is this?</a>` : ''}</div></article>`).join('');
  const answered = (it.answered || []).map((l) => `<li class="ui-req"><b>${esc(l.from?.name || '')}</b>: ${esc(l.subject || '')} <span class="ui-chip">${l.declined ? 'declined for you' : 'answered for you'}</span><details class="ui-away-reply"><summary>Read the letter and the reply that went out</summary><blockquote class="ui-away-asked"><p>${esc(l.text || '')}</p></blockquote><blockquote class="ui-away-sent"><p>${esc(l.reply)}</p><cite>Sent in your name by ${esc(l.by)}, your ${esc(l.title)}</cite></blockquote></details></li>`).join('');
  const left = hoursLeft();
  const cards = it.cards.map((c) => `<article class="ui-card">${c.npc ? art.face(who(c.npc), { size: 'sm' }) : art.icon('folder', { size: 26 })}<div><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p>${c.held ? (c.held.text ? heldNote(c.held) : `<p class="ui-dim">Kept on your desk by ${esc(c.held.by)}, your ${esc(c.held.title)}: it needs your own decision.</p>`) : ''}<div class="ui-tray-acts">${c.choices.map((ch) => cardChoice(c, ch, left)).join('')}<button type="button" class="ui-btn ui-btn--small" data-action="card-discard" data-card="${esc(c.cardId)}">Set aside</button></div></div></article>`).join('');
  const stories = (it.storylets || []).map((x) => `<article class="ui-card ui-card--storylet">${art.icon('telegram', { size: 26 })}<div><h3>${esc(x.title || 'A matter')}</h3><p>${esc(x.text || '')}</p><div class="ui-tray-acts">${(x.choices || []).map((ch) => `<button type="button" class="ui-btn ui-btn--small" data-action="storylet" data-id="${esc(x.id)}" data-choice="${esc(ch.id)}">${esc(ch.label)}</button>`).join('')}</div></div></article>`).join('');
  const arcs = it.arcs || {};
  const rep = S.awayShown ? g().awayReport() : null;
  return `<section class="ui-intray"><header class="ui-pagehead"><p class="ui-kicker"><a href="#office">My Office</a></p><h1>The in-tray</h1><p>Phone slips and letters lapse if you leave them. Cards cost hours when played. Your aide can take the routine ones.</p><div class="ui-tray-acts">${routineButton(waitingCount())}<a class="ui-btn ui-btn--small" href="#office/aides">Standing instructions ›</a></div></header>
  ${rep && rep.mode === 'routine' && rep.to === s.week ? awayReport(rep) : ''}
  <h2>${art.icon('telephone', { size: 20 })} Phone slips and invitations</h2><div class="ui-slips pr-pile">${slips || '<p class="ui-empty">No slips.</p>'}</div>
  <h2>${art.icon('envelope', { size: 20 })} Letters</h2><div class="ui-slips pr-pile">${letters || '<p class="ui-empty">No letters waiting.</p>'}</div>${answered ? `<h3>Answered for you lately</h3><ul class="ui-reqs">${answered}</ul>` : ''}
  <h2>${art.icon('folder', { size: 20 })} On the desk</h2><div class="ui-cards">${cards || '<p class="ui-empty">Nothing on the desk.</p>'}${stories}</div>
  <h2>${art.icon('calendar', { size: 20 })} Projects for the riding</h2><p class="ui-help">A project runs over several weeks: lobbying, letters, a minister's sign-off. Pitch one and it lands in your plan.</p>
  <ul class="ui-arcs">${(arcs.open || []).map((a) => `<li class="is-open"><b>${esc(a.title)}</b> <span class="ui-chip">under way</span>${a.stage ? ` <span class="ui-dim">${esc(a.stage)}</span>` : ''}</li>`).join('')}${(arcs.pitchable || []).map((a) => `<li><b>${esc(a.title)}</b><button type="button" class="ui-btn ui-btn--small" data-action="arc" data-arc="${esc(a.id)}">Take it on</button></li>`).join('')}</ul></section>`;
}
function optLabel(slip, id, label) {
  const map = { 'R-call': 'Call back now', 'R-ignore': 'Ignore it', 'R-later': 'Later', 'R-keep': 'Hire the Hill hand', 'R-riding': 'Hire the riding hand', 'R-accept': 'Accept', 'R-decline': 'Decline', 'R-yes': 'Yes', 'R-no': 'No', 'R-noted': 'Noted' };
  return map[id] || (label ? label.charAt(0).toUpperCase() + label.slice(1) : id);
}

// ------------------------------------------------------------------------------------------------ the end of the week
function endWeekPage() {
  const s = st();
  if (s.phase === 'wrap') { setTimeout(() => { location.hash = `#wrap/${s.week}`; }, 0); return ''; }
  const d = g().view('desk');
  const left = hoursLeft(d);
  // the turn's weeks: this one, and next week too when the turn runs on (owner: both weeks' House business up front)
  const two = !!g().pairsNext?.();
  const last = s.week + (two ? 1 : 0);
  const pending = s.player.position && s.player.position !== 'mp' ? [] : s.house.pendingVotes.filter((v) => !v.playerVote && v.week <= last);
  const qpLeft = (() => { try { return (g().live('qp').weeks || []).filter((w) => !w.done && w.week <= last).map((w) => ({ ...w, sc: g().live('qp', w.week) })).filter((w) => w.sc.sitting && w.sc.floor); } catch { return []; } })();
  const slips = (s.inbox.slips || []).filter((x) => !x.answered && x.lapseWeek === s.week);
  const plan = d.hours.plan || [];
  const fixed = (d.hours.fixed || []).filter((f) => f.accepted);
  return `<section class="ui-endweek pr-endturn">${art.plate('hill-night', { ratio: '4:1', className: 'pr-endturn-band', eager: true, sizes: '(max-width: 760px) 100vw, 800px' })}<header class="ui-pagehead"><h1>End the turn</h1><p>${esc(turnOfLabel(s.week))}</p></header>
  <div class="pr-checksheet g-stock stock--bond">
  <h2 class="pr-check-h">The plan</h2>
  <ul class="pr-ticks">${[...fixed.map((f) => `<li><span aria-hidden="true">✓</span>${esc(f.label)} <i>${f.hours} h</i></li>`), ...plan.map((a) => `<li><span aria-hidden="true">✓</span>${esc(a.label)} <i>${a.hours} h</i></li>`)].join('') || '<li class="is-none">Nothing planned. The hours become rest.</li>'}</ul>
  <h2 class="pr-check-h">Still open</h2>
  <ul class="ui-checklist">
    <li class="${left > 0 ? 'is-warn' : 'is-ok'}">${left > 0 ? `${left} hours unplanned. They become rest.` : 'Every hour is spoken for.'}</li>
    ${pending.map((v) => { const l = partyLine(s, v); return `<li class="is-warn" data-line="${esc(l)}" data-week="${v.week}">You have not decided your vote on <a href="#vote/${esc(v.id)}">${esc(v.motion)}</a>${v.day != null ? ` (${esc(dayLabel(v.week, v.day))})` : ''}. ${l === 'free' ? 'It is a free vote: with no decision you are recorded as abstaining.' : l === 'abstain' ? 'The whip\'s line is to abstain; with no decision you stay in your seat.' : `The whip's line is ${l === 'yea' ? 'Yea' : 'Nay'}; with no decision you vote with it.`}</li>`; }).join('')}
    ${qpLeft.map((w) => `<li class="is-warn" data-qp="${w.week}">You have not taken your turn in <a href="${esc(w.href)}">Question Period on ${esc(dayLabel(w.week, w.day))}</a>${w.week > s.week ? ', next week' : ''}. Without you the hour goes on as it would.</li>`).join('')}
    ${slips.map((x) => `<li class="is-warn">${esc(slipFrom(x)?.name || 'Someone')}'s message lapses this turn.</li>`).join('')}
  </ul></div>
  <p class="ui-help">While the turn is written up you can watch it happen, read the wire, and play the whip’s count.</p>
  <div class="ui-endbar"><a class="pr-textlink" href="#office">Back to the office</a><button type="button" class="ui-btn" data-action="commit-week">End the turn</button></div></section>`;
}
async function commitWeek(hold = false) {
  if (S.busy) return;
  S.busy = true;
  const two = !hold && g().pairsNext?.({ hold });
  const wait = openWaiting({ kicker: turnOfLabel(st().week), title: two ? 'The fortnight is being written' : 'The week is being written', sub: 'The House sits, the Gallery files, the papers go to press.', readyText: 'The papers are on your desk.', goLabel: 'Read the wrap ›' });
  try {
    try { freezeWeek(); } catch { /* the forum keeps what it can */ }
    const wrap = await g().endWeek({ hold, onProgress: (p) => wait.progress(p) });
    touch();
    wait.ready(() => { location.hash = `#wrap/${wrap.week}`; });
  } catch (e) { wait.close(); toast(`The week did not close: ${esc(e.message)}`, { kind: 'error' }); }
  finally { S.busy = false; }
}

export function mount(root) {
  const rq = root.querySelector('input[data-rp-q]');
  rq?.addEventListener('input', () => { RP.q = rq.value; clearTimeout(rq._t); rq._t = setTimeout(() => { S.keepScroll = true; S.render(); const n = document.querySelector('input[data-rp-q]'); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch { /* not text */ } } }, 250); });
  const sel = root.querySelector('select[data-action="plan-add"]');
  sel?.addEventListener('change', () => {
    const id = sel.value;
    if (!id) return;
    const d = g().view('desk');
    const A = ACTIVITIES[id];
    setPlan([...d.hours.plan, { activityId: id, hours: A.hours[0] }]);
  });
}
export async function onAction(act, el) {
  if (await onAidesAction(act, el)) return true;
  if (act === 'plan-step') { const d = g().view('desk'); setPlan(d.hours.plan.map((a) => (a.activityId === el.dataset.act ? { ...a, hours: Math.round((a.hours + +el.dataset.d) * 10) / 10 } : a))); return true; }
  if (act === 'plan-remove') { const d = g().view('desk'); setPlan(d.hours.plan.filter((a) => a.activityId !== el.dataset.act)); return true; }
  if (act === 'plan-alt') { const r = g().chooseWeek(el.dataset.alt); if (r.ok === false) toast(esc(r.error), { kind: 'warn' }); else { const ps = planState(); if (ps) ps.suggestion = (st().player.hours.suggested || []).map((a) => ({ activityId: a.activityId, hours: a.hours })); touch(); toast(esc(`${r.proposal.label}: on the desk as the suggestion. Nothing is booked.`)); } S.keepScroll = true; S.render(); return true; }
  if (act === 'plan-veto') { g().answerProposal(false); confirmPlan(); touch(); toast('Vetoed. The diary is yours to fill.'); S.keepScroll = true; S.render(); return true; }
  if (act === 'req') { const r = g().handleRequest(el.dataset.id, el.dataset.how); touch(); toast(esc(r.text || r.error || ''), { kind: r.ok && r.status === 'solved' ? 'info' : 'warn' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'spend-standing') { const r = g().spendStanding(el.dataset.id); touch(); toast(esc(r.text || r.error || ''), { kind: r.ok ? 'info' : 'warn' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'appear') { const topic = document.querySelector('[data-appear-topic]')?.value || ''; const r = g().holdAppearance(el.dataset.kind, { topic }); touch(); toast(esc(r.text || r.error || ''), { kind: r.ok ? 'info' : 'warn' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'work') { const topic = document.querySelector('[data-work-topic]')?.value || ''; const r = g().doWork(el.dataset.id, { topic, option: el.dataset.opt || null }); touch(); toast(esc(r.ok ? `${(String(r.narration || '').match(/^[^.!?]{12,200}[.!?]/) || [r.band === 'strong' ? 'It went very well.' : r.band === 'fine' ? 'It went well enough.' : 'It went badly.'])[0]} ${fxText(r.effects)}. The account is on this page.` : r.error || ''), { kind: r.ok && r.band !== 'rough' ? 'info' : 'warn' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'int-find') { S.intFind = (document.querySelector('[data-int-find]')?.value || '').trim() || null; S.keepScroll = true; S.render(); return true; }
  if (act === 'int-find-clear') { S.intFind = null; S.keepScroll = true; S.render(); return true; }
  if (act === 'cover') { const r = g().coverEvent(el.dataset.id); touch(); toast(esc(r.ok ? `You came away with ${r.got}. ${fxText(r.effects)}. The account is in your notebook below.` : r.error || ''), { kind: r.ok ? 'info' : 'warn' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'interview') { const r = g().pressInterview(document.querySelector('[data-int-npc]')?.value, document.querySelector('[data-int-topic]')?.value || ''); touch(); if (r.ok) { location.hash = `#pm/${r.threadId}`; } else { toast(esc(r.error || ''), { kind: 'warn' }); S.keepScroll = true; S.render(); } return true; }
  if (act === 'rp-pick') { RP.id = el.value; S.keepScroll = true; S.render(); return true; }
  if (act === 'rp-prov') { RP.prov = el.dataset.prov; RP.q = ''; S.keepScroll = true; S.render(); return true; }
  if (act === 'riding-choose') { const r = g().chooseRiding(RP.id); if (r.ok) Object.assign(RP, { prov: null, q: '', id: null }); touch(); toast(esc(r.text || r.error || ''), { kind: r.ok ? 'info' : 'warn' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'lobby-go') { const sel = document.querySelector(`[data-lobby-target="${el.dataset.client}"]`); const r = g().lobbyApproach({ clientId: el.dataset.client, target: sel?.value, pitch: el.dataset.pitch }); touch(); S.lobbyTold = r.ok ? `${r.text} ${fxText(r.effects)}` : null; toast(esc(r.ok ? r.text : r.error || ''), { kind: r.ok && (r.outcome === 'agreed' || r.delivered) ? 'info' : 'warn', ms: 7000 }); S.keepScroll = true; S.render(); return true; }
  if (act === 'lobby') { const r = g().answerLobbyist(el.dataset.id, el.dataset.how); touch(); toast(esc(r.text || r.error || '')); S.keepScroll = true; S.render(); return true; }
  if (act === 'quest') { const r = g().takeQuest(el.dataset.id); touch(); toast(esc(r.text || r.error || '')); S.keepScroll = true; S.render(); return true; }
  if (act === 'staff-open') { g().openHiring(el.dataset.role); touch(); S.keepScroll = true; S.render(); return true; }
  if (act === 'staff-hire') { const r = g().hireStaff(el.dataset.role, el.dataset.id); touch(); toast(esc(r.text || r.error || '')); S.keepScroll = true; S.render(); return true; }
  if (act === 'staff-fire') { if (!(await confirmDialog({ title: 'Let this staffer go?', body: 'The desk stays empty until you hire someone else.', confirm: 'Let them go', cancel: 'Keep them', danger: true }))) return true; const r = g().fireStaff(el.dataset.role); touch(); toast(esc(r.text || r.error || '')); S.keepScroll = true; S.render(); return true; }
  if (act === 'staff-focus') { const r = g().staffFocus(el.dataset.role, el.dataset.focus); touch(); toast(esc(r.text || r.error || '')); S.keepScroll = true; S.render(); return true; }
  if (act === 'staff-manage') { const r = g().manageStaff(el.dataset.role, el.dataset.how); touch(); toast(esc(r.text || r.error || '')); S.keepScroll = true; S.render(); return true; }
  if (act === 'plan-take' || act === 'plan-take-edit') { const r = takeSuggestion(); if (r.work?.length) toast(esc(`Done as proposed: ${r.work.filter((w) => w.ok).map((w) => (g().office().work.find((x) => x.id === w.id)?.label || w.id)).join('; ') || 'nothing (no hours left)'}. The accounts are under "Before the writ".`)); if (r.ok !== false) g().office().proposal && (st().player.office.proposal.status = 'accepted'); if (act === 'plan-take-edit' && r.ok !== false) toast('On the desk: change any line with − and +, or drop it.'); if (r.ok === false) toast(esc((r.errors || []).join(' ')), { kind: 'warn' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'plan-clear') { setPlan([]); return true; }
  if (act === 'invite') { g().acceptBlock(el.dataset.block, el.dataset.yes === '1'); confirmPlan(); touch(); S.keepScroll = true; S.render(); return true; }
  if (act === 'preset') { const r = g().applyPreset(el.dataset.preset); if (r?.ok !== false) confirmPlan(); touch(); if (r && r.ok === false) toast(esc((r.errors || []).join(' ')), { kind: 'warn' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'slip') {
    const r = g().answerSlip(el.dataset.slip, el.dataset.opt);
    touch();
    if (!r.ok) toast(esc(r.error || 'Not now.'), { kind: 'warn' });
    if (r.threadId) { location.hash = `#pm/${r.threadId}`; return true; }
    S.keepScroll = true; S.render(); return true;
  }
  if (act === 'card-free') { const r = g().playCardFreeing(el.dataset.card, el.dataset.choice); touch(); const cut = (r?.freed?.trimmed || []).map((t) => `${t.label} ${t.from} → ${t.to} h`).join('; '); toast(esc(r?.ok === false ? r.error : `Done. Taken from the plan: ${cut || 'nothing'}.`), { kind: r?.ok === false ? 'warn' : 'info' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'card') { const r = g().playCard(el.dataset.card, el.dataset.choice); touch(); toast(esc(r?.text || r?.result || (r?.ok === false ? r.error || 'You cannot do that now.' : 'Done.')), { kind: r?.ok === false ? 'warn' : 'info' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'card-discard') { g().discardCard(el.dataset.card); touch(); S.keepScroll = true; S.render(); return true; }
  if (act === 'storylet') { const r = g().respondStorylet(el.dataset.id, el.dataset.choice); touch(); toast(esc(r?.text || 'Noted.')); S.keepScroll = true; S.render(); return true; }
  if (act === 'arc') { const r = g().startArc(el.dataset.arc); touch(); toast(esc(r?.ok === false ? r.error || 'Not now.' : `Under way: ${r?.title || 'the project'}.`), { kind: r?.ok === false ? 'warn' : 'info' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'commit-week') { await commitWeek(false); return true; }
  if (act === 'hold-week') { location.hash = '#office/end'; return true; }
  return false;
}
// ------------------------------------------------------------------------------------------------ the MP's office
const pathWord = (p) => meterWord(p);
const fxAmt = (e) => (/^money\./.test(e.path) ? `${e.amount > 0 ? '+' : '−'}$${Math.abs(Math.round(e.amount)).toLocaleString('en-CA')}` : `${e.amount > 0 ? '+' : '−'}${Math.abs(e.amount)}`);
const fxText = (fx) => { const t = (fx || []).filter((e) => e.amount).map((e) => `${pathWord(e.path)} ${fxAmt(e)}`).join(', '); return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Nothing moved'; };
// a card's choice shows what it costs in hours; when the plan has taken them, the button waits and a second one frees
// the hours from the plan (the lowest rows first) and does it, in one click
function cardChoice(c, ch, left) {
  const h = Number(ch.hours) || 0;
  const cost = h ? ` <span class="ui-chip ui-chip--hours" data-card-hours>${h} h</span>` : ' <span class="ui-chip ui-chip--hours">no hours</span>';
  if (!h || h <= left + 1e-9) return `<button type="button" class="ui-btn ui-btn--small" data-action="card" data-card="${esc(c.cardId)}" data-choice="${esc(ch.id)}">${esc(ch.label)}${cost}</button>`;
  const short = Math.ceil((h - left) * 2) / 2;
  return `<span class="ui-card-short"><button type="button" class="ui-btn ui-btn--small" disabled title="${esc(`Needs ${h} free hours; ${left} h are left this week`)}" data-action="card" data-card="${esc(c.cardId)}" data-choice="${esc(ch.id)}">${esc(ch.label)}${cost}</button><button type="button" class="ui-btn ui-btn--small ui-btn--gold" data-action="card-free" data-card="${esc(c.cardId)}" data-choice="${esc(ch.id)}">Free ${short} h from your plan and do it</button></span>`;
}
function propWhy() {
  const pr = g().office().proposal;
  if (!pr?.why?.length) return '';
  const head = pr.why.slice(0, 3), rest = pr.why.slice(3);
  const alts = (pr.alts || []).filter((a) => a.plan?.length);
  return `${pr.label ? `<p class="ui-kicker" data-prop-label>${esc(pr.label)}</p>` : ''}<ul class="ui-dim ui-prop-why">${head.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>${rest.length ? `<details class="ui-prop-more"><summary>The rest of the week (${rest.length} more)</summary><ul class="ui-dim ui-prop-why">${rest.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></details>` : ''}${alts.length ? `<p class="ui-prop-alts" role="group" aria-label="Other weeks the staff would build"><span>Or another week:</span> ${alts.map((a) => `<button type="button" class="ui-pill" data-action="plan-alt" data-alt="${esc(a.id)}">${esc(a.label)} (${Math.round(a.hours)} h)</button>`).join(' ')}</p>` : ''}`;
}
// Choosing a riding later: the builder's picker (province pills, search, holders as the House stands now, closed
// seats disabled with the reason) and a one-line preview of the consequence before the button.
const RP = { prov: null, q: '', id: null };
function ridingPickerPanel(o) {
  const all = g().ridingChoices();
  const PROV = ['NL', 'PE', 'NS', 'NB', 'QC', 'ON', 'MB', 'SK', 'AB', 'BC', 'YT', 'NT'].filter((k) => all[k]);
  const prov = RP.prov || (all[st().player.home?.prov] ? st().player.home.prov : 'ON');
  const q = RP.q.trim().toLowerCase();
  const list = (q ? Object.values(all).flat() : all[prov] || []).filter((r) => !q || r.name.toLowerCase().includes(q)).slice(0, 60);
  const pick = RP.id ? Object.values(all).flat().find((r) => r.id === RP.id && !r.closed) : null;
  const row = (r) => `<li class="${RP.id === r.id ? 'is-on' : ''}${r.closed ? ' is-locked' : ''}"><label><input type="radio" name="office-riding" value="${esc(r.id)}" data-action="rp-pick" ${RP.id === r.id ? 'checked' : ''} ${r.closed ? 'disabled' : ''}><b>${esc(r.name)}</b><span>${esc(r.prov)} · ${r.holderParty ? `held by ${esc(r.holderName || 'a member')} (${esc(partyTag(r.holderParty))})` : 'no member now'}</span>${r.closed ? `<span class="ui-held">${esc(r.closed)}</span>` : ''}</label></li>`;
  return `<section class="ui-panel ui-rpick"><h2>${art.icon('map', { size: 20 })} Choose your riding</h2><p class="ui-help">You have no riding. No cases arrive, no association meets, and nothing you do builds standing at home until you choose one. ${o.position === 'candidate' ? 'A candidate needs a riding to contest: a seat another party holds, or your own party\'s nomination where the party allows it.' : 'Pick the place you call home when you are ready; it is optional.'}</p>
  <div class="ui-pills" role="group" aria-label="Province">${PROV.map((k) => `<button type="button" class="ui-pill${k === prov && !q ? ' is-on' : ''}" data-action="rp-prov" data-prov="${k}">${k}</button>`).join('')}</div>
  <label class="ui-field"><span>Search every riding</span><input type="search" value="${esc(RP.q)}" data-rp-q placeholder="Riding name"></label>
  <ul class="ui-rlist">${list.map(row).join('') || '<li class="ui-dim">No ridings match.</li>'}</ul>
  ${pick ? `<p class="ui-rp-preview" data-rp-preview><b>${esc(pick.name)}:</b> ${esc(pick.preview)}</p>` : '<p class="ui-dim">Pick a riding to see what it means.</p>'}
  <button type="button" class="ui-btn ui-btn--gold" data-action="riding-choose"${pick ? '' : ' disabled'}>Make it my riding</button></section>`;
}
function officePanels() {
  const o = g().office();
  const out = [];
  const doing = []; // 'Be seen' and the people at the door go in the Do-something drawer
  // a reporter has no riding to choose: the Gallery is the beat
  // a senator sits for a province, never a riding
  if (o.ridingDeferred && o.position !== 'media' && o.position !== 'senator') {
    out.push(ridingPickerPanel(o));
  }
  if (o.press) {
    const P = o.press;
    out.push(`<section class="ui-panel"><h2>${art.icon('newspaper', { size: 20 })} ${esc(/^the /i.test(P.outlet) ? P.outlet.replace(/^the/i, "The") : `The ${P.outlet}`)} desk <span class="ap-press"><b>PRESS</b></span></h2><p class="ui-help">You belong to no party room. Cover what happens, interview anyone in any party, then file a story or a column from "Write something".</p>
    <h3>Cover an event</h3><div class="ui-tray-acts">${P.events.map((e) => `<button type="button" class="ui-btn ui-btn--small" data-action="cover" data-id="${esc(e.id)}" ${e.done ? 'disabled title="Covered this week"' : ''}>${esc(e.label)} · ${e.hours} h</button>`).join('')}</div>
    <h3>Interview someone, on the record</h3><label class="ui-field"><span>Find anyone by name (leaders, members, candidates past and present)</span><input type="search" data-int-find value="${esc(S.intFind || '')}" placeholder="Broadbent, Bégin, a candidate…"></label><button type="button" class="ui-btn ui-btn--small" data-action="int-find">Find</button>${S.intFind ? ` <button type="button" class="ui-btn ui-btn--small" data-action="int-find-clear">Back to the usual list</button>` : ''}${S.intFind && !intSources(P).length ? `<p class="ui-dim">Nobody called “${esc(S.intFind)}” is on file. The usual list is shown.</p>` : ''}<label class="ui-field"><span>Who</span><select data-int-npc>${(intSources(P).length ? intSources(P) : P.sources).map((n) => `<option value="${esc(n.id)}">${esc(n.name)}${n.party ? ` (${esc(partyTag(n.party))})` : ''}${n.note ? ` · ${esc(n.note)}` : n.minister ? ' · minister' : ''}</option>`).join('')}</select></label><label class="ui-field"><span>About what?</span><input type="text" data-int-topic maxlength="80" placeholder="The budget, the leadership, the plant closing…"></label><button type="button" class="ui-btn ui-btn--gold" data-action="interview">Call them</button>
    ${P.filed.length ? `<h3>What you covered</h3><ul class="ui-reqs">${P.filed.map((f) => `<li class="ui-req"><b>Week ${f.week}:</b> ${f.threadId ? `<a href="#pm/${esc(f.threadId)}">${esc(f.label)}</a>` : esc(f.label)}${f.narration ? `<p>${esc(f.narration)}</p>` : f.got ? `: ${esc(f.got)}` : ''}</li>`).join('')}</ul>` : ''}
    <h3>Your notebook</h3>${P.notebook.length ? `<ul class="ui-reqs">${P.notebook.map((q) => `<li class="ui-req"><b>${esc(q.name)}</b> <span class="ui-chip">${q.background ? 'on background' : q.declined ? 'declined' : 'on the record'}</span> <span class="ui-dim">week ${q.week} · ${esc(q.topic)}${q.used?.length ? ' · used in a piece' : ''}</span><p>“${esc(q.text)}”</p></li>`).join('')}</ul><a class="ui-btn ui-btn--gold" href="#compose/columns/news_story">Write the story ›</a>` : '<p class="ui-empty">Nothing yet. What an interviewee tells you is saved here, quote by quote.</p>'}
    <p class="ui-help">${esc(P.editor.name)}, ${esc(P.editor.title)}, reads every story and column before it runs.</p></section>`);
  }
  const PREPW = { team: 'team', chest: 'war chest', captains: 'poll captains', members: 'members', debate: 'radio', casework: 'casework' };
  const prepLine = o.prep ? `<p class="ui-candprep" data-cand-prep><b>${esc(o.prep.stakes.word)}</b> Ready for the day: ${o.prep.pts ? `+${o.prep.pts.toFixed(1)} points on your share` : 'nothing yet'}${Object.keys(o.prep.done).filter((k) => k !== 'ridingId').length ? ` (${Object.entries(o.prep.done).filter(([k]) => k !== 'ridingId').map(([k, v]) => `${PREPW[k] || k} ${Math.min(4, v).toFixed(1)}/4`).join(', ')})` : ''}.</p>` : '';
  if (o.work.length) out.push(`<section class="ui-panel"><h2>${art.icon('star', { size: 20 })} ${o.position === 'candidate' ? 'Before the writ' : 'Your own work'}</h2><p class="ui-help">${o.position === 'candidate' ? 'A candidate\'s work while waiting: what is built now shows on the day. Hours come off this week; each once a week. Your staff\'s proposal puts some of it in the week.' : 'Things only someone in your position can do. Hours come off this week; each once a week.'}</p>${prepLine}<label class="ui-field"><span>On what? (optional)</span><input type="text" data-work-topic maxlength="60"></label><ul class="ui-reqs">${o.work.map((w) => `<li class="ui-req"><b>${esc(w.label)}</b> <span class="ui-dim">${w.hours} h${w.cost ? ` · $${w.cost}` : ''}</span><p>${esc(w.note)}</p>${w.told ? `<blockquote class="ui-told"><p>${esc(w.told)}</p></blockquote>` : ''}${w.available === false ? `<p class="ui-dim">${art.icon('lock', { size: 12 })} ${esc(w.why || 'Not open this week.')}</p>` : w.options?.length && !w.done ? `<ul class="ui-work-opts" data-work-opts="${esc(w.id)}">${w.options.map((x) => `<li><button type="button" class="ui-btn ui-btn--small" data-action="work" data-id="${esc(w.id)}" data-opt="${esc(x.id)}">${esc(x.label)}</button> <span class="ui-dim">${esc(x.preview)}</span></li>`).join('')}</ul>` : `<button type="button" class="ui-btn ui-btn--small" data-action="work" data-id="${esc(w.id)}" ${w.done ? 'disabled title="Done this week"' : ''}>${w.done ? 'Done this week' : 'Do it'}</button>`}</li>`).join('')}</ul></section>`);
  if (o.files) out.push(filesPanel(o.files, o.fileNews || []));
  if (!o.hasOffice && Object.keys(o.roles || {}).length) out.push(`<section class="ui-panel" data-crew><h2>${art.icon('lamp', { size: 20 })} Your staff</h2><ul>${Object.keys(o.roles).map((k) => { const s = o.staff[k]; return `<li><b>${esc(o.roles[k].label)}</b>: ${s ? `${esc(s.name)} <span class="ui-dim">(skill ${s.skill}/5, ${esc(String(o.roles[k].focuses[s.focus] || s.focus).split(':')[0])}, morale ${Math.round(s.morale)})</span>` : '<i>vacant</i>'}</li>`; }).join('')}</ul><a href="#office/staff">Staff and hiring ›</a></section>`);
  if (o.hasOffice) {
    const staff = ['riding', 'hill'].map((k) => { const s = o.staff[k]; return `<li><b>${esc(o.roles[k].label)}</b>: ${s ? `${esc(s.name)} <span class="ui-dim">(skill ${s.skill}/5, ${esc(s.focus.replace('_', ' '))}, morale ${Math.round(s.morale)})</span>` : '<i>vacant</i>'}</li>`; }).join('');
    const reqs = o.requests.map((q) => `<li class="ui-req pr-case g-stock stock--manila"><b>${esc(q.subject)}</b><p>${esc(q.text)}</p><p class="ui-dim">Answer by week ${q.due}. Stakes ${'●'.repeat(q.stakes)}</p>${q.aide?.held ? heldNote({ by: q.aide.name, title: q.aide.title, text: q.aide.text }) : ''}<div class="ui-tray-acts">${Object.entries(o.handle).map(([k, h]) => `<button type="button" class="ui-btn ui-btn--small" data-action="req" data-id="${esc(q.id)}" data-how="${k}" title="${esc(h.note)}">${esc(h.label)}${h.hours ? ` (${h.hours} h)` : ''}</button>`).join('')}</div></li>`).join('');
    out.push(`<details class="pr-fold" data-constituency><summary><span class="pr-fold-k">The constituency office</span><span class="pr-fold-sub">${o.requests.length ? plural(o.requests.length, 'constituent') + ' at the door' : 'Nobody at the door'} · your two staffers</span></summary><section class="ui-panel"><h2>${art.icon('lamp', { size: 20 })} The constituency office</h2><p class="ui-help">Home is ${esc(o.travel.hours)} h from the Hill each way. ${esc(o.travel.note)}</p><ul>${staff}</ul><a href="#office/staff">Staff and hiring ›</a>
    <h3>Constituents at the door</h3>${reqs ? `<ul class="ui-reqs">${reqs}</ul>` : '<p class="ui-empty">Nobody waiting this week.</p>'}${o.recent.length ? `<h3>Lately</h3><ul class="ui-reqs">${o.recent.map((r) => `<li class="ui-req"><b>${esc(r.subject)}</b> <span class="ui-chip">${esc(r.status)}</span>${r.by ? ` <span class="ui-dim">handled by ${esc(r.by)}, your ${esc(r.title || 'aide')}</span>` : ''}${r.reply ? `<details class="ui-away-reply"><summary>Read the letter that went out</summary><blockquote class="ui-away-sent"><p>${esc(r.reply)}</p><cite>Sent in your name by ${esc(r.by)}</cite></blockquote></details>` : ''}</li>`).join('')}</ul>` : ''}</section></details>`);
  }
  if (o.standing) {
    const st = o.standing;
    const tests = st.tests.length ? `<ul class="ui-list">${st.tests.map((t) => `<li>Week ${t.week}: ${esc({ card_test_plant: 'the plant closing', card_test_scandal: 'a scandal in the association', card_test_rival: 'your old opponent organising' }[t.id] || 'a test at home')} cost ${t.hit} points of standing.</li>`).join('')}</ul>` : '';
    out.push(`<details class="pr-fold" data-standing-fold><summary><span class="pr-fold-k">Your standing at home: ${st.local}</span><span class="pr-fold-sub">Spend it where the party will see it</span></summary><section class="ui-panel" data-standing><h2>${art.icon('people', { size: 20 })} Your standing at home: ${st.local}</h2><p class="ui-help">High standing is tested, and it can be spent: from ${st.min} up, lend it where the party will see it. Each costs standing and hours.</p>${tests}<div class="ui-tray-acts">${st.options.map((x) => `<button type="button" class="ui-btn ui-btn--small" data-action="spend-standing" data-id="${esc(x.id)}" title="${esc(x.why || x.note)}" ${x.ready ? '' : 'disabled'}>${esc(x.label)} · ${x.hours} h · ${x.local} local</button>`).join('')}</div></section></details>`);
  }
  if (o.appearances.length) doing.push(`<section class="ui-panel"><h2>${art.icon('microphone', { size: 20 })} Be seen in public</h2><p class="ui-help">Hours come off this week. Reporters may not come; a good room still counts at home.</p><label class="ui-field"><span>On what?</span><input type="text" data-appear-topic maxlength="60" placeholder="The plant, the bridge, interest rates…"></label><div class="ui-tray-acts">${o.appearances.map((a) => a.writes ? `<a class="ui-btn ui-btn--small" href="#compose/columns/op_ed" title="${esc(a.note)}">${esc(a.label)}</a>` : `<button type="button" class="ui-btn ui-btn--small" data-action="appear" data-kind="${esc(a.id)}" title="${esc(a.note)}" ${a.done ? 'disabled' : ''}>${esc(a.label)} · ${a.hours} h${a.cost ? ` · $${a.cost}` : ''}</button>`).join('')}</div></section>`);
  if (o.lobby.book) out.push(lobbyBookPanel(o.lobby.book));
  if (o.lobby.open.length || o.lobby.ledger.length) {
    const HOW = { agree: 'agreed', listen: 'heard them out', refuse: 'refused', agreed: 'they agreed', heard: 'they heard you out', refused: 'they refused', soured: 'they took it badly', delivered: 'delivered', lost: 'client lost' };
    const open = o.lobby.open.map((a) => a.kind === 'inbound'
      ? `<div class="ui-req pr-calling g-stock stock--bond"><b>${a.npcId ? `<a href="#person/${esc(a.npcId)}">${esc(a.name)}</a>` : esc(a.name)}</b>, ${esc(a.firm)} <span class="ui-chip">comes to you</span><p>“${esc(a.ask)}”</p><p class="ui-dim">In it for you: ${esc(a.offer)}. It touches your client, ${esc(a.client)}.</p><div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--small" data-action="lobby" data-id="${esc(a.id)}" data-how="agree">Say yes</button><button type="button" class="ui-btn ui-btn--small" data-action="lobby" data-id="${esc(a.id)}" data-how="listen">Think about it</button><button type="button" class="ui-btn ui-btn--small" data-action="lobby" data-id="${esc(a.id)}" data-how="refuse">Say no</button></div></div>`
      : `<div class="ui-req pr-calling g-stock stock--bond"><b>${a.npcId ? `<a href="#person/${esc(a.npcId)}">${esc(a.name)}</a>` : esc(a.name)}</b>, ${esc(a.firm)}, for ${esc(a.client)}<p>Wants you to: ${esc(lowerKeep(a.ask))}. Offers: ${esc(a.offer)}.</p>${a.aide?.held ? heldNote({ by: a.aide.name, title: a.aide.title, text: a.aide.text }) : ''}<div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--small" data-action="lobby" data-id="${esc(a.id)}" data-how="agree">${o.position === 'media' ? 'Take it, on background (they will expect a story)' : 'Agree (a promise you must keep)'}</button><button type="button" class="ui-btn ui-btn--small" data-action="lobby" data-id="${esc(a.id)}" data-how="listen">Hear them out</button><button type="button" class="ui-btn ui-btn--small" data-action="lobby" data-id="${esc(a.id)}" data-how="refuse">Refuse the meeting</button></div></div>`).join('');
    const ledger = o.lobby.ledger.map((l) => `<li><b>Week ${l.week}</b> · ${l.dir === 'out' ? 'you went to' : 'came to you:'} ${esc(l.name)}${l.role ? ` <span class="ui-dim">(${esc(l.role)})</span>` : ''} for ${esc(l.client)}: ${esc(lowerKeep(l.ask))}. <b>${esc(HOW[l.how] || l.how)}</b>${l.effects?.length ? `: ${esc(fxText(l.effects))}` : ''}${l.note ? `; ${esc(l.note)}` : ''}${l.progress != null && l.dir === 'out' ? ` <span class="ui-dim">(file at ${l.progress} of 3)</span>` : ''}</li>`).join('');
    doing.push(`<section class="ui-panel pr-lobby"><h2>${art.icon('handshake', { size: 20 })} ${o.lobby.book ? 'People who want something from you' : o.position === 'media' ? 'Lobbyists with something to show you' : 'Lobbyists'}</h2>${open || '<p class="ui-empty">Nobody at the door this week.</p>'}${ledger ? `<h3>Influence ledger</h3><p class="ui-help">Every dealing, who asked whom for what, and what it moved.</p><ul class="ui-ledger-told">${ledger}</ul>` : ''}</section>`);
  }
  // your standing with parties (member, suspended, independent), and the way to the Party page
  { const pp = partyPanel(); if (pp) out.push(pp); }
  if (o.quests.length || o.questOffers.length || o.questsDone.length) out.push(`<details class="pr-fold" data-quests><summary><span class="pr-fold-k">Side quests and promises</span><span class="pr-fold-sub">${[o.quests.length ? plural(o.quests.length, 'under way', 'under way') : '', o.questOffers.length ? `${o.questOffers.length} on offer` : ''].filter(Boolean).join(', ') || 'Done and dusted'}</span></summary><section class="ui-panel"><h2>${art.icon('star', { size: 20 })} Side quests and promises</h2>${o.quests.map((q) => `<div class="ui-req"><b>${esc(q.title)}</b>${q.commitment ? ' <span class="ui-chip">a promise</span>' : ''} <span class="ui-dim">due week ${q.due}</span><p>${esc(q.text)}</p><ul>${q.steps.map((s) => `<li>${s.done >= s.times ? '✓' : '○'} ${esc(s.label || ACTIVITIES[s.activity]?.label || s.activity.replace(/_/g, ' '))}: ${s.done}/${s.times}</li>`).join('')}</ul></div>`).join('')}${o.questOffers.map((q) => `<div class="ui-req"><b>${esc(q.title)}</b> <span class="ui-dim">${q.weeks} weeks</span><p>${esc(q.text)}</p>${(q.steps || []).length ? `<p class="ui-dim">${q.steps.map((s) => `${esc(s.label)}${s.times > 1 ? ` ×${s.times}` : ''}`).join(' · ')}</p>` : ''}<button type="button" class="ui-btn ui-btn--small" data-action="quest" data-id="${esc(q.id)}">Take it on</button></div>`).join('')}${o.questsDone.length ? `<p class="ui-dim">${o.questsDone.map((q) => `${esc(q.title)}: ${q.status === 'done' ? 'delivered' : q.status === 'lapsed' ? 'set aside (no longer yours to do)' : 'fell through'}`).join('; ')}</p>` : ''}</section></details>`);
  return { main: out.join(''), doing: doing.join(''), mainList: out, doingList: doing };
}
// The running files of a position (posfiles.js): the council and its agenda, the legislature and its bills, the
// locals and their contracts, the company and its tables, the principal and the national director's numbers.
function filesPanel(v, news) {
  const li = (a) => a.map((x) => `<li>${x}</li>`).join('');
  const head = (t, sub) => `<section class="ui-panel ui-files" data-files="${esc(v.position)}"><h2>${art.icon('scroll', { size: 20 })} ${esc(t)}</h2>${sub ? `<p class="ui-help">${esc(sub)}</p>` : ''}${news.length ? `<ul class="ui-list">${li(news.map((x) => esc(x)))}</ul>` : ''}`;
  if (v.position === 'staffer' || v.position === 'organiser') {
    const pr = v.principal;
    const body = v.position === 'staffer' ? `<p>${v.qpBooks} Question Period book${v.qpBooks === 1 ? '' : 's'} drafted; ${v.leaks} story${v.leaks === 1 ? '' : 'ies'} placed or killed.</p>` : `<p>${v.signed} of ${v.target} new members signed · ${v.captains} poll captains trained · ${v.delegates} delegates pledged.</p>${v.nominations.length ? `<h3>Nominations</h3><ul class="ui-list">${li(v.nominations.map((n) => `${esc(n.riding || '')}: ${esc(n.who)} <span class="ui-chip">${esc(n.status === 'found' ? 'found, meeting to call' : 'nominated')}</span>`))}</ul>` : ''}`;
    return `${head(v.position === 'staffer' ? `Your principal: ${pr?.name || 'none'}` : `The national director: ${pr?.name || 'none'}`, pr ? `${pr.name}, ${pr.title}. What you do for them shows in their regard: ${Math.round(pr.regard)} (−100 to 100).` : '')}${pr ? `<p><a href="#person/${esc(pr.id)}">${esc(pr.name)}'s card ›</a></p>` : ''}${body}</section>`;
  }
  if (v.position === 'mayor') {
    const el = v.election;
    return `${head(`${v.place}: council, agenda, grant and budget`, `Council meets every second week (next: week ${v.nextMeeting}). ${el.lost ? 'You lost the last election.' : `The municipal election is in ${Math.max(0, el.weeksLeft)} weeks; ${el.rival} is expected to run against you.`}`)}
    <h3>Council</h3><ul class="ui-list" data-council>${li(v.council.map((m) => `Ward ${m.ward}: <b>${esc(m.name)}</b> <span class="ui-chip">${esc(m.lean)}</span>`))}</ul>
    <h3>The agenda</h3><ul class="ui-list">${li(v.agenda.map((b) => `${esc(b.title)} <span class="ui-dim">${esc(b.stage)}</span>`))}</ul>
    <h3>The grant</h3><p>${esc(v.grant.project)}, $${esc(v.grant.amount)} million under ${esc(v.grant.program)}: <b>${esc(v.grant.stageWord)}</b>.</p>
    <h3>The budget</h3><p>${v.budget.stage === 'adopted' && v.budget.adoptedYear ? `The ${esc(v.budget.adoptedYear)} budget is adopted: mill rate ${esc(v.budget.millRate)}${v.budget.shortfall ? `, with $${Number(v.budget.shortfall).toLocaleString('en-CA')} carried forward` : ', balanced'}. The ${esc(v.budget.year)} budget comes to council next autumn.` : `The ${esc(v.budget.year)} budget: mill rate ${esc(v.budget.millRate)}, shortfall $${Number(v.budget.shortfall).toLocaleString('en-CA')} (${esc(v.budget.stage)}).`}</p>
    ${v.minutes.length ? `<h3>Minutes</h3><ul class="ui-list">${li(v.minutes.map((m) => `Week ${m.week}: ${esc(m.text)}`))}</ul>` : ''}${el.weeksLeft <= 5 && !el.lost ? '<a class="ui-btn ui-btn--gold" href="#civic">The campaign ›</a>' : ''}</section>`;
  }
  if (v.position === 'mla') {
    const el = v.election;
    return `${head(`${v.legislature}: the House, your bills, the next election`, `You sit on the ${v.side} side. The government holds ${v.seats.gov} of ${v.total} seats${v.minority ? `: a minority, its footing ${v.survival >= 50 ? 'steady' : v.survival >= 25 ? 'shaky' : 'close to falling'}` : ''}. The province votes in ${Math.max(0, el.weeksLeft)} weeks.`)}
    <h3>Who sits there</h3><ul class="ui-list" data-legislature>${li(v.members.map((m) => `<b>${esc(m.name)}</b>, ${esc(m.role)}`))}</ul>
    <h3>Bills</h3><ul class="ui-list">${li(v.bills.map((b) => `${esc(b.title)}${b.mine ? ' <span class="ui-chip">yours</span>' : ''} <span class="ui-dim">${esc(b.stage)}</span>`))}</ul>
    ${v.questions.length ? `<h3>Your questions</h3><ul class="ui-list">${li(v.questions.map((q) => `Week ${q.week}: ${esc(q.topic)}`))}</ul>` : ''}${el.weeksLeft <= 5 && !el.lost ? '<a class="ui-btn ui-btn--gold" href="#civic">The campaign ›</a>' : ''}</section>`;
  }
  if (v.position === 'union') {
    const ST = { contract: 'under contract', bargaining: 'bargaining', vote: 'strike vote under way', mandate: 'strike mandate', strike: 'ON STRIKE', impasse: 'talks broken off', settled: 'settled' };
    return `${head(`${v.union}: the locals`, `Strike fund: $${Number(v.strikeFund).toLocaleString('en-CA')}. The CLC convention meets in week ${v.clc.week}.`)}<ul class="ui-reqs" data-locals>${v.locals.map((l) => `<li class="ui-req"><b>Local ${l.no}, ${esc(l.town)}</b>: ${esc(l.employer)} · ${Number(l.members).toLocaleString('en-CA')} members <span class="ui-chip">${esc(ST[l.status] || l.status)}</span><p class="ui-dim">${l.status === 'contract' || l.status === 'settled' ? `Contract runs to week ${l.expires}.` : `Offer ${l.offer}% a year against an ask of ${l.ask}%.`}${l.vote ? ` Last strike vote: ${l.vote.yes} per cent yes.` : ''}</p></li>`).join('')}</ul></section>`;
  }
  if (v.position === 'business') {
    const c = v.company, fr = v.fundraising, t = v.trade;
    return `${head(c.name, `${Number(c.employees).toLocaleString('en-CA')} people on the payroll. The board: ${c.board.join(', ')} (${c.mood >= 65 ? 'content' : c.mood >= 40 ? 'watchful' : 'restless'}).`)}<h3>The ${esc(fr.party)} dinner</h3>${art.meter(Math.min(1, fr.sold / Math.max(1, fr.target)), { kind: 'bar', label: `${fr.sold} of ${fr.target} tables sold; dinner in week ${fr.dinnerWeek}` })}<h3>The trade file</h3><p>${esc(t.title)}: <b>${esc(t.stageWord)}</b>.</p></section>`;
  }
  return '';
}
// A lobbyist's book: the clients, what each wants, how far the file has come, and the people to take it to.
function lobbyBookPanel(b) {
  const KIND = { brief: 'scroll', favour: 'handshake', pressure: 'fire', quiet: 'eye' };
  const clients = b.clients.map((c) => {
    const opts = c.targets.map((g) => `<optgroup label="${esc(g.label)}">${g.items.map((i) => `<option value="${esc(i.key)}" ${i.seen ? 'disabled' : ''}>${esc(i.name)} · ${esc(i.role)}${i.fit ? ' ★' : ''}${i.seen ? ' (seen this week)' : ''}</option>`).join('')}</optgroup>`).join('');
    return `<li class="ui-req"><b>${esc(c.name.charAt(0).toUpperCase() + c.name.slice(1))}</b> <span class="ui-dim">want ${esc(c.want)} · success fee $${c.fee.toLocaleString('en-CA')} · ${c.weeksLeft} week${c.weeksLeft === 1 ? '' : 's'} of patience left</span>
    ${art.meter(Math.min(1, c.progress / c.need), { kind: 'bar', label: `The file: ${c.progress} of ${c.need}` })}
    <label class="ui-field"><span>Take it to</span><select data-lobby-target="${esc(c.id)}">${opts}</select></label>
    <div class="ui-tray-acts">${b.pitches.map((p) => `<button type="button" class="ui-btn ui-btn--small" data-action="lobby-go" data-client="${esc(c.id)}" data-pitch="${esc(p.id)}" title="${esc(p.note)}" ${b.left ? '' : 'disabled'}>${art.icon(KIND[p.id] || 'speech', { size: 14 })} ${esc(p.label)} · ${p.hours} h</button>`).join('')}</div>
    ${c.log.length ? `<p class="ui-dim">Lately: ${c.log.map((l) => `${esc(l.name)} (${esc(l.outcome)})`).join('; ')}</p>` : ''}</li>`;
  }).join('');
  return `<section class="ui-panel ui-lobbybook"><h2>${art.icon('scroll', { size: 20 })} Your clients</h2><p class="ui-help">Each client wants one thing from Ottawa. Take the case to the people who decide or who can lean on them: ministers and their executive assistants, senators, members, candidates, the parties' organisers, reporters, provincial members and mayors. ★ marks the office that holds the file. ${b.left} approach${b.left === 1 ? '' : 'es'} left this week.</p>${clients ? `<ul class="ui-reqs">${clients}</ul>` : '<p class="ui-empty">No client on your books this week. Prospects come to a firm with room: one will be in touch within a fortnight. To go and find one now, use <b>Sign a client</b> under "Your own work" below.</p>'}${(b.news || []).map((x) => `<p class="ui-ok">${esc(x.text)}</p>`).join('')}${b.past.length ? `<p class="ui-dim">Past files: ${b.past.map((c) => `${esc(c.name)} (${c.status === 'delivered' ? 'delivered' : 'lost'})`).join('; ')}</p>` : ''}<div data-out="lobby-told"></div></section>`;
}
/** A personnel card: sig, name, five skill pips, morale as the one meter, the pay stub, and what they work on. */
function personnelCard(s, R, k) {
  const pips = `<span class="pr-pips" aria-hidden="true">${Array.from({ length: 5 }, (_, i) => `<i class="${i < s.skill ? 'is-on' : ''}"></i>`).join('')}</span>`;
  const sig = art.face({ id: s.id || `staff_${k}_${s.name}`, name: s.name, kind: 'generated', gender: s.gender || '?', look: s.look || null }, { size: 56, frame: 'card' });
  return `<div class="pr-personnel g-stock stock--bond"><div class="pr-pers-head">${sig}<div><p data-staff-name><b>${esc(s.name)}</b></p><p class="pr-pers-role">${esc(R.label)} · ${esc(String(R.focuses[s.focus] || s.focus).split(':')[0])}</p></div></div>
  <p class="pr-pers-row"><span aria-hidden="true">Skill</span>${pips}<b class="pr-pips-n" aria-hidden="true">${s.skill}/5</b><span class="pr-sr">skill ${s.skill}/5 · Morale ${Math.round(s.morale)}</span></p>${art.meter(Math.max(0, Math.min(1, s.morale / 100)), { kind: 'bar', label: 'Morale', valueText: String(Math.round(s.morale)) })}
  <p class="pr-paystub"><span>Pay</span><b>$${s.salary.toLocaleString('en-CA')}</b><span>a year</span></p></div>`;
}
function staffPage() {
  const o = g().office();
  const keys = Object.keys(o.roles || {});
  if (!keys.length) return `<section class="ui-panel"><p>Nobody works for you in this job.</p><a href="#office">My Office</a></section>`;
  const block = (k) => {
    const s = o.staff[k], R = o.roles[k];
    const apps = (o.applicants[k] || []).map((a) => `<li><b>${esc(a.name)}</b> <span class="ui-dim">skill ${a.skill}/5 · ${esc(R.focuses[a.focus])} · $${a.salary.toLocaleString()}</span> <button type="button" class="ui-btn ui-btn--small" data-action="staff-hire" data-role="${k}" data-id="${esc(a.id)}">Hire</button></li>`).join('');
    const focus = s ? `<div class="ui-pills pr-seg" role="group" aria-label="Focus">${Object.entries(R.focuses).map(([f, line]) => `<button type="button" class="ui-pill${s.focus === f ? ' is-on' : ''}" aria-pressed="${s.focus === f}" data-action="staff-focus" data-role="${k}" data-focus="${esc(f)}" title="${esc(line)}">${esc(line.split(':')[0])}</button>`).join('')}</div>` : '';
    return `<section class="ui-panel" data-staff-role="${esc(k)}"><h2>${esc(R.label)}</h2><p class="ui-help">Works in ${esc(R.where)}.</p>${s ? `${personnelCard(s, R, k)}<h3>What to work on</h3>${focus}<div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--small" data-action="staff-manage" data-role="${k}" data-how="praise">Thank them</button><button type="button" class="ui-btn ui-btn--small" data-action="staff-manage" data-role="${k}" data-how="raise">Give a raise</button><button type="button" class="ui-btn ui-btn--small" data-action="staff-manage" data-role="${k}" data-how="push">Push them harder</button></div><div class="pr-danger"><button type="button" class="ui-btn ui-btn--small pr-btn-danger" data-action="staff-fire" data-role="${k}">Let them go</button></div>` : '<p><i>Vacant.</i></p>'}
    ${apps ? `<h3>Applicants</h3><ul>${apps}</ul>` : `<button type="button" class="ui-btn" data-action="staff-open" data-role="${k}">${s ? 'Look for a replacement' : 'Advertise the job'}</button>`}</section>`;
  };
  const lead = o.hasOffice ? 'Two staffers, hired and managed by you. Both read every written piece before it goes public; the riding staffer works the constituency office; together they propose your week.' : `${keys.length === 2 ? 'Two people work for you' : 'One person works for you'}, hired and managed by you. ${keys.length === 2 ? 'Both read' : 'They read'} every written piece before it goes out, and the ${esc(o.roles[keys[0]].label.toLowerCase())} answers what reaches you while you are busy.`;
  return `<section class="ui-office" data-staff-page="${esc(o.position || '')}"><header class="ui-pagehead"><p class="ui-kicker"><a href="#office">My Office</a></p><h1>Your staff</h1><p>${lead}</p></header>${keys.map(block).join('')}</section>`;
}

/** The riding as a place, small, under the office head: its picture (drawn until one lands) and its name beside it. */
function ridingInset() {
  const p = ridingPicture();
  if (!p) return '';
  return `<div class="pl-inset">${art.plate(p.id, { ratio: '3:2', live: p.live, cut: p.cut, sizes: '200px' })}<p><span class="pl-inset-k">Your riding</span><b class="pl-inset-name">${esc(p.name)}</b></p></div>`;
}
