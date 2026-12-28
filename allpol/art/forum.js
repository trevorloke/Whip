// Forum components (FORUM-UX.md, owner direction 5 Dec 2026): the client is a phpBB-style forum game dressed in
// the AllPol look. These are pure string builders over plain view models; CLIENT owns routing, state and events
// (every interactive element carries data-* hooks: data-board, data-thread, data-post, data-action, data-page).
//
// View models (documented here until ENGINE publishes forum views; plain JSON, Who = ARCH §8.2):
//   ForumHeader = { site: 'AllPol', dateLine: 'Ottawa — Week of 3 December 1979', player?: Who, hoursLeft?, hoursTotal?, unread? }
//   Category    = { id, title, desc?, collapsed?: bool, boards: [Board] }
//   Board       = { id, name, desc, icon: ICONS id, threads: n, posts: n, unread: bool, locked?: {reason}, private?: bool,
//                   sub?: [{id, name, unread?}], latest?: {who: Who, threadId, threadTitle, at: 'Tue 14:05'} }
//   ThreadRow   = { id, title, starter: Who, replies, views, unread, sticky?, locked?, hot?, tags: [string],
//                   stage?: 'First reading'|…, last?: {who: Who, at}, pages? }
//   Post        = { id, kind: 'post'|'speaker'|'gm'|'division'|'whip'|'release'|'statement'|'question'|'answer'|'chat'|'system',
//                   author: Who|null, at, title?, body: string|[para], lang?, quote?: {who: Who, text}, interjections?: [string],
//                   result?: (juice.resultBox shape), division?: {motion, yeas, nays, carried?, sequence?, names?: {yeas:[], nays:[]}},
//                   reactions?: {hear: n, heckle?: n}, edited?, unread?, private?: bool, channel?, regardLabel? }
//   Thread      = { id, title, board: {id, name}, crumbs: [{label, href?}], tags, stage?, floor?: Who, locked?, posts: [Post], page, pages }
import { esc, PARTY } from './util.js';
import { face, faceStack } from './faces.js';
import { emblem } from './emblems.js';
import { icon } from './icons.js';
import { meter, resultBox, stamp, envelope, channelChrome } from './juice.js';

const paras = (body) => (Array.isArray(body) ? body : String(body || '').split(/\n{2,}/)).filter((p) => p !== '' && p != null).map((p) => `<p>${esc(p)}</p>`).join('');
/** The press badge: a white card with a red band, nothing like a party tag. */
export const pressBadge = (who) => `<span class="ap-press" title="${esc(typeof who?.press === 'string' ? who.press : 'Press Gallery')}"><b>PRESS</b></span>`;
// the party beside a name: a colour stripe and the real logo, the full name in the title and aria-label, no code
const ptag = (who) => (who && who.press ? pressBadge(who) : who && who.party && PARTY[who.party] ? `<span class="ap-pdot ap-pdot--${esc(who.party)}" role="img" title="${esc(PARTY[who.party].name)}" aria-label="${esc(PARTY[who.party].name)}">${emblem(who.party, { size: 15 })}</span>` : '');
/** "Joe Clark" with his party's stripe and logo (FORUM-UX §8). */
export function nameTag(who, opts = {}) {
  if (!who) return '';
  const me = who.kind === 'player' ? ' is-me' : '';
  if (opts.plain) return `<span class="ap-name${me}">${esc(who.name || '')}</span> ${ptag(who)}`; // inside a link of its own
  return `<a class="ap-name${me}" href="#person/${esc(who.id || '')}" data-person="${esc(who.id || '')}">${esc(who.name || '')}</a>${opts.noParty ? '' : ' ' + ptag(who)}`;
}

// -- chrome
/** forumHeader(ForumHeader, { mode }) -> html: site name, the in-game date line, the player's chip and hours. */
export function forumHeader(h, opts = {}) {
  const x = h || {};
  const hours = x.hoursLeft !== undefined ? `<div class="ap-fh-hours" title="Hours left this week"><span class="ap-hourglass" aria-hidden="true">⌛</span><b>${esc(x.hoursLeft)}</b>${x.hoursTotal ? `<i>/ ${esc(x.hoursTotal)} h</i>` : '<i>h</i>'}</div>` : '';
  const me = x.player ? `<a class="ap-fh-me" href="#person/${esc(x.player.id)}" data-person="${esc(x.player.id)}">${face(x.player, { size: 'xs', mode: opts.mode })}<span>${esc(x.player.name)}</span>${ptag(x.player)}</a>` : '';
  return `<header class="ap-fh"><div class="ap-fh-brand"><svg viewBox="-20 -20 40 40" width="34" height="34" aria-hidden="true"><circle r="19" fill="#1b2029" stroke="#e3b54a" stroke-width="1.5"/>${'<path d="M-6 16 V-6 L-4 -9 V-14 L0 -20 L4 -14 V-9 L6 -6 V16 Z" fill="#e3b54a" transform="scale(0.8) translate(0 3)"/>'}</svg><div><span class="ap-fh-site">${esc(x.site || 'AllPol')}</span><span class="ap-fh-date">${esc(x.dateLine || '')}</span></div></div><div class="ap-fh-right">${x.unread ? `<a class="ap-fh-unread" href="#unread" data-action="unread">${icon('bell', { size: 16 })}<b>${esc(x.unread)}</b></a>` : ''}${hours}${me}</div></header>`;
}

