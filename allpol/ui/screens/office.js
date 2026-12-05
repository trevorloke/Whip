// My Office (the Desk): the diary, the five relationship bars, the week's hours (fixed blocks, the plan with steppers,
// presets, add an activity), the in-tray (phone slips, letters, cards, storylets, arcs to pitch), the conversation
// allowance, the game master's ink, the wire, and the end of the week with its progress steps.
import { S, g, st, W, art, esc, toast, touch, weekOfLabel, who, plural, slipFrom, slipSubject, slipOptions, gmLabel } from '../core.js';
import { ACTIVITIES, availableActivities, diaryFor } from '../bridge.js';
import { composeHref } from './forum.js';

export function render({ args }) {
  if (S.route.name === 'intray') return intray();
  if (args[0] === 'end') return endWeekPage();
  return desk();
}

// ------------------------------------------------------------------------------------------------ the desk
function hoursLeft(d) { const s = st(); return Math.max(0, Math.round((d.hours.free - d.hours.plan.reduce((n, a) => n + a.hours, 0) - (s.player.hours.talkHours || 0) - (s.player.hours.cardHours || 0)) * 10) / 10); }
function desk() {
  const s = st();
  const d = g().view('desk');
  if (d.phase === 'wrap') return `<section class="ui-panel"><h2>The week is done.</h2><p>Read the wrap before the next week opens.</p><a class="ap-btn ap-btn--gold" href="#wrap/${s.week}">The week in review</a></section>`;
  const left = hoursLeft(d);
  const days = diaryFor(W(), s.week, { sitting: d.sitting });
  const bars = d.bars.map((b) => `<li class="ui-bar ui-bar--${esc(b.band)}">${art.meter(b.value / 100, { kind: 'bar', label: `${b.label} · ${Math.round(b.value)}`, band: b.band })}<p>${b.parts.map((p) => `${esc(p.label)} ${typeof p.value === 'number' && p.value > 1000 ? '$' + Math.round(p.value).toLocaleString('en-CA') : Math.round(p.value)}`).join(' · ')}</p></li>`).join('');
  const intray = d.briefing.intray || {};
  return `<section class="ui-office"><header class="ui-pagehead"><p class="ui-kicker">${esc(d.dateLabel)} · ${esc(d.sessionLabel)}</p><h1>My Office</h1><p>${esc(who(s.player.id)?.role || '')} · ${esc(weekOfLabel(s.week))}</p></header>
  ${art.diary(days, { weekLabel: weekOfLabel(s.week), hoursLeft: left })}
  <div class="ui-office-grid">
    <div class="ui-office-main">
      ${planner(d, left)}
      <section class="ui-panel"><h2>${art.icon('envelope', { size: 20 })} The in-tray</h2><p>${plural(intray.slips || 0, 'phone slip')}, ${plural(intray.letters || 0, 'letter')}, ${plural(intray.cards || 0, 'card')} on the desk.</p>${intrayPreview()}<a class="ap-btn" href="#intray">Open the in-tray</a></section>
      <section class="ui-panel"><h2>${art.icon('quill', { size: 20 })} Write something</h2><div class="ui-writes">${writeLinks(d)}</div></section>
    </div>
    <div class="ui-office-side">
      <section class="ui-panel"><h2>Where you stand</h2><ul class="ui-bars">${bars}</ul></section>
      <section class="ui-panel ui-allow"><h2>Conversations</h2>${art.meter(1 - d.allowance.used / d.allowance.cap, { kind: 'bar', label: 'Conversation allowance', showValue: true, valueText: `${d.allowance.cap - d.allowance.used} of ${d.allowance.cap} exchanges left` })}<a href="#pm">Messages ›</a></section>
      ${gmPanel()}
      ${d.wire.length ? art.wireStrip(d.wire.map((x) => (typeof x === 'string' ? { text: x } : x))) : ''}
    </div>
  </div>
  <div class="ui-endbar"><button type="button" class="ap-btn" data-action="hold-week" title="End the week quietly: the plan stands, nothing new is started">Hold the week</button><a class="ap-btn ap-btn--gold" href="#office/end">End the week ›</a></div></section>`;
}
function writeLinks(d) {
  const s = st();
  const items = [['press_release', 'A press release', 'typewriter']];
  if (d.sitting) items.push(['so43', 'An S.O. 43 statement', 'speech']);
  if (s.house.qpRoster[s.week]) items.push(['qp_question', 'Your question in QP', 'microphone']);
  if (s.house.maidenSpeechOffered && !s.player.maiden.speech) items.push(['maiden_speech', 'Your maiden speech', 'mace']);
  items.push(['caucus_speech', 'A word in caucus', 'people'], ['caucus_submission', 'A caucus committee submission', 'scroll'], ['pitch_letter', 'A pitch letter to a minister', 'envelope']);
  return items.map(([k, l, ic]) => `<a class="ui-write" href="${composeHref(k)}">${art.icon(ic, { size: 22 })}<span>${esc(l)}</span></a>`).join('');
}
function planner(d, left) {
  const avail = availableActivities(st(), W());
  const inPlan = new Set(d.hours.plan.map((a) => a.activityId));
  const addable = avail.filter((a) => a.available && !inPlan.has(a.id));
  const groups = [...new Set(addable.map((a) => a.group))];
  return `<section class="ui-panel ui-planner"><h2>${art.icon('lamp', { size: 20 })} The week's hours</h2>
  ${art.meter(left / d.hours.budget, { kind: 'ribbon', label: 'Hours left', showValue: true, valueText: `${left} of ${d.hours.budget} h free` })}
  ${d.hours.fixed.length ? `<p class="ui-fixed">Fixed: ${d.hours.fixed.map((f) => `${esc(f.label)} ${f.hours} h`).join(' · ')}</p>` : ''}
  <div class="ui-presets" role="group" aria-label="Presets"><span>Presets:</span>${[['ottawa', 'An Ottawa week'], ['riding', 'A riding week'], ['campaign', 'Campaign mode']].map(([id, l]) => `<button type="button" class="ap-btn ap-btn--small" data-action="preset" data-preset="${id}">${l}</button>`).join('')}</div>
  <ul class="ui-plan">${d.hours.plan.map((a) => `<li><div><b>${esc(a.label)}</b>${a.writes ? ` <span class="ap-tag">writes</span>` : ''}${(a.expected || []).length ? `<span class="ui-dim">${a.expected.map((e) => `${esc(e.meter)} +${e.lo}–${e.hi}`).join(', ')}</span>` : ''}</div><div class="ui-stepper"><button type="button" class="ap-btn ap-btn--small" data-action="plan-step" data-act="${esc(a.activityId)}" data-d="${-a.step}" aria-label="Fewer hours on ${esc(a.label)}" ${a.hours - a.step < a.min ? 'disabled' : ''}>−</button><output>${a.hours} h</output><button type="button" class="ap-btn ap-btn--small" data-action="plan-step" data-act="${esc(a.activityId)}" data-d="${a.step}" aria-label="More hours on ${esc(a.label)}" ${a.hours + a.step > a.max || left < a.step ? 'disabled' : ''}>+</button><button type="button" class="ap-btn ap-btn--small" data-action="plan-remove" data-act="${esc(a.activityId)}" aria-label="Drop ${esc(a.label)}">×</button></div></li>`).join('')}</ul>
  ${addable.length ? `<label class="ui-field ui-addact"><span>Add an activity</span><select data-action="plan-add"><option value="">Choose…</option>${groups.map((gp) => `<optgroup label="${esc(gp)}">${addable.filter((a) => a.group === gp).map((a) => `<option value="${esc(a.id)}">${esc(a.label)} (${a.hours[0]}${a.hours[1] !== a.hours[0] ? `–${a.hours[1]}` : ''} h)</option>`).join('')}</optgroup>`).join('')}</select></label>` : ''}
  ${avail.filter((a) => !a.available && a.why).slice(0, 4).map((a) => `<p class="ui-dim">${art.icon('lock', { size: 12 })} ${esc(a.label)}: ${esc(a.why)}</p>`).join('')}</section>`;
}
function setPlan(next) {
  const r = g().setPlan(next.filter((a) => a.hours > 0).map((a) => ({ activityId: a.activityId, hours: a.hours })));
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
  const slips = it.slips.map((x) => { const f = slipFrom(x); return `<article class="ui-tray-item${x.answered ? ' is-done' : ''}">${art.envelope({ kind: x.kind === 'invite' ? 'invitation' : 'slip', from: f?.name, of: f?.role, who: f, text: [x.subject, x.text].filter(Boolean).join('. '), callBack: true, urgent: x.lapseWeek && x.lapseWeek <= s.week, time: weekOfLabel(s.week) })}<div class="ui-tray-acts">${x.answered ? `<p class="ui-ok">Answered: ${esc(optLabel(x, x.answered))}</p>` : slipOptions(x).map((o) => `<button type="button" class="ap-btn ap-btn--small${o.id === 'R-call' ? ' ap-btn--gold' : ''}" data-action="slip" data-slip="${esc(x.id)}" data-opt="${esc(o.id)}">${esc(optLabel(x, o.id, o.label))}</button>`).join('')}${f?.id && !x.answered ? `<a class="ap-btn ap-btn--small" href="#person/${esc(f.id)}">Who is this?</a>` : ''}</div></article>`; }).join('');
  const letters = (it.letters || []).map((l) => `<article class="ui-tray-item">${art.envelope({ kind: 'letter', from: l.from?.name || l.from, to: who(s.player.id)?.name, who: l.from?.id ? l.from : null, text: l.text || l.subject })}<div class="ui-tray-acts">${(l.options || []).map((o) => `<button type="button" class="ap-btn ap-btn--small" data-action="slip" data-slip="${esc(l.id)}" data-opt="${esc(o.id)}">${esc(o.label)}</button>`).join('')}</div></article>`).join('');
  const cards = it.cards.map((c) => `<article class="ui-card">${c.npc ? art.face(who(c.npc), { size: 'sm' }) : art.icon('star', { size: 26 })}<div><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p><div class="ui-tray-acts">${c.choices.map((ch) => `<button type="button" class="ap-btn ap-btn--small" data-action="card" data-card="${esc(c.cardId)}" data-choice="${esc(ch.id)}">${esc(ch.label)}</button>`).join('')}<button type="button" class="ap-btn ap-btn--small" data-action="card-discard" data-card="${esc(c.cardId)}">Set aside</button></div></div></article>`).join('');
  const stories = (it.storylets || []).map((x) => `<article class="ui-card ui-card--storylet">${art.icon('eye', { size: 26 })}<div><h3>${esc(x.title || 'A matter')}</h3><p>${esc(x.text || '')}</p><div class="ui-tray-acts">${(x.choices || []).map((ch) => `<button type="button" class="ap-btn ap-btn--small" data-action="storylet" data-id="${esc(x.id)}" data-choice="${esc(ch.id)}">${esc(ch.label)}</button>`).join('')}</div></div></article>`).join('');
  const arcs = it.arcs || {};
  return `<section class="ui-intray"><header class="ui-pagehead"><p class="ui-kicker"><a href="#office">My Office</a></p><h1>The in-tray</h1><p>Phone slips lapse if you leave them. Cards cost hours when played.</p></header>
  <h2>Phone slips and invitations</h2><div class="ui-slips">${slips || '<p class="ui-empty">No slips.</p>'}</div>
  ${letters ? `<h2>Letters</h2><div class="ui-slips">${letters}</div>` : ''}
  <h2>On the desk</h2><div class="ui-cards">${cards || '<p class="ui-empty">Nothing on the desk.</p>'}${stories}</div>
  <h2>Projects for the riding</h2><p class="ui-help">A project runs over several weeks: lobbying, letters, a minister's sign-off. Pitch one and it lands in your plan.</p>
  <ul class="ui-arcs">${(arcs.open || []).map((a) => `<li class="is-open"><b>${esc(a.title)}</b> <span class="ap-tag">under way</span>${a.stage ? ` <span class="ui-dim">${esc(a.stage)}</span>` : ''}</li>`).join('')}${(arcs.pitchable || []).map((a) => `<li><b>${esc(a.title)}</b><button type="button" class="ap-btn ap-btn--small" data-action="arc" data-arc="${esc(a.id)}">Take it on</button></li>`).join('')}</ul></section>`;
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
  const pending = s.house.pendingVotes.filter((v) => !v.playerVote && v.week <= s.week);
  const slips = (s.inbox.slips || []).filter((x) => !x.answered && x.lapseWeek === s.week);
  return `<section class="ui-endweek"><header class="ui-pagehead"><h1>End the week</h1><p>${esc(weekOfLabel(s.week))}</p></header>
  <ul class="ui-checklist">
    <li class="${left > 0 ? 'is-warn' : 'is-ok'}">${left > 0 ? `${left} hours unplanned. They become rest.` : 'Every hour is spoken for.'}</li>
    ${pending.map((v) => `<li class="is-warn">You have not decided your vote on <a href="#vote/${esc(v.id)}">${esc(v.motion)}</a>. The whip's line is ${esc(v.line)}; with no decision you vote with it.</li>`).join('')}
    ${slips.map((x) => `<li class="is-warn">${esc(slipFrom(x)?.name || 'Someone')}'s message lapses this week.</li>`).join('')}
  </ul>
  <div class="ui-progress" data-out="progress" hidden><ol></ol></div>
  <div class="ui-endbar"><a class="ap-btn" href="#office">Back to the office</a><button type="button" class="ap-btn ap-btn--gold" data-action="commit-week">Commit the week</button></div></section>`;
}
async function commitWeek(hold = false) {
  if (S.busy) return;
  S.busy = true;
  const box = document.querySelector('[data-out="progress"]');
  if (box) box.hidden = false;
  const ol = box?.querySelector('ol');
  try {
    const wrap = await g().endWeek({ hold, onProgress: (p) => { if (ol) { ol.insertAdjacentHTML('beforeend', `<li>${esc(p.label)}…</li>`); } } });
    touch();
    location.hash = `#wrap/${wrap.week}`;
  } catch (e) { toast(`The week did not close: ${esc(e.message)}`, { kind: 'error' }); }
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
  if (act === 'preset') { const r = g().applyPreset(el.dataset.preset); touch(); if (r && r.ok === false) toast(esc((r.errors || []).join(' ')), { kind: 'warn' }); S.keepScroll = true; S.render(); return true; }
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
  return `<section class="ui-panel"><h2>The game master</h2><p>${esc(text)}</p>${ink != null && L.online ? art.meter(ink, { kind: 'thermo', label: 'GM ink left today' }) : ''}<button type="button" class="ap-btn" data-action="gm-mode">${gs.want === 'desk' ? 'Use the AI game master' : 'Switch to desk mode'}</button></section>`;
}
