// The forum in the Parliament Hill Poster look: board index, thread lists, threads, posts with bold author sidebars
// and PolUK-style career signatures, the Game Master's post, the division post and the side-panel cards. Pure
// string builders over the same plain view models ART's forum kit takes (ARCH §8.2 Who; FORUM-UX §1–§3), so they run
// in Node. Faces, emblems, icons, stamps, meters and result boxes come from art/index.js. Every text is escaped.
// A Who may carry three client-side extras: sig (career lines), posts (count) and stars (0–5).
import { esc, PARTY, face, emblem, icon, stamp, meter, resultBox, chatMessage } from '../../art/index.js';
import { boardTile, partyField, burstSvg } from './scene.js';

// a release's own furniture typed by the player ("FOR IMMEDIATE RELEASE", "-30-") is printed once, by the frame
const FURNITURE = /^\s*(for immediate release|-\s*30\s*-|###)\s*$/i;
const unframe = (body) => (Array.isArray(body) ? body : String(body ?? '').split(/\n{2,}/)).map((p) => String(p ?? '').split('\n').filter((l) => !FURNITURE.test(l)).join('\n').trim()).filter(Boolean);
const paras = (body) => (Array.isArray(body) ? body : String(body ?? '').split(/\n{2,}/)).filter((p) => p !== '' && p != null).map((p) => `<p>${esc(p)}</p>`).join('');
// The party beside a name is a colour stripe and the party's real logo, never a code: the full name is in the title
// and the aria-label (the written party stays in the author sidebar and on the person's page).
export const ptag = (w) => (w && w.party && PARTY[w.party] ? `<span class="ui-pdot ui-pdot--${esc(w.party)}" role="img" title="${esc(PARTY[w.party].name)}" aria-label="${esc(PARTY[w.party].name)}">${emblem(w.party, { size: 15 })}</span>` : '');
/** "Joe Clark" with his party's stripe and logo: a name links to the person's file (FORUM-UX §8). */
export function nameTag(w, o = {}) {
  if (!w) return '<span class="ui-name">the notice board</span>';
  return `<a class="ui-name${w.kind === 'player' ? ' is-me' : ''}" href="#person/${esc(w.id || '')}" data-person="${esc(w.id || '')}">${esc(w.name || '')}</a>${o.noParty ? '' : ' ' + ptag(w)}`;
}
export const stars = (n) => { const k = Math.max(0, Math.min(5, Math.round(Number(n) || 0))); return `<span class="ui-stars" aria-label="Standing ${k} of 5">${'★'.repeat(k)}<i>${'★'.repeat(5 - k)}</i></span>`; };

// ------------------------------------------------------------------------------------------------ navigation
export function crumbs(trail) {
  const t = trail || [];
  return `<nav class="ui-crumbs" aria-label="Breadcrumb"><ol>${t.map((c, i) => `<li>${c.href && i < t.length - 1 ? `<a href="${esc(c.href)}">${esc(c.label)}</a>` : `<span${i === t.length - 1 ? ' aria-current="page"' : ''}>${esc(c.label)}</span>`}</li>`).join('')}</ol></nav>`;
}
export function pager(page, pages, base = '#page/') {
  const p = Number(page) || 1, P = Number(pages) || 1;
  if (P <= 1) return '';
  const nums = [];
  for (let i = 1; i <= P; i++) if (i === 1 || i === P || Math.abs(i - p) <= 1) nums.push(i); else if (nums[nums.length - 1] !== '…') nums.push('…');
  const a = (n, label, rel = '') => `<a class="ui-pill ui-pill--sm" href="${esc(base + n)}"${rel ? ` rel="${rel}"` : ''}>${label}</a>`;
  return `<nav class="ui-pager" aria-label="Pages">${p > 1 ? a(p - 1, '‹ Prev', 'prev') : ''}${nums.map((x) => (x === '…' ? '<span class="ui-pager-gap">…</span>' : x === p ? `<b class="ui-pill ui-pill--sm is-on" aria-current="page">${x}</b>` : a(x, x))).join('')}${p < P ? a(p + 1, 'Next ›', 'next') : ''}</nav>`;
}

// ------------------------------------------------------------------------------------------------ the board index
/** boardRow(Board) → html: illustrated tile, name, description, sub-boards, counts and the latest post. */
export function boardRow(b) {
  const latest = b.latest && b.latest.who
    ? `<div class="ui-latest">${face(b.latest.who, { size: 'xs', frame: 'card' })}<div><a class="ui-latest-title" href="#thread/${esc(b.latest.threadId || '')}">${esc(b.latest.threadTitle || '')}</a><span>by ${nameTag(b.latest.who)}</span><time>${esc(b.latest.at || '')}</time></div></div>`
    : b.latest && b.latest.threadTitle ? `<div class="ui-latest"><div><a class="ui-latest-title" href="#thread/${esc(b.latest.threadId || '')}">${esc(b.latest.threadTitle)}</a><time>${esc(b.latest.at || '')}</time></div></div>`
    : `<div class="ui-latest ui-latest--none">${b.locked ? 'Closed to you' : (b.posts || b.threads) ? '' : 'No posts yet'}</div>`;
  const sub = (b.sub || []).length ? `<div class="ui-subboards">${b.sub.map((s) => `<a href="#board/${esc(s.id)}"${s.unread ? ' class="is-unread"' : ''}${s.plain ? ` title="${esc(s.plain)}"` : ''}>${esc(s.name)}</a>`).join('')}</div>` : '';
  const lock = b.locked ? `<p class="ui-lockreason">${icon('lock', { size: 12 })} ${esc(b.locked.reason || 'Locked')}</p>` : '';
  return `<li class="ui-board${b.unread ? ' is-unread' : ''}${b.locked ? ' is-locked' : ''}${b.private ? ' is-private' : ''}" data-board="${esc(b.id)}">${boardTile(b.id, { unread: b.unread, locked: b.locked, icon: b.locked ? 'lock' : null })}<div class="ui-board-main"><a class="ui-board-name" href="${esc(b.href || `#board/${b.id}`)}">${esc(b.name)}</a>${b.unread ? '<span class="ui-new">New</span>' : ''}${b.private ? '<span class="ui-chip ui-chip--private">Private</span>' : ''}<p class="ui-board-desc">${esc(b.desc || '')}</p>${sub}${lock}</div><div class="ui-board-counts"><span><b>${esc(b.threads ?? 0)}</b> thread${(b.threads ?? 0) === 1 ? '' : 's'}</span><span><b>${esc(b.posts ?? 0)}</b> post${(b.posts ?? 0) === 1 ? '' : 's'}</span></div>${latest}</li>`;
}
/** boardIndex([Category]) → html: collapsible poster panels of board rows. */
export function boardIndex(cats) {
  return `<div class="ui-boards">${(cats || []).map((c, i) => `<details class="ui-cat ui-cat--${i % 5}" data-cat="${esc(c.id)}"${c.collapsed ? '' : ' open'}><summary class="ui-cat-head"><span class="ui-cat-title">${esc(c.title)}</span>${c.desc ? `<span class="ui-cat-desc">${esc(c.desc)}</span>` : ''}<span class="ui-cat-cols" aria-hidden="true"><span>Threads</span><span>Latest</span></span></summary><ul class="ui-board-list">${(c.boards || []).map(boardRow).join('')}</ul></details>`).join('')}</div>`;
}
export function legend() {
  return `<ul class="ui-legend" aria-label="Legend"><li><span class="ui-new">New</span> New posts since you looked</li><li>${icon('lock', { size: 14 })} Closed to you, with the reason</li><li><span class="ui-chip ui-chip--private">Private</span> Members only</li></ul>`;
}

// ------------------------------------------------------------------------------------------------ thread lists
const TAG = { 'Government bill': 'gov', 'Whip notice': 'whip', Breaking: 'breaking', Private: 'private', Locked: 'locked', Leaked: 'leaked', 'Private member': 'pmb', Question: 'question', Division: 'division', Sticky: 'sticky', GM: 'gm' };
export const tagChip = (t) => `<span class="ui-chip ui-chip--${esc(TAG[t] || 'plain')}">${esc(t)}</span>`;
export function threadRow(t) {
  const tags = [...(t.sticky ? ['Sticky'] : []), ...(t.tags || [])];
  const pages = t.pages > 1 ? `<span class="ui-trow-pages">${Array.from({ length: Math.min(t.pages, 3) }, (_, i) => `<a href="#thread/${esc(t.id)}/${i + 1}">${i + 1}</a>`).join('')}${t.pages > 3 ? `…<a href="#thread/${esc(t.id)}/${t.pages}">${t.pages}</a>` : ''}</span>` : '';
  const state = t.locked ? 'lock' : t.hot ? 'fire' : t.sticky ? 'pin' : null;
  return `<li class="ui-trow${t.unread ? ' is-unread' : ''}${t.sticky ? ' is-sticky' : ''}${t.locked ? ' is-locked' : ''}" data-thread="${esc(t.id)}">${face(t.starter, { size: 'sm', frame: 'card' })}<div class="ui-trow-main"><div class="ui-trow-tags">${t.unread ? '<span class="ui-new">New</span>' : ''}${state ? icon(state, { size: 14 }) : ''}${tags.map(tagChip).join('')}${t.stage ? `<span class="ui-stage">${esc(t.stage)}</span>` : ''}</div><a class="ui-trow-title" href="#thread/${esc(t.id)}">${esc(t.title)}</a><span class="ui-trow-by">by ${nameTag(t.starter)}${pages}</span></div><div class="ui-trow-counts"><span><b>${esc(t.replies ?? 0)}</b> ${Number(t.replies ?? 0) === 1 ? 'reply' : 'replies'}</span><span><b>${esc(t.views ?? 0)}</b> views</span></div>${t.last && t.last.who ? `<div class="ui-latest"><div><span>${nameTag(t.last.who)}</span><time>${esc(t.last.at || '')}</time></div></div>` : '<div class="ui-latest"></div>'}</li>`;
}
/** threadList({board, threads, page, pages, base}) → html with the board's poster head and the New thread pill. */
export function threadList(v) {
  const b = v.board || {};
  // head:false: the board page draws its own head (kicker, nameplate, live line, banner; ui/forum/boardhead.js)
  const head = v.head === false ? '' : `<header class="ui-board-head">${boardTile(b.id, { size: 72, locked: !!b.locked })}<div><h1>${esc(b.name || '')}</h1><p>${esc(b.desc || '')}</p></div>${b.locked ? `<p class="ui-lockreason">${icon('lock', { size: 14 })} ${esc(b.locked.reason || '')}</p>` : `<button type="button" class="ui-btn ui-btn--gold" data-action="new-thread" data-board="${esc(b.id || '')}">${icon('quill', { size: 16 })} New thread</button>`}</header>`;
  const sticky = (v.threads || []).filter((t) => t.sticky), rest = (v.threads || []).filter((t) => !t.sticky);
  const pg = pager(v.page, v.pages, v.base);
  return `<section class="ui-tlist" data-board="${esc(b.id || '')}">${head}${pg}<ul class="ui-trows">${sticky.map(threadRow).join('')}${sticky.length && rest.length ? '<li class="ui-trow-sep" aria-hidden="true">Threads</li>' : ''}${rest.map(threadRow).join('')}</ul>${pg}</section>`;
}

// ------------------------------------------------------------------------------------------------ posts
/** The author sidebar: a poster-colour field in the party's colour, the portrait, name, office, riding, standing, posts. */
export function authorCard(w, o = {}) {
  if (!w) return '';
  const party = w.party && PARTY[w.party] ? PARTY[w.party] : null;
  const regard = w.regard && w.kind !== 'player' ? `<span class="ui-author-regard">${meter(null, { kind: 'regard5', band: w.regard.band5, range: w.regard.range, label: 'Your regard' })}<b>${esc(w.regard.label || '')}</b></span>` : '';
  return `<aside class="ui-author" data-party="${esc(w.party || '')}" style="--field:${partyField(w.party)}">${face(w, { size: o.size || 'md', expression: o.expression, frame: 'card' })}<div class="ui-author-text">${nameTag(w, { noParty: true })}${w.role ? `<span class="ui-author-role">${esc(w.role)}</span>` : ''}${w.ridingName && !String(w.role || '').includes(w.ridingName) ? `<span class="ui-author-riding">${esc(w.ridingName)}</span>` : ''}${party ? `<span class="ui-author-party">${emblem(w.party, { size: 18 })}<span>${esc(party.name)}</span></span>` : ''}<span class="ui-author-stats">${w.posts != null ? `<span>Posts ${esc(w.posts)}</span>` : ''}${w.stars != null ? stars(w.stars) : ''}</span>${regard}</div></aside>`;
}
const KIND_LABEL = { speaker: 'The Speaker', whip: 'Whip notice', release: 'Press release', statement: 'Statement (S.O. 43)', question: 'Oral question', answer: 'Answer' };
const ACT = { reply: 'Reply', quote: 'Quote', hear: 'Hear, hear!', heckle: 'Shame!', pm: 'Send privately' };
export function postActions(p, list, o = {}) {
  const ids = Array.isArray(list) ? list : p.actions || (p.kind === 'speaker' ? ['quote'] : p.author && p.author.kind === 'player' ? ['quote'] : ['reply', 'quote', 'hear', 'pm']);
  const hear = p.applause ? p.applause.count - (o.heard ? 1 : 0) : (p.reactions && p.reactions.hear) || 0, heck = (p.reactions && p.reactions.heckle) || 0;
  return `<div class="ui-post-acts" role="group" aria-label="Post actions">${ids.map((id) => {
    const mine = (id === 'hear' && o.heard) || (id === 'heckle' && p.shamed);
    const n = id === 'hear' ? hear + (mine ? 1 : 0) : id === 'heckle' ? heck : null;
    return `<button type="button" class="ui-pill${id === 'reply' ? ' ui-pill--gold' : ''}${mine ? ' is-on' : ''}" data-action="${esc(id)}" data-post="${esc(p.id || '')}"${id === 'hear' ? ` aria-pressed="${mine ? 'true' : 'false'}" title="A public nod, like a like: the author thinks a little better of you, and it lends the post weight."` : id === 'heckle' ? ` aria-pressed="${mine ? 'true' : 'false'}" title="A public heckle: the author thinks less of you, and your whip or the Gallery notices."` : ''}>${esc(ACT[id] || id)}${n ? ` <b data-out="n">· ${n}</b>` : id === 'hear' ? ' <b data-out="n"></b>' : ''}</button>`;
  }).join('')}</div>`;
}
/**
 * post(Post, { n, actions, heard }) → html. Kinds: post (default), speaker, gm, division, whip, release, statement,
 * question, answer, chat (ART's bubble), system.
 */
export function post(p, o = {}) {
  const x = p || {};
  const kind = x.kind || 'post';
  if (kind === 'chat') return chatMessage(x, o);
  if (kind === 'division') return divisionPost(x, o);
  if (kind === 'gm') return gmPost(x, o);
  if (kind === 'system') return `<div class="ui-post ui-post--system" data-post="${esc(x.id || '')}">${icon('bell', { size: 14 })}<span>${esc(Array.isArray(x.body) ? x.body.join(' ') : x.body || '')}</span>${x.at ? `<time>${esc(x.at)}</time>` : ''}</div>`;
  const a = x.author;
  const label = KIND_LABEL[kind] ? `<span class="ui-post-kind ui-post-kind--${esc(kind)}">${esc(KIND_LABEL[kind])}</span>` : '';
  const quote = x.quote ? `<blockquote class="ui-quote"><cite>${esc(x.quote.who ? x.quote.who.name : '')} wrote:</cite>${paras(x.quote.text)}</blockquote>` : '';
  const inter = (x.interjections || []).map((i) => `<p class="ui-interjection">${esc(i)}</p>`).join('');
  const release = kind === 'release' ? `<div class="ui-release-head"><b>For immediate release</b><span>${esc(x.releaseFrom || (a ? `Office of ${a.name}${a.party && PARTY[a.party] ? ', ' + PARTY[a.party].name : ''}` : ''))}</span></div>` : '';
  const whip = kind === 'whip' ? `<div class="ui-post-stamp" data-stamp-in>${stamp(x.whipLines ? `${x.whipLines}-LINE WHIP` : 'WHIP', { tone: '#cf2a2f', size: 140 })}</div>` : '';
  const speaker = kind === 'speaker' ? `<span class="ui-speaker-mark" aria-hidden="true">${icon('mace', { size: 22, color: '#e9b23a' })}</span>` : '';
  const sigFmt = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
  const sigLines = a ? [...(a.sig || []).map((l) => `<span>${esc(l)}</span>`), a.sigBio ? `<span class="ui-sig-bio">${esc(a.sigBio)} <a href="#person/${esc(a.id || '')}">Full bio</a></span>` : '', a.sigCustom ? `<span class="ui-sig-custom">${sigFmt(a.sigCustom)}</span>` : ''].filter(Boolean) : [];
  const sig = sigLines.length ? `<footer class="ui-sig">${sigLines.join('')}</footer>` : '';
  const acts = o.actions === false ? '' : postActions(x, o.actions, o);
  const ap = x.applause;
  const others = ap ? ap.count - (ap.mine ? 1 : 0) - ap.names.length : 0;
  const apWho = ap ? [ap.mine ? 'you' : '', ...ap.names, others > 0 ? `${others} other${others === 1 ? '' : 's'}` : ''].filter(Boolean) : [];
  const apLine = ap && ap.count > 0 ? `<p class="ui-applause${ap.mine ? ' is-mine' : ''}" data-out="applause"><b>Hear, hear!</b> ${esc(apWho.length > 1 ? `${apWho.slice(0, -1).join(', ')} and ${apWho[apWho.length - 1]}` : apWho[0] || '')}</p>` : ap ? '<p class="ui-applause" data-out="applause" hidden></p>' : '';
  const ribbon = ap && ap.much ? '<span class="ui-post-kind ui-post-kind--much">Much applauded</span>' : '';
  return `<article class="ui-post ui-post--${esc(kind)}${x.unread ? ' is-unread' : ''}${a && a.kind === 'player' ? ' is-mine' : ''}${ap && ap.much ? ' is-much' : ''}${ap && ap.mine ? ' is-heard' : ''}" data-post="${esc(x.id || '')}" id="post-${esc(x.id || '')}"${x.lang ? ` lang="${esc(x.lang)}"` : ''}>`
    + authorCard(a, { expression: x.expression })
    + `<div class="ui-post-main"><header class="ui-post-head">${speaker}${label}${ribbon}<span class="ui-post-meta">${x.at ? `<time>${esc(x.at)}</time>` : ''}${o.n ? `<a href="#post-${esc(x.id || '')}" class="ui-post-n">#${esc(o.n)}</a>` : ''}</span>${x.title ? `<h3 class="ui-post-title">${esc(x.title)}</h3>` : ''}</header>`
    + `<div class="ui-post-body">${release}${quote}${paras(release ? unframe(x.body) : x.body)}${x.figure || ''}${inter}${release ? '<p class="ui-release-end">-30-</p>' : ''}</div>${whip}`
    + (x.result ? `<div class="ui-result" data-stamp-in>${resultBox(x.result)}</div>` : '')
    + `${sig}${apLine}${acts}</div></article>`;
}
/** The Game Master's post: a gold sunburst seal in the sidebar, narration, and the grade box. */
export function gmPost(p) {
  const x = p || {};
  return `<article class="ui-post ui-post--gm" data-post="${esc(x.id || '')}" id="post-${esc(x.id || '')}"><aside class="ui-author ui-author--gm"><div class="ui-gm-seal" aria-hidden="true">${burstSvg(['#e9b23a', '#2a1c18'])}<span>GM</span></div><div class="ui-author-text"><b class="ui-name">The Game Master</b><span class="ui-author-role">Narrator · the Press Gallery's verdict</span></div></aside><div class="ui-post-main"><header class="ui-post-head"><span class="ui-post-kind ui-post-kind--gm">${esc(x.label || 'Game Master')}</span><span class="ui-post-meta">${x.at ? `<time>${esc(x.at)}</time>` : ''}</span>${x.title ? `<h3 class="ui-post-title">${esc(x.title)}</h3>` : ''}</header><div class="ui-post-body">${paras(x.body)}</div>${x.result ? `<div class="ui-result" data-stamp-in>${resultBox(x.result)}</div>` : ''}</div></article>`;
}
/** The recorded division: the motion, the tallies as poster bars, CARRIED or NEGATIVED, and party lines. */
export function divisionPost(p) {
  const x = p || {};
  const d = x.division || {};
  const yeas = Number(d.yeas ?? (d.result && d.result.yeas)) || 0, nays = Number(d.nays ?? (d.result && d.result.nays)) || 0;
  const carried = d.carried !== undefined ? d.carried : yeas > nays;
  const tot = Math.max(1, yeas + nays);
  const rows = (d.byParty || []).length ? `<table class="ui-table"><thead><tr><th scope="col">Party</th><th scope="col">Yeas</th><th scope="col">Nays</th><th scope="col">Away</th></tr></thead><tbody>${d.byParty.map((r) => `<tr><th scope="row">${emblem(r.party, { size: 14 })} ${esc(PARTY[r.party] ? PARTY[r.party].short : r.party)}</th><td>${esc(r.yeas)}</td><td>${esc(r.nays)}</td><td>${esc(r.absent ?? 0)}</td></tr>`).join('')}</tbody></table>` : '';
  const names = d.names ? `<details class="ui-div-names"><summary>How every member voted</summary><h4>Yeas</h4><p>${(d.names.yeas || []).map(esc).join(', ')}</p><h4>Nays</h4><p>${(d.names.nays || []).map(esc).join(', ')}</p></details>` : '';
  return `<article class="ui-post ui-post--division" data-post="${esc(x.id || '')}" id="post-${esc(x.id || '')}"><header class="ui-div-head">${icon('mace', { size: 26, color: '#e9b23a' })}<div><span class="ui-post-kind">Division No. ${esc(d.number || '')}</span><h3 class="ui-post-title">${esc(d.motion || x.title || '')}</h3>${x.at ? `<time>${esc(x.at)}</time>` : ''}</div></header>`
    + `<div class="ui-div-tally"><div class="ui-div-side ui-div-side--yea"><span>Yeas</span><b>${esc(yeas)}</b><i style="width:${((yeas / tot) * 100).toFixed(1)}%"></i></div><div class="ui-div-side ui-div-side--nay"><span>Nays</span><b>${esc(nays)}</b><i style="width:${((nays / tot) * 100).toFixed(1)}%"></i></div><div class="ui-div-stamp" data-stamp-in>${stamp(carried ? 'CARRIED' : 'NEGATIVED', { tone: carried ? '#2f8a4c' : '#cf2a2f', size: 140 })}</div></div>`
    + rows + (x.chamberSvg || '') + names + (x.body ? `<div class="ui-post-body">${paras(x.body)}</div>` : '') + '</article>';
}
/** thread(Thread, { heard: Set }) → html: crumbs, tags, the title, who has the floor, the posts and the pager. */
export function thread(t, o = {}) {
  const x = t || {};
  const floor = x.floor ? `<div class="ui-floor">${face(x.floor, { size: 'sm', expression: 'shout', frame: 'card' })}<span><b>On the floor:</b> ${nameTag(x.floor)}</span></div>` : '';
  const start = ((Number(x.page) || 1) - 1) * (o.perPage || 15);
  const posts = (x.posts || []).map((p, i) => post(p, { n: start + i + 1, heard: o.heard && o.heard.has(p.id) })).join('');
  const pg = pager(x.page, x.pages, o.base);
  return `<section class="ui-thread" data-thread="${esc(x.id || '')}"><header class="ui-thread-head">${crumbs(x.crumbs || [])}<div class="ui-thread-tags">${boardTile(x.board && x.board.id, { size: 34 })}${(x.tags || []).map(tagChip).join('')}${x.stage ? `<span class="ui-stage">${esc(x.stage)}</span>` : ''}</div><h1 class="ui-thread-title">${esc(x.title || '')}</h1>${floor}</header>${pg}<div class="ui-posts">${posts}</div>${pg}${x.locked ? `<p class="ui-thread-locked">${icon('lock', { size: 16 })} This thread is closed.</p>` : ''}</section>`;
}

// ------------------------------------------------------------------------------------------------ side cards
const card = (title, body, cls = '') => `<section class="ui-sidecard ${cls}"><h3>${title}</h3>${body}</section>`;
/** The hours bank: what is left, as a chunky segmented bar, and End the turn. */
export function hoursCard(left, total, o = {}) {
  const L = Math.max(0, Number(left) || 0), T = Math.max(1, Number(total) || 60);
  return card(esc(o.week || 'This turn'), `<p class="ui-hours-big"><b>${esc(L)}</b><span>of ${esc(T)} hours free</span></p>${meter(L / T, { kind: 'bar', label: 'Hours free', showValue: false })}${o.note ? `<p class="ui-dim">${esc(o.note)}</p>` : ''}<a class="ui-btn ui-btn--gold ui-btn--wide" href="#office/end" data-action="end-week">End the turn</a>`, 'ui-sidecard--hours');
}
export function notesCard(items) {
  const ic = { reply: 'speech', mention: 'microphone', whip: 'mace', invite: 'folder', pm: 'telephone', press: 'newspaper', poll: 'ballot_box', milestone: 'rosette' };
  if (!(items || []).length) return '';
  return card('On your desk', `<ul class="ui-notes">${items.map((x) => `<li class="${x.unread ? 'is-unread' : ''}"><a href="${esc(x.ref ? '#' + x.ref : '#')}">${x.who ? face(x.who, { size: 'xs', frame: 'card' }) : `<span class="ui-note-ic">${icon(ic[x.kind] || 'bell', { size: 16 })}</span>`}<span>${esc(x.text || '')}</span></a></li>`).join('')}</ul>`, 'ui-sidecard--notes');
}
export function whoCard(people, title = "Who's around", more = null) {
  const tail = more && more.n > 0 ? `<a class="ui-who-more" href="${esc(more.href || '#rolodex')}">+${more.n} more in your Rolodex</a>` : '';
  return card(esc(title), `<ul class="ui-who">${(people || []).map((w) => `<li>${face(w, { size: 'sm', frame: 'card' })}<div>${nameTag(w)}${w.role ? `<i>${esc(w.role)}</i>` : ''}</div></li>`).join('')}</ul>${tail}`);
}
export function activityCard(items, title = 'Latest on the boards') {
  if (!(items || []).length) return '';
  return card(esc(title), `<ol class="ui-activity">${items.map((a) => `<li>${a.who ? face(a.who, { size: 'xs', frame: 'card' }) : ''}<div><span>${a.who ? nameTag(a.who) + ' ' : ''}${esc(a.text || '')}</span>${a.threadId ? ` <a href="#thread/${esc(a.threadId)}">${esc(a.threadTitle || 'Read')}</a>` : ''}<time>${esc(a.at || '')}</time></div></li>`).join('')}</ol>`);
}
export function onlineLine(people, summary) {
  const list = people || [];
  return `<section class="ui-online"><h3>${icon('people', { size: 16 })} About the Hill</h3><p>${esc(summary || `${list.length} members and journalists active this week`)}: ${list.map((w) => nameTag(w)).join(', ')}</p></section>`;
}

// ------------------------------------------------------------------------------------------------ the House in numbers
const ORDER0 = ['PC', 'LIB', 'NDP', 'SC'];
// the four of 1979 first, then any party that emerged or merged (its name from the palette, art registerParty), Other last
const orderOf = (s) => [...ORDER0, ...Object.keys(s || {}).filter((k) => !ORDER0.includes(k) && k !== 'OTH' && k !== 'vacant').sort(), 'OTH'];
const PN0 = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit', OTH: 'Other' };
const pname = (p) => PN0[p] || PARTY[p]?.name || p;
/** seatLegend(seats) → html: one chip per party with its full count; wraps, never clips (fixes the old legend). */
export function seatLegend(seats, o = {}) {
  const s = seats || {};
  const items = orderOf(s).filter((p) => s[p]).map((p) => `<li class="${o.mine === p ? 'is-mine' : ''}"><i class="ui-dot ui-dot--${esc(p)}"></i><span class="ui-legend-name">${esc(pname(p))}</span><b>${esc(s[p])}</b></li>`);
  if (s.vacant) items.push(`<li><i class="ui-dot"></i><span class="ui-legend-name">Vacant</span><b>${esc(s.vacant)}</b></li>`);
  return `<ul class="ui-seat-legend" aria-label="Seats by party">${items.join('')}</ul>`;
}
/** seatBar(seats, { total, majority }) → html: the House as one stacked poster bar with the majority line. */
export function seatBar(seats, o = {}) {
  const s = seats || {};
  const total = o.total || orderOf(s).reduce((n, p) => n + (s[p] || 0), 0) + (s.vacant || 0) || 282;
  const maj = o.majority || Math.floor(total / 2) + 1;
  const segs = [...orderOf(s).filter((p) => s[p]).map((p) => [p, s[p]]), ...(s.vacant ? [['vacant', s.vacant]] : [])];
  return `<div class="ui-seatbar" role="img" aria-label="${esc(segs.map(([p, n]) => `${p === 'vacant' ? 'Vacant' : pname(p)} ${n}`).join(', '))}; ${maj} for a majority">${segs.map(([p, n]) => `<span class="ui-seg ui-seg--${esc(p)}" style="flex:${n}"><b>${n >= total * 0.06 ? esc(n) : ''}</b></span>`).join('')}<i class="ui-seatbar-maj" style="left:${((maj / total) * 100).toFixed(2)}%"><span>${esc(maj)} for a majority</span></i></div>`;
}