/** breadcrumbs([{label, href?}]) -> html  (AllPol › Parliament › House of Commons › Bill C-…) */
export function breadcrumbs(trail) {
  const t = trail || [];
  return `<nav class="ap-crumbs" aria-label="Breadcrumb"><ol>${t.map((c, i) => `<li>${c.href && i < t.length - 1 ? `<a href="${esc(c.href)}">${esc(c.label)}</a>` : `<span${i === t.length - 1 ? ' aria-current="page"' : ''}>${esc(c.label)}</span>`}</li>`).join('')}</ol></nav>`;
}

/** pager(page, pages, { base }) -> html */
export function pager(page, pages, opts = {}) {
  const p = Number(page) || 1, P = Number(pages) || 1;
  if (P <= 1) return '';
  const nums = [];
  for (let i = 1; i <= P; i++) if (i === 1 || i === P || Math.abs(i - p) <= 1) nums.push(i); else if (nums[nums.length - 1] !== '…') nums.push('…');
  return `<nav class="ap-pager" aria-label="Pages">${p > 1 ? `<a href="${esc((opts.base || '#page/') + (p - 1))}" data-page="${p - 1}" rel="prev">‹ Prev</a>` : ''}${nums.map((x) => (x === '…' ? '<span class="ap-pager-gap">…</span>' : x === p ? `<b aria-current="page">${x}</b>` : `<a href="${esc((opts.base || '#page/') + x)}" data-page="${x}">${x}</a>`)).join('')}${p < P ? `<a href="${esc((opts.base || '#page/') + (p + 1))}" data-page="${p + 1}" rel="next">Next ›</a>` : ''}</nav>`;
}

// -- board index
function boardIconBox(b) {
  const state = b.locked ? 'is-locked' : b.unread ? 'is-unread' : '';
  return state ? `<span class="ap-bicon ${state}">${b.locked ? 'Locked' : 'New'}</span>` : '<span class="ap-bicon"></span>';
}

/** boardRow(Board, { mode }) -> html: icon, name + description + sub-boards, counts, latest post with a face. */
export function boardRow(b, opts = {}) {
  const latest = b.latest && b.latest.who
    ? `<div class="ap-latest">${face(b.latest.who, { size: 'xs', mode: opts.mode })}<div><a href="#thread/${esc(b.latest.threadId || '')}" data-thread="${esc(b.latest.threadId || '')}" class="ap-latest-title">${esc(b.latest.threadTitle || '')}</a><span>by ${nameTag(b.latest.who)}</span><time>${esc(b.latest.at || '')}</time></div></div>`
    : `<div class="ap-latest ap-latest--none">${b.locked ? '—' : 'No posts yet'}</div>`;
  const sub = (b.sub || []).length ? `<div class="ap-subboards">${b.sub.map((s) => `<a href="#board/${esc(s.id)}" data-board="${esc(s.id)}"${s.unread ? ' class="is-unread"' : ''}>${esc(s.name)}</a>`).join('')}</div>` : '';
  const lock = b.locked ? `<div class="ap-lockreason">${icon('lock', { size: 12 })} ${esc(b.locked.reason || 'Locked')}</div>` : '';
  return `<li class="ap-board${b.unread ? ' is-unread' : ''}${b.locked ? ' is-locked' : ''}${b.private ? ' is-private' : ''}" data-board="${esc(b.id)}">${boardIconBox(b)}<div class="ap-board-main"><a class="ap-board-name" href="#board/${esc(b.id)}" data-board="${esc(b.id)}">${esc(b.name)}</a>${b.private ? '<span class="ap-tag ap-tag--private">Private</span>' : ''}<p class="ap-board-desc">${esc(b.desc || '')}</p>${sub}${lock}</div><div class="ap-board-counts"><span><b>${esc(b.threads ?? 0)}</b> threads</span><span><b>${esc(b.posts ?? 0)}</b> posts</span></div>${latest}</li>`;
}

