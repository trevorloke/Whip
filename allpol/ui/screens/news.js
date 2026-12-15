// The Newsstand (FORUM-UX §4): a rack of the week's papers, each a full issue (front page, sections with whole
// articles, editorial, columns, letters, cartoon, poll box, obituaries); CBC's The National, the open-line show on the riding's
// AM station, Gallery Gossip, Hansard and the polls. Back issues by week.
import { S, g, st, W, art, esc, toast, touch, weekOfLabel, plural, who } from '../core.js';
import { issuesFor, extraFor } from '../news/issues.js';
import { ui } from '../forum/store.js';
import { pollHero } from '../kit/pollhero.js';
import { balanceFrontPages } from '../kit/frontpage.js';
import { mountNewscasts } from '../kit/newscast.js';
import { mountRadios } from '../kit/radio.js';

export function render({ args }) {
  const s = st();
  const weeks = Object.keys(s.press.feed || {}).map(Number).filter((w) => s.press.feed[w]?.pages).sort((a, b) => b - a);
  if (!weeks.length) return `<section class="ui-panel ui-news-empty"><h1>The Newsstand</h1><p>The first papers come off the presses at the end of your first week. Saturday's editions will be here.</p>${art.icon('newspaper', { size: 64 })}</section>`;
  const [a0, a1] = args;
  if (a0 === 'tv') return tv(+a1 || weeks[0], args[2]);
  if (a0 === 'radio') return radio(+a1 || weeks[0]);
  if (a0 === 'gossip') return gossip(+a1 || weeks[0]);
  if (a0 === 'hansard') return hansard();
  if (a0 === 'polls') return polls(+a1 || weeks[0]);
  if (a0 === 'paper') return paper(+a1 || weeks[0], args[2], args[3]);
  return rack(+a0 || weeks[0], weeks);
}
const feedOf = (w) => st().press.feed[w];
/** The newscast's real name: the engine's TV item names its network; the outlet register names the show. */
export function tvShow(tv) {
  if (!tv) return 'The National';
  const o = (W()?.outlets || []).find((x) => x.kind === 'tv' && x.show && (x.name === tv.network || x.network === tv.network || x.id === tv.outletId));
  return o?.show || tv.show || 'The National';
}
/**
 * The rack: one front page per paper. When several papers lead with the same story the client cannot invent a
 * different one (the engine writes the leads), but it never repeats the same face down the rack: a repeated lead
 * shows its paper's masthead without the photo, marked "Same lead as …".
 */
