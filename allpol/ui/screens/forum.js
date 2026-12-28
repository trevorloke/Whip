// The forum itself (FORUM-UX §1–§4): the board index with this week's briefing, board thread lists, threads with
// posts and author sidebars, the composer (judged writing costs hours and is graded by the game master; plain posts
// are free and move nothing), and the panels a thread can carry: a vote to cast, a QP slot, a scrum, a venue.
import { S, g, st, W, art, esc, rng, who, toast, touch, weekOfLabel, turnOfLabel, words as wc, plural, slipFrom } from '../core.js';
import { boardDesc, boardWords, districtName, BOARDS, KINDS, threadsOf, findThread, indexView, boardName, kindHours, kindBand, roleFlags, subforumsOf, boardSummary, PARENT, SUBFORUMS } from '../forum/boards.js';
import { postWriting, postPlain, ensurePlanned, bandLabel, talkTo } from '../forum/actions.js';
import { markRead, markThreadRead, markUnread, readCount, isUnread, postHash, saveDraft, draft, ui as fui } from '../forum/store.js';
import * as C from '../forum/chatter.js';
import { DOC_KINDS, partyLine, lineWords } from '../bridge.js';
import * as K from '../kit/forum.js';
import { dress, heard, unhear, applause } from '../forum/people.js';
import { cheer, stampsIn, commission, bigMoment } from '../kit/delight.js';
import { refine } from '../kit/stage.js';
import { hoursLeft } from '../forum/plan.js';
import { actionsPanel, tripPanel, arrivalsPanel } from '../forum/institutions.js';
import { instrument } from '../forum/instruments.js';
import { INST_BY_ID, INSTITUTIONS, homeBase } from '../bridge.js';
import { confirmDialog } from '../kit/dialog.js';
import { boardHead, boardPlateId } from '../forum/boardhead.js';
import { ridingPicture } from '../kit/liveslots.js';
import { swingNoise } from '../kit/board.js';
import { catBand } from '../forum/places.js';

// the welcome of a member who has just taken the oath is read in Rideau Hall's light (S.sworn: ui/screens/create.js)
refine('thread', ([id]) => (id === 'cl-welcome' && S.sworn ? 'oath' : null));

const PER = 15;
const comp = {}; // composer state per place: {kind, docId}

export function render({ sub, args }) {
  if (sub === 'index') return index();
  if (sub === 'board') return board(args[0], +args[1] || 1);
  if (sub === 'thread') return threadView(args[0], args[1]);
  if (sub === 'compose') return composePage(args[0]);
  if (sub === 'unread') return unread();
  if (sub === 'search') return search(args[0] || '');
  return index();
}

// ------------------------------------------------------------------------------------------------ the index
function index() {
  const s = st();
  const d = g().view('desk');
  const c = ctxLite();
  const narrow = typeof matchMedia === 'function' && matchMedia('(max-width: 759px)').matches;
  const pos = c.p.position || 'mp';
  const cats = indexView().map((cat) => {
    const boards = cat.boards.map((b) => (BOARDS[b.id]?.href ? { ...b, href: BOARDS[b.id].href } : b));
    const band = catBand(cat.id, { position: pos, riding: c.r, prov: c.prov, party: c.p.party });
    const bandHtml = band ? art.plate(band.id, { ratio: '4:1', className: 'pr-cat-band', sizes: '(max-width: 760px) 100vw, 600px' }) : '';
    const logo = cat.id === 'party' && c.p.party && art.PARTY[c.p.party] ? `<span class="pr-cat-logo">${art.emblem(c.p.party, { size: 24 })}</span>` : '';
    const extra = cat.id === 'parliament' ? houseStrip() : '';
    // on a phone the strips are closed, except the player's party, Parliament and anything with something new
    const collapsed = narrow && !['party', 'parliament'].includes(cat.id) && !boards.some((b) => b.unread);
    return { ...cat, boards, band: bandHtml, logo, extra, collapsed };
  });
  return `${briefing(d)}<section class="ui-index"><h2 class="ui-sec"><span>The Hill</span><small>every room on and off Parliament Hill · ${esc(turnOfLabel(s.week))}</small></h2>${toolbar()}${applaudedPanel()}${K.boardIndex(cats)}${K.legend()}</section>`;
}
/** The House in one bar, for the Parliament strip of the index: the Big Board's seat bar, the majority notch. */
function houseStrip() {
  let seats = null;
  try { seats = g().view('house').seats; } catch { seats = null; }
  if (!seats) return '';
  const vac = +(seats.vacant || 0);
  return `<div class="pr-cat-seats">${K.seatBar(seats, { total: 282, majority: Math.floor((282 - vac) / 2) + 1 })}</div>`;
}
function hookHref(h) {
  const a = h.action || {};
  if (a.type === 'compose') return composeHref(a.ref);
  if (a.type === 'card' || a.type === 'arc' || a.type === 'storylet') return '#intray';
  if (a.type === 'thread' || a.type === 'slip') return `#pm/slip/${a.ref}`;
  if (a.type === 'vote') return `#vote/${a.ref}`;
  if (a.type === 'npc') return `#person/${a.ref}`;
  if (a.type === 'board') return `#board/${a.ref}`;
  return '#office';
}
export function composeHref(docKind) {
  const s = st();
  if (docKind === 'qp_question') return `#thread/qp-${s.week}`;
  if (docKind === 'maiden_speech' || docKind === 'debate_speech') return `#compose/commons/${docKind}`;
  if (docKind === 'so43') return `#compose/so43/so43`;
  if (docKind === 'caucus_speech') return `#thread/cau-w${s.week}`;
  if (docKind === 'caucus_submission') return '#compose/caucus_committees/caucus_submission';
  if (docKind === 'pitch_letter') return '#compose/riding/pitch_letter';
  if (docKind === 'news_story' || docKind === 'column' || docKind === 'op_ed') return `#compose/columns/${docKind}`;
  return `#compose/releases/press_release`;
}
const clip = (t, n) => { const x = String(t || '').trim(); if (x.length <= n) return x; const cut = x.slice(0, n); return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), n * 0.6)).replace(/[\s,;:.]+$/, '')}…`; };
function hookLabel(h) {
  const a = h.action || {};
  if (a.type === 'card') {
    // the in-tray's card, with its {company}, {employer} and {town} filled in from the player's own answers
    let cv = null; try { cv = g().view('intray').cards.find((x) => x.cardId === a.ref) || null; } catch { cv = null; }
    if (cv?.title) return clip(`${cv.title}: ${cv.text || ''}`.replace(/: $/, ''), 140);
    if (cv?.text) return clip(cv.text, 110);
    return h.label;
  }
  if ((a.type === 'thread' || a.type === 'slip') && /^[a-z]/.test(h.label)) {
    const sl = (st().inbox.slips || []).find((x) => x.id === a.ref);
    const f = sl ? slipFrom(sl) : null;
    if (f?.name) return `${f.name} ${h.label}`;
  }
  return h.label;
}
/** The briefing as a typed memo from the player's own office: 'Order of the day', three items, then where they stand. */
function briefing(d) {
  const s = st(), p = s.player;
  const sb = d.stateBlock || {};
  const conf = (sb.confidence || []).map((c) => `<li>${art.meter(c.value / 100, { kind: 'bar', label: c.label, band: c.band, valueText: String(Math.round(c.value)) })}</li>`).join('');
  const digest = [...(d.briefing.digest || []), ...(d.briefing.houseBusiness || [])].slice(0, 5);
  const line = (x) => (typeof x === 'string' ? x : x.text || x.headline || (x.motion ? (x.id === 'V-1979-12-13' ? `Thursday 13 December, late in the evening: the House votes on ${x.motion.replace(/\s*\(non-confidence\)$/, '')}. If it carries, the government falls.` : `${x.confidence ? 'A confidence vote' : 'A recorded division'} ${x.week > s.week ? 'next week' : 'this week'}${x.dateLabel ? `, ${x.dateLabel}` : ''}: ${x.motion}.`) : ''));
  const paras = digest.map(line).filter(Boolean);
  const lede = (paras.length ? paras : [openingLine(s.week, d)]).slice(0, 2).map((t) => `<p>${esc(t)}</p>`).join('');
  const items = (d.hooks || []).slice(0, 3).map((h, i) => `<li><a class="ui-hook pr-od-item" href="${hookHref(h)}"><span class="pr-od-n" aria-hidden="true">${i + 1}.</span><span>${esc(hookLabel(h))}</span><b aria-hidden="true">›</b></a></li>`).join('');
  const bc = d.bigCall;
  const big = bc ? `<div class="ui-bigcall">${art.stamp('BIG CALL', { tone: '#B3201A', size: 96 })}<div><b>${esc(bc.title || bc.label || '')}</b>${bc.text ? `<p>${esc(bc.text)}</p>` : ''}<a class="ui-btn ui-btn--gold" href="${bc.voteId ? `#vote/${bc.voteId}` : bc.action?.type === 'screen' && String(bc.action.ref).startsWith('vote:') ? `#vote/${String(bc.action.ref).slice(5)}` : bc.action?.type === 'compose' ? composeHref(bc.action.ref) : '#house'}">Decide ›</a></div></div>` : '';
  const from = { mp: 'Your Hill office', candidate: 'Your campaign office', senator: 'Your Senate office', media: 'The Press Gallery desk' }[p.position || 'mp'] || 'Your office';
  const gallup = sb.gallup?.national ? `<p class="ui-gallup">Gallup, published ${esc(weekOfLabel(sb.gallup.week))}: ${Object.entries(sb.gallup.national).filter(([k, v]) => typeof v === 'number' && k !== 'OTH').map(([k, v]) => `${esc(PARTY_SHORT[k] || k)} ${Math.round(v)}%`).join(' · ')}</p>` : '';
  const state = conf || gallup ? `<div class="ui-briefing-state"><h2>Where you stand</h2><ul class="ui-conf">${conf}</ul>${gallup}${sb.promises?.length ? `<p class="ui-dim">${plural(sb.promises.length, 'promise')} outstanding.</p>` : ''}</div>` : '';
  return `<section class="ui-briefing pr-od" aria-label="This turn's briefing"><div class="pr-od-memo g-stock stock--bond"><div class="ui-briefing-text"><p class="pr-od-k">Memorandum</p><h1>Order of the day</h1><dl class="pr-od-to"><dt>To</dt><dd>${esc(p.name || '')}</dd><dt>From</dt><dd>${esc(from)}</dd><dt>Re</dt><dd>${esc(d.sessionLabel)}</dd></dl><div class="pr-od-lede">${lede}</div></div>
  <div class="ui-briefing-plate">${items ? `<ol class="ui-hooks pr-od-items">${items}</ol>` : '<p class="pr-od-quiet">A quiet desk. Read the boards, ring someone, or plan the fortnight.</p>'}<a class="ui-btn ui-btn--ink" href="#office">Plan the turn in My Office</a></div></div>
  ${state}${big}</section>`;
}
const PARTY_SHORT = { PC: 'PC', LIB: 'Liberal', NDP: 'NDP', SC: 'Créditiste' };
function openingLine(week, d) {
  const p = st().player, pos = p.position || 'mp';
  const first = (st().arrivals || []).slice(-1)[0];
  if (week <= 2 || (first && week - first.week < 2)) return ({
    mp: 'Your first turn as a Member of Parliament. The Clerk has your file, the whip has your number and the riding expects you home. The House does not sit until the autumn: this summer is for the riding, the caucus and learning the place.',
    candidate: 'Your first turn as a candidate. No seat yet: the doorsteps, the halls and the local paper are where you win one. The House is something you watch from the public gallery, for now.',
    senator: 'Your first turn in the Senate. The Red Chamber sits on its own calendar; your caucus meets with the Commons members on Wednesday, and the committees want people who read the bills.',
    staffer: 'Your first turn on the party staff. Your principal needs lines, briefs and someone who answers the telephone; the caucus research bureau needs everything yesterday.',
    organiser: 'Your first turn as a party organiser. Nominations, memberships, money and the next campaign: start with the lists, and with whoever is not returning calls.',
    media: 'Your first turn in the Press Gallery. Cover what happens, interview anyone in any party, and find the story before the others do.',
    mla: `Your first turn of the federal season. You hold a seat in ${p.present?.prov ? 'the provincial legislature' : 'your legislature'}; Ottawa is where half your constituents' questions are decided.`,
    mayor: `Your first turn of the federal season. ${p.present?.place || p.home?.town || 'The town'} needs Ottawa's grants, its post office and its patience; council needs you on Tuesday.`,
    lobbyist: 'Your first turn in the trade. A client, a case and a list of people who decide it: ministers, their staff, the backbench and the Gallery.',
    union: 'Your first turn in Ottawa for the members: wages, the UI cheque and the plants. Make the government hear it, and the opposition say it.',
    business: 'Your first turn in Ottawa for the firm: interest rates, the budget and the party\'s dinners. Everyone wants your confidence; few have earned it.',
  })[pos] || '';
  if (d.sitting) return pos === 'mp' ? 'The House sits. Question Period at 2:15, statements before it, caucus on Wednesday morning. The Gallery is watching the minority arithmetic.' : 'The House sits: Question Period at 2:15, and the Gallery watching the minority arithmetic. Everyone with business on the Hill is in town.';
  return pos === 'mp' ? 'Recess. The riding, the barbecue circuit and the telephone. The government is settling in; the Opposition is regrouping.' : 'Recess on the Hill. The government is settling in, the Opposition is regrouping, and the people who make the country\'s case are out making it.';
}

