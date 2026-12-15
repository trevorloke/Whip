// The forum in the Parliament Hill Poster look: board index, thread lists, threads, posts with bold author sidebars
// and PolUK-style career signatures, the Game Master's post, the division post and the side-panel cards. Pure
// string builders over the same plain view models ART's forum kit takes (ARCH §8.2 Who; FORUM-UX §1–§3), so they run
// in Node. Faces, emblems, icons, stamps, meters and result boxes come from art/index.js. Every text is escaped.
// A Who may carry three client-side extras: sig (career lines), posts (count) and stars (0–5).
import { esc, PARTY, face, emblem, icon, stamp, meter, resultBox, chatMessage, seatStack, seal, sealKeyOf, letterhead } from '../../art/index.js';
import { boardTile } from './scene.js';
import { vpSheet } from './division.js';

// a release's own furniture typed by the player ("FOR IMMEDIATE RELEASE", "-30-") is printed once, by the frame
const FURNITURE = /^\s*(for immediate release|-\s*30\s*-|###)\s*$/i;
const unframe = (body) => (Array.isArray(body) ? body : String(body ?? '').split(/\n{2,}/)).map((p) => String(p ?? '').split('\n').filter((l) => !FURNITURE.test(l)).join('\n').trim()).filter(Boolean);
const paras = (body) => (Array.isArray(body) ? body : String(body ?? '').split(/\n{2,}/)).filter((p) => p !== '' && p != null).map((p) => `<p>${esc(p)}</p>`).join('');
// The party beside a name is a colour stripe and the party's real logo, never a code: the full name is in the title
// and the aria-label (the written party stays in the author sidebar and on the person's page).
// the party's real logo at 20px, no stripe beside it; a person with no party keeps the slot empty so rows line up
export const ptag = (w) => (w && w.party && PARTY[w.party] ? `<span class="ui-pdot ui-pdot--${esc(w.party)}" role="img" title="${esc(PARTY[w.party].name)}" aria-label="${esc(PARTY[w.party].name)}">${emblem(w.party, { size: 20 })}</span>` : '<span class="ui-pdot ui-pdot--none" aria-hidden="true"></span>');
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
/**
 * boardRow(Board) → html: two lines. The board's cut at 28px, its name and an unread dot, the counts at the right;
 * under it, the latest thread (or, with none, the reason the door is shut or the board's line). A board with
 * threads never says 'No posts yet'. Sub-boards are a quiet text row.
 */
export function boardRow(b) {
  const n = Number(b.threads ?? 0) || 0, np = Number(b.posts ?? 0) || 0;
  const lt = b.latest;
  const meta = b.locked ? `<span class="pr-brow-lock">${icon('lock', { size: 12 })} ${esc(b.locked.reason || 'Closed to you')}</span>`
    : lt && lt.threadTitle ? `<a class="ui-latest-title" href="${lt.threadId ? `#thread/${esc(lt.threadId)}` : esc(b.href || `#board/${b.id}`)}">${esc(lt.threadTitle)}</a>${lt.who && lt.who.name ? `<span class="pr-brow-by"> · ${esc(lt.who.name)}</span>` : ''}${lt.at ? `<time> · ${esc(lt.at)}</time>` : ''}`
    : n || np ? `<span>${esc(b.desc || `${n} thread${n === 1 ? '' : 's'}`)}</span>` : '<span class="ui-latest--none">No posts yet</span>';
  const sub = (b.sub || []).length ? `<p class="ui-subboards pr-brow-sub"><span class="pr-brow-subk">Also</span> ${b.sub.map((s) => `<a href="#board/${esc(s.id)}"${s.unread ? ' class="is-unread"' : ''}${s.plain ? ` title="${esc(s.plain)}"` : ''}>${esc(s.name)}${s.unread ? '<i class="pr-dot" aria-hidden="true"></i><span class="ui-sr"> (new)</span>' : ''}</a>`).join('<span aria-hidden="true"> · </span>')}</p>` : '';
  const counts = b.locked ? '' : `<span class="ui-board-counts" aria-label="${n} thread${n === 1 ? '' : 's'}, ${np} post${np === 1 ? '' : 's'}"><b>${n}</b> thread${n === 1 ? '' : 's'}<span class="pr-brow-np"> · ${np} post${np === 1 ? '' : 's'}</span></span>`;
  return `<li class="ui-board pr-brow${b.unread ? ' is-unread' : ''}${b.locked ? ' is-locked' : ''}${b.private ? ' is-private' : ''}" data-board="${esc(b.id)}">${boardTile(b.id, { unread: b.unread, locked: b.locked })}<div class="ui-board-main"><p class="pr-brow-l1"><a class="ui-board-name" href="${esc(b.href || `#board/${b.id}`)}"${b.desc ? ` title="${esc(b.desc)}"` : ''}>${esc(b.name)}</a>${b.unread ? '<i class="pr-dot" aria-hidden="true"></i><span class="ui-sr">New posts</span>' : ''}${b.private ? '<span class="ui-chip ui-chip--private">Private</span>' : ''}${counts}</p><p class="ui-latest pr-brow-l2">${meta}</p>${sub}</div></li>`;
}
/**
 * boardIndex([Category]) → html: one strip per category. A strip has its name on an ink rule (with the unread count
 * when it is closed), then, inside, its picture band (c.band, html), a short line, anything the screen adds (c.extra)
 * and its board rows. c.logo is set before the title (the party's real logo); c.collapsed closes the strip.
 */
export function boardIndex(cats) {
  return `<div class="ui-boards pr-index">${(cats || []).map((c) => {
    const fresh = (c.boards || []).filter((b) => b.unread).length;
    return `<details class="ui-cat pr-cat" data-cat="${esc(c.id)}"${c.collapsed ? '' : ' open'}><summary class="ui-cat-head"><span class="ui-cat-title">${c.logo || ''}<span>${esc(c.title)}</span></span>${fresh ? `<span class="pr-cat-n"><i class="pr-dot" aria-hidden="true"></i>${fresh} new</span>` : ''}</summary>${c.band || ''}${c.desc ? `<p class="ui-cat-desc">${esc(c.desc)}</p>` : ''}${c.extra || ''}<ul class="ui-board-list">${(c.boards || []).map(boardRow).join('')}</ul></details>`;
  }).join('')}</div>`;
}
export function legend() {
  return `<ul class="ui-legend" aria-label="Legend"><li><i class="pr-dot" aria-hidden="true"></i> New posts since you looked</li><li>${icon('lock', { size: 14 })} Closed to you, with the reason</li><li><span class="ui-chip ui-chip--private">Private</span> Members only</li></ul>`;
}

// ------------------------------------------------------------------------------------------------ thread lists
const TAG = { 'Government bill': 'gov', 'Whip notice': 'whip', Breaking: 'breaking', Private: 'private', Locked: 'locked', Leaked: 'leaked', 'Private member': 'pmb', Question: 'question', Division: 'division', Sticky: 'sticky', GM: 'gm' };
export const tagChip = (t) => `<span class="ui-chip ui-chip--${esc(TAG[t] || 'plain')}">${esc(t)}</span>`;
// a tag that only repeats the title is dropped; Sticky is a pin, not a chip
const tagsOf = (t) => (t.tags || []).filter((x) => x && x !== 'Sticky' && !String(t.title || '').toLowerCase().includes(String(x).toLowerCase()));
/**
 * threadRow(Thread) → html: a sig (or an office's seal, t.seal html), the title in Newsreader with an unread dot,
 * one meta line 'author · replies · day', one line of the last reply (t.lastLine), and at 1280 the replies and the
 * last post in their own columns. A row stays under 72px on a phone.
 */
export function threadRow(t) {
  const tags = tagsOf(t);
  const n = Number(t.replies ?? 0) || 0;
  const pages = t.pages > 1 ? `<span class="ui-trow-pages"> · pages ${Array.from({ length: Math.min(t.pages, 3) }, (_, i) => `<a href="#thread/${esc(t.id)}/${i + 1}">${i + 1}</a>`).join(' ')}${t.pages > 3 ? ` … <a href="#thread/${esc(t.id)}/${t.pages}">${t.pages}</a>` : ''}</span>` : '';
  const state = t.locked ? 'lock' : t.sticky ? 'pin' : null;
  const day = t.last?.at || t.at || '';
  const who = t.starter?.name || '';
  const meta = `${who ? `<span class="pr-trow-who">${esc(who)}</span> · ` : ''}${n} ${n === 1 ? 'reply' : 'replies'}${day ? ` · <time>${esc(String(day).replace(/,\s*\d{1,2}:\d{2}$/, ''))}</time>` : ''}${pages}`;
  const last = t.lastLine ? `<p class="pr-trow-last">${t.last?.who?.name ? `<b>${esc(t.last.who.name)}:</b> ` : ''}${esc(t.lastLine)}</p>` : '';
  const sig = t.seal || (sealKeyOf(t.starter?.id) ? seal(sealKeyOf(t.starter.id), { size: 40 }) : face(t.starter, { size: 40, frame: 'card' }));
  return `<li class="ui-trow pr-trow${t.unread ? ' is-unread' : ''}${t.sticky ? ' is-sticky' : ''}${t.locked ? ' is-locked' : ''}" data-thread="${esc(t.id)}"><span class="pr-trow-sig">${sig}</span><div class="ui-trow-main"><p class="pr-trow-l1">${state ? `<span class="pr-trow-state" title="${t.locked ? 'Closed' : 'Pinned'}">${icon(state, { size: 14 })}<span class="ui-sr">${t.locked ? 'Closed. ' : 'Pinned. '}</span></span>` : ''}<a class="ui-trow-title" href="#thread/${esc(t.id)}" title="${esc(t.title)}">${esc(t.title)}</a>${t.unread ? '<i class="pr-dot" aria-hidden="true"></i><span class="ui-sr">New posts</span>' : ''}</p><p class="pr-trow-meta">${tags.length ? `<span class="pr-trow-tags">${tags.map((x) => esc(x)).join(' · ')}</span> · ` : ''}${t.stage ? `<span class="ui-stage">${esc(t.stage)}</span> · ` : ''}${meta}</p>${last}</div><span class="ui-trow-counts"><b>${n}</b></span><span class="pr-trow-lastcol">${t.last && t.last.who ? `${esc(t.last.who.name || '')}<time>${esc(t.last.at || '')}</time>` : ''}</span></li>`;
}
/** threadList({board, threads, page, pages, base, empty}) → html: column heads at 1280, pinned threads first. */
export function threadList(v) {
  const b = v.board || {};
  // head:false: the board page draws its own head (kicker, nameplate, live line, banner; ui/forum/boardhead.js)
  const head = v.head === false ? '' : `<header class="ui-board-head">${boardTile(b.id, { size: 72, locked: !!b.locked })}<div><h1>${esc(b.name || '')}</h1><p>${esc(b.desc || '')}</p></div>${b.locked ? `<p class="ui-lockreason">${icon('lock', { size: 14 })} ${esc(b.locked.reason || '')}</p>` : `<button type="button" class="ui-btn ui-btn--ink" data-action="new-thread" data-board="${esc(b.id || '')}">${icon('quill', { size: 16 })} New thread</button>`}</header>`;
  const all = v.threads || [];
  if (!all.length && v.empty) return `<section class="ui-tlist" data-board="${esc(b.id || '')}">${head}${v.empty}</section>`;
  const sticky = all.filter((t) => t.sticky), rest = all.filter((t) => !t.sticky);
  const pg = pager(v.page, v.pages, v.base);
  const heads = all.length ? '<li class="pr-trow-heads" aria-hidden="true"><span>Thread</span><span>Replies</span><span>Last post</span></li>' : '';
  return `<section class="ui-tlist" data-board="${esc(b.id || '')}">${head}${pg}<ul class="ui-trows pr-trows">${heads}${sticky.map(threadRow).join('')}${sticky.length && rest.length ? '<li class="ui-trow-sep pr-trow-sep" aria-hidden="true">Threads</li>' : ''}${rest.map(threadRow).join('')}</ul>${pg}</section>`;
}
/** emptyState(cutHtml, sentence, actionHtml) → html: a cut at 64px, one sentence, one action. */
export function emptyState(cutHtml, sentence, action = '') {
  return `<div class="pr-empty">${cutHtml ? `<span class="pr-empty-cut">${cutHtml}</span>` : ''}<p>${esc(sentence)}</p>${action}</div>`;
}

// ------------------------------------------------------------------------------------------------ posts
// a role is never printed with a party code ('Leader, LIB'): the code goes, the logo and the full name stand beside it
const CODES = /(?:,\s*|\s+\(|\s+)(PC|P\.C\.|LIB|NDP|N\.D\.P\.|SC|OTH|IND)\)?(?=$|[,;·])/g;
export const roleText = (r) => String(r || '').replace(CODES, '').replace(/\s{2,}/g, ' ').trim();
/**
 * The author strip: a 6px party bar on the left edge, the sig, name, office, riding, the party's real logo and full
 * name, and the player's regard as pips. One line on a phone; a fixed 160px margin from 760px. A media player carries
 * the press pass (black and canary), never a party bar.
 */
export function authorCard(w, o = {}) {
  if (!w) return '';
  const party = w.party && PARTY[w.party] ? PARTY[w.party] : null;
  const press = !party && (w.kind === 'reporter' || w.press || /reporter|columnist|correspondent|Press Gallery/i.test(String(w.role || '')));
  const regard = w.regard && w.kind !== 'player' ? `<span class="ui-author-regard">${meter(null, { kind: 'regard5', band: w.regard.band5, range: w.regard.range, label: 'Your regard' })}</span>` : '';
  const role = roleText(w.role);
  return `<aside class="ui-author pr-author${press ? ' is-press' : ''}" data-party="${esc(w.party || '')}"><span class="pr-author-sig">${sealKeyOf(w.id) ? seal(sealKeyOf(w.id), { size: o.size || 56 }) : face(w, { size: o.size || 56, expression: o.expression, frame: 'card' })}</span><div class="ui-author-text">${nameTag(w, { noParty: true })}${role ? `<span class="ui-author-role">${esc(role)}</span>` : ''}${w.ridingName && !role.includes(w.ridingName) ? `<span class="ui-author-riding">${esc(w.ridingName)}</span>` : ''}${party ? `<span class="ui-author-party">${emblem(w.party, { size: 18 })}<span>${esc(party.name)}</span></span>` : press ? '<span class="ui-author-party pr-presspass">Press Gallery</span>' : ''}${regard}</div></aside>`;
}
const KIND_LABEL = { speaker: 'The Speaker', whip: 'Whip notice', release: 'Press release', statement: 'Statement (S.O. 43)', question: 'Oral question', answer: 'Answer', leak: 'Leaked document' };
const ACT = { reply: 'Reply', quote: 'Quote', hear: 'Hear, hear', heckle: 'Shame!', pm: 'Send privately' };
/**
 * One action row: 'Hear, hear' with its count is the only filled key; Reply is a text key; Shame (where the list has
 * it: floor posts only) is a text key; Quote and Send privately sit under 'More'.
 */
export function postActions(p, list, o = {}) {
  const ids = Array.isArray(list) ? list : p.actions || (p.kind === 'speaker' ? ['quote'] : p.author && p.author.kind === 'player' ? ['quote'] : ['reply', 'quote', 'hear', 'pm']);
  if (!ids.length) return '';
  const hear = p.applause ? p.applause.count - (o.heard ? 1 : 0) : (p.reactions && p.reactions.hear) || 0, heck = (p.reactions && p.reactions.heckle) || 0;
  const key = (id) => {
    const mine = (id === 'hear' && o.heard) || (id === 'heckle' && p.shamed);
    const n = id === 'hear' ? hear + (mine ? 1 : 0) : id === 'heckle' ? heck : null;
    const cls = id === 'hear' ? `ui-btn pr-hear${mine ? ' is-on' : ''}` : id === 'reply' || id === 'heckle' ? `pr-textkey${mine ? ' is-on' : ''}` : 'pr-morekey';
    return `<button type="button" class="${cls}" data-action="${esc(id)}" data-post="${esc(p.id || '')}"${id === 'hear' ? ` aria-pressed="${mine ? 'true' : 'false'}" title="A public nod, like a like: the author thinks a little better of you, and it lends the post weight."` : id === 'heckle' ? ` aria-pressed="${mine ? 'true' : 'false'}" title="A public heckle: the author thinks less of you, and your whip or the Gallery notices."` : ''}>${esc(ACT[id] || id)}${id === 'hear' ? ` <b data-out="n">${n ? n : ''}</b>` : n ? ` <b data-out="n">${n}</b>` : ''}</button>`;
  };
  const front = ['hear', 'reply', 'heckle'].filter((x) => ids.includes(x));
  const rest = ids.filter((x) => !front.includes(x));
  return `<div class="ui-post-acts pr-acts" role="group" aria-label="Post actions">${front.map(key).join('')}${rest.length ? `<details class="pr-more"><summary>More</summary><div class="pr-more-menu">${rest.map(key).join('')}</div></details>` : ''}</div>`;
}
const sigFmt = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
/**
 * post(Post, { n, actions, heard }) → html. Kinds: post (default), speaker, gm, division, whip, release, statement,
 * question, answer, leak, chat (ART's bubble), system. Each kind is a document on its own stock: a release on
 * letterhead, a statement as a Hansard column, a whip notice as the pink slip, a leak as a tilted photocopy.
 */
export function post(p, o = {}) {
  const x = p || {};
  const kind = x.kind || 'post';
  if (kind === 'chat') return chatMessage(x, o);
  if (kind === 'division') return divisionPost(x, o);
  if (kind === 'gm') return gmPost(x, o);
  if (kind === 'system') return `<div class="ui-post ui-post--system pr-sysline" data-post="${esc(x.id || '')}">${x.at ? `<time>${esc(x.at)}</time>` : ''}<p>${icon('bell', { size: 14 })} <span>${esc(Array.isArray(x.body) ? x.body.join(' ') : x.body || '')}</span></p></div>`;
  const a = x.author;
  const label = KIND_LABEL[kind] ? `<span class="ui-post-kind ui-post-kind--${esc(kind)}">${esc(KIND_LABEL[kind])}</span>` : '';
  const quote = x.quote ? `<blockquote class="ui-quote"><cite>${esc(x.quote.who ? x.quote.who.name : '')} wrote:</cite>${paras(x.quote.text)}</blockquote>` : '';
  const inter = (x.interjections || []).map((i) => `<p class="ui-interjection">${esc(i)}</p>`).join('');
  const from = x.releaseFrom || (a ? `Office of ${a.name}${a.party && PARTY[a.party] ? `, ${PARTY[a.party].name}` : ''}` : '');
  let body;
  if (kind === 'release') body = `<div class="ui-post-body pr-doc pr-doc--release g-stock stock--bond">${sealKeyOf(a?.id) ? letterhead(sealKeyOf(a.id), { size: 40, address: a.role || undefined }) : ''}<div class="ui-release-head"><b>For immediate release</b><span>${esc(from)}</span></div>${quote}${paras(unframe(x.body))}${x.figure || ''}${inter}<p class="ui-release-end">-30-</p></div>`;
  else if (kind === 'statement') body = `<div class="ui-post-body pr-doc pr-doc--hansard g-stock stock--bond"><p class="pr-hansard-k">Statements by Members</p>${a ? `<p class="pr-hansard-who">${esc(a.name || '')}${a.ridingName ? ` (${esc(a.ridingName)})` : ''}:</p>` : ''}${quote}${paras(x.body)}${x.figure || ''}${inter}</div>`;
  else if (kind === 'whip') body = `<div class="ui-post-body pr-doc pr-doc--whip g-stock stock--pink"><p class="pr-whip-line">${esc(x.whipLines ? `${['', 'One', 'Two', 'Three'][x.whipLines] || x.whipLines}-line whip` : 'Whip notice')}</p><div class="pr-whip-stamp" aria-hidden="true">${stamp(x.whipLines ? `${x.whipLines}-LINE WHIP` : 'WHIP', { tone: '#8F1712', size: 110 })}</div>${quote}${paras(x.body)}${x.figure || ''}${inter}</div>`;
  else if (kind === 'leak') body = `<div class="ui-post-body pr-doc pr-doc--leak g-stock stock--bond">${quote}${paras(x.body)}${x.figure || ''}${inter}</div>`;
  else if (sealKeyOf(a?.id)) body = `<div class="ui-post-body pr-doc pr-doc--office g-stock stock--bond">${letterhead(sealKeyOf(a.id), { size: 40, address: a.role || undefined })}${quote}${paras(x.body)}${x.figure || ''}${inter}</div>`;
  else body = `<div class="ui-post-body">${quote}${paras(x.body)}${x.figure || ''}${inter}</div>`;
  const speaker = kind === 'speaker' ? `<span class="ui-speaker-mark" aria-hidden="true">${icon('mace', { size: 22 })}</span>` : '';
  const sigLines = a ? [...(a.sig || []).map((l) => `<span>${esc(l)}</span>`), a.sigBio ? `<span class="ui-sig-bio">${esc(a.sigBio)} <a href="#person/${esc(a.id || '')}">Full bio</a></span>` : '', a.sigCustom ? `<span class="ui-sig-custom">${sigFmt(a.sigCustom)}</span>` : ''].filter(Boolean) : [];
  const sig = sigLines.length ? `<footer class="ui-sig pr-callcard">${sigLines.join('')}</footer>` : '';
  const acts = o.actions === false ? '' : postActions(x, o.actions, o);
  const ap = x.applause;
  const others = ap ? ap.count - (ap.mine ? 1 : 0) - ap.names.length : 0;
  const apWho = ap ? [ap.mine ? 'you' : '', ...ap.names, others > 0 ? `${others} other${others === 1 ? '' : 's'}` : ''].filter(Boolean) : [];
  const apLine = ap && ap.count > 0 ? `<p class="ui-applause${ap.mine ? ' is-mine' : ''}" data-out="applause"><b>Hear, hear!</b> ${esc(apWho.length > 1 ? `${apWho.slice(0, -1).join(', ')} and ${apWho[apWho.length - 1]}` : apWho[0] || '')}</p>` : ap ? '<p class="ui-applause" data-out="applause" hidden></p>' : '';
  const ribbon = ap && ap.much ? '<span class="ui-post-kind ui-post-kind--much">Much applauded</span>' : '';
  const mine = a && a.kind === 'player';
  return `<article class="ui-post pr-post ui-post--${esc(kind)}${x.unread ? ' is-unread' : ''}${mine ? ' is-mine' : ''}${ap && ap.much ? ' is-much' : ''}${ap && ap.mine ? ' is-heard' : ''}" data-post="${esc(x.id || '')}" id="post-${esc(x.id || '')}"${x.lang ? ` lang="${esc(x.lang)}"` : ''}>`
    + authorCard(a, { expression: x.expression || (((x.applause && x.applause.count) || (x.reactions && x.reactions.hear) || 0) >= 5 ? 'grin' : undefined) })
    + `<div class="ui-post-main"><header class="ui-post-head">${mine ? '<span class="pr-hand" aria-label="Your post">☞</span>' : ''}${speaker}${label}${ribbon}<span class="ui-post-meta">${x.at ? `<time>${esc(x.at)}</time>` : ''}${o.n ? `<a href="#post-${esc(x.id || '')}" class="ui-post-n">#${esc(o.n)}</a>` : ''}</span>${x.title ? `<h3 class="ui-post-title">${esc(x.title)}</h3>` : ''}</header>`
    + body
    + (x.result ? `<div class="ui-result">${resultBox(x.result)}</div>` : '')
    + `${sig}${apLine}${acts}</div></article>`;
}
const GRADE_WORD = { hit: 'A HIT', solid: 'SOLID', fair: 'FAIR', flop: 'A FLOP', backfire: 'BACKFIRED', desk: 'ON THE DESK', strong: 'STRONG', weak: 'WEAK' };
/** Three small meters for a verdict's effects: the label, a short track scaled to the change, a triangle and a signed number. */
function fxMeters(effects) {
  const list = (effects || []).slice(0, 3);
  if (!list.length) return '';
  return `<ul class="pr-fx">${list.map((e) => {
    const d = Math.round((Number(e.delta) || 0) * 10) / 10;
    const w = Math.min(100, Math.round((Math.abs(d) / 10) * 100));
    const dir = d > 0 ? 'up' : d < 0 ? 'down' : 'level';
    return `<li class="is-${dir}"><span class="pr-fx-k">${esc(e.meter || e.label || '')}</span><span class="pr-fx-track" aria-hidden="true"><i style="width:${w}%"></i></span><b>${dir === 'up' ? '▲ +' : dir === 'down' ? '▼ −' : '– '}${esc(dir === 'level' ? (e.text || 'no change') : (e.text || Math.abs(d)))}</b></li>`;
  }).join('')}</ul>`;
}
/**
 * The Game Master's verdict: a Press Gallery clipping on newsprint with a small nameplate, the verdict, the grade as
 * a solid stamp (visible at once, and also said in text) and three small meters for the effects. The out-of-character
 * desk is set in Archivo, not in the verdict's serif.
 */
export function gmPost(p) {
  const x = p || {};
  const r = x.result || null;
  const band = r ? String(r.band || r.grade || '') : '';
  const word = band ? GRADE_WORD[band.toLowerCase()] || band.toUpperCase() : '';
  const desk = /desk/i.test(String(x.label || ''));
  const notes = r ? [r.strongest ? `<p><b>Best:</b> ${esc(r.strongest)}</p>` : '', r.weakest ? `<p><b>Weakest:</b> ${esc(r.weakest)}</p>` : '', (r.advice || []).length ? `<div><b>Next time:</b><ol>${r.advice.map((t) => `<li>${esc(t)}</li>`).join('')}</ol></div>` : '', r.rewrite?.revised ? `<p><b>Try:</b> <s>${esc(r.rewrite.original || '')}</s> ${esc(r.rewrite.revised)}</p>` : ''].join('') : '';
  return `<article class="ui-post ui-post--gm pr-verdict${desk ? ' is-desk' : ''}" data-post="${esc(x.id || '')}" id="post-${esc(x.id || '')}"><div class="pr-verdict-clip g-stock stock--newsprint"><header class="pr-verdict-plate"><span class="ui-post-kind ui-post-kind--gm">${esc(x.label || 'The Press Gallery')}</span>${x.at ? `<time>${esc(x.at)}</time>` : ''}</header>${x.title ? `<h3 class="ui-post-title">${esc(x.title)}</h3>` : ''}${word ? `<div class="pr-verdict-grade"><span class="pr-verdict-stamp" aria-hidden="true">${stamp(word, { tone: ['flop', 'backfire'].includes(band.toLowerCase()) ? '#8F1712' : band.toLowerCase() === 'desk' ? '#1D3F8F' : '#17522D', size: 120, angle: -4 })}</span><p class="pr-verdict-word">The verdict: <b>${esc(word.toLowerCase())}</b></p></div>` : ''}<div class="ui-post-body">${paras(x.body)}</div>${r ? fxMeters(r.preview || r.effects) : ''}${notes ? `<div class="pr-verdict-notes">${notes}</div>` : ''}</div></article>`;
}
/** The recorded division: the motion, the tallies as poster bars, CARRIED or NEGATIVED, and party lines. */
export function divisionPost(p) {
  const x = p || {};
  const d = x.division || {};
  const yeas = Number(d.yeas ?? (d.result && d.result.yeas)) || 0, nays = Number(d.nays ?? (d.result && d.result.nays)) || 0;
  const carried = d.carried !== undefined ? d.carried : yeas > nays;
  return `<article class="ui-post ui-post--division" data-post="${esc(x.id || '')}" id="post-${esc(x.id || '')}">`
    + vpSheet({ number: d.number || '', motion: d.motion || x.title || '', when: x.at || '', yeas, nays, carried, byParty: d.byParty || [], names: d.names || null })
    + (x.chamberSvg || '') + (x.body ? `<div class="ui-post-body">${paras(x.body)}</div>` : '') + '</article>';
}
/** thread(Thread, { heard: Set }) → html: crumbs, tags, the title, who has the floor, the posts and the pager. */
export function thread(t, o = {}) {
  const x = t || {};
  const floor = x.floor ? `<div class="ui-floor">${face(x.floor, { size: 'sm', expression: 'shout', frame: 'card' })}<span><b>On the floor:</b> ${nameTag(x.floor)}</span></div>` : '';
  const start = ((Number(x.page) || 1) - 1) * (o.perPage || 15);
  const posts = (x.posts || []).map((p, i) => post(p, { n: start + i + 1, heard: o.heard && o.heard.has(p.id) })).join('');
  const pg = pager(x.page, x.pages, o.base);
  return `<section class="ui-thread" data-thread="${esc(x.id || '')}"><header class="ui-thread-head">${crumbs(x.crumbs || [])}<div class="ui-thread-tags">${(x.tags || []).filter((tg) => tg !== 'Sticky' && !String(x.title || '').toLowerCase().includes(String(tg).toLowerCase())).map(tagChip).join('')}${x.stage ? `<span class="ui-stage">${esc(x.stage)}</span>` : ''}</div><h1 class="ui-thread-title">${esc(x.title || '')}</h1>${floor}</header>${x.lead || ''}${pg}<div class="ui-posts">${posts}</div>${pg}${x.locked ? `<p class="ui-thread-locked">${icon('lock', { size: 16 })} This thread is closed.</p>` : ''}</section>`;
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
/** seatBar(seats, { total, majority }) → html: the House as the Big Board's 40px stacked bar (art/board.js seatStack):
 *  no numeral inside a party's colour, the majority notch, and 'N for a majority' set outside the bar. */
export function seatBar(seats, o = {}) {
  return seatStack(seats, { total: o.total, majority: o.majority, names: Object.fromEntries(Object.keys(seats || {}).map((p) => [p, pname(p)])) });
}
