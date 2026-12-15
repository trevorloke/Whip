// Private messages (FORUM-UX §5): phone calls, notes passed in the House, meetings, dinners, letters and scrums,
// each dressed by its medium. Every exchange goes through the engine (allowance, reachability, regard, deals and
// promises); the reply streams in as the game master writes it.
import { S, g, st, W, art, esc, toast, touch, who, weekOfLabel, slipFrom, slipBody, slipSubject, slipOptions } from '../core.js';
import { CHANNELS, inRolodex } from '../bridge.js';
import { awayReport, routineButton, waitingCount } from '../kit/away.js';

const MENU_LABEL = {
  'D-support-post': 'Ask them to put in a word with the whip for a caucus post',
  'D-trade-cases': 'Ask for help with a stuck file in their department',
  'D-joint-release': 'Propose a joint statement on a shared regional issue',
  'A-event': 'Offer to appear at an event in their riding',
  'A-caucus-backing': 'Offer to back their point in caucus',
  'A-attend-vote': 'Promise to be in your seat for the next division',
};
const menuLabel = (id) => MENU_LABEL[id] || String(id).replace(/^[A-Z]-/, '').replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());
let q = '';
let newTo = null;
// the 'how' picker: one pictogram per way of getting in touch
const HOW_ICON = { phone: 'telephone', note: 'quill', meeting: 'people', dinner: 'glass', letter: 'envelope' };
// the real party logo beside a name, never a letter code
const partyMark = (w) => (w && w.party && !w.press ? ` <span class="pr-pick-logo">${art.emblem(w.party, { size: 18 })}</span>` : '');

export function render({ args }) {
  if (args[0] === 'new') return newConvo();
  if (args[0] === 'slip') return slipView(args[1]);
  if (args[0]) return convo(args[0]);
  return inbox();
}

// ------------------------------------------------------------------------------------------------ the inbox
function inbox() {
  const s = st();
  const tv = g().view('threads');
  const slips = (s.inbox.slips || []).filter((x) => !x.answered && (x.lapseWeek == null || x.lapseWeek >= s.week));
  const list = tv.threads.map((t) => {
    const full = safeView(`thread:${t.id}`);
    const last = full?.exchanges?.[full.exchanges.length - 1];
    return { id: t.id, channel: t.channel, with: t.channel === 'scrum' ? (full?.participants || []).filter((p) => p.kind !== 'player') : [t.with], title: t.topic || CHANNELS[t.channel]?.label || 'Conversation', last: last ? { text: last.via ? `Sent for you by ${last.via.name}: ${last.text}` : last.text, at: `Week ${last.week}` } : { text: t.open ? 'Waiting for you' : 'Closed', at: '' }, unread: t.open && last && last.who?.kind !== 'player' };
  }).reverse();
  const nLetters = (s.inbox.letters || []).filter((l) => !l.answered).length;
  const rep = S.awayShown ? g().awayReport() : null;
  return `<section class="ui-pm"><header class="ui-pagehead"><h1>Messages</h1><p>Phone calls, notes, meetings, dinners and letters. ${tv.allowance.cap - tv.allowance.used} of ${tv.allowance.cap} exchanges left this week.</p><div class="ui-tray-acts"><a class="ui-btn ui-btn--gold" href="#pm/new">${art.icon('telephone', { size: 16 })} Start a conversation</a>${routineButton(waitingCount())}</div></header>
  ${rep && rep.mode === 'routine' && rep.to === s.week ? awayReport(rep) : ''}
  ${nLetters ? `<p class="ui-more-link"><a href="#intray">${nLetters} letter${nLetters > 1 ? 's' : ''} waiting in the in-tray ›</a></p>` : ''}
  ${slips.length ? `<h2>While you were out</h2><div class="ui-slips pr-pile">${slips.map((x) => { const f = slipFrom(x); return `<a class="ui-sliplink" href="#pm/slip/${esc(x.id)}">${art.envelope({ kind: 'slip', from: f?.name, of: f?.role, who: f, text: slipSubject(x), callBack: true, time: x.lapseWeek ? `by week ${x.lapseWeek}` : '' })}</a>`; }).join('')}</div>` : ''}
  <h2>Conversations</h2>${list.length ? art.pmList(list) : '<p class="ui-empty">No conversations yet. Pick up the phone.</p>'}
  <p class="ui-more-link"><a href="#board/groups">Group chats ›</a> · <a href="#board/venues">Venues on and off the Hill ›</a> · <a href="#rolodex">Your Rolodex ›</a></p></section>`;
}
function safeView(name) { try { return g().view(name); } catch { return null; } }