// ------------------------------------------------------------------------------------------------ a board
/** The forum's tool row: What's new (with its count), search, and mark everything read. */
function toolbar(extra = '') {
  const n = newThreads().length;
  return `<div class="ui-ftools"><a class="ui-btn ui-btn--small${n ? ' ui-btn--gold' : ''}" href="#unread">What's new${n ? ` <b>${n}</b>` : ''}</a><form class="ui-ftools-search" onsubmit="return false" role="search"><input class="k-line" type="search" placeholder="Search the forum" aria-label="Search the forum" data-search><button type="button" class="ui-btn ui-btn--small" data-action="do-search">Search</button></form>${extra}<button type="button" class="ui-btn ui-btn--small" data-action="mark-all-read">Mark all read</button></div>`;
}
function rowOf(t) {
  const n = t.allPosts.length;
  const last = [...t.allPosts].reverse().find((p) => p.author);
  const lastP = n > 1 ? t.allPosts[n - 1] : null;
  const body = lastP ? (Array.isArray(lastP.body) ? lastP.body.join(' ') : String(lastP.body || '')).replace(/\s+/g, ' ').trim() : '';
  return { id: t.id, title: t.title, starter: t.starter, replies: Math.max(0, n - 1), views: 20 + (rng('v', t.id).int(5, 400)) + n * 7, unread: isUnread(t), sticky: !!t.sticky, tags: t.tags || [], stage: t.stage, locked: !!t.locked, hot: n > 8, last: last ? { who: last.author, at: last.at } : null, at: t.allPosts[0]?.at, pages: Math.ceil(n / PER), lastLine: body ? clip(body, 140) : '' };
}
function board(id, page) {
  const b = BOARDS[id];
  if (!b) return `<section class="ui-panel"><h2>No such board.</h2><p><a href="#index">Back to the index</a></p></section>`;
  if (b.href) { setTimeout(() => { location.hash = b.href; }, 0); return ''; }
  const c = ctxLite();
  const lock = b.lock?.(c) || null;
  const all = threadsOf(id);
  const pages = Math.max(1, Math.ceil(all.length / 25));
  S.pageBase = `#board/${id}/`;
  const kinds = lock ? [] : (b.kinds?.(c) || []);
  const empty = K.emptyState(lock || (['commons', 'qp', 'so43', 'business'].includes(id) && !c.sitting && c.week < 19 ? 'The House rises until the Speech from the Throne on 9 October.' : 'Nothing has been posted here yet.'), !lock && kinds.length ? `<button type="button" class="ui-btn ui-btn--ink" data-action="new-thread" data-board="${esc(id)}">Start the first thread</button>` : '<a class="ui-btn" href="#index">Back to the Hill</a>');
  const html = K.threadList({ head: false, board: { id, name: boardName(id), desc: boardDesc(id), icon: b.icon }, threads: all.slice((page - 1) * 25, page * 25).map(rowOf), page, pages, base: `#board/${id}/`, empty });
  // sub-boards: a quiet row of links under the things to do
  const subs = subforumsOf(id);
  const subHtml = subs.length ? `<nav class="ui-subforums pr-subrow" aria-label="Rooms off this one"><span class="pr-subrow-k">Also here</span><ul>${subs.map((x) => { const sm = boardSummary(x.id); return `<li><a href="${esc(sm.href || `#board/${x.id}`)}">${esc(sm.name)}</a>${sm.unread ? ' <span class="ui-new">New</span>' : ''}</li>`; }).join('')}</ul></nav>` : '';
  const parent = PARENT[id] && BOARDS[PARENT[id]]?.show(ctxLite()) ? PARENT[id] : null;
  const trail = [{ label: 'AllPol', href: '#index' }, { label: districtName(b.cat) || b.catTitle }, ...(parent ? [{ label: boardName(parent), href: `#board/${parent}` }] : []), { label: boardName(id) }];
  const tools = `<div class="ui-ftools"><button type="button" class="ui-btn ui-btn--small" data-action="mark-board-read" data-board="${esc(id)}">Mark this board read</button></div>`;
  // the caucus room, the whip's office and every other party room lead to the Party page (standing, leaving, other parties)
  const strip = ['party', 'independents'].includes(b.cat) ? `<p class="ui-pty-strip">${c.suspended ? 'You are suspended from caucus.' : c.independent ? 'You sit as an independent.' : id === 'whip' ? 'Your file with the whip, any warning, and what follows from it:' : 'Your standing in the party, leaving it, and other parties:'} <a href="#party">Your party page ›</a></p>` : '';
  const acts = INST_BY_ID[id] && !lock ? actionsPanel(id) : '';
  const press = id === 'scrums' && !lock ? pressPanel() : '';
  // one live line: how many threads, how many unread, and the newest
  const fresh = all.filter((t) => isUnread(t)).length;
  const newest = all.find((t) => !t.sticky) || all[0];
  const live = all.length ? `${plural(all.length, 'thread')}${fresh ? ` · <b>${fresh} new</b>` : ''}${newest ? ` · latest: <a href="#thread/${esc(newest.id)}">${esc(newest.title)}</a>` : ''}` : '';
  const head = boardHead({ id, cat: b.cat, name: boardName(id), desc: boardDesc(id), live, party: c.p?.party, picture: id === 'riding' ? ridingPicture() : null, seal: art.sealKeyOf(id) ? art.seal(art.sealKeyOf(id), { size: 56 }) : '' });
  const instr = lock ? '' : instrument(id);
  // things to do: the new-thread key, or the reason the door is shut
  const reason = lock || (kinds.length ? null : 'Nothing to post here this week. Read on.');
  const todo = `<div class="pr-board-todo">${reason ? `<p class="ui-lockreason">${esc(reason)}</p>` : `<button type="button" class="ui-btn ui-btn--ink" data-action="new-thread" data-board="${esc(id)}">New thread</button>`}</div>`;
  return `${crumbs(trail)}${head}${instr}${all.length ? todo : ''}${strip}${acts}${press}${subHtml}${html}${all.length ? tools : ''}`;
}
function ctxLite() {
  const s = st(), w = W();
  const p = s.player, hb = homeBase(s, w), r = hb.riding;
  return { s, w, p, r, week: s.week, sitting: g().view('desk').sitting, gov: p.party === s.government?.party, region: hb.region, prov: hb.prov, ...roleFlags(s) };
}
const crumbs = (trail) => K.crumbs(trail);