/** boardIndex([Category], { mode }) -> html: grouped, collapsible (<details>) categories of board rows. */
export function boardIndex(categories, opts = {}) {
  return `<div class="ap-index">${(categories || []).map((c) => `<details class="ap-cat" data-cat="${esc(c.id)}"${c.collapsed ? '' : ' open'}><summary class="ap-cat-head"><span class="ap-cat-title">${esc(c.title)}</span>${c.desc ? `<span class="ap-cat-desc">${esc(c.desc)}</span>` : ''}<span class="ap-cat-cols" aria-hidden="true"><span>Threads · Posts</span><span>Latest post</span></span></summary><ul class="ap-boards">${(c.boards || []).map((b) => boardRow(b, opts)).join('')}</ul></details>`).join('')}</div>`;
}

/** The phpBB legend under the index (new / no new / locked / private). */
export function forumLegend() {
  return `<ul class="ap-legend"><li>${boardIconBox({ unread: true })}Posts you have not read</li><li>${boardIconBox({ locked: true })}Closed to replies</li><li><span class="ap-tag ap-tag--private">Private</span>Members only</li></ul>`;
}

// -- thread list
const TAG_CLASS = { 'Government bill': 'gov', 'Whip notice': 'whip', Breaking: 'breaking', Private: 'private', Locked: 'locked', Leaked: 'leaked', 'Private member': 'pmb', Question: 'question', Division: 'division', Sticky: 'sticky', GM: 'gm' };
export function tagChip(t) { return `<span class="ap-tag ap-tag--${esc(TAG_CLASS[t] || 'plain')}">${esc(t)}</span>`; }

/** threadRow(ThreadRow, { mode }) -> html */
export function threadRow(t, opts = {}) {
  const tags = [...(t.sticky ? ['Sticky'] : []), ...(t.tags || [])];
  const pages = t.pages > 1 ? `<span class="ap-trow-pages">${Array.from({ length: Math.min(t.pages, 3) }, (_, i) => `<a href="#thread/${esc(t.id)}/${i + 1}" data-thread="${esc(t.id)}" data-page="${i + 1}">${i + 1}</a>`).join('')}${t.pages > 3 ? `…<a href="#thread/${esc(t.id)}/${t.pages}" data-thread="${esc(t.id)}" data-page="${t.pages}">${t.pages}</a>` : ''}</span>` : '';
  return `<li class="ap-trow${t.unread ? ' is-unread' : ''}${t.sticky ? ' is-sticky' : ''}${t.locked ? ' is-locked' : ''}" data-thread="${esc(t.id)}"><span class="ap-trow-state" aria-label="${t.unread ? 'Unread' : 'Read'}">${icon(t.locked ? 'lock' : t.hot ? 'fire' : t.sticky ? 'pin' : 'speech', { size: 18 })}</span>${face(t.starter, { size: 'sm', mode: opts.mode })}<div class="ap-trow-main"><div class="ap-trow-tags">${tags.map(tagChip).join('')}${t.stage ? `<span class="ap-stage">${esc(t.stage)}</span>` : ''}</div><a class="ap-trow-title" href="#thread/${esc(t.id)}" data-thread="${esc(t.id)}">${esc(t.title)}</a><span class="ap-trow-by">by ${nameTag(t.starter)}${pages}</span></div><div class="ap-trow-counts"><span><b>${esc(t.replies ?? 0)}</b> replies</span><span><b>${esc(t.views ?? 0)}</b> views</span></div>${t.last && t.last.who ? `<div class="ap-latest">${face(t.last.who, { size: 'xs', mode: opts.mode })}<div><span>${nameTag(t.last.who)}</span><time>${esc(t.last.at || '')}</time></div></div>` : '<div class="ap-latest"></div>'}</li>`;
}

/** threadList({board: Board, threads: [ThreadRow], page, pages}, { mode }) -> html with the board header, New thread button and pager. */
export function threadList(view, opts = {}) {
  const v = view || {};
  const b = v.board || {};
  const head = `<header class="ap-board-head">${boardIconBox(b)}<div><h2>${esc(b.name || '')}</h2><p>${esc(b.desc || '')}</p></div>${b.locked ? `<div class="ap-lockreason">${icon('lock', { size: 14 })} ${esc(b.locked.reason || '')}</div>` : `<button type="button" class="ap-btn ap-btn--gold" data-action="new-thread" data-board="${esc(b.id || '')}">${icon('quill', { size: 16 })} New thread</button>`}</header>`;
  const sticky = (v.threads || []).filter((t) => t.sticky), rest = (v.threads || []).filter((t) => !t.sticky);
  return `<section class="ap-threadlist" data-board="${esc(b.id || '')}">${head}${pager(v.page, v.pages)}<ul class="ap-trows">${sticky.map((t) => threadRow(t, opts)).join('')}${sticky.length && rest.length ? '<li class="ap-trow-sep" aria-hidden="true">Threads</li>' : ''}${rest.map((t) => threadRow(t, opts)).join('')}</ul>${pager(v.page, v.pages)}</section>`;
}