// ------------------------------------------------------------------------------------------------ a slip
function slipView(id) {
  const s = st();
  const x = (s.inbox.slips || []).find((y) => y.id === id);
  if (!x) return `<section class="ui-panel"><p>That message has gone.</p><a href="#pm">Messages</a></section>`;
  const from = slipFrom(x);
  const A = x.aide || null;
  const note = A?.text ? `<blockquote class="ui-away-sent"><p>${esc(A.text)}</p><cite>${A.held ? 'A holding reply, sent' : A.declined ? 'Declined' : 'Answered'} in your name by ${esc(A.name)}, your ${esc(A.title)}${A.held ? '. It still waits for your own answer.' : ''}</cite></blockquote>` : '';
  return `<section class="ui-pm-slip"><p class="ui-kicker"><a href="#pm">Messages</a></p><h1 class="sb-sr">${esc(`A message from ${from?.name || 'the switchboard'}`)}</h1>${art.envelope({ kind: 'slip', from: from?.name, of: from?.role, who: from, text: slipBody(x), callBack: true, time: weekOfLabel(s.week) })}
  ${note}
  <div class="ui-tray-acts">${x.answered ? `<p class="ui-ok">${A?.text ? `Answered for you by ${esc(A.name)}.` : A?.filed ? `Read and filed by ${esc(A.name)}.` : 'Answered.'}</p>${A?.threadId ? `<a class="ui-btn ui-btn--small" href="#pm/${esc(A.threadId)}">The record ›</a>` : ''}` : slipOptions(x).map((o) => `<button type="button" class="ui-btn${o.id === 'R-call' ? ' ui-btn--gold' : ''}" data-action="slip" data-slip="${esc(x.id)}" data-opt="${esc(o.id)}">${esc({ 'R-call': 'Call back now', 'R-ignore': 'Ignore it' }[o.id] || o.label.charAt(0).toUpperCase() + o.label.slice(1))}</button>`).join('')}</div></section>`;
}

// ------------------------------------------------------------------------------------------------ a new conversation
function newConvo() {
  const s = st();
  const rol = g().view('rolodex').people;
  const ql = q.toLowerCase();
  // everyone, by name: the people of the period, the game's own new members, and every candidate who has stood
  const pool = ql.length >= 2 ? g().findPeople(ql, 30).map((x) => x.who || { id: x.id, name: x.name, party: x.party, role: x.note || 'Candidate', kind: 'fictional', gender: '?' }) : rol;
  const sitting = g().view('desk').sitting;
  const to = newTo ? who(newTo) : null;
  const okCh = newTo ? g().channelsFor(newTo) : [];
  const chans = Object.entries(CHANNELS).filter(([k]) => k !== 'scrum' && (!newTo || okCh.includes(k)));
  return `<section class="ui-pm-new"><p class="ui-kicker"><a href="#pm">Messages</a></p><h1>Start a conversation</h1>
  <label class="ui-field"><span>Who? Your Rolodex, or search everyone on the Hill</span><input type="search" value="${esc(q)}" data-pm-q placeholder="A name"></label>
  <ul class="ui-people-pick pr-pick">${pool.filter(Boolean).map((w) => `<li class="${newTo === w.id ? 'is-on' : ''}"><button type="button" data-action="pm-to" data-npc="${esc(w.id)}"${newTo === w.id ? ' aria-pressed="true"' : ''}>${art.face(w, { size: 40 })}<span><b class="pr-pick-name">${esc(w.name || '')}${partyMark(w)}</b><i>${esc(w.role || '')}${w.regard ? ` · ${esc(w.regard.label)}` : ''}</i></span></button></li>`).join('') || '<li class="ui-empty">Nobody by that name.</li>'}</ul>
  ${to ? `<div class="ui-panel"><h3>To ${art.nameTag(to)}</h3><fieldset class="ui-fs ui-fs--row pr-how"><legend>How</legend>${chans.map(([k, c]) => `<label class="ui-opt pr-howtile${k === 'phone' ? ' is-on' : ''}${c.sittingOnly && !sitting ? ' is-disabled' : ''}"><input type="radio" name="pm-ch" value="${k}" ${k === 'phone' ? 'checked' : ''} ${c.sittingOnly && !sitting ? 'disabled' : ''}><span class="pr-howicon" aria-hidden="true">${art.icon(HOW_ICON[k] || 'speech', { size: 32 })}</span><b>${esc(c.label)}</b></label>`).join('')}</fieldset>
  <label class="ui-field"><span>About</span><input type="text" data-pm-topic maxlength="80" placeholder="The plant closing, the vote on Thursday…"></label><button type="button" class="ui-btn ui-btn--gold" data-action="pm-open">Get in touch</button>${inRolodex(s, newTo) ? '' : '<p class="ui-dim">Not in your Rolodex: their office may not put you through. You can always leave a message; one aimed at their own file is likelier to get a call back.</p>'}</div>` : ''}</section>`;
}