// ------------------------------------------------------------------------------------------------ a thread
/** A board's place, named for the director: a thread and a new thread are read at the board they stand on. */
const placeShot = (id) => art.shot((id === 'riding' && ridingPicture()?.id) || boardPlateId(id, BOARDS[id]?.cat));
function threadView(id, pageArg) {
  const t = findThread(id);
  if (!t) return `<section class="ui-panel"><h2>That thread has gone.</h2><p>It may belong to an earlier week. <a href="#index">Back to the index</a></p></section>`;
  const b = BOARDS[t.board] || {};
  const n = t.allPosts.length;
  const pages = Math.max(1, Math.ceil(n / PER));
  const page = pageArg === 'last' ? pages : Math.min(pages, +pageArg || 1);
  S.pageBase = `#thread/${id}/`;
  S.curThread = t;
  const posts = t.allPosts.slice((page - 1) * PER, page * PER).map((p) => decoratePost(p, t));
  const qpLead = t.board === 'qp' ? qpThreadStage(t) + (t.slot ? slotPanel(t.slot) : '') : '';
  const html = K.thread({ lead: qpLead, id: t.id, title: t.title, board: { id: t.board, name: boardName(t.board) }, crumbs: [{ label: 'AllPol', href: '#index' }, { label: boardName(t.board), href: `#board/${t.board}` }, { label: t.title }], tags: t.tags, stage: t.stage, floor: t.floor, locked: t.locked, posts, page, pages }, { heard: new Set(posts.filter((x) => x.applause?.mine).map((x) => x.id)), base: `#thread/${id}/` });
  const c = ctxLite();
  const lock = b.lock?.(c);
  let kinds = lock ? [] : (b.kinds?.(c) || []);
  // a question slot (this week's, or next week's in a two-week turn) opens the composer until that week's question is in
  if (t.board === 'qp') kinds = t.slot && !lock && !Object.values(st().player.docs).some((d) => d.week === (t.slot.week ?? st().week) && d.kind === 'qp_question' && ['judged', 'aide', 'applied', 'held'].includes(d.status)) ? ['qp_question'] : [];
  if (t.board === 'commons' && t.id !== `floor-w${st().week}` && t.id !== 'floor-throne' && t.id !== 'floor-budget' && !t.player) kinds = kinds.filter((k) => k !== 'maiden_speech');
  const panels = [t.slot && t.board !== 'qp' ? slotPanel(t.slot) : '', t.vote ? votePanel(t.vote) : '', t.scrum ? scrumPanel(t) : '', t.venue ? venuePanel(t) : '', t.trip && !lock ? tripPanel(t) : '', t.arrivals && !lock ? arrivalsPanel(t) : ''].join('');
  const composer = t.locked ? '' : kinds.length ? composerHtml(`t:${t.id}`, kinds, { threadId: t.id }) : lock ? `<p class="ui-lockline">${esc(lock)}</p>` : '';
  const tools = `<div class="ui-ftools"><button type="button" class="ui-btn ui-btn--small" data-action="mark-unread" data-thread="${esc(t.id)}" data-board="${esc(t.board)}">Mark unread</button><a class="ui-btn ui-btn--small" href="#unread">What's new</a>${t.inst && !t.trip && !t.arrivals && !lock ? `<a class="ui-btn ui-btn--small ui-btn--gold" href="#board/${esc(t.board)}">What you can do here ›</a>` : ''}</div>`;
  const sworn = id === 'cl-welcome' && page === 1 && S.sworn ? commission(S.sworn) : '';
  return `${sworn || placeShot(t.board)}${panels}${html}${tools}${composer}`;
}
// post ids are rebuilt with the forum; a post's place in its thread is what stays put
// a hear-hear is keyed by the post's content (its author and words), so it stays with the post when a thread changes
// 'Shame!' is a heckle, and heckles belong to the floor of the House
const FLOOR = new Set(['commons', 'qp', 'so43', 'business', 'committees', 'hansard']);
const hearKey = (t, p) => `${t.id}~${postHash(p)}`;
const oldHearKey = (t, p) => `${t.id}~${t.allPosts.indexOf(p)}`;
function decoratePost(p, t) {
  const x = { ...p };
  if (x.kind === 'gm' && x.result && !x.result.preview) x.result.preview = [];
  if (x.author && x.author.kind !== 'player' && x.kind !== 'speaker' && x.kind !== 'gm' && x.kind !== 'system' && x.kind !== 'division') x.actions = FLOOR.has(t.board) ? ['hear', 'reply', 'heckle', 'quote', 'pm'] : ['hear', 'reply', 'quote', 'pm'];
  if (x.author && x.kind !== 'gm' && x.kind !== 'chat') x.author = dress(x.author);
  // the Game Master's desk is out of character: nobody applauds a question or its answer
  if (t.board === 'gm_ask') { x.actions = x.author?.kind === 'player' ? [] : x.actions; return x; }
  if (x.kind !== 'gm' && x.kind !== 'system' && x.kind !== 'division') {
    // "Hear, hear!": who else applauded (NPCs applaud the player's posts too, more when the piece landed)
    let band = null;
    if (p.author?.kind === 'player') { const i = t.allPosts.indexOf(p); const gm = t.allPosts.slice(i + 1, i + 3).find((q) => q.kind === 'gm' && q.result); band = gm?.result?.band || p.result?.band || null; }
    const key = hearKey(t, p);
    x.applause = applause({ ...p, id: key, origId: p.id }, { band, mine: !!(heard()[key] || heard()[oldHearKey(t, p)]) });
    const shamed = !!st().player?.shames?.[key];
    x.reactions = { hear: x.applause ? x.applause.count : 0, heckle: (x.reactions?.heckle || p.heckles || 0) + (shamed ? 1 : 0) };
    x.shamed = shamed;
  }
  return x;
}
/**
 * The floor at the top of a Question Period thread: the member asking (the player when it is their slot, else the
 * thread's first poster) facing the minister, the Speaker between with no party tag, and ONE noise meter set by the
 * heckles the thread has drawn.
 */