// -- posts
/** The author sidebar (top bar on phones): face, name + party, emblem, role, riding, regard meter for NPCs. */
export function authorCard(who, opts = {}) {
  if (!who) return '';
  const regard = who.regard && who.kind !== 'player' ? meter(null, { kind: 'regard5', band: who.regard.band5, range: who.regard.range, label: 'Your regard' }) : '';
  return `<aside class="ap-author">${face(who, { size: opts.size || 'sm', name: false })}<div class="ap-author-text">${nameTag(who, { noParty: true })}<span class="ap-author-party">${who.press ? pressBadge(who) + `<span>${esc(typeof who.press === 'string' ? who.press : 'Press Gallery')}</span>` : who.party && PARTY[who.party] ? emblem(who.party, { size: 16 }) + `<span>${esc(PARTY[who.party].name)}</span>` : ''}</span>${who.role ? `<span class="ap-author-role">${esc(who.role)}</span>` : ''}${who.ridingName ? `<span class="ap-author-riding">${esc(who.ridingName)}</span>` : ''}${opts.posts ? `<span class="ap-author-posts">${esc(opts.posts)} posts</span>` : ''}${regard}</div></aside>`;
}

const POST_LABEL = { speaker: 'The Speaker', gm: 'Game Master', division: 'Division', whip: 'Whip notice', release: 'Press release', statement: 'Statement (S.O. 43)', question: 'Oral question', answer: 'Answer', system: 'Notice' };

/**
 * post(Post, { mode, actions?: [ids] | false, n?: post number, hansard? }) -> html
 * Kinds: 'post' (default), 'speaker' (rulings, "Order!"), 'gm' (narration + result box), 'division' (the recorded vote),
 * 'whip' (whip notice), 'release', 'statement', 'question', 'answer', 'chat' (compact bubble), 'system'.
 */
export function post(p, opts = {}) {
  const x = p || {};
  const kind = x.kind || 'post';
  if (kind === 'chat') return chatMessage(x, opts);
  if (kind === 'division') return divisionPost(x, opts);
  if (kind === 'gm') return gmPost(x, opts);
  if (kind === 'system') return `<div class="ap-post ap-post--system" data-post="${esc(x.id || '')}">${icon('bell', { size: 14 })}<span>${esc(Array.isArray(x.body) ? x.body.join(' ') : x.body || '')}</span>${x.at ? `<time>${esc(x.at)}</time>` : ''}</div>`;
  const a = x.author;
  const quote = x.quote ? `<blockquote class="ap-quote-post"><cite>${esc(x.quote.who ? x.quote.who.name : '')} wrote:</cite>${paras(x.quote.text)}</blockquote>` : '';
  const inter = (x.interjections || []).map((i) => `<p class="ap-interjection">${esc(i)}</p>`).join('');
  const label = POST_LABEL[kind] ? `<span class="ap-post-kind ap-post-kind--${esc(kind)}">${esc(POST_LABEL[kind])}</span>` : '';
  const acts = opts.actions === false ? '' : postActions(x, opts.actions);
  const react = x.reactions && (x.reactions.hear || x.reactions.heckle) ? `<span class="ap-reacts">${x.reactions.hear ? `<span title="Hear, hear!">👏 ${esc(x.reactions.hear)}</span>` : ''}${x.reactions.heckle ? `<span title="Heckles">📣 ${esc(x.reactions.heckle)}</span>` : ''}</span>` : '';
  const speakerHead = kind === 'speaker' ? `<div class="ap-speaker-mark" aria-hidden="true">${icon('mace', { size: 22, color: '#e3b54a' })}</div>` : '';
  const whipStamp = kind === 'whip' ? `<div class="ap-post-stamp">${stamp(x.whipLines ? `${x.whipLines}-LINE WHIP` : 'WHIP', { tone: '#ff7b7b', size: 150 })}</div>` : '';
  const release = kind === 'release' ? `<div class="ap-release-head"><b>FOR IMMEDIATE RELEASE</b><span>${esc(x.releaseFrom || (a ? `Office of ${a.name}${a.party && PARTY[a.party] ? ', ' + PARTY[a.party].name : ''}` : ''))}</span></div>` : '';
  return `<article class="ap-post ap-post--${esc(kind)}${x.unread ? ' is-unread' : ''}${x.private ? ' is-private' : ''}${a && a.kind === 'player' ? ' is-mine' : ''}" data-post="${esc(x.id || '')}" id="post-${esc(x.id || '')}"${x.lang ? ` lang="${esc(x.lang)}"` : ''}>`
    + authorCard(a, { mode: opts.mode, expression: x.expression })
    + `<div class="ap-post-main"><header class="ap-post-head">${speakerHead}${label}${x.title ? `<h3 class="ap-post-title">${esc(x.title)}</h3>` : ''}<span class="ap-post-meta">${opts.n ? `<a href="#post-${esc(x.id || '')}" class="ap-post-n">#${esc(opts.n)}</a>` : ''}${x.at ? `<time>${esc(x.at)}</time>` : ''}${x.edited ? '<i>edited</i>' : ''}</span></header>`
    + `<div class="ap-post-body">${release}${quote}${paras(x.body)}${inter}${release ? '<p class="ap-release-end">-30-</p>' : ''}</div>${whipStamp}`
    + (x.result ? resultBox(x.result) : '')
    + `<footer class="ap-post-foot">${react}${acts}</footer></div></article>`;
}