// ------------------------------------------------------------------------------------------------ a conversation
function convo(id) {
  const t = safeView(`thread:${id}`);
  if (!t) return `<section class="ui-panel"><p>That conversation is not on file.</p><a href="#pm">Messages</a></section>`;
  const others = t.channel === 'scrum' ? t.participants.filter((p) => p.kind !== 'player') : [t.with];
  const lastNpc = [...t.exchanges].reverse().find((e) => e.who?.kind !== 'player');
  const msgs = t.exchanges.map((e, i) => ({ id: `${t.id}-${i}`, kind: 'chat', author: e.who, body: e.text, at: `Week ${e.week}`, expression: e.who?.expression, via: e.via || null }));
  const allowance = g().view('threads').allowance;
  const ch = CHANNELS[t.channel] || {};
  const open = t.status === 'open';
  const menus = (t.menus || []).filter((m) => !(t.dealsAccepted || []).includes(m));
  return `<section class="ui-convo"><p class="ui-kicker"><a href="#pm">Messages</a> · ${esc(ch.label || t.channel)}${t.privacy === 'private' ? ' · private' : ' · on the record'}</p><h1 class="sb-sr">${esc(t.topic || ch.label || 'A conversation')}</h1>
  ${art.conversation({ id: t.id, channel: t.channel, with: others, title: t.topic || ch.label, venue: t.venue, messages: msgs })}
  ${lastNpc ? `<p class="ui-mood">${art.face(lastNpc.who, { size: 'xs', expression: lastNpc.who?.expression })} ${esc(lastNpc.who?.name || '')} seems ${esc(lastNpc.who?.mood || 'guarded')}.${t.with?.regard ? ` Regard: <b>${esc(t.with.regard.label)}</b>.` : ''}</p>` : ''}
  <div class="ui-stream-bubble" data-out="pm-stream" hidden></div>
  ${open ? `<form class="ui-pm-compose" onsubmit="return false">${replyChips(t.id)}<label class="ui-field"><span class="ui-sr">Your message</span><textarea rows="3" data-pm-text maxlength="${ch.maxWords ? ch.maxWords * 8 : 1200}" placeholder="${ch.maxWords ? `A note: ${ch.maxWords} words at most.` : 'Say it in your own words.'}"></textarea></label><div class="ui-pm-bar">${art.meter(1 - allowance.used / allowance.cap, { kind: 'bar', label: 'Allowance', showValue: true, valueText: `${allowance.cap - allowance.used} left` })}<button type="button" class="ui-btn ui-btn--gold" data-action="pm-send" data-thread="${esc(t.id)}">Send</button></div></form>
  ${menus.length ? `<details class="ui-menus" open><summary>Put something on the table</summary><div>${menus.map((m) => `<button type="button" class="ui-btn ui-btn--small" data-action="pm-menu" data-thread="${esc(t.id)}" data-menu="${esc(m)}">${esc(menuLabel(m))}</button>`).join('')}</div></details>` : ''}
  <div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--small" data-action="pm-close" data-thread="${esc(t.id)}">${t.channel === 'phone' ? 'Hang up' : 'Wrap it up'}</button><button type="button" class="ui-btn ui-btn--small" data-action="pm-pin" data-thread="${esc(t.id)}">${t.pinned ? 'Unpin' : 'Pin'}</button>${t.with?.id ? `<a class="ui-btn ui-btn--small" href="#person/${esc(t.with.id)}">Their file</a>` : ''}</div>` : `<p class="ui-dim">This conversation is closed.${t.summary ? ` ${esc(t.summary)}` : ''}</p>`}</section>`;
}