function qpThreadStage(t) {
  const posts = t.allPosts || [];
  const me = st().player;
  const floor = posts.filter((p) => p.author && !['speaker', 'system', 'gm', 'division'].includes(p.kind) && !/speaker/i.test(p.author.title || ''));
  const asker = t.slot ? who(me.id) : floor[0]?.author || null;
  const minister = t.slot?.ministerId ? who(t.slot.ministerId) : floor.find((p) => p.author.id !== asker?.id && p.author.party !== asker?.party)?.author || null;
  const role = (x, dflt) => String(x?.title || x?.role || dflt).replace(/,?\s*\b(PC|LIB|NDP|SC|CCF|BQ)\b/g, '').trim() || dflt;
  if (!asker && !minister) return '';
  let speaker = null;
  try { speaker = g().view('chamber')?.speaker || null; } catch { speaker = null; }
  const heckles = posts.reduce((n, p) => n + (+p.heckles || +p.reactions?.heckle || 0), 0);
  const noise = Math.min(100, 10 + Math.round(heckles * 1.5) + Math.max(0, floor.length - 2) * 2);
  return `<div class="g-record sb-stage pr-qp-stage" data-heat="${noise}" data-from="0" data-qpstep="t:${esc(t.id)}">${art.stageStrip({
    left: asker ? { who: asker, party: asker.party, role: t.slot ? 'Asking' : role(asker, 'Asking') } : null,
    right: minister ? { who: minister, party: minister.party, role: role(minister, 'Answering') } : null,
    chair: { who: speaker, label: 'The Speaker', role: speaker ? 'Mr. Speaker' : 'In the Chair' },
    noise, dial: true,
  })}</div>`;
}
function slotPanel(slot) {
  const m = slot.ministerId ? who(slot.ministerId) : null;
  const wk = slot.week ?? st().week;
  const done = Object.values(st().player.docs).some((d) => d.week === wk && d.kind === 'qp_question' && d.status !== 'draft');
  return `<aside class="ui-panel ui-slot g-stock stock--canary pr-qp-slot" data-week="${wk}">${m ? art.face(m, { size: 'sm' }) : ''}<div><p class="ui-kicker">Your slot · ${esc(slot.day || 'Tuesday')}${wk > st().week ? ', next week' : ''}</p><h3>${slot.maiden ? 'Your maiden question' : 'A question in Question Period'}</h3><p>To ${m ? art.nameTag(m) : 'the government'}${m?.role ? `, ${esc(m.role)}` : ''}, on ${esc(slot.file || 'a file of your choosing')}. One question, one supplementary. The Speaker will cut you off at ninety words.</p>${done ? `<p class="ui-ok">${wk > st().week ? 'Written and with the Table for next week.' : 'Asked and answered this week.'}</p>` : '<p class="ui-dim">Post your question below. Your aide can read it first.</p>'}</div></aside>`;
}
function votePanel(v) {
  if (st().player.position && st().player.position !== 'mp') return `<aside class="ui-panel ui-votepanel"><div><p class="ui-kicker">Recorded division · ${esc(weekOfLabel(v.week))}</p><h3>${esc(v.motion)}</h3><p>Only Members of Parliament vote. You can watch from the gallery.</p></div></aside>`;
  const mine = v.playerVote || st().house.pendingVotes.find((x) => x.id === v.id)?.playerVote;
  // the member's own line (house.partyLine), never the raw motion's
  const line = partyLine(st(), st().house.pendingVotes.find((x) => x.id === v.id) || v);
  const lineWord = line === 'free' ? 'none: a free vote' : lineWords(line).short;
  return `<aside class="ui-panel ui-votepanel${v.confidence ? ' is-confidence' : ''}"><div><p class="ui-kicker">${v.confidence ? 'Confidence · three-line whip' : 'Recorded division'} · ${esc(weekOfLabel(v.week))}</p><h3>${esc(v.motion)}</h3><p>The whip's line: <b>${esc(lineWord)}</b>.${v.confidence ? ' If the government loses, Parliament is dissolved.' : ''}</p>
  <div class="ui-vote-buttons" role="group" aria-label="Your vote">${['yea', 'nay', 'abstain', 'absent'].map((c) => `<button type="button" class="ui-btn${mine === c ? ' ui-btn--gold' : ''}${c === line ? ' is-line' : ''}" data-action="cast-vote" data-vote="${esc(v.id)}" data-choice="${c}" aria-pressed="${mine === c}">${{ yea: 'Yea', nay: 'Nay', abstain: 'Abstain', absent: 'Stay away' }[c]}</button>`).join('')}</div>${mine ? `<p class="ui-ok">You will vote <b>${esc(mine)}</b>. The division is taken when the week ends.</p>` : ''}<a href="#vote/${esc(v.id)}">Go to the chamber ›</a></div></aside>`;
}
function scrumPanel(t) {
  return `<aside class="ui-panel ui-scrum"><div><h3>The scrum is forming outside the Chamber</h3><p>Microphones, notebooks and a CBC camera. Say something quotable, or nothing at all.</p><button type="button" class="ui-btn ui-btn--gold" data-action="join-scrum" data-topic="${esc(t.title)}">Step into the scrum</button></div></aside>`;
}
// a standing panel on the Scrums board, for every position and in recess too: call the press in, or take a scrum
function pressPanel() {
  const s = st(), pos = s.player.position || 'mp';
  if (pos === 'media') return `<aside class="ui-panel ui-presspanel" data-panel="press"><div><h3>The Gallery's side of the microphone</h3><p>Reporters go to press conferences; they do not call them. The week's conferences are listed below. To cover one for the paper, book it under Coverage in <a href="#office">My Office</a>; to put questions to someone yourself, ask them for an interview from their page.</p></div></aside>`;
  const apps = g().office()?.appearances || [];
  const btn = (k, label) => { const a = apps.find((x) => x.id === k); return a ? `<button type="button" class="ui-btn${k === 'press_conference' ? ' ui-btn--gold' : ''}" data-action="presser" data-kind="${k}"${a.done ? ' disabled' : ''}>${esc(label)} <i>(${a.hours} h${a.cost ? `, $${a.cost}` : ''})</i>${a.done ? ' · done this week' : ''}</button>` : ''; };
  return `<aside class="ui-panel ui-presspanel" data-panel="press"><div><h3>Call a press conference, or take a scrum</h3><p>Open to you in any week, sitting or not. Say what you came to say first; each later sentence answers a question in turn. The Gallery decides whether to come, and the next day's paper decides what it meant.</p><label class="ui-field"><span>On</span><input class="k-line" type="text" data-presser-topic maxlength="80" placeholder="The plant closing, the mortgage credit…"></label><label class="ui-field"><span>What you will say</span><textarea class="k-lines" data-presser-text rows="4" maxlength="1200" placeholder="Your statement, then your answers, one sentence each."></textarea></label><div class="ui-btnrow">${btn('press_conference', 'Call a press conference')}${btn('scrum', 'Take a scrum')}${btn('background', 'Brief the Gallery on background')}${btn('client_presser', 'A press conference with a client')}</div></div></aside>`;
}
function venuePanel(t) {
  const v = t.venue;
  return `<aside class="ui-panel ui-venue"><h3>${esc(v.name)}</h3><p>${esc(v.desc || '')}</p><ul class="ui-venue-people">${(t.here || []).map((id) => { const w = who(id); return w ? `<li>${art.face(w, { size: 'sm' })}<span>${art.nameTag(w)}<i>${esc(w.role || '')}</i></span><button type="button" class="ui-btn ui-btn--small" data-action="venue-join" data-npc="${esc(id)}" data-channel="${esc(v.channel || 'meeting')}" data-topic="${esc(v.name)}">Join</button></li>` : ''; }).join('')}</ul></aside>`;
}

