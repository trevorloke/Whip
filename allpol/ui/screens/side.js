// The side panel beside every in-game page (below the page on phones): hours and End the week, notifications,
// who is around this week, the latest activity on the boards, the poll, and the next door.
import { g, st, W, art, esc, rng, who, weekOfLabel, slipFrom, slipLine } from '../core.js';
import { threadsOf, BOARDS, boardName } from '../forum/boards.js';
import { readCount } from '../forum/store.js';
import * as C from '../forum/chatter.js';

export function side() {
  const s = st();
  const d = g().view('desk');
  if (s.ending) return `<section class="ap-side"><h3>The end of the chapter</h3><a class="ap-btn ap-btn--gold ap-btn--wide" href="#end">How it ends</a></section>`;
  if (d.phase === 'wrap') return `<section class="ap-side"><h3>The week is done</h3><a class="ap-btn ap-btn--gold ap-btn--wide" href="#wrap/${s.week}">The week in review</a></section>${notes()}`;
  const left = Math.max(0, Math.round((d.hours.free - d.hours.plan.reduce((n, a) => n + a.hours, 0) - (s.player.hours.talkHours || 0) - (s.player.hours.cardHours || 0)) * 10) / 10);
  return `${art.hoursPanel(left, d.hours.budget, { week: weekOfLabel(s.week) })}${notes()}${around()}${activity()}${poll()}${nextDoor()}`;
}
function notes() {
  const s = st();
  const items = [];
  for (const v of s.house.pendingVotes || []) if (!v.playerVote) items.push({ kind: 'whip', text: `${v.confidence ? 'Three-line whip' : 'Vote'}: ${v.motion}`, ref: `vote/${v.id}`, unread: true });
  for (const x of (s.inbox.slips || []).filter((y) => !y.answered && (y.lapseWeek == null || y.lapseWeek >= s.week)).slice(0, 4)) { const f = slipFrom(x); items.push({ kind: 'pm', text: slipLine(x), ref: `pm/slip/${x.id}`, unread: true, who: f }); }
  const r = s.house.qpRoster?.[s.week];
  if (r && !Object.values(s.player.docs).some((d) => d.week === s.week && d.kind === 'qp_question' && d.status !== 'draft')) items.push({ kind: 'mention', text: 'You have a slot in Question Period', ref: `thread/qp-${s.week}`, unread: true });
  if ((s.hand || []).length) items.push({ kind: 'invite', text: `${s.hand.length} on the desk`, ref: 'intray', unread: false });
  const latest = Object.keys(s.press.feed || {}).map(Number).sort((a, b) => b - a)[0];
  if (latest && (s.ui?.seen?.news || 0) < latest) items.push({ kind: 'press', text: "Saturday's papers are out", ref: `news/${latest}`, unread: true });
  return items.length ? art.notifications(items.slice(0, 7)) : '';
}
function around() {
  const s = st();
  const r = rng('around', s.week);
  const O = C.officers();
  const ids = [...new Set([O.chiefGovernmentWhip, ...r.shuffle(C.mpsOf(s.player.party)).slice(0, 3), r.pick(C.mpsOf('LIB')), r.pick(C.reporters())])].filter(Boolean);
  return art.whoAround(ids.map((id) => who(id)).filter(Boolean), { title: "Who's around" });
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
      if (p && t.lastWeek >= s.week - 1) items.push({ who: p.author, text: `in ${boardName(b)}: ${t.title}`, threadId: t.id, at: p.at, unread: t.allPosts.length > readCount(t.id) });
    }
  }
  return art.activityFeed(items.slice(0, 6), { title: 'Latest activity' }).replace(/href="#thread\/"/g, 'href="#index"');
}
function poll() {
  const p = g().view('pulse').poll;
  if (!p?.national) return '';
  return `<section class="ap-side"><h3>The polls</h3>${art.pollList(p)}<a href="#pulse">The Pulse ›</a></section>`;
}
function nextDoor() {
  const c = g().view('career');
  const nd = c.nextDoor;
  if (!nd) return '';
  return `<section class="ap-side"><h3>The next door</h3><p><b>${esc(nd.label)}</b></p>${nd.ok ? '<p class="ui-ok">Within reach.</p>' : (nd.unmet || []).slice(0, 2).map((u) => `<p class="ui-dim">${esc(u.req)}: ${esc(Math.round(u.have * 10) / 10)} of ${esc(u.need)}</p>`).join('')}<a href="#career">Your career ›</a></section>`;
}
void W;
