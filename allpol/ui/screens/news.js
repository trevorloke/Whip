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
import { weekReport } from '../news/hansard.js';
import { wireRoll } from '../news/wire.js';
import { pages } from '../kit/inputs.js';

export function render({ args }) {
  const s = st();
  const weeks = Object.keys(s.press.feed || {}).map(Number).filter((w) => s.press.feed[w]?.pages).sort((a, b) => b - a);
  if (!weeks.length) return `<section class="ui-panel ui-news-empty"><h1>The Newsstand</h1><p>The first papers come off the presses at the end of your first week. Saturday's editions will be here.</p></section>`;
  const [a0, a1] = args;
  if (a0 === 'tv') return tv(+a1 || weeks[0], args[2]);
  if (a0 === 'radio') return radio(+a1 || weeks[0]);
  if (a0 === 'gossip') return gossip(+a1 || weeks[0]);
  if (a0 === 'hansard') return hansard(+a1 || weeks[0]);
  if (a0 === 'wire') return wirePage(+a1 || weeks[0]);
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
  const items = [['', 'Papers'], ['wire', 'Wire'], ['tv', 'Television'], ['radio', 'Radio'], ['gossip', 'Gossip'], ['polls', 'Polls'], ['hansard', 'Hansard']];
  return pages({ label: 'The Newsstand', cls: 'ui-subtabs', items: items.map(([id, l]) => ({ label: l, href: `#news/${id ? `${id}/${week}` : week}`, on: here === id })) });
}
function rack(week, weeks) {
  const f = feedOf(week);
  if (!f) return rack(weeks[0], weeks);
  ui().seen.news = Math.max(ui().seen.news || 0, week);
  return `<section class="ui-news"><header class="ui-pagehead ui-pagehead--poster"><p class="ui-kicker">The papers, the wire and the networks</p><h1>The Newsstand</h1><p>Saturday's editions, ${esc(weekOfLabel(week))}. Pick a paper to read the whole issue.</p></header>${navStrip(week, '')}
  ${extraBlock(week, f)}
  ${rackHtml(week, f)}
  ${fourObjects(week, f)}
  ${f.cartoon && art.cartoon(f.cartoon) ? `<section class="ui-toonbox" aria-labelledby="toon-h"><h2 id="toon-h">This week's cartoon</h2><p class="ui-toon-from">${esc(f.cartoon.outletName || '')}${f.cartoonOutletId ? ` · <a href="#news/paper/${week}/${esc(f.cartoonOutletId)}">Read the paper</a>` : ''}</p><div class="ui-cartoon">${art.cartoon(f.cartoon, { sizes: '(max-width: 640px) 100vw, 520px' })}</div></section>` : ''}
  <h2>Back issues</h2><div class="ui-chips">${weeks.slice(0, 30).map((w) => `<a class="ui-btn ui-btn--small${w === week ? ' is-on' : ''}" href="#news/${w}"${w === week ? ' aria-current="page"' : ''}>${esc(weekOfLabel(w).replace('Week of ', ''))}</a>`).join('')}</div></section>`;
}
/**
 * The rack's order and widths so no cell is left empty: on three columns the lead paper is double width with one
 * paper beside it (or the whole width), each further double-width paper shares its row with one thumb, the rest fill
 * rows of three; on two columns the lead takes the row and an odd last paper does too. -> [{i, cls}] in rack order.
 */
export function rackLayout(n) {
  if (n <= 0) return [];
  const idx = [...Array(n).keys()];
  let lead = 2, D = -1;
  for (const L of [2, 3]) {
    const m = n - 1 - (L === 2 ? 1 : 0);
    for (let d = 0; d <= 2; d++) if (m - 2 * d >= 0 && (m - 2 * d) % 3 === 0) { D = d; break; }
    if (D >= 0) { lead = L; break; }
  }
  if (D < 0) { lead = 3; D = 0; }
  const rest = idx.slice(1);
  const doubles = D ? rest.slice(-D) : [];
  const singles = rest.filter((i) => !doubles.includes(i));
  const order = [0];
  if (lead === 2 && singles.length) order.push(singles.shift());
  for (const d of doubles) { order.push(d); if (singles.length) order.push(singles.shift()); }
  order.push(...singles);
  const odd2 = (n - 1) % 2 === 1 ? order[order.length - 1] : null;
  return order.map((i) => ({ i, cls: [i === 0 ? 'is-lead' : '', i === 0 && lead === 3 ? 'is-lead3' : '', doubles.includes(i) ? 'w3' : '', i !== 0 && i === odd2 ? 'w2' : ''].filter(Boolean).join(' ') }));
}
/** The front pages on a drawn wire rack: the lead paper double width, the rest as thumbs, no empty cell. */
function rackHtml(week, f) {
  const list = rackPages(f.pages);
  return `<div class="ui-rack np-rack" aria-label="This week's papers">${rackLayout(list.length).map(({ i, cls }) => { const { fp, dupOf } = list[i]; return `<a class="ui-rack-item${cls ? ` ${cls}` : ''}${dupOf ? ' is-dup' : ''}" style="--tilt:${[-1.2, 0.8, -0.4, 1.1, -0.9, 0.5][i % 6]}deg" href="#news/paper/${week}/${esc(fp.outlet.id)}">${art.frontPage(fp, { size: i ? 'thumb' : 'card' })}<span class="ui-rack-name">${esc(fp.outlet.name)}${dupOf ? `<i>Same lead as ${esc(dupOf)}</i>` : ''}</span></a>`; }).join('')}</div>`;
}
const pollBoxFor = (f) => { let h = ''; try { h = f.poll ? art.pollBox(f.poll) : ''; } catch { h = ''; } if (!h) { try { h = art.pollBox(g().view('pulse').poll); } catch { h = ''; } } return h; };
/** The second row: the newscast, the open line, the gossip column and the poll box, four equal objects with this week's line. */
function fourObjects(week, f) {
  const g1 = f.gossip?.items?.[0]?.text || '';
  const cut = (t, n = 110) => { const x = String(t || ''); return x.length > n ? `${x.slice(0, x.lastIndexOf(' ', n - 1) > 40 ? x.lastIndexOf(' ', n - 1) : n - 1)}…` : x; };
  const obj = (cls, href, label, sub, line, extra = '') => `<article class="np-obj ${cls}"><h3><a href="${href}"><span>${esc(label)}</span></a></h3>${sub ? `<p class="np-obj-sub">${esc(sub)}</p>` : ''}${line ? `<p class="np-obj-line">${esc(cut(line))}</p>` : ''}${extra}</article>`;
  return `<div class="ui-news-extras np-four">`
    + obj('ui-extra np-obj--tv', `#news/tv/${week}`, tvShow(f.tv), f.tv?.network || 'CBC Television', f.tv?.lead?.headline || '')
    + obj('ui-extra np-obj--radio', `#news/radio/${week}`, f.radio?.show || 'Open Line', plural((f.radio?.callers || []).length, 'caller') + ' on the line', f.radio?.topic || f.radio?.callers?.[0]?.text || '')
    + obj('ui-extra np-obj--gossip', `#news/gossip/${week}`, 'Gallery gossip', plural((f.gossip?.items || []).length, 'item') + ' from the Press Gallery', g1)
    + obj('ui-extra np-obj--poll', `#news/polls/${week}`, 'The polls', f.poll?.pollster || '', '', pollBoxFor(f))
    + '</div>';
}
/** The Wire page: the turn's telex roll, every bulletin linked to its story, typed on the first time it is read. */
function wirePage(week) {
  const items = wireRoll(week);
  return `<section class="ui-news ui-wirepage">${navStrip(week, 'wire')}<header class="ui-pagehead"><p class="ui-kicker">The Canadian Press, Ottawa bureau</p><h1>The Wire</h1><p>Every bulletin the bureau moved this turn, in the order filed. Each line opens its story.</p></header>`
    + (items.length ? `${art.wireStrip(items, { service: 'The Canadian Press', desk: weekOfLabel(week).toUpperCase(), roll: true })}<p class="ui-wire-skip"><button type="button" class="ui-btn ui-btn--small" data-action="wire-skip">Show the whole roll</button></p>` : `<p class="ui-empty">The wire was quiet this turn. <a href="#news/${week}">Back to the papers</a></p>`)
    + '</section>';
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
  <div class="ui-paper-tools np-tools"><nav class="np-picker" aria-label="The week's papers">${issues.map((x) => { const on = x.outlet.id === iss.outlet.id; return `<a class="np-thumb g-stock stock--newsprint${on ? ' is-on' : ''}" href="#news/paper/${week}/${esc(x.outlet.id)}"${on ? ' aria-current="page"' : ''}>${art.nameplateThumb(x.outlet)}<span class="np-thumb-name">${esc(x.outlet.name)}</span></a>`; }).join('')}</nav><button type="button" class="np-clip" data-action="pin-page" data-week="${week}" data-outlet="${esc(iss.outlet.id)}"${pinned ? ' aria-pressed="true"' : ''}><span aria-hidden="true">✂</span> ${pinned ? 'In your scrapbook' : 'Clip for the scrapbook'}</button></div>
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
  if (!casts.length) return `<section class="ui-news"><h1 class="sb-sr">Television</h1>${navStrip(week, 'tv')}${f?.tv ? art.tvCard({ ...f.tv, show: tvShow(f.tv) }) : '<p class="ui-empty">No broadcast that week.</p>'}</section>`;
  const b = casts.find((x) => x.outletId === outletId) || casts.find((x) => x.outletId === f.tv?.outletId) || casts[0];
  const tabs = casts.length > 1 ? `<div class="ui-chips ui-cast-tabs" role="group" aria-label="Choose a newscast">${casts.map((x) => `<a class="ui-btn ui-btn--small${x === b ? ' ui-btn--gold' : ''}" href="#news/tv/${week}/${esc(x.outletId)}"${x === b ? ' aria-current="true"' : ''}>${esc(x.show)}<span class="ui-cast-net"> · ${esc(x.network || '')}</span></a>`).join('')}</div>` : '';
  return `<section class="ui-news"><h1 class="sb-sr">${esc(b.show || 'Television')}</h1>${navStrip(week, 'tv')}${tabs}${art.newscast({ show: b.show, network: b.network, outletId: b.outletId, anchor: b.anchor, headline: b.headline, segments: b.segments || [] }, { graphics: f.graphics || [], faces: castFaces(b) })}</section>`;
}
function radio(week) {
  const f = feedOf(week);
  const r = f?.radio ? { ...f.radio, station: String(f.radio.station || '').replace('{freq}', '1420'), freq: f.radio.freq || +(String(f.radio.station || '').match(/\d{3,4}/) || [1420])[0] } : null;
  return `<section class="ui-news"><h1 class="sb-sr">Morning radio</h1>${navStrip(week, 'radio')}${r ? art.radioCard(r) : '<p class="ui-empty">Off the air.</p>'}<p class="ui-help">Call in from the forum: <a href="#board/broadcast">Radio and television ›</a></p></section>`;
}
/** The week's gossip from every outlet: the columnist's own items, then the rest the Gallery heard (its status kept). */
function gossip(week) {
  const f = feedOf(week);
  const weeks = Object.keys(st().press.feed || {}).map(Number).sort((a, b) => a - b);
  const prev = weeks.filter((w) => w < week).pop() ?? week - 2;
  const all = (() => { try { return g().view('gossip').items || []; } catch { return []; } })().filter((x) => x.week > prev && x.week <= week);
  const status = new Map(all.map((x) => [x.id, x.status]));
  const from = f?.gossip?.outlet?.name || f?.gossip?.outletName || '';
  const items = [...(f?.gossip?.items || []).map((x) => ({ ...x, status: status.get(x.id) || x.status, from }))];
  const seen = new Set(items.map((x) => x.id));
  for (const x of all) if (!seen.has(x.id) && x.text) { seen.add(x.id); items.push({ id: x.id, text: x.text, status: x.status }); }
  const columnist = f?.gossip?.columnist || null;
  return `<section class="ui-news"><h1 class="sb-sr">Gallery Gossip</h1>${navStrip(week, 'gossip')}${art.gossipColumn({ columnist, outletName: from, title: 'Gallery Gossip', items })}</section>`;
}
function polls(week) {
  const p = g().view('pulse');
  const f = feedOf(week);
  return `<section class="ui-news"><h1 class="sb-sr">The polls</h1>${navStrip(week, 'polls')}<div class="ui-panel"><h2>The polling average</h2>${pollHero('news-polls')}${art.pollList(f?.poll || p.poll)}</div><a href="#pulse">The full picture: the map, the economy and the seat count ›</a></section>`;
}
/** The week's Official Report (ui/news/hansard.js weekReport): never a single empty sentence. */
function hansard(week) {
  const r = weekReport(week);
  return `<section class="ui-news"><h1 class="sb-sr">Hansard, ${esc(r.date || weekOfLabel(week))}</h1>${navStrip(week, 'hansard')}${art.hansard(r.entries, { date: r.date, title: r.title, column: r.column, meId: r.meId })}</section>`;
}
export function mount(root) {
  balanceFrontPages(root);
  mountNewscasts(root);
  mountRadios(root);
  typeWire(root);
  root.querySelectorAll('.ap-issue a[data-section]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const id = a.dataset.section;
    const t = id === 'front' ? root.querySelector('.ap-issue .ap-fp, .ap-issue > *:nth-child(2)') : root.querySelector(`.ap-issue [data-section="${CSS.escape(id)}"]:not(a)`);
    t?.scrollIntoView?.({ behavior: document.documentElement.classList.contains('is-reduced') ? 'auto' : 'smooth', block: 'start' });
  }));
}
/** Type the Wire page's bulletins on, one after another, the first time a turn's roll is read (then shown whole). */
let wireRun = 0;
function typeWire(root) {
  const lines = [...root.querySelectorAll('.ap-wire--roll [data-type]')];
  const run = ++wireRun;
  if (!lines.length) return;
  const key = `allpol:wire:${location.hash}`;
  let seen = false;
  try { seen = sessionStorage.getItem(key) === '1'; sessionStorage.setItem(key, '1'); } catch { /* storage */ }
  if (seen || document.documentElement.classList.contains('is-reduced') || matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) { root.querySelector('.ui-wire-skip')?.remove(); return; }
  const full = lines.map((l) => l.textContent);
  lines.forEach((l) => { l.textContent = ''; l.closest('.ap-wire-item')?.classList.add('is-waiting'); });
  let i = 0, n = 0;
  const finish = () => { wireRun++; lines.forEach((l, k) => { typeDone(l); l.textContent = full[k]; l.closest('.ap-wire-item')?.classList.remove('is-waiting'); }); root.querySelector('.ui-wire-skip')?.remove(); };
  root.querySelector('[data-action="wire-skip"]')?.addEventListener('click', finish, { once: true });
  const step = () => {
    if (run !== wireRun || !lines[i]?.isConnected) return;
    if (n === 0) lines[i].closest('.ap-wire-item')?.classList.remove('is-waiting');
    n = Math.min(full[i].length, n + 3);
    art.typeOut(lines[i], full[i].slice(0, n));
    if (n >= full[i].length) { typeDone(lines[i]); lines[i].textContent = full[i]; i++; n = 0; if (i >= lines.length) { root.querySelector('.ui-wire-skip')?.remove(); return; } setTimeout(step, 260); return; }
    setTimeout(step, 28);
  };
  step();
}
const typeDone = (el) => art.typeDone?.(el);
export async function onAction(act, el) {
  if (act === 'wire-skip') return true; // handled where the roll is typed (typeWire)
  if (/^tv-/.test(act)) return true; // the newscast's own controls (ui/kit/newscast.js)
  if (act === 'pin-page') { const r = g().pinPage(+el.dataset.week, el.dataset.outlet); touch(); toast(r?.ok === false ? esc(r.error || 'Could not clip it.') : 'Clipped for your scrapbook.'); S.keepScroll = true; S.render(); return true; }
  return false;
}
void W;