// ------------------------------------------------------------------------------------------------ the composer
// The surface a piece is written on (style bible 6 and 7): the thing itself, on its own stock.
const SURFACE = {
  press_release: 'release', statement: 'release', maiden_speech: 'speech', debate_speech: 'speech', so43: 'speech', caucus_speech: 'speech', town_hall: 'speech', qp_question: 'speech',
  letter: 'letter', pitch_letter: 'letter', cabinet_memo: 'letter', caucus_submission: 'letter', callin: 'letter', op_ed: 'copy', news_story: 'copy', column: 'copy',
};
const surfaceOf = (k) => SURFACE[k] || 'memo';
function surfaceHead(surface, K) {
  const p = st().player;
  const office = `Office of ${p.name || ''}${p.party && art.PARTY[p.party] ? `, ${art.PARTY[p.party].name}` : ''}`;
  if (surface === 'release') return `<header class="pr-sheet-head pr-sheet-head--release"><b>For immediate release</b><span>${esc(office)}</span></header>`;
  if (surface === 'speech') return `<header class="pr-sheet-head pr-sheet-head--hansard"><b>House of Commons Debates</b><span>${esc(K.label)}</span></header>`;
  if (surface === 'letter') return art.channelChrome('letter', { title: K.label });
  if (surface === 'copy') return `<header class="pr-sheet-head pr-sheet-head--copy"><b>Copy</b><span>${esc(K.label)} · slug and byline: ${esc(p.name || '')}</span></header>`;
  return `<header class="pr-sheet-head pr-sheet-head--memo"><b>Memo pad</b><span>${esc(K.label)}</span></header>`;
}
/**
 * The composer (batch 6): you write on the thing itself (a release on the office letterhead with a Courier body, a
 * speech as a Hansard column, a letter on bond, a plain post on a memo pad), the measure capped at 66ch, the word
 * target as a rule under the sheet, ONE red key with a plain label and its cost in hours, and the staff's help as a
 * quiet row labelled 'Your staff'. The aide's memo slides in under it with its TO line filled.
 */
function composerHtml(key, kinds, place, opts = {}) {
  const cs = (comp[key] ||= { kind: opts.kind && kinds.includes(opts.kind) ? opts.kind : kinds[0] });
  if (!kinds.includes(cs.kind)) cs.kind = kinds[0];
  const dr = draft(key) || {};
  const K = KINDS[cs.kind];
  const hours = kindHours(cs.kind);
  const band = kindBand(cs.kind);
  const left = hoursLeft();
  const n = wc(dr.text || '');
  const judged = !!K.doc;
  const surface = surfaceOf(cs.kind);
  const stock = surface === 'copy' ? 'stock--newsprint' : surface === 'memo' ? 'stock--canary' : 'stock--bond';
  const max = band ? band[1] : 0;
  const rule = band ? `<div class="pr-wordrule" aria-hidden="true"><span class="pr-wordrule-fill" data-out="wordfill" style="width:${Math.min(100, Math.round((n / (max * 1.15)) * 100))}%"></span><i style="left:${Math.round((band[0] / (max * 1.15)) * 100)}%"></i><i style="left:${Math.round((max / (max * 1.15)) * 100)}%"></i></div>` : '';
  const verb = place.threadId ? (judged ? 'Send it' : 'Post the reply') : judged ? 'Send it' : 'Post the thread';
  return `<form class="ui-composer pr-composer" data-composer="${esc(key)}" data-thread="${esc(place.threadId || '')}" data-board="${esc(place.board || '')}" data-max="${max}" data-min="${band ? band[0] : 0}" onsubmit="return false">
  <h3 class="ui-comp-title">${place.threadId ? 'Your reply' : 'A new thread'}</h3>
  ${kinds.length > 1 ? `<div class="ui-comp-kinds pr-seg" role="radiogroup" aria-label="What you are writing">${kinds.map((k) => `<label class="ui-comp-kind${k === cs.kind ? ' is-on' : ''}"><input class="k-ring" type="radio" name="kind-${esc(key)}" value="${esc(k)}" data-comp="kind" ${k === cs.kind ? 'checked' : ''}><span>${esc(KINDS[k].label)}</span><i>${kindHours(k)} h</i></label>`).join('')}</div>` : ''}
  <div class="pr-sheet pr-sheet--${surface} g-stock ${stock}">${surfaceHead(surface, K)}
  ${!place.threadId ? `<label class="ui-comp-field pr-sheet-title"><span>${surface === 'release' ? 'Headline' : surface === 'copy' ? 'Headline' : 'Title'}</span><input class="k-line" type="text" data-comp="title" maxlength="90" value="${esc(dr.title || '')}" placeholder="A clear, specific title"></label>` : ''}
  <label class="ui-comp-field ui-comp-text"><span class="ui-sr">Text</span><textarea class="k-lines" data-comp="text" rows="${cs.kind === 'maiden_speech' || cs.kind === 'debate_speech' ? 14 : 8}" placeholder="${esc(K.hint)}">${esc(dr.text || '')}</textarea></label>
  ${cs.kind === 'qp_question' ? `<label class="ui-comp-field"><span>Supplementary (optional)</span><textarea class="k-lines" data-comp="supp" rows="3" placeholder="A short follow-up, if the answer dodges.">${esc(dr.supp || '')}</textarea></label>` : ''}
  ${surface === 'release' ? '<p class="pr-sheet-end" aria-hidden="true">-30-</p>' : ''}</div>
  ${rule}<div class="ui-comp-bar"><span class="ui-comp-words" data-out="words"><b>${n}</b> words${band ? ` <i>(aim for ${band[0]}–${band[1]})</i>` : ''}</span>${judged ? `<span class="ui-comp-cost">${hours} h of your ${left} h left · judged by the Gallery</span>` : '<span class="ui-comp-cost">Free · not judged</span>'}</div>
  ${notebookHtml(cs.kind)}
  ${judged ? `<div class="pr-staffrow" role="group" aria-label="Your staff"><span class="pr-staffrow-k">Your staff</span><button type="button" class="pr-textkey" data-action="comp-aidedraft" title="A skeleton from your Hill staffer to rewrite in your own words">A first draft</button><button type="button" class="pr-textkey" data-action="comp-preread">Read it over</button><button type="button" class="pr-textkey" data-action="comp-delegate">Write it for me</button></div>` : ''}
  <div class="ui-preread" data-out="preread" aria-live="polite"></div>
  <div class="ui-comp-actions"><button type="button" class="pr-textkey" data-action="comp-draft">Save draft</button><button type="button" class="ui-btn k-stamp" data-action="comp-submit">${verb}${judged ? ` · ${hours} h` : ''}</button></div>
  <div class="ui-wait" data-out="wait" hidden></div></form>`;
}
// A reporter's notebook in the story composer: what interviewees said, ready to drop into the piece.
function notebookHtml(kind) {
  if (!['news_story', 'column', 'op_ed'].includes(KINDS[kind]?.doc)) return '';
  let book = [];
  try { book = g().notebook({ weeks: 8 }); } catch { book = []; }
  if ((st().player.position || 'mp') !== 'media') return '';
  if (!book.length) return '<details class="ui-notebook"><summary>Your notebook is empty</summary><p class="ui-help">Interview someone from My Office (on the record, or on background) and what they say is saved here, ready to quote. Your editor reads the story against it before it runs.</p></details>';
  return `<details class="ui-notebook" open><summary>Your notebook: ${book.length} quotation${book.length === 1 ? '' : 's'} from your interviews</summary><p class="ui-help">Use their words as they said them. A quotation from your notes is sourcing; one that is not in your notes, or a background source named, will be caught.</p><ul class="ui-reqs">${book.slice(0, 8).map((q) => `<li class="ui-req"><b>${esc(q.name)}</b>${q.party ? ` <span class="ui-dim">(${esc(q.party)})</span>` : ''} <span class="ui-chip">${q.background ? 'on background' : q.declined ? 'declined to comment' : 'on the record'}</span> <span class="ui-dim">week ${q.week} · ${esc(q.topic)}${q.used?.length ? ' · already used' : ''}</span><p>“${esc(q.text)}”</p><button type="button" class="ui-btn ui-btn--small" data-action="comp-quote" data-q="${esc(q.id)}">Put it in the story</button></li>`).join('')}</ul></details>`;
}
function composePage(boardId) {
  const b = BOARDS[boardId];
  if (!b) return '<p>No such board.</p>';
  const c = ctxLite();
  const lock = b.lock?.(c);
  const kinds = lock ? [] : (b.kinds?.(c) || []);
  const want = S.route.args[1];
  return `${placeShot(boardId)}${crumbs([{ label: 'AllPol', href: '#index' }, { label: boardName(boardId), href: `#board/${boardId}` }, { label: 'New thread' }])}${lock ? `<p class="ui-lockline">${esc(lock)}</p>` : kinds.length ? composerHtml(`b:${boardId}`, kinds, { board: boardId }, { kind: want }) : '<p class="ui-panel">Nothing to post on this board this week.</p>'}`;
}
function readForm(form) {
  const get = (f) => form.querySelector(`[data-comp="${f}"]`);
  return { text: get('text')?.value || '', title: get('title')?.value || '', supp: get('supp')?.value || '' };
}