const ACTIONS = { reply: 'Reply', quote: 'Quote', hear: 'Hear, hear!', heckle: 'Heckle', pm: 'Send privately', leak: 'Leak' };
function postActions(p, list) {
  const ids = Array.isArray(list) ? list : p.actions || (p.kind === 'speaker' ? ['quote'] : p.author && p.author.kind === 'player' ? ['quote'] : ['reply', 'quote', 'hear', 'pm']);
  return `<div class="ap-post-actions" role="group" aria-label="Post actions">${ids.map((id) => `<button type="button" class="ap-btn ap-btn--small${id === 'heckle' ? ' ap-btn--red' : ''}" data-action="${esc(id)}" data-post="${esc(p.id || '')}">${esc(ACTIONS[id] || id)}</button>`).join('')}</div>`;
}

/** The Game Master's narration post: scene setting, outcome, and the grade/effects box. */
export function gmPost(p, opts = {}) {
  const x = p || {};
  return `<article class="ap-post ap-post--gm" data-post="${esc(x.id || '')}" id="post-${esc(x.id || '')}"><aside class="ap-author ap-author--gm"><div class="ap-gm-seal" aria-hidden="true">${stamp('GM', { kind: 'seal', tone: '#b98a1d', size: 64, angle: 0, sub: 'NARRATOR' })}</div><div class="ap-author-text"><b>The Game Master</b><span class="ap-author-role">Narration</span></div></aside><div class="ap-post-main"><header class="ap-post-head"><span class="ap-post-kind ap-post-kind--gm">${esc(x.label || 'Game Master')}</span>${x.title ? `<h3 class="ap-post-title">${esc(x.title)}</h3>` : ''}<span class="ap-post-meta">${x.at ? `<time>${esc(x.at)}</time>` : ''}</span></header><div class="ap-post-body">${paras(x.body)}</div>${x.result ? resultBox(x.result) : ''}</div></article>`;
}