export function rackPages(pages) {
  const seenHead = new Map(), seenFace = new Set();
  return (pages || []).map((fp) => {
    const h = String(fp.lead?.headline || '').trim().toLowerCase();
    const pid = fp.lead?.photo?.id || null;
    const dupOf = h && seenHead.has(h) ? seenHead.get(h) : null;
    if (h && !seenHead.has(h)) seenHead.set(h, fp.outlet?.name || '');
    const dupFace = pid && seenFace.has(pid);
    if (pid) seenFace.add(pid);
    if (!dupOf && !dupFace) return { fp, dupOf: null };
    return { fp: { ...fp, lead: { ...fp.lead, photo: null } }, dupOf };
  });
}
function navStrip(week, here) {
  const items = [['', 'Papers'], ['tv', tvShow(feedOf(week)?.tv)], ['radio', feedOf(week)?.radio?.show || 'Open-line radio'], ['gossip', 'Gallery gossip'], ['polls', 'Polls'], ['hansard', 'Hansard']];
  return `<nav class="ui-subtabs" aria-label="The Newsstand">${items.map(([id, l]) => `<a href="#news/${id ? `${id}/${week}` : week}" class="${here === id ? 'is-on' : ''}"${here === id ? ' aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</nav>`;
}
function rack(week, weeks) {
  const f = feedOf(week);
  if (!f) return rack(weeks[0], weeks);
  ui().seen.news = Math.max(ui().seen.news || 0, week);
  return `<section class="ui-news"><header class="ui-pagehead ui-pagehead--poster"><p class="ui-kicker">The papers, the wire and the networks</p><h1>The Newsstand</h1><p>Saturday's editions, ${esc(weekOfLabel(week))}. Pick a paper to read the whole issue.</p></header>${navStrip(week, '')}
  ${extraBlock(week, f)}
  <div class="ui-rack">${rackPages(f.pages).map(({ fp, dupOf }, i) => `<a class="ui-rack-item${dupOf ? ' is-dup' : ''}" style="--tilt:${[-1.2, 0.8, -0.4, 1.1, -0.9, 0.5][i % 6]}deg" href="#news/paper/${week}/${esc(fp.outlet.id)}">${art.frontPage(fp, { size: 'thumb' })}<span class="ui-rack-name">${esc(fp.outlet.name)}${dupOf ? `<i>Same lead as ${esc(dupOf)}</i>` : ''}</span></a>`).join('')}</div>
  <div class="ui-news-extras"><a class="ui-extra ui-extra--tv" href="#news/tv/${week}">${art.icon('tv', { size: 24 })}<span><b>${esc(tvShow(f.tv))}</b>${esc(f.tv?.network || 'CBC Television')}: ${esc(f.tv?.lead?.headline || '')}</span></a><a class="ui-extra" href="#news/radio/${week}">${art.icon('radio', { size: 24 })}<span><b>${esc(f.radio?.show || 'Open Line')}</b>${esc(plural((f.radio?.callers || []).length, 'caller'))} on the line</span></a><a class="ui-extra" href="#news/gossip/${week}">${art.icon('eye', { size: 24 })}<span><b>Gallery gossip</b>${esc(plural((f.gossip?.items || []).length, 'item'))} from the Press Gallery</span></a><a class="ui-extra" href="#news/polls/${week}">${art.icon('ballot_box', { size: 24 })}<span><b>The polls</b>${esc(f.poll?.pollster || '')}</span></a></div>
  ${f.cartoon ? `<section class="ui-toonbox" aria-labelledby="toon-h"><h2 id="toon-h">This week's cartoon</h2><p class="ui-toon-from">${esc(f.cartoon.outletName || '')}${f.cartoonOutletId ? ` · <a href="#news/paper/${week}/${esc(f.cartoonOutletId)}">Read the paper</a>` : ''}</p><figure class="ui-cartoon">${art.cartoon(f.cartoon, { width: 520 })}</figure></section>` : ''}
  <h2>Back issues</h2><div class="ui-chips">${weeks.slice(0, 30).map((w) => `<a class="ui-btn ui-btn--small${w === week ? ' ui-btn--gold' : ''}" href="#news/${w}">${esc(weekOfLabel(w).replace('Week of ', ''))}</a>`).join('')}</div></section>`;
}
/** The turn after a general election opens on the Extra: the first daily's, with a way into the whole paper. */
function extraBlock(week, f) {
  const x = extraFor(week);
  const fp = (f.pages || []).find((p) => p.outlet?.mastheadStyle !== 'monthly_magazine');
  if (!x || !fp) return '';
  return `<div class="ui-extra-wrap">${art.extraEdition({ outlet: fp.outlet, date: fp.date, dateLine: fp.dateLine, price: fp.price, ...x })}<p class="ui-more-link"><a href="#news/paper/${week}/${esc(fp.outlet.id)}">Read the whole ${esc(fp.outlet.name)}</a></p></div>`;
}
function paper(week, outletId, articleId) {
  const issues = issuesFor(week);
  const iss = issues.find((x) => x.outlet?.id === outletId) || issues[0];
  if (!iss) return '<p>That edition is not on the rack.</p>';
  ui().seen.news = Math.max(ui().seen.news || 0, week);
  const pinned = (g().view(`papers:${week}`).pinned || []).some((p) => p.outletId === iss.outlet.id || p === iss.outlet.id);
  const art1 = articleId ? [...(iss.sections || []).flatMap((s) => s.articles || [])].find((a) => a.id === articleId) : null;
  return `<section class="ui-paper"><p class="ui-kicker"><a href="#news/${week}">The Newsstand</a> · ${esc(weekOfLabel(week))}</p>
  <div class="ui-paper-tools"><div class="ui-chips">${issues.map((x) => `<a class="ui-btn ui-btn--small${x.outlet.id === iss.outlet.id ? ' ui-btn--gold' : ''}" href="#news/paper/${week}/${esc(x.outlet.id)}">${esc(x.outlet.name)}</a>`).join('')}</div><button type="button" class="ui-btn ui-btn--small" data-action="pin-page" data-week="${week}" data-outlet="${esc(iss.outlet.id)}">${pinned ? 'In your scrapbook' : 'Clip for the scrapbook'}</button></div>
  ${art1 ? art.articlePage(art1, { outlet: iss.outlet }) : art.newspaperIssue(iss, { articleHref: (id) => `#news/paper/${week}/${iss.outlet.id}/${id}` })}</section>`;
}
/** An on-screen graphic, drawn from the engine's own figures (art/news/newscast.js studioGraphic). */
export const tvGraphic = (gr) => art.studioGraphic(gr);
/** The faces of the people a newscast puts on screen: the player when interviewed, the panellists by name. */
function castFaces(b) {
  const names = new Set();
  for (const sg of b.segments || []) {
    if (sg.kind === 'interview' && sg.speaker) names.add(sg.speaker);
    if (sg.kind === 'panel') for (const m of String(sg.text || '').matchAll(/^([A-ZÀ-Ý][^:(\n]{1,40}?)(?:\s*\([^)]+\))?:/gm)) names.add(m[1].trim());
  }
  const p = st().player;
  const byName = new Map(Object.entries(W()?.npcs || {}).map(([id, n]) => [n?.name, id]));
  const out = {};
  for (const n of names) {
    const id = n === p?.name ? p.id : byName.get(n);
    if (!id) continue;
    try { const w = who(id); if (w) out[n] = w; } catch { /* nobody by that name */ }
  }
  return out;
}
function tv(week, outletId) {
  const f = feedOf(week);
  const casts = f?.broadcasts || [];
  if (!casts.length) return `<section class="ui-news">${navStrip(week, 'tv')}${f?.tv ? art.tvCard({ ...f.tv, show: tvShow(f.tv) }) : '<p class="ui-empty">No broadcast that week.</p>'}</section>`;
  const b = casts.find((x) => x.outletId === outletId) || casts.find((x) => x.outletId === f.tv?.outletId) || casts[0];
  const tabs = casts.length > 1 ? `<div class="ui-chips ui-cast-tabs" role="group" aria-label="Choose a newscast">${casts.map((x) => `<a class="ui-btn ui-btn--small${x === b ? ' ui-btn--gold' : ''}" href="#news/tv/${week}/${esc(x.outletId)}"${x === b ? ' aria-current="true"' : ''}>${esc(x.show)}<span class="ui-cast-net"> · ${esc(x.network || '')}</span></a>`).join('')}</div>` : '';
  return `<section class="ui-news">${navStrip(week, 'tv')}${tabs}${art.newscast({ show: b.show, network: b.network, outletId: b.outletId, anchor: b.anchor, headline: b.headline, segments: b.segments || [] }, { graphics: f.graphics || [], faces: castFaces(b) })}</section>`;
}
function radio(week) {
  const f = feedOf(week);
  const r = f?.radio ? { ...f.radio, station: String(f.radio.station || '').replace('{freq}', '1420'), freq: f.radio.freq || 1420 } : null;
  return `<section class="ui-news">${navStrip(week, 'radio')}${r ? art.radioCard(r) : '<p class="ui-empty">Off the air.</p>'}<p class="ui-help">Call in from the forum: <a href="#board/broadcast">Radio and television ›</a></p></section>`;
}
function gossip(week) {
  const f = feedOf(week);
  return `<section class="ui-news">${navStrip(week, 'gossip')}${f?.gossip ? art.gossipColumn({ ...f.gossip, title: 'Gallery gossip' }) : '<p class="ui-empty">Quiet week.</p>'}</section>`;
}
function polls(week) {
  const p = g().view('pulse');
  const f = feedOf(week);
  return `<section class="ui-news">${navStrip(week, 'polls')}<div class="ui-panel"><h2>The polling average</h2>${pollHero('news-polls')}${art.pollList(f?.poll || p.poll)}</div><a href="#pulse">The full picture: the map, the economy and the seat count ›</a></section>`;
}
function hansard() {
  const h = g().view('hansard');
  const week = st().week;
  return `<section class="ui-news">${navStrip(week, 'hansard')}${h.entries.length ? art.hansard(h.entries) : '<p class="ui-empty">Nothing of yours in Hansard yet. The House sits from 9 October 1979.</p>'}</section>`;
}
export function mount(root) {
  balanceFrontPages(root);
  mountNewscasts(root);
  mountRadios(root);
  root.querySelectorAll('.ap-issue a[data-section]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const id = a.dataset.section;
    const t = id === 'front' ? root.querySelector('.ap-issue .ap-fp, .ap-issue > *:nth-child(2)') : root.querySelector(`.ap-issue [data-section="${CSS.escape(id)}"]:not(a)`);
    t?.scrollIntoView?.({ behavior: document.documentElement.classList.contains('is-reduced') ? 'auto' : 'smooth', block: 'start' });
  }));
}
export async function onAction(act, el) {
  if (/^tv-/.test(act)) return true; // the newscast's own controls (ui/kit/newscast.js)
  if (act === 'pin-page') { const r = g().pinPage(+el.dataset.week, el.dataset.outlet); touch(); toast(r?.ok === false ? esc(r.error || 'Could not clip it.') : 'Clipped for your scrapbook.'); S.keepScroll = true; S.render(); return true; }
  return false;
}
void W;