/** Pre-written replies: a click puts one in the box to edit or send as it is. */
function replyChips(threadId) {
  let opts = [];
  try { opts = g().responseOptions(threadId) || []; } catch { opts = []; }
  if (!opts.length) return '';
  return `<div class="ui-replies pr-replies"><span class="ui-dim">Start from:</span>${opts.map((o) => `<button type="button" class="ui-btn ui-btn--small pr-replykey" data-action="pm-option" data-text="${esc(o.text)}" title="${esc(o.text)}">${esc(o.label)}</button>`).join('')}</div>`;
}
export function mount(root) {
  const qi = root.querySelector('[data-pm-q]');
  qi?.addEventListener('input', () => { q = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { S.keepScroll = true; S.render().then(() => { const n = document.querySelector('[data-pm-q]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }); }, 250); });
  root.querySelectorAll('input[name="pm-ch"]').forEach((i) => i.addEventListener('change', () => { root.querySelectorAll('input[name="pm-ch"]').forEach((j) => j.closest('label').classList.toggle('is-on', j.checked)); }));
  const body = root.querySelector('.ap-convo-body');
  if (body) body.scrollTop = body.scrollHeight;
}
export async function onAction(act, el) {
  if (act === 'pm-to') { newTo = g().resolvePerson(el.dataset.npc) || null; if (!newTo) toast('They could not be found.', { kind: 'warn' }); touch(); S.keepScroll = true; S.render(); return true; }
  if (act === 'pm-open') {
    const ch = document.querySelector('input[name="pm-ch"]:checked')?.value || 'phone';
    const topic = document.querySelector('[data-pm-topic]')?.value || '';
    const r = g().openThread({ npcId: newTo, channel: ch, topic });
    touch();
    if (r.threadId) { if (r.unsolicited) toast(esc(r.reason), { kind: 'warn' }); newTo = null; q = ''; location.hash = `#pm/${r.threadId}`; } else toast(esc(r.reason || 'No answer.'), { kind: 'warn' });
    return true;
  }
  if (act === 'pm-send') {
    if (S.busy) return true;
    const ta = document.querySelector('[data-pm-text]');
    const text = ta?.value.trim();
    if (!text) { toast('Say something first.'); return true; }
    S.busy = true;
    const out = document.querySelector('[data-out="pm-stream"]');
    const tid = el.dataset.thread;
    const t = safeView(`thread:${tid}`);
    if (out) { out.hidden = false; out.innerHTML = `${art.chatMessage({ id: 'mine', kind: 'chat', author: who(st().player.id), body: text, at: 'now' })}<div class="ap-chat"><div class="ap-chat-bubble"><span class="ap-chat-who">${esc(t?.with?.name || '')}</span><p class="ui-typing" data-out="typing">…</p></div></div>`; }
    el.disabled = true;
    try {
      const typing = out?.querySelector('[data-out="typing"]');
      const r = await g().sendMessage(tid, text, { onDelta: (soFar) => { if (typing) { try { art.typeOut(typing, soFar); } catch { typing.textContent = soFar; } } } });
      touch();
      if (r?.refused || r?.error) toast(esc(r.reason || r.error), { kind: 'warn' });
      if (r?.noReply) toast('Delivered. A message aimed at their own concerns is likelier to be answered: if they call back, the slip will be on your desk next turn.');
      if (r?.noted) toast(`In your notebook${r.noted.background ? ' (on background, not for attribution)' : ' (on the record)'}: “${esc(r.noted.text)}” <a href="#compose/columns/news_story">Write the story ›</a>`, { ms: 6500 });
      if (r?.promise) toast(`A promise is on the books: ${esc(r.promise.text || r.promise.label || 'see your Career page')}.`);
      if (r?.deal?.accepted) toast('A deal. It is on the books.');
    } catch (e) { toast(esc(e.message), { kind: 'error' }); }
    finally { S.busy = false; }
    S.keepScroll = true; S.render();
    return true;
  }
  if (act === 'pm-menu') { const r = g().proposeMenu(el.dataset.thread, el.dataset.menu); touch(); toast(esc(r.ok === false ? r.error : r.promise ? 'You gave your word. It is on the books.' : r.deal?.accepted ? 'They agree. It is on the books.' : 'They will not go for it.'), { kind: r.ok === false || (r.deal && !r.deal.accepted) ? 'warn' : 'info' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'pm-option') { const ta = document.querySelector('[data-pm-text]'); if (ta) { ta.value = el.dataset.text || ''; ta.focus(); } return true; }
  if (act === 'pm-close') { g().closeThread(el.dataset.thread); touch(); location.hash = '#pm'; return true; }
  if (act === 'pm-pin') { g().pinThread(el.dataset.thread); touch(); S.keepScroll = true; S.render(); return true; }
  return false;
}