/** The recorded division post: motion, tallies with bars, CARRIED/NEGATIVED stamp, optional names lists. */
export function divisionPost(p, opts = {}) {
  const x = p || {};
  const d = x.division || {};
  const yeas = Number(d.yeas ?? (d.result && d.result.yeas)) || 0, nays = Number(d.nays ?? (d.result && d.result.nays)) || 0;
  const carried = d.carried !== undefined ? d.carried : yeas > nays;
  const tot = Math.max(1, yeas + nays);
  const byParty = (d.byParty || []).length ? `<table class="ap-table ap-div-parties"><thead><tr><th scope="col">Party</th><th scope="col">Yeas</th><th scope="col">Nays</th><th scope="col">Absent</th></tr></thead><tbody>${d.byParty.map((r) => `<tr><th scope="row">${emblem(r.party, { size: 14 })} ${esc(PARTY[r.party] ? PARTY[r.party].short : r.party)}</th><td>${esc(r.yeas)}</td><td>${esc(r.nays)}</td><td>${esc(r.absent ?? 0)}</td></tr>`).join('')}</tbody></table>` : '';
  const names = d.names ? `<details class="ap-div-names"><summary>How every member voted</summary><div><h4>Yeas</h4><p>${(d.names.yeas || []).map(esc).join(', ')}</p><h4>Nays</h4><p>${(d.names.nays || []).map(esc).join(', ')}</p></div></details>` : '';
  return `<article class="ap-post ap-post--division" data-post="${esc(x.id || '')}" id="post-${esc(x.id || '')}"><div class="ap-div-head">${icon('mace', { size: 26, color: '#e3b54a' })}<div><span class="ap-post-kind ap-post-kind--division">Division No. ${esc(d.number || '')}</span><h3 class="ap-post-title">${esc(d.motion || x.title || '')}</h3>${x.at ? `<time>${esc(x.at)}</time>` : ''}</div></div>`
    + `<div class="ap-div-tally"><div class="ap-div-side ap-div-side--yea"><span>Yeas</span><b data-count="yeas">${esc(yeas)}</b><i style="width:${((yeas / tot) * 100).toFixed(1)}%"></i></div><div class="ap-div-side ap-div-side--nay"><span>Nays</span><b data-count="nays">${esc(nays)}</b><i style="width:${((nays / tot) * 100).toFixed(1)}%"></i></div><div class="ap-div-stamp">${stamp(carried ? 'CARRIED' : 'NEGATIVED', { tone: carried ? '#8fe09a' : '#ff8a8a', size: 150 })}</div></div>`
    + byParty + (x.chamberSvg || '') + names + (x.body ? `<div class="ap-post-body">${paras(x.body)}</div>` : '') + `</article>`;
}

/**
 * thread(Thread, { mode }) -> html: breadcrumbs, title with tags and stage, who has the floor (QP), posts, pager.
 */
export function thread(t, opts = {}) {
  const x = t || {};
  const floor = x.floor ? `<div class="ap-floor">${face(x.floor, { size: 'sm', mode: opts.mode, expression: 'shout' })}<span><b>On the floor:</b> ${nameTag(x.floor)}</span></div>` : '';
  const head = `<header class="ap-thread-head">${breadcrumbs(x.crumbs || [{ label: 'AllPol', href: '#index' }, { label: (x.board && x.board.name) || '', href: '#board/' + ((x.board && x.board.id) || '') }, { label: x.title || '' }])}<div class="ap-thread-tags">${(x.tags || []).map(tagChip).join('')}${x.stage ? `<span class="ap-stage">${esc(x.stage)}</span>` : ''}</div><h2 class="ap-thread-title">${esc(x.title || '')}</h2>${floor}</header>`;
  const start = ((Number(x.page) || 1) - 1) * (opts.perPage || 15);
  const posts = (x.posts || []).map((p, i) => post(p, { mode: opts.mode, n: start + i + 1 })).join('');
  return `<section class="ap-thread" data-thread="${esc(x.id || '')}">${head}${pager(x.page, x.pages)}<div class="ap-posts">${posts}</div>${pager(x.page, x.pages)}${x.locked ? `<div class="ap-thread-locked">${icon('lock', { size: 16 })} This thread is closed.</div>` : ''}</section>`;
}

// -- composer
/**
 * composer({ kinds: [{id, label, hours, hint?}], kind, newThread?: bool, title?, text?, hoursLeft, words?: {min, max},
 *            aide?: bool, lang?, to?: Who, channel? }) -> html
 * A post editor shell. CLIENT wires: [data-field=kind|title|text|aide], [data-action=submit|save-draft|preview].
 */