// ------------------------------------------------------------------------------------------------ unread and search
function allThreads() { return Object.keys(BOARDS).filter((b) => !BOARDS[b].href).flatMap((b) => threadsOf(b)); }
/** "Most applauded this week": the posts the room applauded most in this turn's threads (its own count, kept with the week). */
function mostApplauded(n = 5) {
  const wk = st().week;
  const out = [];
  for (const t of allThreads()) {
    if (t.lastWeek < wk - 1) continue;
    for (const p of t.allPosts || []) if (p.author && p.author.kind !== 'player' && (p.hears || 0) > 0 && (p.week ?? t.week) >= wk - 1) out.push({ t, p, n: p.hears });
  }
  out.sort((a, b) => b.n - a.n || String(a.t.id).localeCompare(String(b.t.id)));
  const seen = new Set();
  return out.filter((x) => (seen.has(x.t.id) ? false : seen.add(x.t.id))).slice(0, n);
}
function applaudedPanel(n = 3) {
  const top = mostApplauded(n);
  if (!top.length) return '';
  const clip1 = (x) => { const body = Array.isArray(x.p.body) ? x.p.body.join(' ') : String(x.p.body || ''); return body.length > 150 ? `${body.slice(0, 147).replace(/\s+\S*$/, '')}…` : body; };
  const one = (x) => `<li class="pr-clip"><figure class="pr-clip-who">${art.face(x.p.author, { size: 40, frame: 'card' })}<figcaption><b>${esc(x.p.author?.name || '')}</b><span>${esc(x.t.title || '')}</span></figcaption></figure><blockquote class="pr-clip-q"><p>${esc(clip1(x))}</p></blockquote><p class="pr-clip-n"><a href="#thread/${esc(x.t.id)}">Read it</a><span><b>${x.n}</b> hear, hear</span></p></li>`;
  return `<section class="ui-applauded pr-clips" data-panel="applauded"><h2 class="ui-sec"><span>Most applauded this week</span></h2><ul>${top.map(one).join('')}</ul></section>`;
}
function newThreads() { primeRead(); const wk = st().week; return allThreads().filter((t) => isUnread(t) && t.lastWeek >= wk - 1); }
// a new character starts with only the few threads that matter unread (the welcome, the arrival, home), not the
// whole forum's back catalogue: everything else is marked read once, on the first look
const MATTERS = /^(cl-welcome|cl-oath|cl-arrive-|home-|rid-office|caucus-|whip-)/;
function primeRead() {
  const s = st(), u = fui();
  if (!s?.player || u.primed === s.player.id) return;
  const arr = (s.arrivals || []).slice(-1)[0];
  if (s.week > (arr?.week || 1) + 1) { u.primed = s.player.id; return; }   // an older game: leave its reading alone
  const keep = (id) => (arr?.successor ? id === `cl-arrive-${s.player.id}` || /^home-|^rid-office/.test(id) : MATTERS.test(id) && !id.startsWith('cl-arrive-'));
  for (const t of allThreads()) if (!keep(t.id)) markThreadRead(t);
  u.primed = s.player.id;
}
/** What's new: a dated 'since' strip, then a stack per board (who posted, as a face stack) with its unread threads. */
function unread() {
  const list = newThreads().slice(0, 80);
  const groups = new Map();
  for (const t of list) { const k = PARENT[t.board] || t.board; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  const wk = st().week;
  const since = `<p class="pr-since"><span class="pr-since-k">Since</span> ${esc(weekOfLabel(Math.max(1, wk - 1)).replace(/^Week of /, 'the week of '))} · ${plural(list.length, 'thread')} with posts you have not read</p>`;
  const stack = ([k, ts]) => {
    const people = []; const seen = new Set();
    for (const t of ts) for (const p of t.allPosts) if (p.author && p.author.kind !== 'player' && !seen.has(p.author.id || p.author.name)) { seen.add(p.author.id || p.author.name); people.push(p.author); }
    return `<section class="pr-newstack" data-board="${esc(k)}"><header class="pr-newstack-head"><h2><a href="#board/${esc(k)}">${esc(boardName(k))}</a></h2><span class="pr-newstack-n">${ts.length} new</span>${people.length ? art.faceStack(people, { max: 5, size: 28 }) : ''}<button type="button" class="ui-btn ui-btn--small" data-action="mark-board-read" data-board="${esc(k)}">Mark read</button></header><ul class="ui-trows pr-trows">${ts.map((t) => K.threadRow({ ...rowOf(t), tags: [...(t.board !== k ? [boardName(t.board)] : []), ...(t.tags || [])] })).join('')}</ul></section>`;
  };
  const body = [...groups].map(stack).join('');
  const empty = K.emptyState('You are all caught up: nothing new since you last looked.', '<a class="ui-btn ui-btn--ink" href="#index">Back to the Hill</a>');
  return `${crumbs([{ label: 'AllPol', href: '#index' }, { label: "What's new" }])}<section class="ui-tlist pr-whatsnew"><header class="pr-pagehead"><h1>What's new</h1>${list.length ? '<button type="button" class="ui-btn" data-action="mark-all-read">Mark all read</button>' : ''}</header>${list.length ? since + body : empty}${applaudedPanel()}</section>`;
}
/** Mark every case-insensitive match of q in plain text (escaped first). */
function marked(text, q) {
  const t = String(text || '');
  if (!q) return esc(t);
  const lo = t.toLowerCase(), ql = q.toLowerCase();
  let out = '', i = 0;
  for (let j = lo.indexOf(ql); j >= 0 && out.length < 4000; j = lo.indexOf(ql, i)) { out += `${esc(t.slice(i, j))}<mark>${esc(t.slice(j, j + q.length))}</mark>`; i = j + q.length; }
  return out + esc(t.slice(i));
}
/** The words around the first match, for a result card. */
function around(text, q, n = 150) {
  const t = String(text || '').replace(/\s+/g, ' ');
  const j = t.toLowerCase().indexOf(q.toLowerCase());
  if (j < 0) return clip(t, n);
  const a = Math.max(0, j - 50);
  return `${a ? '…' : ''}${t.slice(a, a + n).replace(/\s+\S*$/, '')}…`;
}
function search(q) {
  const ql = q.toLowerCase().trim();
  // a board is found by its Canadian name, its plain one, or what it is about
  const c0 = ctxLite();
  const boards = ql.length >= 2 ? Object.values(BOARDS).filter((b) => b.show(c0) && boardWords(b.id).includes(ql)).slice(0, 8) : [];
  const boardHtml = boards.length ? `<section class="ui-subforums pr-search-boards"><h2 class="ui-sec"><span>Rooms</span></h2><ul class="ui-board-list">${boards.map((b) => K.boardRow(boardSummary(b.id))).join('')}</ul></section>` : '';
  const bodyOf = (p) => (Array.isArray(p.body) ? p.body.join(' ') : String(p.body || ''));
  const list = ql ? allThreads().filter((t) => t.title.toLowerCase().includes(ql) || t.allPosts.some((p) => bodyOf(p).toLowerCase().includes(ql))).slice(0, 50) : [];
  const card = (t) => {
    const hit = t.allPosts.find((p) => bodyOf(p).toLowerCase().includes(ql));
    const who = hit?.author || t.starter;
    return `<li class="pr-catcard" data-thread="${esc(t.id)}">${who ? `<span class="pr-catcard-sig">${art.face(who, { size: 40, frame: 'card' })}</span>` : ''}<div><p class="pr-catcard-k">${esc(boardName(t.board))}${hit?.at ? ` · ${esc(hit.at)}` : ''}</p><a class="pr-catcard-title" href="#thread/${esc(t.id)}">${marked(t.title, q.trim())}</a>${hit ? `<p class="pr-catcard-snip">${who?.name ? `<b>${esc(who.name)}:</b> ` : ''}${marked(around(bodyOf(hit), q.trim()), q.trim())}</p>` : ''}</div></li>`;
  };
  const results = list.length ? `<section class="pr-search-res"><h2 class="ui-sec"><span>${plural(list.length, 'thread')}</span></h2><ul class="pr-catcards">${list.map(card).join('')}</ul></section>` : '';
  const empty = q && !list.length && !boards.length ? K.emptyState(`Nothing on the boards mentions “${q}”. Try a name, a riding or an issue.`, '<a class="ui-btn" href="#unread">What is new instead</a>') : !q ? K.emptyState('Search every room you can enter: titles, posts and the people who wrote them.', '') : '';
  return `${crumbs([{ label: 'AllPol', href: '#index' }, { label: 'Search' }])}<form class="ui-search pr-searchrow" onsubmit="return false" role="search"><label class="ui-field"><span>Search the boards</span><input class="k-line" type="search" value="${esc(q)}" data-search></label><button type="button" class="ui-btn ui-btn--ink" data-action="do-search">Search</button></form>${boardHtml}${results}${empty}`;
}

// ------------------------------------------------------------------------------------------------ wiring
export function mount(root, { sub, args }) {
  swingNoise(root);
  root.querySelectorAll('.ui-board[data-board="newsstand"] a[href="#thread/"]').forEach((a) => a.setAttribute('href', '#news'));
  root.querySelectorAll('.ui-board[data-board="pm"] a[href="#thread/"]').forEach((a) => a.setAttribute('href', '#pm'));
  stampsIn(root);
  if (sub === 'thread' && S.curThread) markThreadRead(S.curThread);
  if (S.sworn && root.querySelector('.ot-paper')) bigMoment('', { moment: 'sworn', key: `sworn:${S.sworn.name}` });
  for (const form of root.querySelectorAll('form.ui-composer')) {
    const key = form.dataset.composer;
    const ta = form.querySelector('[data-comp="text"]');
    const out = form.querySelector('[data-out="words"] b');
    const fill = form.querySelector('[data-out="wordfill"]');
    ta?.addEventListener('input', () => { const n = wc(ta.value); if (out) out.textContent = String(n); const mx = +form.dataset.max || 0; if (fill && mx) fill.style.width = `${Math.min(100, Math.round((n / (mx * 1.15)) * 100))}%`; });
    form.addEventListener('change', (e) => {
      if (e.target.dataset.comp === 'kind') { saveDraft(key, { ...readForm(form) }); comp[key].kind = e.target.value; comp[key].docId = null; S.keepScroll = true; S.render(); }
    });
    // every line is kept as it is written, so a page drawn again under the writer loses none of it
    for (const ev of ['input', 'focusout']) form.addEventListener(ev, () => saveDraft(key, readForm(form)));
  }
  const sq = root.querySelector('[data-search]');
  sq?.addEventListener('keydown', (e) => { if (e.key === 'Enter') location.hash = `#search/${encodeURIComponent(sq.value)}`; });
  if (sub === 'thread' && args[1] === 'last') root.querySelector('.ui-posts .ui-post:last-of-type')?.scrollIntoView?.({ block: 'start' });
}

export async function onAction(act, el) {
  const form = el.closest?.('form.ui-composer');
  if (act === 'new-thread') { location.hash = `#compose/${el.dataset.board}`; return true; }
  if (act === 'comp-draft' && form) { saveDraft(form.dataset.composer, readForm(form)); toast('Draft saved with your game.'); return true; }
  if (act === 'comp-preread' && form) { preread(form); return true; }
  if (act === 'comp-delegate' && form) { delegate(form); return true; }
  if (act === 'comp-aidedraft' && form) {
    const ta = form.querySelector('[data-comp="text"]');
    if (ta.value.trim() && !(await confirmDialog({ title: 'Replace your draft?', body: "What you have written is replaced by the aide's skeleton.", confirm: 'Replace it', cancel: 'Keep mine', danger: true }))) return true;
    const r = g().aideDraft(docFor(form, comp[form.dataset.composer].kind));
    ta.value = r.text; ta.dispatchEvent(new Event('input', { bubbles: true }));
    toast(`${esc(r.by)} left a first draft. ${esc(r.note)}`);
    return true;
  }
  if (act === 'comp-quote' && form) {
    const q = g().notebook({ weeks: 12 }).find((x) => x.id === el.dataset.q);
    const ta = form.querySelector('[data-comp="text"]');
    if (q && ta) { ta.value = `${ta.value.replace(/\s+$/, '')}${ta.value.trim() ? '\n\n' : ''}${q.line}`; ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); toast(q.background ? 'In the story, without the name: they spoke on background.' : `In the story, with ${esc(q.name)}'s name on it.`); }
    return true;
  }
  if (act === 'comp-submit' && form) { await submit(form); return true; }
  if (act === 'cast-vote') { const r = g().setVote(el.dataset.vote, el.dataset.choice); touch(); if (r.ok === false) toast(esc(r.error || 'Not now.'), { kind: 'warn' }); else toast(r.offLine ? `Recorded: ${esc(el.dataset.choice)}. Off the whip's line (${esc(r.line)}): the whip will hear of it.` : `Recorded: ${esc(el.dataset.choice)}, with the line.`, { kind: r.offLine ? 'warn' : 'info' }); S.keepScroll = true; S.render(); return true; }
  if (act === 'inst-act' || act === 'inst-meet' || act === 'trip-go' || act === 'trip-pick') {
    const board = act === 'inst-act' ? el.dataset.board : 'airport';
    const r = g().institutionAct(board, act === 'inst-act' ? 'act' : act === 'inst-meet' ? 'meet' : act, act === 'trip-go' ? el.dataset.key : act === 'trip-pick' ? el.dataset.opt : el.dataset.id, el.dataset.arg || null);
    touch();
    if (!r.ok) toast(esc(r.error || 'Not now.'), { kind: 'warn' });
    else if (act === 'trip-go') toast('You are on your way. Your first choice is waiting below.', { kind: 'info' });
    else toast(`<b>${r.band === 'strong' ? 'It went very well.' : r.band === 'rough' ? 'It went badly.' : 'It went well enough.'}</b> ${esc(act === 'trip-pick' ? (r.done ? 'You are home. The whole trip is told below and in the turn report.' : 'On to the next choice.') : 'The account is on this page and in the turn report.')}`, { kind: r.band === 'rough' ? 'warn' : 'info', ms: 4200 });
    S.keepScroll = true; S.render();
    return true;
  }
  if (act === 'join-scrum') { const r = g().openScrum({ topic: el.dataset.topic }); touch(); if (r?.threadId) location.hash = `#pm/${r.threadId}`; else toast(esc(r?.reason || 'The scrum has moved on.')); return true; }
  if (act === 'venue-join') { const r = talkTo(el.dataset.npc, el.dataset.channel, el.dataset.topic); if (r.threadId) location.hash = `#pm/${r.threadId}`; else toast(esc(r.reason || 'Not now.')); return true; }
  if (act === 'mark-board-read') { for (const b of [el.dataset.board, ...(SUBFORUMS[el.dataset.board] || [])]) for (const t of threadsOf(b)) markThreadRead(t); touch(); S.render(); return true; }
  if (act === 'mark-unread') { markUnread(el.dataset.thread); touch(); location.hash = `#board/${el.dataset.board}`; return true; }
  if (act === 'mark-all-read') { for (const t of allThreads()) markThreadRead(t); touch(); S.render(); return true; }
  if (act === 'do-search') { const q = (document.querySelector('[data-search]')?.value || '').trim(); if (!q) { toast('Type a word or a name to search for.'); document.querySelector('[data-search]')?.focus(); return true; } S.go(`#search/${encodeURIComponent(q)}`); return true; }
  if (act === 'reply' || act === 'quote') {
    const ta = document.querySelector('form.ui-composer [data-comp="text"]');
    if (!ta) { toast('There is nothing you can post in this thread this week.'); return true; }
    if (act === 'quote') { const p = S.curThread?.allPosts.find((x) => x.id === el.dataset.post); if (p) { const body = Array.isArray(p.body) ? p.body.join(' ') : String(p.body || ''); ta.value = `${ta.value ? ta.value + '\n\n' : ''}"${body.slice(0, 200)}${body.length > 200 ? '…' : ''}" (${p.author?.name || ''})\n\n`; } }
    ta.focus(); ta.scrollIntoView?.({ block: 'center' });
    return true;
  }
  if (act === 'hear') {
    const id = el.dataset.post;
    const p = S.curThread?.allPosts.find((x) => x.id === id);
    if (!p) return true;
    const key = hearKey(S.curThread, p);
    const on = !heard()[key];
    const r = g().hearHear({ postId: key, authorId: p?.author?.id || null, threadId: S.curThread?.id || null, on, title: `${S.curThread?.title || ''} ${Array.isArray(p?.body) ? p.body.join(' ') : p?.body || ''}`.slice(0, 600) });
    if (!on) unhear(key);
    touch();
    if (on) {
      cheer(el, 'Hear, hear!');
      const bits = [r.regard ? `${esc(r.name || p?.author?.name || 'The author')} will remember it.` : r.name ? `${esc(r.name)} has heard plenty from you this week.` : 'Noted in the room.', r.side === 'own' ? 'The caucus likes a team player.' : r.side === 'other' ? 'Your whip saw you applaud the other side.' : '', r.party ? `It lends a little to the ${esc(r.party)} side${r.issueId ? ' on this issue' : ''}; the turn report will show how much.` : ''];
      toast(`<b>Hear, hear!</b> ${bits.filter(Boolean).join(' ')}`, { kind: r.side === 'other' ? 'warn' : 'info', ms: 3200 });
    }
    S.keepScroll = true; S.render();
    return true;
  }
  if (act === 'presser') {
    const topic = document.querySelector('[data-presser-topic]')?.value || '';
    const text = document.querySelector('[data-presser-text]')?.value || '';
    const r = g().holdAppearance(el.dataset.kind, { topic, text });
    touch();
    toast(esc(r.text || r.error || ''), { kind: r.ok ? 'info' : 'warn' });
    if (r.ok && r.threadId) location.hash = `#thread/${r.threadId}`; else { S.keepScroll = true; S.render(); }
    return true;
  }
  if (act === 'heckle') {
    // "Shame!": the mirror of "Hear, hear!" (it costs the author's regard; the whip or the Gallery notices)
    const p = S.curThread?.allPosts.find((x) => x.id === el.dataset.post);
    if (!p) return true;
    const key = hearKey(S.curThread, p);
    const on = !st().player?.shames?.[key];
    const r = g().shame({ postId: key, authorId: p?.author?.id || null, threadId: S.curThread?.id || null, on });
    touch();
    if (on) {
      cheer(el, 'Shame!');
      const bits = [r.regard ? `${esc(r.name || p?.author?.name || 'The author')} heard you, and will remember it.` : r.name ? `${esc(r.name)} has had enough from you this week.` : 'The room heard you.', r.side === 'own' ? 'Your whip does not like members heckling their own side.' : r.side === 'other' ? 'The Gallery noted a heckler.' : ''];
      toast(`<b>Shame!</b> ${bits.filter(Boolean).join(' ')}`, { kind: 'warn', ms: 3200 });
    }
    S.keepScroll = true; S.render();
    return true;
  }
  if (act === 'pm') {
    const p = S.curThread?.allPosts.find((x) => x.id === el.dataset.post);
    const id = p?.author?.id;
    if (!id || /^fic_(office|library|pc_head)/.test(id)) { toast('That is an office, not someone you can ring.'); return true; }
    const r = talkTo(id, 'phone', S.curThread?.title || '');
    if (r.threadId) location.hash = `#pm/${r.threadId}`; else toast(esc(r.reason || 'No answer.'));
    return true;
  }
  return false;
}

