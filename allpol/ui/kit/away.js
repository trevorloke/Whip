// The aides, as the player sees them (owner feedback 7 Dec: fast-forward must not leave people on read):
//  - the standing instructions panel: for each class of person, answer warmly / answer briefly / decline politely /
//    hold for me, with a few plain switches. Optional, never forced; the defaults suit the position;
//  - the "While you were away" report: grouped and readable, what was answered and how (the reply opens on a click),
//    what was accepted and declined, what was held and still needs a personal reply (each with a button that opens
//    it), what it cost or earned, and anything that went wrong;
//  - "Have my aide answer the routine ones", the same help on request in a normal turn.
import { S, g, st, esc, toast, touch, weekOfLabel, inWeekOf } from '../core.js';

/** Where a held item is dealt with. */
export function openHref(o) {
  if (!o) return null;
  if (o.kind === 'slip') return `#pm/slip/${encodeURIComponent(o.ref)}`;
  if (o.kind === 'letter' || o.kind === 'card' || o.kind === 'storylet') return '#intray';
  if (o.kind === 'forum') return o.ref ? `#board/${encodeURIComponent(o.ref)}` : '#index';
  return '#office';
}
const OPEN_LABEL = { slip: 'Call back yourself ›', letter: 'Open the letter ›', card: 'Open it in the in-tray ›', storylet: 'Open it in the in-tray ›', request: 'Take it up yourself ›', lobby: 'See them yourself ›', forum: 'Answer on the boards ›' };
const signed = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(Math.round(n * 10) / 10)}`;
const fxChips = (fx) => (fx || []).map((e) => `<span class="ui-away-fx ${e.amount >= 0 ? 'is-up' : 'is-down'}">${esc(e.label)} ${signed(e.amount)}</span>`).join('');
const HOW = { warm: 'answered in full', brief: 'answered briefly', decline: 'declined', regrets: 'regrets sent', accept: 'accepted', hold: 'held for you', filed: 'filed' };

function itemHtml(it) {
  const href = it.open ? openHref(it.open) : null;
  const both = it.asked || it.reply;
  return `<li class="ui-away-item${it.mishap ? ' is-wrong' : ''}${it.open ? ' is-need' : ''}" data-away-item="${esc(it.kind)}">
  <p class="ui-away-head"><b>${esc(it.from || 'Someone')}</b>${it.role ? ` <span class="ui-dim">${esc(it.role)}</span>` : ''} <span class="ui-chip">${esc(it.cls)}</span> <span class="ui-away-how">${esc(HOW[it.how] || it.how || '')}</span></p>
  <p class="ui-away-subj">${esc(it.subject)}</p>
  <p class="ui-away-note">${esc(it.note)}${it.goodwill ? ` <span class="ui-away-good">${esc(it.goodwill)}</span>` : ''}${it.mishap ? ` <span class="ui-away-bad">${esc(it.mishap)}</span>` : ''}</p>
  ${(it.effects || []).length ? `<p class="ui-away-fxs">${fxChips(it.effects)}</p>` : ''}
  ${both ? `<details class="ui-away-reply"><summary>${it.reply ? 'Read what they wrote and what was sent' : 'Read what they wrote'}</summary>${it.asked ? `<blockquote class="ui-away-asked"><p>${esc(it.asked)}</p><cite>${esc(it.from || '')}</cite></blockquote>` : ''}${it.reply ? `<blockquote class="ui-away-sent"><p>${esc(it.reply)}</p><cite>Sent in your name by ${esc(it.by?.name || 'your aide')}, your ${esc(it.by?.title || 'aide')}${it.week ? `, ${esc(inWeekOf(it.week))}` : ''}</cite></blockquote>` : ''}</details>` : ''}
  ${href ? (st().phase === 'wrap' && !st().ending ? `<button type="button" class="ui-btn ui-btn--small ui-btn--gold" data-action="away-open" data-href="${href}" data-away-open>${esc(OPEN_LABEL[it.open.kind] || 'Open it ›')}</button>` : `<a class="ui-btn ui-btn--small ui-btn--gold" href="${href}" data-away-open>${esc(OPEN_LABEL[it.open.kind] || 'Open it ›')}</a>`) : ''}</li>`;
}
function groupHtml(gr) {
  const first = gr.items.slice(0, 6), rest = gr.items.slice(6);
  const note = gr.id === 'held' && st().phase === 'wrap' && !st().ending && gr.items.some((x) => x.open) ? '<p class="ui-help">These wait for you with time to spare. Opening one starts the next week, since that is when you can act on it.</p>' : '';
  return `<section class="ui-away-group ui-away-group--${esc(gr.id)}" data-away-group="${esc(gr.id)}"><h3>${esc(gr.title)} <span class="ui-chip">${gr.n}</span></h3>${note}
  <ul class="ui-away-list">${first.map(itemHtml).join('')}</ul>${rest.length ? `<details class="ui-away-more"><summary>Show ${rest.length} more</summary><ul class="ui-away-list">${rest.map(itemHtml).join('')}</ul></details>` : ''}</section>`;
}
/** The report. `v` is game.awayReport(); returns '' when there is nothing to report. */
export function awayReport(v, { title = null } = {}) {
  if (!v) return '';
  const who = (v.aides || []).map((a) => `${esc(a.name)}, your ${esc(a.title)}`);
  const whoLine = who.length > 1 ? `${who.slice(0, -1).join(', ')} and ${who[who.length - 1]}` : who[0] || 'your aide';
  const routine = v.mode === 'routine';
  const span = v.weeks?.length > 1 ? `${esc(weekOfLabel(v.from))} to ${esc(weekOfLabel(v.to).replace(/^Week of /, 'the week of '))}` : esc(weekOfLabel(v.to ?? st().week));
  const n = (id) => v.groups.find((x) => x.id === id)?.n || 0;
  const head = title || (routine ? 'Your aide answered the routine ones' : 'While you were away');
  if (!v.n) return `<section class="ui-panel ui-away" data-away="${esc(v.mode)}"><p class="ui-kicker">${esc(span)}</p><h2>${esc(head)}</h2><p>${routine ? `Nothing on the desk was routine enough for ${whoLine} to answer.${v.left ? ` ${v.left} thing${v.left > 1 ? 's are' : ' is'} waiting for you personally.` : ''}` : `Nothing reached the office that ${whoLine} had to deal with.`}</p></section>`;
  const order = routine ? v.groups : [...v.groups.filter((x) => x.id === 'held'), ...v.groups.filter((x) => x.id !== 'held')];
  return `<section class="ui-panel ui-away" data-away="${esc(v.mode)}"><p class="ui-kicker">${esc(span)}</p><h2>${esc(head)}</h2>
  <p>${routine ? `${whoLine} dealt with ${v.n} thing${v.n > 1 ? 's' : ''} in your name.${v.left ? ` ${v.left} more ${v.left > 1 ? 'are' : 'is'} left on the desk for you: personal, or on hold by your instructions.` : ''}` : `Nobody was left on read. ${whoLine} dealt with ${v.n} thing${v.n > 1 ? 's' : ''} in your name, by your <a href="#office/aides">standing instructions</a>.`}</p>
  <ul class="ui-away-sum"><li><b>${n('answered')}</b> answered</li><li><b>${n('accepted')}</b> accepted</li><li><b>${n('declined')}</b> declined</li><li class="${v.needYou ? 'is-need' : ''}"><b>${v.needYou}</b> still need${v.needYou === 1 ? 's' : ''} you</li></ul>
  ${v.totals.length ? `<div class="ui-away-totals"><h3>What it earned and cost</h3><p>${fxChips(v.totals)}</p><p class="ui-help">An aide's reply is worth less than your own, and a holding reply less again; either is far better than silence. Anything held that you answer yourself earns its full worth.</p></div>` : ''}
  ${v.wrong.length ? `<div class="ui-away-wrong"><h3>What went wrong</h3><ul>${v.wrong.map((w) => `<li>${esc(w.text)} <span class="ui-dim">(${esc(w.subject)})</span></li>`).join('')}</ul></div>` : ''}
  ${v.praise.length ? `<div class="ui-away-praise"><h3>What went well</h3><ul>${v.praise.map((w) => `<li>${esc(w.text)}</li>`).join('')}</ul></div>` : ''}
  ${order.map(groupHtml).join('')}</section>`;
}

/** The standing instructions. `v` is game.aideInstructions(). `offered`: shown once on the fast-forward button. */
export function instructionsPanel(v, { offered = false, open = true } = {}) {
  if (!v) return '';
  const row = (c) => `<div class="ui-aide-row"><span class="ui-aide-cls">${esc(c.label)}</span><span class="ui-aide-modes" role="group" aria-label="${esc(c.label)}">${v.modes.map((m) => `<button type="button" class="ui-pill ui-pill--sm${c.mode === m.id ? ' is-on' : ''}" data-action="aide-mode" data-cls="${esc(c.id)}" data-mode="${esc(m.id)}" aria-pressed="${c.mode === m.id}" title="${esc(m.note)}">${esc(m.label)}</button>`).join('')}</span></div>`;
  const sw = (s, stop = false) => `<button type="button" class="ui-pill ui-pill--sm${s.on ? ' is-on' : ''}" data-action="aide-switch" data-id="${esc(s.id)}" data-on="${s.on ? '0' : '1'}" aria-pressed="${s.on}">${stop ? '' : s.on ? 'Yes: ' : 'No: '}${esc(s.label)}</button>`;
  const team = v.aides.map((a) => `<li><b>${esc(a.name)}</b>, your ${esc(a.title)} <span class="ui-dim">${esc(a.handles)}. ${esc(a.note)}</span></li>`).join('');
  const body = `<ul class="ui-aide-team">${team}</ul>
  <div class="ui-aide-classes">${v.classes.map(row).join('')}</div>
  ${v.switches.length ? `<h3>A few plain rules</h3><div class="ui-tray-acts">${v.switches.map((s) => sw(s)).join('')}</div>` : ''}
  <h3>Stop the fast-forward for</h3><div class="ui-tray-acts">${v.stops.map((s) => sw(s, true)).join('')}</div>
  <p class="ui-help">Anything that needs you personally and is not on that list is held with a holding reply and waits for you. Nothing is ever booked in your diary.</p>
  <button type="button" class="ui-btn ui-btn--small" data-action="aide-reset">Back to the usual instructions</button>`;
  const lead = offered ? 'Optional. Your aides already have sensible instructions; change them only if you want to.' : 'How your aides answer in your name while you fast-forward, and when you ask them to answer the routine ones.';
  // once the player has started choosing, the panel stays open through the redraws
  if (!open) return `<details class="ui-panel ui-aides" data-aides${S.aidesOpen ? ' open' : ''}><summary><b>Standing instructions for your aides</b> <span class="ui-dim">${esc(summaryLine(v))}</span></summary><p class="ui-help">${lead}</p>${body}</details>`;
  return `<section class="ui-panel ui-aides" data-aides><h2>Standing instructions for your aides</h2><p class="ui-help">${lead}</p>${body}</section>`;
}
/** One line: "Constituents answered warmly; the press held for you; …". */
export function summaryLine(v) {
  const W = { warm: 'answered warmly', brief: 'answered briefly', decline: 'declined politely', hold: 'held for you' };
  return v.classes.map((c) => `${c.label}: ${W[c.mode]}`).join('; ') + '.';
}
/** The button for a normal turn. `n`: how many things are waiting (0 hides it). */
export function routineButton(n, { small = false } = {}) {
  if (!n || st().phase !== 'open') return '';
  return `<button type="button" class="ui-btn${small ? ' ui-btn--small' : ''}" data-action="aide-routine" title="Your aide answers what is plainly routine, in your name, by your standing instructions. Anything personal stays on your desk.">Have my aide answer the routine ones</button>`;
}
/** How many things are waiting that an aide could look at. */
export function waitingCount() {
  const s = st();
  const o = s.player.office || {};
  return (s.inbox.slips || []).filter((x) => !x.answered && !x.aide?.held && (x.options || []).length && x.kind !== 'hire' && (x.lapseWeek == null || x.lapseWeek >= s.week)).length
    + (s.inbox.letters || []).filter((l) => !l.answered && !l.aide?.held).length
    + (o.requests || []).filter((q) => q.status === 'open' && !q.aide?.held).length
    + (o.lobby?.asks || []).filter((a) => a.status === 'open' && !a.aide?.held).length;
}

export async function onAidesAction(act, el) {
  if (/^aide-(mode|switch|reset)$/.test(act)) S.aidesOpen = true;
  if (act === 'aide-mode') { g().setAideInstructions({ classes: { [el.dataset.cls]: el.dataset.mode } }); touch(); S.keepScroll = true; S.render(); return true; }
  if (act === 'aide-switch') { g().setAideInstructions({ switches: { [el.dataset.id]: el.dataset.on === '1' } }); touch(); S.keepScroll = true; S.render(); return true; }
  if (act === 'aide-reset') { g().setAideInstructions({ reset: true }); touch(); toast('Back to the usual instructions for your position.'); S.keepScroll = true; S.render(); return true; }
  if (act === 'away-open') {
    // a held item is acted on in an open week: from the wrap, the next week opens first
    const s = st();
    if (s.phase === 'wrap' && !s.ending) { g().nextWeek(); touch(); await g().autosave?.(); }
    const h = el.dataset.href || '#office';
    if (location.hash === h) S.render(); else location.hash = h;
    return true;
  }
  if (act === 'aide-routine') {
    const v = g().aideRoutine();
    touch();
    S.awayShown = true;
    toast(esc(v.n ? `Done: ${v.n} thing${v.n > 1 ? 's' : ''} dealt with in your name.${v.left ? ` ${v.left} left for you.` : ''}` : `Nothing there was routine.${v.left ? ` ${v.left} thing${v.left > 1 ? 's wait' : ' waits'} for you personally.` : ''}`), { kind: v.n ? 'info' : 'warn' });
    await g().autosave?.();
    S.keepScroll = true; S.render();
    return true;
  }
  if (act === 'letter') {
    const r = g().answerLetter(el.dataset.id, el.dataset.opt);
    touch();
    toast(esc(r.ok ? `${r.text}${(r.effects || []).length ? ` ${r.effects.map((e) => `${e.label} ${signed(e.amount)}`).join(', ')}.` : ''}` : r.error || 'Not now.'), { kind: r.ok ? 'info' : 'warn', ms: 6500 });
    S.keepScroll = true; S.render();
    return true;
  }
  return false;
}