export function composer(c, opts = {}) {
  const x = c || {};
  const kinds = x.kinds || [{ id: 'post', label: 'Post', hours: 1 }];
  const sel = x.kind || kinds[0].id;
  const cur = kinds.find((k) => k.id === sel) || kinds[0];
  const words = String(x.text || '').trim().split(/\s+/).filter(Boolean).length;
  const to = x.to ? `<div class="ap-comp-to">To: ${face(x.to, { size: 'xs', mode: opts.mode })} ${nameTag(x.to)}${x.channel ? ` <span class="ap-tag">${esc(x.channel)}</span>` : ''}</div>` : '';
  return `<form class="ap-composer" data-composer="${esc(x.id || '')}" onsubmit="return false">`
    + `<div class="ap-comp-kinds" role="radiogroup" aria-label="Form">${kinds.map((k) => `<label class="ap-comp-kind${k.id === sel ? ' is-on' : ''}"><input type="radio" name="ap-kind-${esc(x.id || 'c')}" value="${esc(k.id)}" data-field="kind"${k.id === sel ? ' checked' : ''}><span>${esc(k.label)}</span><i>${esc(k.hours)} h</i></label>`).join('')}</div>`
    + to
    + (x.newThread ? `<label class="ap-comp-field"><span>Thread title</span><input type="text" data-field="title" maxlength="90" value="${esc(x.title || '')}" placeholder="${esc(x.titlePlaceholder || 'A clear, specific title')}"></label>` : '')
    + `<label class="ap-comp-field ap-comp-text"><span class="ap-sr">Text</span><textarea data-field="text" rows="${x.rows || 8}" placeholder="${esc(x.placeholder || cur.hint || 'Write in your own words.')}"${x.lang ? ` lang="${esc(x.lang)}"` : ''}>${esc(x.text || '')}</textarea></label>`
    + `<div class="ap-comp-bar"><span class="ap-comp-words" data-out="words"><b>${words}</b> words${x.words ? ` <i>(${esc(x.words.min)}–${esc(x.words.max)})</i>` : ''}</span><label class="ap-comp-aide"><input type="checkbox" data-field="aide"${x.aide ? ' checked' : ''}> Aide pre-read <i>(+1 h)</i></label><span class="ap-comp-cost">Costs <b data-out="hours">${esc(cur.hours)}</b> h · <span data-out="left">${esc(x.hoursLeft ?? '')}</span> h left</span></div>`
    + `<div class="ap-comp-actions"><button type="button" class="ap-btn" data-action="save-draft">Save draft</button><button type="button" class="ap-btn" data-action="preview">Preview</button><button type="submit" class="ap-btn ap-btn--gold" data-action="submit">${esc(x.submitLabel || (x.newThread ? 'Post thread' : 'Post reply'))}</button></div></form>`;
}

// -- side panel and messages
/** whoAround([Who], { mode, title }) -> html: NPCs active this week, with faces and party tags. */
export function whoAround(people, opts = {}) {
  return `<section class="ap-side ap-side--who"><h3>${esc(opts.title || "Who's around")}</h3><ul class="ap-who">${(people || []).map((w) => `<li>${face(w, { size: 'sm', mode: opts.mode })}<div>${nameTag(w)}${w.role ? `<i>${esc(w.role)}</i>` : ''}</div></li>`).join('')}</ul></section>`;
}
/** onlineList([Who]) -> html: "Who is online" line, names with party tags (FORUM-UX §8). */
export function onlineList(people, opts = {}) {
  const list = people || [];
  return `<section class="ap-online"><h3>${icon('people', { size: 16 })} Who is about the Hill</h3><p>${esc(opts.summary || `${list.length} members and journalists active this week`)}: ${list.map((w) => nameTag(w)).join(', ')}</p></section>`;
}
/** activity([{who, text, threadId, at}]) -> html: latest activity across boards. */
export function activityFeed(items, opts = {}) {
  return `<section class="ap-side ap-side--activity"><h3>${esc(opts.title || 'Latest activity')}</h3><ol class="ap-activity">${(items || []).map((a) => `<li>${a.who ? face(a.who, { size: 'xs', mode: opts.mode }) : ''}<div><span>${a.who ? nameTag(a.who) + ' ' : ''}${esc(a.text || '')}</span>${a.threadId ? ` <a href="#thread/${esc(a.threadId)}" data-thread="${esc(a.threadId)}">${esc(a.threadTitle || 'view')}</a>` : ''}<time>${esc(a.at || '')}</time></div></li>`).join('')}</ol></section>`;
}
/** notifications([{kind: 'reply'|'mention'|'whip'|'invite'|'pm'|'press', text, ref, unread, who?}]) -> html */
export function notifications(items, opts = {}) {
  const ic = { reply: 'speech', mention: 'eye', whip: 'mace', invite: 'envelope', pm: 'envelope', press: 'newspaper', poll: 'ballot_box', milestone: 'star' };
  return `<section class="ap-side ap-side--notes"><h3>${esc(opts.title || 'Notifications')}</h3><ul class="ap-notes">${(items || []).map((x) => `<li class="${x.unread ? 'is-unread' : ''}"><a href="${esc(x.ref ? '#' + x.ref : '#')}" data-ref="${esc(x.ref || '')}">${x.who ? face(x.who, { size: 'xs', mode: opts.mode }) : `<span class="ap-note-ic">${icon(ic[x.kind] || 'bell', { size: 16 })}</span>`}<span>${esc(x.text || '')}</span></a></li>`).join('')}</ul></section>`;
}
/** hoursPanel(left, total, { week }) -> html: the week's hours as an inked bar with "End the week". */
export function hoursPanel(left, total, opts = {}) {
  const L = Number(left) || 0, T = Math.max(1, Number(total) || 60);
  return `<section class="ap-side ap-side--hours"><h3>${esc(opts.week || 'This week')}</h3>${meter(L / T, { kind: 'ribbon', label: 'Hours left', showValue: true, valueText: `${L} of ${T} h` })}<button type="button" class="ap-btn ap-btn--gold ap-btn--wide" data-action="end-week">End the week</button></section>`;
}

