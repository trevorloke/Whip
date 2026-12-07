// My Office (the Desk): the diary, the five relationship bars, the week's hours (fixed blocks, the plan with steppers,
// presets, add an activity), the in-tray (phone slips, letters, cards, storylets, arcs to pitch), the conversation
// allowance, the game master's ink, the wire, and the end of the week with its progress steps.
import { campaignPanel } from './elections.js';
import { S, g, st, W, art, esc, toast, touch, weekOfLabel, who, plural, slipFrom, slipSubject, slipOptions, gmLabel } from '../core.js';
import { ACTIVITIES, availableActivities, diaryFor } from '../bridge.js';
import { composeHref } from './forum.js';
import { openWaiting } from '../kit/waiting.js';
import { hoursLeft, planState, confirmPlan, takeSuggestion, suggestionHours } from '../forum/plan.js';

export function render({ args }) {
  if (S.route.name === 'intray') return intray();
  if (args[0] === 'end') return endWeekPage();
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
const BAR_COL = { riding: 'orange', party: 'pc', press: 'ink', purse: 'green', heat: 'lib' };
const BAR_IC = { riding: 'lamp', party: 'people', press: 'newspaper', purse: 'dollar', heat: 'fire' };
function standBar(b) {
  const v = Math.max(0, Math.min(100, Number(b.value) || 0));
  return `<li class="ui-stand ui-stand--${esc(BAR_COL[b.id] || 'gold')} ui-band--${esc(b.band)}"><span class="ui-stand-dial" style="--v:${v}" aria-hidden="true">${art.icon(BAR_IC[b.id] || 'star', { size: 18 })}</span><div><p class="ui-stand-head"><b>${esc(b.label)}</b><span>${Math.round(v)}</span></p><div class="ui-stand-bar" role="img" aria-label="${esc(b.label)} ${Math.round(v)} of 100"><i style="width:${v}%"></i></div><p class="ui-stand-parts">${(b.parts || []).map((x) => `<span>${esc(partText(x))}</span>`).join('')}</p></div></li>`;
}
function desk() {
  const s = st();
  const d = g().view('desk');
  if (d.phase === 'wrap') return `<section class="ui-panel"><h2>The week is done.</h2><p>Read the wrap before the next week opens.</p><a class="ui-btn ui-btn--gold" href="#wrap/${s.week}">The week in review</a></section>`;
  const left = hoursLeft(d);
  const days = diaryFor(W(), s.week, { sitting: d.sitting });
  const me = who(s.player.id);
  const intray = d.briefing.intray || {};
  const trayN = (intray.slips || 0) + (intray.letters || 0) + (intray.cards || 0);
  return `<section class="ui-office"><header class="ui-office-head">${me ? art.face(me, { size: 'lg', frame: 'card' }) : ''}<div><p class="ui-kicker">${esc(d.dateLabel)} · ${esc(d.sessionLabel)}</p><h1>My Office</h1><p class="ui-office-who">${esc(me?.name || '')} · ${esc(me?.role || '')}</p><p class="ui-office-hours"><b>${esc(left)}</b> of ${esc(d.hours.budget)} hours free ${d.turnWeeks === 2 ? 'each week of this two-week turn (your plan runs both weeks)' : 'this week'}</p></div><a class="ui-office-tray" href="#intray">${art.icon('envelope', { size: 26 })}<b>${trayN}</b><span>in the in-tray</span></a></header>
  <div class="ui-diary-wrap">${art.diary(days, { weekLabel: weekOfLabel(s.week), hoursLeft: left })}</div>
  <div class="ui-office-grid">
    <div class="ui-office-main">
      ${planner(d, left)}
      ${d.campaign ? campaignPanel(d.campaign) : ''}
      <section class="ui-panel ui-panel--write"><h2>${art.icon('quill', { size: 20 })} Write something</h2><p class="ui-help">Judged writing costs hours and moves the numbers. Your aide can read it first.</p><div class="ui-writes">${writeLinks(d)}</div></section>
      <section class="ui-panel"><h2>${art.icon('envelope', { size: 20 })} The in-tray</h2><p>${plural(intray.slips || 0, 'phone slip')}, ${plural(intray.letters || 0, 'letter')}, ${plural(intray.cards || 0, 'card')} on the desk.</p>${intrayPreview()}<a class="ui-btn" href="#intray">Open the in-tray</a></section>
    </div>
    <div class="ui-office-side">
      <section class="ui-panel ui-panel--stand"><h2>Where you stand</h2><ul class="ui-stands">${d.bars.map(standBar).join('')}</ul></section>
      <section class="ui-panel ui-allow"><h2>Conversations</h2>${art.meter(1 - d.allowance.used / Math.max(1, d.allowance.cap), { kind: 'bar', label: 'Conversation allowance', showValue: true, valueText: `${d.allowance.cap - d.allowance.used} of ${d.allowance.cap} exchanges left` })}<a href="#pm">Messages ›</a></section>
      ${gmPanel()}
      ${d.wire.length ? art.wireStrip(d.wire.map((x) => (typeof x === 'string' ? { text: x } : x))) : ''}
    </div>
  </div>
  <div class="ui-endbar"><button type="button" class="ui-btn" data-action="hold-week" title="End the week quietly: nothing new is started">Hold the week</button><a class="ui-btn ui-btn--gold" href="#office/end">End the week ›</a></div></section>`;
}
const WRITE_COL = { press_release: 'orange', so43: 'gold', qp_question: 'lib', maiden_speech: 'green', caucus_speech: 'pc', caucus_submission: 'sky', pitch_letter: 'plum' };
function writeLinks(d) {
  const s = st();
  const items = [['press_release', 'A press release', 'typewriter']];
  const pos = s.player.position || 'mp', mp = pos === 'mp';
  if (mp && d.sitting) items.push(['so43', 'An S.O. 43 statement', 'speech']);
  if (mp && s.house.qpRoster[s.week]) items.push(['qp_question', 'Your question in QP', 'microphone']);
  if (mp && s.house.maidenSpeechOffered && !s.player.maiden.speech) items.push(['maiden_speech', 'Your maiden speech', 'mace']);
  if (mp || pos === 'senator') items.push(['caucus_speech', 'A word in caucus', 'people']);
  if ((mp || pos === 'senator') && s.player.party === s.government?.party) items.push(['caucus_submission', 'A caucus committee submission', 'scroll']);
  if (pos !== 'media') items.push(['pitch_letter', 'A pitch letter to a minister', 'envelope']);
  return items.map(([k, l, ic]) => `<a class="ui-write ui-write--${WRITE_COL[k] || 'gold'}" href="${composeHref(k)}"><span class="ui-write-ic">${art.icon(ic, { size: 24 })}</span><span>${esc(l)}</span></a>`).join('');
}
const PRESET_IC = { ottawa: ['mace', 'An Ottawa week'], riding: ['lamp', 'A riding week'], campaign: ['ballot_box', 'Campaign mode'] };
function planner(d, left) {
  const avail = availableActivities(st(), W());
  const inPlan = new Set(d.hours.plan.map((a) => a.activityId));
  const addable = avail.filter((a) => a.available && !inPlan.has(a.id));
  const groups = [...new Set(addable.map((a) => a.group))];
  const ps = planState();
  const sugg = ps && !ps.confirmed && !d.hours.plan.length && ps.suggestion?.length;
  const used = d.hours.plan.reduce((n, a) => n + a.hours, 0);
  const pct = (x) => Math.max(0, Math.min(100, (x / Math.max(1, d.hours.budget)) * 100)).toFixed(1);
  const fixedH = d.hours.fixed.filter((f) => f.accepted).reduce((n, f) => n + (Number(f.hours) || 0), 0);
  const talk = (st().player.hours.talkHours || 0) + (st().player.hours.cardHours || 0);
  return `<section class="ui-panel ui-planner"><h2>${art.icon('lamp', { size: 20 })} The week's hours</h2>
  <div class="ui-hourbank" role="img" aria-label="${esc(`${left} of ${d.hours.budget} hours free; ${Math.round(used * 10) / 10} planned; ${fixedH} accepted`)}"><i class="ui-hb-fixed" style="width:${pct(fixedH)}%"></i><i class="ui-hb-plan" style="width:${pct(used)}%"></i><i class="ui-hb-talk" style="width:${pct(talk)}%"></i></div>
  <p class="ui-hourbank-key"><span><i class="ui-hb-free"></i><b>${esc(left)} h</b> free</span><span><i class="ui-hb-plan"></i>${Math.round(used * 10) / 10} h planned</span>${talk ? `<span><i class="ui-hb-talk"></i>${Math.round(talk * 10) / 10} h talking and cards</span>` : ''}${fixedH ? `<span><i class="ui-hb-fixed"></i>${fixedH} h accepted</span>` : ''}</p>
  ${d.hours.fixed.length ? `<div class="ui-invites"><p class="ui-kicker">${art.icon('envelope', { size: 14 })} Invitations this week: nothing is booked until you say yes</p><ul>${d.hours.fixed.map((f) => `<li class="${f.accepted ? 'is-yes' : f.declined ? 'is-no' : ''}"><span><b>${esc(f.label)}</b> ${f.hours} h${f.withDuty ? ' <span class="ui-dim">(comes with House duty)</span>' : ''}</span>${f.withDuty ? `<span class="ui-chip">${f.accepted ? 'booked' : 'not needed'}</span>` : `<span class="ui-invite-btns"><button type="button" class="ui-pill${f.accepted ? ' is-on' : ''}" data-action="invite" data-block="${esc(f.id)}" data-yes="1" aria-pressed="${f.accepted}">I'll be there</button><button type="button" class="ui-pill${f.declined ? ' is-on' : ''}" data-action="invite" data-block="${esc(f.id)}" data-yes="0" aria-pressed="${f.declined}">Send regrets</button></span>`}</li>`).join('')}</ul></div>` : ''}
  ${sugg ? `<div class="ui-suggest"><span class="ui-suggest-stamp" data-stamp-in>${art.stamp('SUGGESTED', { tone: '#2b5fb4', size: 96 })}</span><div><b>Nothing is booked. Your week is yours.</b><p>Your aide has pencilled in a plan (${suggestionHours()} h) as a suggestion only. Invitations wait for your yes. Take it, pick a preset, or add what you want below.</p><button type="button" class="ui-btn ui-btn--gold" data-action="plan-take">Use my aide's plan</button></div></div>` : ''}
  <div class="ui-presets" role="group" aria-label="Presets"><span>Presets</span>${Object.entries(PRESET_IC).map(([id, [ic, l]]) => `<button type="button" class="ui-pill" data-action="preset" data-preset="${id}">${art.icon(ic, { size: 16 })} ${l}</button>`).join('')}${d.hours.plan.length ? '<button type="button" class="ui-pill" data-action="plan-clear">Clear the plan</button>' : ''}</div>
  ${d.hours.plan.length ? `<ul class="ui-plan">${d.hours.plan.map((a) => `<li><div><b>${esc(a.label)}</b>${a.writes ? ' <span class="ui-chip">writes</span>' : ''}${(a.expected || []).length ? `<span class="ui-dim">${a.expected.map((e) => `${esc(meterWord(e.meter))} ${rangeText(e.lo, e.hi)}`).join(', ')}</span>` : ''}</div><div class="ui-stepper"><button type="button" class="ui-btn ui-btn--small" data-action="plan-step" data-act="${esc(a.activityId)}" data-d="${-a.step}" aria-label="Fewer hours on ${esc(a.label)}" ${a.hours - a.step < a.min ? 'disabled' : ''}>−</button><output>${a.hours} h</output><button type="button" class="ui-btn ui-btn--small" data-action="plan-step" data-act="${esc(a.activityId)}" data-d="${a.step}" aria-label="More hours on ${esc(a.label)}" ${a.hours + a.step > a.max || left < a.step ? 'disabled' : ''}>+</button><button type="button" class="ui-btn ui-btn--small" data-action="plan-remove" data-act="${esc(a.activityId)}" aria-label="Drop ${esc(a.label)}">×</button></div></li>`).join('')}</ul>` : `<p class="ui-empty-plan">${sugg ? 'The diary is open.' : 'Nothing planned yet.'} Hours you leave free become rest at the end of the week.</p>`}
  ${addable.length ? `<label class="ui-field ui-addact"><span>Add an activity</span><select data-action="plan-add"><option value="">Choose…</option>${groups.map((gp) => `<optgroup label="${esc(gp)}">${addable.filter((a) => a.group === gp).map((a) => `<option value="${esc(a.id)}">${esc(a.label)} (${a.hours[0]}${a.hours[1] !== a.hours[0] ? `–${a.hours[1]}` : ''} h)</option>`).join('')}</optgroup>`).join('')}</select></label>` : ''}
  ${avail.filter((a) => !a.available && a.why).slice(0, 4).map((a) => `<p class="ui-dim">${art.icon('lock', { size: 12 })} ${esc(a.label)}: ${esc(a.why)}</p>`).join('')}</section>`;
}
const METER_WORD = { local: 'riding', association: 'riding association', donors: 'donors', caucus: 'caucus', whip: 'whip', press: 'press', profile: 'profile' };
const meterWord = (m) => METER_WORD[m] || String(m).replace(/^groups\./, '').replace(/^file\./, 'file: ').replace(/_/g, ' ');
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
function intray() {
  const s = st();
  const it = g().view('intray');
  const slips = it.slips.map((x) => { const f = slipFrom(x); return `<article class="ui-tray-item${x.answered ? ' is-done' : ''}">${art.envelope({ kind: x.kind === 'invite' ? 'invitation' : 'slip', from: f?.name, of: f?.role, who: f, text: [x.subject, x.text].filter(Boolean).join('. '), callBack: true, urgent: x.lapseWeek && x.lapseWeek <= s.week, time: weekOfLabel(s.week) })}<div class="ui-tray-acts">${x.answered ? `<p class="ui-ok">Answered: ${esc(optLabel(x, x.answered))}</p>` : slipOptions(x).map((o) => `<button type="button" class="ui-btn ui-btn--small${o.id === 'R-call' ? ' ui-btn--gold' : ''}" data-action="slip" data-slip="${esc(x.id)}" data-opt="${esc(o.id)}">${esc(optLabel(x, o.id, o.label))}</button>`).join('')}${f?.id && !x.answered ? `<a class="ui-btn ui-btn--small" href="#person/${esc(f.id)}">Who is this?</a>` : ''}</div></article>`; }).join('');
  const letters = (it.letters || []).map((l) => `<article class="ui-tray-item">${art.envelope({ kind: 'letter', from: l.from?.name || l.from, to: who(s.player.id)?.name, who: l.from?.id ? l.from : null, text: l.text || l.subject })}<div class="ui-tray-acts">${(l.options || []).map((o) => `<button type="button" class="ui-btn ui-btn--small" data-action="slip" data-slip="${esc(l.id)}" data-opt="${esc(o.id)}">${esc(o.label)}</button>`).join('')}</div></article>`).join('');
  const cards = it.cards.map((c) => `<article class="ui-card">${c.npc ? art.face(who(c.npc), { size: 'sm' }) : art.icon('star', { size: 26 })}<div><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p><div class="ui-tray-acts">${c.choices.map((ch) => `<button type="button" class="ui-btn ui-btn--small" data-action="card" data-card="${esc(c.cardId)}" data-choice="${esc(ch.id)}">${esc(ch.label)}</button>`).join('')}<button type="button" class="ui-btn ui-btn--small" data-action="card-discard" data-card="${esc(c.cardId)}">Set aside</button></div></div></article>`).join('');
  const stories = (it.storylets || []).map((x) => `<article class="ui-card ui-card--storylet">${art.icon('eye', { size: 26 })}<div><h3>${esc(x.title || 'A matter')}</h3><p>${esc(x.text || '')}</p><div class="ui-tray-acts">${(x.choices || []).map((ch) => `<button type="button" class="ui-btn ui-btn--small" data-action="storylet" data-id="${esc(x.id)}" data-choice="${esc(ch.id)}">${esc(ch.label)}</button>`).join('')}</div></div></article>`).join('');
  const arcs = it.arcs || {};
  return `<section class="ui-intray"><header class="ui-pagehead"><p class="ui-kicker"><a href="#office">My Office</a></p><h1>The in-tray</h1><p>Phone slips lapse if you leave them. Cards cost hours when played.</p></header>
  <h2>Phone slips and invitations</h2><div class="ui-slips">${slips || '<p class="ui-empty">No slips.</p>'}</div>
  ${letters ? `<h2>Letters</h2><div class="ui-slips">${letters}</div>` : ''}
  <h2>On the desk</h2><div class="ui-cards">${cards || '<p class="ui-empty">Nothing on the desk.</p>'}${stories}</div>
  <h2>Projects for the riding</h2><p class="ui-help">A project runs over several weeks: lobbying, letters, a minister's sign-off. Pitch one and it lands in your plan.</p>
  <ul class="ui-arcs">${(arcs.open || []).map((a) => `<li class="is-open"><b>${esc(a.title)}</b> <span class="ui-chip">under way</span>${a.stage ? ` <span class="ui-dim">${esc(a.stage)}</span>` : ''}</li>`).join('')}${(arcs.pitchable || []).map((a) => `<li><b>${esc(a.title)}</b><button type="button" class="ui-btn ui-btn--small" data-action="arc" data-arc="${esc(a.id)}">Take it on</button></li>`).join('')}</ul></section>`;
}
function optLabel(slip, id, label) {
  const map = { 'R-call': 'Call back now', 'R-ignore': 'Ignore it', 'R-later': 'Later', 'R-keep': 'Hire the Hill hand', 'R-riding': 'Hire the riding hand', 'R-accept': 'Accept', 'R-decline': 'Decline', 'R-yes': 'Yes', 'R-no': 'No' };
  return map[id] || (label ? label.charAt(0).toUpperCase() + label.slice(1) : id);
}

// ------------------------------------------------------------------------------------------------ the end of the week
function endWeekPage() {
  const s = st();
  if (s.phase === 'wrap') { setTimeout(() => { location.hash = `#wrap/${s.week}`; }, 0); return ''; }
  const d = g().view('desk');
  const left = hoursLeft(d);
  const pending = s.player.position && s.player.position !== 'mp' ? [] : s.house.pendingVotes.filter((v) => !v.playerVote && v.week <= s.week);
  const slips = (s.inbox.slips || []).filter((x) => !x.answered && x.lapseWeek === s.week);
  return `<section class="ui-endweek"><header class="ui-pagehead"><h1>End the week</h1><p>${esc(weekOfLabel(s.week))}</p></header>
  <ul class="ui-checklist">
    <li class="${left > 0 ? 'is-warn' : 'is-ok'}">${left > 0 ? `${left} hours unplanned. They become rest.` : 'Every hour is spoken for.'}</li>
    ${pending.map((v) => `<li class="is-warn">You have not decided your vote on <a href="#vote/${esc(v.id)}">${esc(v.motion)}</a>. The whip's line is ${esc(v.line)}; with no decision you vote with it.</li>`).join('')}
    ${slips.map((x) => `<li class="is-warn">${esc(slipFrom(x)?.name || 'Someone')}'s message lapses this week.</li>`).join('')}
  </ul>
  <p class="ui-help">While the turn is written up you can watch it happen, read the wire, and play the whip’s count.</p>
  <div class="ui-endbar"><a class="ui-btn" href="#office">Back to the office</a><button type="button" class="ui-btn ui-btn--gold" data-action="commit-week">Commit the week</button></div></section>`;
}
async function commitWeek(hold = false) {
  if (S.busy) return;
  S.busy = true;
  const two = !hold && g().pairsNext?.({ hold });
  const wait = openWaiting({ kicker: weekOfLabel(st().week), title: two ? 'The fortnight is being written' : 'The week is being written', sub: 'The House sits, the Gallery files, the papers go to press.', readyText: 'The papers are on your desk.', goLabel: 'Read the wrap ›' });
  try {
    const wrap = await g().endWeek({ hold, onProgress: (p) => wait.progress(p) });
    touch();
    wait.ready(() => { location.hash = `#wrap/${wrap.week}`; });
  } catch (e) { wait.close(); toast(`The week did not close: ${esc(e.message)}`, { kind: 'error' }); }
  finally { S.busy = false; }
}

export function mount(root) {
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
  if (act === 'plan-step') { const d = g().view('desk'); setPlan(d.hours.plan.map((a) => (a.activityId === el.dataset.act ? { ...a, hours: Math.round((a.hours + +el.dataset.d) * 10) / 10 } : a))); return true; }
  if (act === 'plan-remove') { const d = g().view('desk'); setPlan(d.hours.plan.filter((a) => a.activityId !== el.dataset.act)); return true; }
  if (act === 'plan-take') { const r = takeSuggestion(); if (r.ok === false) toast(esc((r.errors || []).join(' ')), { kind: 'warn' }); S.keepScroll = true; S.render(); return true; }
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
  if (act === 'card') { const r = g().playCard(el.dataset.card, el.dataset.choice); touch(); toast(esc(r?.text || r?.result || (r?.ok === false ? r.error || 'You cannot do that now.' : 'Done.')), { kind: r?.ok === false ? 'warn' : 'info' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'card-discard') { g().discardCard(el.dataset.card); touch(); S.keepScroll = true; S.render(); return true; }
  if (act === 'storylet') { const r = g().respondStorylet(el.dataset.id, el.dataset.choice); touch(); toast(esc(r?.text || 'Noted.')); S.keepScroll = true; S.render(); return true; }
  if (act === 'arc') { const r = g().startArc(el.dataset.arc); touch(); toast(esc(r?.ok === false ? r.error || 'Not now.' : `Under way: ${r?.title || 'the project'}.`), { kind: r?.ok === false ? 'warn' : 'info' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'commit-week') { await commitWeek(false); return true; }
  if (act === 'hold-week') { location.hash = '#office/end'; return true; }
  return false;
}
function gmPanel() {
  const gs = g().gmStatus();
  const L = gmLabel(gs);
  const ink = gs.ink?.cap ? Math.max(0, Math.min(1, gs.ink.centsLeft / gs.ink.cap)) : null;
  const text = gs.want === 'desk' ? 'Desk mode: no server. Your aide reads your writing at half strength and the world turns by its own rules.'
    : L.online ? 'The AI game master is in: it judges your writing, plays the people you talk to and writes the week\'s papers.'
    : `${L.long.replace(/^Desk mode · /, '').replace(/^./, (c) => c.toUpperCase())}. The week goes on at your desk; the game tries the server again every few minutes.`;
  return `<section class="ui-panel"><h2>The game master</h2><p>${esc(text)}</p>${ink != null && L.online ? art.meter(ink, { kind: 'thermo', label: 'GM ink left today' }) : ''}<button type="button" class="ui-btn" data-action="gm-mode">${gs.want === 'desk' ? 'Use the AI game master' : 'Switch to desk mode'}</button></section>`;
}
