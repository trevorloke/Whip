// The margin beside every in-game page (a drawer under the strip on phones): hours and End the turn, notifications,
// who is around this week, the latest activity on the boards, the poll, and the next door.
import { S, g, st, W, art, esc, rng, who, weekOfLabel, turnOfLabel, slipFrom, slipLine } from '../core.js';
import { threadsOf, BOARDS, boardName } from '../forum/boards.js';
import { isUnread } from '../forum/store.js';
import * as C from '../forum/chatter.js';
import * as K from '../kit/forum.js';
import { hoursLeft } from '../forum/plan.js';
import { liveList } from './live.js';

/** The margin. In full (the Hill index and the phone drawer) it carries everything; beside any other page only the
 * turn: the hours, End the turn, and what waits on the desk folded to a count. */
export function side(o = {}) {
  const full = o.full !== false;
  const s = st();
  const d = g().view('desk');
  if (s.ending) return `<section class="ui-sidecard ui-sidecard--hours"><h3>The end of the chapter</h3><a class="ui-btn ui-btn--gold ui-btn--wide" href="#end">How it ends</a></section>`;
  if (d.phase === 'wrap') return `<section class="ui-sidecard ui-sidecard--hours"><h3>The turn is done</h3>${doneKey('ui-btn--gold ui-btn--wide')}</section>${onNow()}${notes()}`;
  const left = hoursLeft(d);
  const planned = d.hours.plan.reduce((n, a) => n + a.hours, 0);
  const hours = K.hoursCard(left, d.hours.budget, { week: 'This turn', note: planned ? `${Math.round(planned * 10) / 10} h planned in My Office.` : 'Nothing booked yet: your hours are yours to spend.', end: !(S.route?.name === 'office' && S.route.args?.[0] === 'end') });
  if (!full) return `${hours}${deskFold()}`;
  return `${hours}${onNow()}${notes()}${around()}${activity()}${poll()}${nextDoor()}`;
}
/** When the turn is done: the way to its review, and on the review itself, where that key would lead nowhere, the way on. */
export function doneKey(cls) {
  const s = st(), here = S.route?.name === 'wrap' && (+S.route.args?.[0] || s.week) === s.week;
  return here ? `<button type="button" class="ui-btn ${cls}" data-action="next-week">On to the next turn ›</button>` : `<a class="ui-btn ${cls}" href="#wrap/${s.week}">The turn in review</a>`;
}
/** Live events to walk into this week: Question Period, a leadership race, the campaign, a nomination, election night. */
function onNow() {
  let items = [];
  try { items = g().live(); } catch { items = []; }
  return items.length ? `<section class="ui-sidecard ui-sidecard--live"><h3>On now</h3>${liveList(items)}</section>` : '';
}
function noteItems() {
  const s = st();
  const items = [];
  for (const v of s.house.pendingVotes || []) if (!v.playerVote) items.push({ kind: 'whip', text: `${v.confidence ? 'Three-line whip' : 'Vote'}: ${v.motion}`, ref: `vote/${v.id}`, unread: true });
  const seenSlip = new Set();
  for (const x of (s.inbox.slips || []).filter((y) => !y.answered && (y.lapseWeek == null || y.lapseWeek >= s.week)).reverse()) { const f = slipFrom(x); const line = slipLine(x); if (seenSlip.has(line) || seenSlip.size >= 4) continue; seenSlip.add(line); items.push({ kind: 'pm', text: line, ref: `pm/slip/${x.id}`, unread: true, who: f }); }
  const r = s.house.qpRoster?.[s.week];
  if (r && !Object.values(s.player.docs).some((d) => d.week === s.week && d.kind === 'qp_question' && d.status !== 'draft')) items.push({ kind: 'mention', text: 'You have a slot in Question Period', ref: `thread/qp-${s.week}`, unread: true });
  if ((s.hand || []).length) items.push({ kind: 'invite', text: `${s.hand.length} on the desk`, ref: 'intray', unread: false, count: s.hand.length });
  const latest = Object.keys(s.press.feed || {}).map(Number).sort((a, b) => b - a)[0];
  if (latest && (s.ui?.seen?.news || 0) < latest) items.push({ kind: 'press', text: "Saturday's papers are out", ref: `news/${latest}`, unread: true });
  return items.slice(0, 7);
}
const notes = () => K.notesCard(noteItems());
/** On your desk as a count that opens to the list (and what is on now), beside every page but the index. */
function deskFold() {
  const items = noteItems();
  let live = [];
  try { live = g().live(); } catch { live = []; }
  const n = items.reduce((k, x) => k + (x.count || 1), 0);
  if (!n && !live.length) return '';
  const label = n ? `<b>${n}</b> on your desk` : 'On now';
  return `<details class="ui-sidecard pr-deskfold"><summary>${label}${live.length && n ? ` · ${live.length} on now` : ''}</summary>${live.length ? `<div class="pr-deskfold-live">${liveList(live)}</div>` : ''}${K.notesCard(items).replace('<h3>On your desk</h3>', '')}</details>`;
}
/** How many things wait on the desk this turn (the strip on a narrow screen prints it). */
export function deskCount() { try { return noteItems().reduce((n, x) => n + (x.count || 1), 0); } catch { return 0; } }
function around() {
  const s = st();
  const r = rng('around', s.week);
  const O = C.officers();
  const mine = s.player.position === 'media' ? null : C.whipOf(s.player.party, s.government?.party || 'PC');
  // four at most, and a mix: your whip, a colleague, someone opposite and a reporter (the Rolodex has everyone)
  const own = r.shuffle(C.mpsOf(s.player.party)).slice(0, 3);
  const ids = [...new Set([mine, own[0], r.pick(C.mpsOf('LIB')), r.pick(C.reporters()), own[1], own[2]].filter(Boolean))];
  const people = ids.map((id) => who(id)).filter(Boolean).slice(0, 4);
  const total = new Set([...C.mpsOf(s.player.party), ...C.mpsOf('LIB'), ...C.mpsOf('NDP'), ...C.reporters()]).size;
  return K.whoCard(people, 'People to know', { n: Math.max(0, total - people.length - 1), href: '#rolodex' });
}
function activity() {
  const s = st();
  const boards = ['caucus', 'qp', 'releases', 'riding', 'gossip', 'party_forum', 'venues', 'scrums'];
  const items = [];
  for (const b of boards) {
    if (!BOARDS[b]) continue;
    let ts = [];
    try { ts = threadsOf(b); } catch { ts = []; }
    for (const t of ts.slice(0, 2)) {
      const p = [...t.allPosts].reverse().find((x) => x.author);
      if (p && t.lastWeek >= s.week - 1) items.push({ who: p.author, text: `in ${boardName(b)}: ${t.title}`, threadId: t.id, at: p.at, unread: isUnread(t) });
    }
  }
  return K.activityCard(items.slice(0, 6));
}
function poll() {
  const p = g().view('pulse').poll;
  if (!p?.national) return '';
  return `<section class="ui-sidecard"><h3>The polls</h3>${art.pollList(p)}<a href="#pulse">The Pulse ›</a></section>`;
}
function nextDoor() {
  const c = g().view('career');
  const nd = c.nextDoor;
  if (!nd) return '';
  return `<section class="ui-sidecard"><h3>The next door</h3><p><b>${esc(nd.label)}</b></p>${nd.ok ? '<p class="ui-ok">Within reach.</p>' : (nd.unmet || []).slice(0, 2).map((u) => `<p class="ui-dim">${esc(u.req)}: ${esc(typeof u.have === 'number' ? `${Math.round(u.have * 10) / 10} of ${u.need}` : `${u.have} (needed: ${u.need})`)}</p>`).join('')}<a href="#career">Your career ›</a>${nd.nextRound ? `<p class="ui-dim">Next round ${esc(nd.nextRoundWords)}.</p>` : ''}</section>`;
}
void W;