/** chatMessage(Post{kind:'chat'}, { mode, mine? }) -> html: a compact bubble for PMs and group chats. */
export function chatMessage(p, opts = {}) {
  const x = p || {};
  const mine = x.author && x.author.kind === 'player';
  return `<div class="ap-chat${mine ? ' is-mine' : ''}" data-post="${esc(x.id || '')}">${mine ? '' : face(x.author, { size: 'sm', mode: opts.mode, expression: x.expression })}<div class="ap-chat-bubble"><span class="ap-chat-who">${x.author ? nameTag(x.author) : ''}${x.at ? `<time>${esc(x.at)}</time>` : ''}</span>${paras(x.body)}${x.via ? `<span class="ap-chat-via">Sent in your name by ${esc(x.via.name)}, your ${esc(x.via.title)}</span>` : ''}</div></div>`;
}

/**
 * conversation({ channel, with: [Who], title, venue?, messages: [Post], group?: bool }, { mode }) -> html
 * A private message or group chat thread dressed by medium (phone, note, letter, telex, dinner, scrum…).
 */
export function conversation(c, opts = {}) {
  const x = c || {};
  const others = x.with || [];
  const head = others.length > 1 || x.group
    ? `<header class="ap-chrome ap-chrome--group">${faceStack(others, { size: 'sm', mode: opts.mode, max: 6, names: false })}<div class="ap-chrome-who"><b>${esc(x.title || 'Group chat')}</b><span class="ap-chrome-sub">${others.map((w) => esc(w.name)).join(', ')}</span></div></header>`
    : channelChrome(x.channel, { who: others[0], title: x.title, venue: x.venue, mode: opts.mode });
  return `<section class="ap-convo ap-convo--${esc(x.channel || 'chat')}" data-thread="${esc(x.id || '')}">${head}<div class="ap-convo-body">${(x.messages || []).map((m) => chatMessage(m, opts)).join('')}</div></section>`;
}

/** pmList([{id, channel, with: [Who], title, last: {text, at}, unread}]) -> html: the private-messages inbox. */
export function pmList(list, opts = {}) {
  const chIcon = { phone: 'telephone', note: 'scroll', letter: 'envelope', telex: 'typewriter', dinner: 'glass', lunch: 'coffee', drinks: 'glass', scrum: 'microphone', chat: 'speech', group: 'people' };
  return `<ul class="ap-pms">${(list || []).map((c) => `<li class="ap-pm${c.unread ? ' is-unread' : ''}"><a href="#pm/${esc(c.id)}" data-thread="${esc(c.id)}">${(c.with || []).length > 1 ? faceStack(c.with, { size: 'xs', mode: opts.mode, max: 3, names: false }) : face((c.with || [])[0], { size: 'sm', mode: opts.mode })}<div class="ap-pm-main"><b>${esc(c.title || (c.with || []).map((w) => w.name).join(', '))}</b><span>${esc(c.last ? c.last.text : '')}</span></div><span class="ap-pm-meta">${icon(chIcon[c.channel] || 'speech', { size: 16 })}<time>${esc(c.last ? c.last.at : '')}</time></span></a></li>`).join('')}</ul>`;
}

/** personCard(Who, { mode, stats?: [{label, value01}], note? }) -> html: a Rolodex card with portrait, emblem and regard. */
export function personCard(who, opts = {}) {
  const w = who || {};
  return `<article class="ap-rolodex" data-person="${esc(w.id || '')}"><div class="ap-rolodex-hole" aria-hidden="true"></div>${face(w, { size: 'sm' })}<div class="ap-rolodex-text"><h3>${esc(w.name || '')}</h3>${w.party && PARTY[w.party] ? `<span class="ap-author-party">${emblem(w.party, { size: 18 })}<span>${esc(PARTY[w.party].name)}</span></span>` : ''}${w.role ? `<span class="ap-author-role">${esc(w.role)}</span>` : ''}${w.ridingName ? `<span class="ap-author-riding">${esc(w.ridingName)}</span>` : ''}${w.regard ? meter(null, { kind: 'regard5', band: w.regard.band5, range: w.regard.range, label: 'Regard' }) : ''}${(opts.stats || []).map((s) => meter(s.value01, { kind: 'bar', label: s.label })).join('')}${opts.note ? `<p class="ap-hand">${esc(opts.note)}</p>` : ''}</div></article>`;
}

export { envelope };