function docFor(form, kind) {
  const key = form.dataset.composer;
  const cs = comp[key];
  if (cs.docId && st().player.docs[cs.docId]?.status === 'draft' && st().player.docs[cs.docId]?.kind === KINDS[kind].doc) return cs.docId;
  const tgt = S.curThread?.slot?.ministerId || null;
  cs.docId = g().newDocument(KINDS[kind].doc, { target: tgt, week: KINDS[kind].doc === 'qp_question' ? S.curThread?.slot?.week ?? null : null });
  return cs.docId;
}
function preread(form) {
  const key = form.dataset.composer;
  const kind = comp[key].kind;
  const { text } = readForm(form);
  const box = form.querySelector('[data-out="preread"]');
  if (!text.trim()) { box.innerHTML = '<p class="ui-warn">Your aide needs something to read.</p>'; return; }
  try {
    const r = g().preRead(docFor(form, kind), text);
    const la = Object.values(W().npcs).find((n) => n.kind === 'staff') || null;
    box.innerHTML = `<div class="ui-aide">${art.envelope({ kind: 'memo', to: st().player.name || 'You', from: la?.name ? `${la.name}, your legislative assistant` : 'Your legislative assistant', time: g().view('desk').dateLabel, subject: `Pre-read: ${KINDS[kind].label.toLowerCase()}`, text: [`${r.words} words (${r.band === 'ok' ? 'right length' : r.band}).`, r.localHook ? 'Good: there is a local hook.' : 'No local hook yet.', r.anachronisms?.length ? `Careful, not in 1979: ${r.anachronisms.join(', ')}.` : '', ...(r.tips || [])].filter(Boolean).join(' ') })}</div>`;
    try { art.slideIn(box.firstElementChild, 'bottom'); } catch { /* motion is optional */ }
  } catch (e) { box.innerHTML = `<p class="ui-warn">${esc(e.message)}</p>`; }
}
function delegate(form) {
  const key = form.dataset.composer;
  const kind = comp[key].kind;
  const r = ensurePlanned(KINDS[kind].doc);
  touch();
  if (r.ok) toast(`Your aide will write the ${esc(KINDS[kind].label.toLowerCase())} this week (${kindHours(kind)} h). An aide's draft is safe and unremarkable.`);
  else toast(`Not enough hours: ${esc((r.errors || []).join('; '))}`, { kind: 'warn' });
}
async function submit(form) {
  if (S.busy) return;
  const key = form.dataset.composer;
  const kind = comp[key].kind;
  const K = KINDS[kind];
  const { text, title, supp } = readForm(form);
  const place = form.dataset.thread ? { threadId: form.dataset.thread } : { board: form.dataset.board, title };
  if (!text.trim()) { toast('Write something first.', { kind: 'warn' }); return; }
  if (!place.threadId && !title.trim()) { toast('Give the thread a title.', { kind: 'warn' }); return; }
  // every written piece goes past both staffers before it goes public (oral pieces are exempt)
  if (K.doc) {
    const docId = docFor(form, kind);
    const d = st().player.docs[docId];
    if (!d?.staffReview || d.staffReview.read !== text) {
      const rv = g().staffReview(docId, text);
      if (rv) {
        rv.read = text;
        const box = form.querySelector('[data-out="preread"]');
        box.innerHTML = `<div class="ui-aide ui-staffread">${rv.notes.map((n) => art.envelope({ kind: 'memo', to: st().player.name, from: n.title || n.name, subject: `${n.label ? n.label : n.role === 'hill' ? 'Hill staffer' : n.role === 'riding' ? 'Riding staffer' : n.role === 'editor' ? 'Your editor' : 'The desk'}: ${n.verdict}`, text: n.lines.length ? n.lines.join(' ') : n.role === 'editor' ? 'Nothing to add. It runs.' : n.role === 'copy' ? 'Clean copy. No marks.' : 'Nothing to add. Send it.' })).join('')}${rv.missing.length ? `<p class="ui-warn">No ${esc(rv.missing.map((m) => (/^(hill|riding)$/.test(m) ? `${m} staffer` : m)).join(' or '))} to read it: hire one from My Office.</p>` : ''}<p class="ui-help">${rv.editor ? 'Your editor and the desk have read it. Revise, or press the button again to file it as it stands.' : 'Your staff have read it. Revise, or press the button again to publish as it stands.'}</p></div>`;
        box.scrollIntoView?.({ block: 'center' });
        return;
      }
    }
  }
  S.busy = true;
  form.classList.add('is-busy');
  const wait = form.querySelector('[data-out="wait"]');
  try {
    let res;
    if (K.doc) {
      const gmName = g().gmStatus().mode === 'desk' ? 'Your aide is reading it' : 'The Gallery is reading it';
      wait.hidden = false;
      wait.innerHTML = `<div class="ui-waitcard"><p class="ui-kicker">${esc(gmName)}…</p><div class="ui-stream" data-out="stream"></div></div>`;
      const stream = wait.querySelector('[data-out="stream"]');
      const docId = docFor(form, kind);
      res = await postWriting(place, { kind, text, title, supplementary: supp, docId, onDelta: (soFar) => { try { art.typeOut(stream, soFar); } catch { /* ignore */ } } });
      try { art.typeDone(stream); } catch { /* ignore */ }
      if (res.error) { toast(`Not posted: ${esc(res.error)}`, { kind: 'error' }); return; }
      comp[key] = { kind };
      toast(`${art.stamp(bandLabel(res.result.band), { tone: res.result.band === 'flop' || res.result.band === 'backfire' ? '#cf2a2f' : res.result.band === 'desk' ? '#b8860b' : '#2f8a4c', size: 90 })}<span>${esc(K.label)} posted.</span>`, { kind: 'result', ms: 5200 });
    } else {
      res = await postPlain(place, { kind, text, title });
    }
    saveDraft(key, null);
    // the box is emptied once the piece is out: a second press never posts it twice
    for (const el of form.querySelectorAll('textarea, input[type="text"]')) el.value = '';
    touch();
    location.hash = `#thread/${res.threadId}/last`;
    if (location.hash === `#thread/${res.threadId}/last`) S.render();
  } catch (e) {
    console.warn('comp-submit', e);
    toast('That could not be posted. Your text is kept: try again, or save it as a draft.', { kind: 'error' });
  } finally { S.busy = false; form.classList.remove('is-busy'); }
}
void DOC_KINDS; void BOARDS; void INSTITUTIONS;
