// AllPol client: boot, the hash router, the forum chrome (header, ticker, tabs, side panel), and the global
// click delegation. Screens live in ui/screens/*.js and export render(args) → html and optionally mount(el, args).
import { S, g, st, W, art, esc, prefs, setPref, applyPrefs, toast, clearToasts, touch, weekOfLabel, turnOfLabel, who, gmMode, gmLabel, checkServer } from './core.js';
import { closeDialog } from './kit/dialog.js';
import { loadWorld, loadGame, listSaves } from '../engine/api.js';
import * as title from './screens/title.js';
import * as create from './screens/create.js';
import * as forum from './screens/forum.js';
import * as office from './screens/office.js';
import * as talk from './screens/talk.js';
import * as news from './screens/news.js';
import * as house from './screens/house.js';
import * as people from './screens/people.js';
import * as week from './screens/week.js';
import * as elections from './screens/elections.js';
import * as live from './screens/live.js';
import * as convention from './screens/convention.js';
import * as settings from './screens/settings.js';
import * as party from './screens/party.js';
import { side } from './screens/side.js';
import { resetStory } from './screens/story.js';
import { setGameYear, yearOf } from '../engine/gameyear.js';
import { ui } from './forum/store.js';
import { openWeek, hoursLeft } from './forum/plan.js';
import { heroScene } from './kit/scene.js';
import { ordinalNum } from './bridge.js';
import { wireItems, wireHtml } from './kit/wire.js';
import { enter, stampsIn } from './kit/delight.js';

// ------------------------------------------------------------------------------------------------ routes
// '#index', '#board/<id>', '#thread/<id>/<page>', '#person/<id>', '#pm', '#pm/<id>', '#news', ...
const ROUTES = {
  title: [title, false], zero: [create, false, 'zero'], new: [create, false, 'new'],
  index: [forum, true, 'index'], board: [forum, true, 'board'], thread: [forum, true, 'thread'], compose: [forum, true, 'compose'], unread: [forum, true, 'unread'], search: [forum, true, 'search'],
  office: [office, true, 'office'], intray: [office, true, 'intray'],
  pm: [talk, true, 'pm'], talk: [talk, true, 'pm'],
  news: [news, true, 'news'], papers: [news, true, 'news'],
  house: [house, true, 'house'], chamber: [house, true, 'chamber'], vote: [house, true, 'vote'], pulse: [house, true, 'pulse'],
  person: [people, true, 'person'], rolodex: [people, true, 'rolodex'], career: [people, true, 'career'], cabinet: [people, true, 'cabinet'], leader: [people, true, 'leader'],
  results: [elections, true, 'results'], polls: [elections, true, 'polls'],
  live: [live, true, 'live'], qp: [live, true, 'qp'], race: [live, true, 'race'], campaign: [live, true, 'campaign'], nomination: [live, true, 'nomination'], seat: [live, true, 'seat'], by: [live, true, 'by'], night: [live, true, 'night'], civic: [live, true, 'civic'], senate: [live, true, 'senate'],
  convention: [convention, true, 'convention'],
  wrap: [week, true, 'wrap'], ff: [week, true, 'ff'], end: [week, true, 'end'],
  settings: [settings, false, 'settings'],
  party: [party, true, 'party'],
};
export function parse(hash = location.hash) {
  const h = decodeURIComponent(String(hash || '').replace(/^#\/?/, ''));
  const parts = h.split('/').filter(Boolean);
  const name = parts[0] || (S.game ? 'index' : 'title');
  return { name: ROUTES[name] ? name : 'index', args: parts.slice(1) };
}
export function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }

// ------------------------------------------------------------------------------------------------ render
let rendering = false;
let again = false;
/**
 * Parties that emerged or merged in play join the palette (art.registerParty) and get their colour on every dot,
 * bar segment, tag and chip (one style sheet, rewritten only when the party list changes).
 */
let partyKey = '';
function syncParties(state) {
  const extra = Object.values(state?.parties || {}).filter((p) => p.emergent || !['PC', 'LIB', 'NDP', 'SC', 'OTH'].includes(p.id));
  const key = extra.map((p) => `${p.id}:${p.name}:${p.colour}`).join('|');
  if (key === partyKey) return;
  partyKey = key;
  const rules = [];
  for (const p of extra) {
    const P = art.registerParty(p.id, { name: p.name, short: p.short, colour: p.colour });
    if (!P || !/^[A-Z]+$/.test(p.id)) continue;
    const T = art.partyTokens(P.color);
    // a fill with the text colour that reads on it; the name as text and the mark, by day and on the dark grounds
    rules.push(`:root{--party-${p.id}-fill:${T.fill};--party-${p.id}-on:${T.on};--party-${p.id}-text:${T.text};--party-${p.id}-mark:${T.fill}}:root[data-look="night"],.g-studio{--party-${p.id}-text:${T.textNight};--party-${p.id}-mark:${T.markNight}}`
      + `.ui-seg--${p.id},.ap-ptag--${p.id},.ui-ptag--${p.id}{background:${T.fill};color:${T.on}}.ui-dot--${p.id}{background:var(--party-${p.id}-mark)}.ui-author[data-party="${p.id}"]{--bar:var(--party-${p.id}-mark)}.ap-chip.ap-party--${p.id}{border-color:${T.fill}}`);
  }
  let el = document.getElementById('ap-party-colours');
  if (!el) { el = document.createElement('style'); el.id = 'ap-party-colours'; document.head.appendChild(el); }
  el.textContent = rules.join('\n');
}
let shownHash = null;
export async function render() {
  // A render asked for while one is drawing (a screen's mount that has just read its saves) runs right after it.
  if (rendering) { again = true; return; }
  rendering = true;
  try {
    const prevRoute = S.route?.name;
    S.route = parse();
    // a new page: strips left from the page before are cleared, and an unanswered question is a cancel
    if (location.hash !== shownHash) { shownHash = location.hash; clearToasts(); closeDialog(); }
    // leaving the game for the Home menu always saves it first (and the title then lists it as it is now)
    if (S.route.name === 'title' && prevRoute !== 'title') { title.enter(); if (S.game) { try { await S.game.flushAutosave(true); } catch { /* storage */ } } }
    let [mod, needsGame, sub] = ROUTES[S.route.name] || ROUTES.index;
    if (needsGame && !S.game) { S.route = { name: 'title', args: [] }; [mod, needsGame, sub] = ROUTES.title; if (location.hash && location.hash !== '#title') history.replaceState(null, '', '#title'); }
    if (needsGame && S.game && S.game.state.ending && !['end', 'wrap', 'settings', 'news', 'person', 'rolodex', 'career', 'party', 'board', 'thread', 'index', 'house', 'chamber', 'pulse', 'vote', 'pm'].includes(S.route.name)) { S.route = { name: 'end', args: [] }; [mod, needsGame, sub] = ROUTES.end; }
    if (S.game) syncParties(S.game.state);
    // the year the story stands in, for the builder, the record and the faces (a successor's 2020 is not 1979)
    { const yr = S.game ? yearOf(S.game.state) : 1979; setGameYear(yr); art.setGameYear?.(yr); }
    const root = document.getElementById('ui-root');
    const inGame = !!S.game && needsGame;
    if (inGame) { try { openWeek(); } catch (e) { console.warn('plan', e); } }
    let body;
    try { body = mod.render({ sub, args: S.route.args }); } catch (e) { console.error(e); body = `<section class="ui-panel ui-error"><h2>Something went wrong drawing this page.</h2><p>${esc(e.message)}</p><p><a href="#index">Back to the forum</a></p></section>`; }
    root.innerHTML = inGame ? shell(body) : `<main class="ui-plain" id="ui-main">${body}</main>`;
    root.dataset.route = S.route.name;
    if (mod.mount) { try { await mod.mount(root, { sub, args: S.route.args }); } catch (e) { console.error(e); } }
    if (inGame) mountShell(root);
    stampsIn(root);
    if (!S.keepScroll) { window.scrollTo(0, 0); enter(root.querySelector('#ui-main')); }
    S.keepScroll = false;
  } finally { rendering = false; }
  if (again) { again = false; S.keepScroll = true; await render(); }
}

function shell(body) {
  const s = st();
  const desk = S.game.view('desk');
  const left = hoursLeft(desk);
  const feed = latestFeed();
  const outletName = (id) => W()?.outletById?.[id]?.name || null;
  const wk = feed?.week || s.week;
  // every Wire item links to its story: a paper's lead to that paper, the TV lead to the bulletin, the rest to the stand
  const pageOf = (t) => (feed?.pages || []).find((pg) => String(pg.lead?.headline || '').toUpperCase() === t);
  const hrefOf = (it) => { const pg = pageOf(it.text); if (pg) return `#news/paper/${wk}/${pg.outlet.id}`; if (feed?.tv?.lead?.headline && String(feed.tv.lead.headline).toUpperCase() === it.text) return `#news/tv/${wk}`; return `#news/${wk}`; };
  const wire = wireItems(feed?.ticker || [], outletName, hrefOf);
  const me = who(s.player.id);
  // [id, label, icon, phone label]: a phone tab is too narrow for "Newsstand" (art review: NEWSST…, THE HOU…)
  // Canadian names with a plain tooltip (owner feedback 7 Dec): the forum is the Hill; the office is where this position works
  const pos = s.player.position || 'mp';
  const officeTip = { mp: 'My Office: your room in the Confederation Building and the constituency office at home. Plan the turn here.', media: 'My Office: your desk in the Hot Room, the Press Gallery newsroom. Plan the turn here.', senator: 'My Office: your Senate office in the East Block. Plan the turn here.', candidate: 'My Office: the campaign office. Plan the turn here.' }[pos] || 'My Office: your desk, your staff and your diary. Plan the turn here.';
  const tabs = [['index', 'The Hill', 'speech', 'Hill', 'The Hill: the forum, every room on and off Parliament Hill'], ['office', 'My Office', 'lamp', 'Office', officeTip], ['pm', 'Messages', 'telephone', 'Calls', 'The message centre: calls, notes, letters and private conversations'], ['news', 'Newsstand', 'newspaper', 'News', 'The Sparks Street newsstand: this week\'s papers and newscasts'], ['house', 'The House', 'mace', 'House', 'The Commons Chamber: who sits where, the votes, and what is on now'], ['more', 'More', 'star', 'More', 'More: who\'s who, your career, polls, the map, settings']];
  const cur = S.route.name;
  const active = (id) => id === cur || (id === 'index' && ['board', 'thread', 'compose', 'unread', 'search'].includes(cur)) || (id === 'house' && ['chamber', 'vote', 'pulse', 'live', 'qp', 'race', 'campaign', 'nomination', 'seat', 'by', 'night', 'civic', 'senate', 'convention'].includes(cur)) || (id === 'office' && ['intray'].includes(cur)) || (id === 'more' && ['rolodex', 'person', 'career', 'cabinet', 'leader', 'settings', 'party'].includes(cur));
  const badge = (id) => (id === 'pm' && pendingPm() ? `<b class="ui-badge">${pendingPm()}</b>` : id === 'house' && s.house.pendingVotes.some((v) => !v.playerVote) ? '<b class="ui-badge">!</b>' : id === 'news' && newPapers() ? '<b class="ui-badge">New</b>' : '');
  const sits = desk.sitting ? 'The House sits' : 'The House is in recess';
  return `<a class="ui-skip" href="#ui-main">Skip to content</a>
  <header class="ui-hero${desk.sitting ? ' is-sitting' : ''}">${heroScene({ mood: s.ending || prefs.theme === 'night' ? 'night' : desk.sitting ? 'sitting' : 'day' })}
    <a class="ui-brand" href="#index" aria-label="AllPol: the forum index"><span class="ui-wordmark">AllPol</span><span class="ui-brand-sub">${s.flags?.govt_defeated ? 'Parliament dissolved · Ottawa' : `The ${ordinalNum(s.parliament || 31)} Parliament · Ottawa`}</span></a>
    <div class="ui-hero-tools"><a class="ui-iconbtn ui-homebtn" href="#title" aria-label="Home menu: continue, load, new game">${art.icon('lamp', { size: 18 })}<span class="ui-long">Home</span></a><a class="ui-iconbtn" href="#settings" aria-label="Settings">${art.icon('key', { size: 18 })}</a></div>
    <div class="ui-datecard"><p class="ui-datecard-k">This turn</p><p class="ui-datecard-d">${esc(turnOfLabel(s.week))}</p><p class="ui-datecard-s">${esc(sits)} · ${s.phase === 'open' ? `<a href="#office"><b>${esc(left)} h</b> free a week</a>` : '<a href="#wrap">the turn is done</a>'}${me ? ` · <a href="#career" class="ui-datecard-me">${esc(me.name)}</a>` : ''}</p></div>
  </header>
  ${wireHtml(wire, { fallback: `${turnOfLabel(s.week)} · ${desk.sessionLabel}` })}
  <nav class="ui-tabs" aria-label="Main">${tabs.map(([id, label, ic, short, tip]) => id === 'more'
    ? `<button type="button" class="ui-tab${active(id) ? ' is-on' : ''}" data-action="more" aria-expanded="false" aria-controls="ui-more" title="${esc(tip)}">${art.icon(ic, { size: 18 })}<span class="ui-tab-l">${label}</span><span class="ui-tab-s" aria-hidden="true">${short}</span></button>`
    : `<a class="ui-tab${active(id) ? ' is-on' : ''}" href="#${id}"${active(id) ? ' aria-current="page"' : ''} aria-label="${label}" title="${esc(tip)}">${art.icon(ic, { size: 18 })}<span class="ui-tab-l">${label}</span><span class="ui-tab-s" aria-hidden="true">${short}</span>${badge(id)}</a>`).join('')}</nav>
  <div class="ui-more" id="ui-more" hidden><a href="#rolodex">${art.icon('people', { size: 16 })} Who's who: the Rolodex</a><a href="#career">${art.icon('star', { size: 16 })} Career &amp; milestones</a>${s.player.position === 'media' ? '' : `<a href="#party">${art.icon('handshake', { size: 16 })} Your party</a>`}<a href="#live">${art.icon('microphone', { size: 16 })} On now: live events</a><a href="#convention">${art.icon('ballot_box', { size: 16 })} The party conventions</a><a href="#pulse">${art.icon('ballot_box', { size: 16 })} Polls &amp; the map</a><a href="#chamber">${art.icon('mace', { size: 16 })} The chamber</a><a href="#unread">${art.icon('bell', { size: 16 })} What's new</a><a href="#search/">${art.icon('eye', { size: 16 })} Search the forum</a><a href="#title">${art.icon('lamp', { size: 16 })} Home menu: save, export, restart, a new character</a><a href="#settings">${art.icon('key', { size: 16 })} Settings</a></div>
  <div class="ui-layout"><main class="ui-main" id="ui-main" tabindex="-1">${body}</main><aside class="ui-side" aria-label="This week">${side()}</aside></div>
  <footer class="ui-foot"><p><b>A work of fiction.</b> Real people of 1979 appear in their public roles; words the game gives them are invented, not quotations. The newspapers, networks and shows are real outlets of the period with original drawn mastheads, but every story, headline, byline and quote they carry here is invented; poll figures are simulated. <a href="#settings">Credits, privacy and settings</a>.</p></footer>`;
}
export function latestFeed() { const s = st(); const ws = Object.keys(s.press.feed || {}).map(Number).sort((a, b) => b - a); return ws.length ? s.press.feed[ws[0]] : null; }
const newPapers = () => { const s = st(); const latest = Object.keys(s.press.feed || {}).map(Number).sort((a, b) => b - a)[0]; return latest && (s.ui?.seen?.news || 0) < latest; };
const pendingPm = () => (st().inbox.slips || []).filter((x) => !x.answered && (x.lapseWeek == null || x.lapseWeek >= st().week)).length;
function mountShell(root) {
  const t = root.querySelector('.ui-wire');
  if (t && document.documentElement.classList.contains('is-reduced')) t.classList.add('is-static');
}

// ------------------------------------------------------------------------------------------------ global delegation
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-action]');
  if (!a) {
    const p = e.target.closest('figure.ap-face[data-person]');
    if (p && S.game && !e.target.closest('a,button')) { location.hash = `#person/${p.dataset.person}`; }
    return;
  }
  const act = a.dataset.action;
  if (act === 'more') { const m = document.getElementById('ui-more'); if (m) { m.hidden = !m.hidden; a.setAttribute('aria-expanded', String(!m.hidden)); } return; }
  if (act === 'gm-mode') { await switchGm(S.game.gmStatus().want === 'desk' ? 'auto' : 'desk'); return; }
  if (act === 'end-week') { location.hash = '#office/end'; return; }
  if (act === 'unread') { location.hash = '#unread'; return; }
  // a button that cannot act right now says why (the engine's own words), instead of doing nothing
  try {
    for (const mod of [party, forum, office, talk, news, house, people, week, elections, live, convention, settings, create, title]) {
      if (mod.onAction) { const handled = await mod.onAction(act, a, e); if (handled) return; }
    }
  } catch (err) {
    console.warn(act, err);
    S.busy = false;
    const m = String(err?.message || '');
    toast(/wrap phase/i.test(m) ? 'The turn is done. Read the turn in review and go on to the next turn first.' : `Not now: ${esc(m || 'that did not work.')}`, { kind: 'warn' });
  }
});
// A hash that names something on the page (a post's number '#post-<id>', the skip link's '#ui-main', a paper's
// '#opinion') is a place, not a route: scroll to it and keep the page's own address.
window.addEventListener('hashchange', (e) => {
  const raw = decodeURIComponent(location.hash.slice(1));
  if (raw && !ROUTES[raw.split('/')[0]]) {
    const el = document.getElementById(raw);
    const back = String(e.oldURL || '').split('#')[1];
    if (el || /^post-/.test(raw)) {
      history.replaceState(null, '', back && ROUTES[decodeURIComponent(back).split('/')[0]] ? `#${back}` : '#index');
      if (el) { el.scrollIntoView({ block: 'start' }); if (el.tabIndex < 0 && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1'); el.focus?.({ preventScroll: true }); if (/^post-/.test(raw)) { el.classList.add('is-target'); setTimeout(() => el.classList.remove('is-target'), 1600); } } else render();
      return;
    }
  }
  render();
});
// a module fetched later that no longer matches this page (the site was updated meanwhile): offer the reload
const STALE = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|does not provide an export named|is not a valid JavaScript MIME type/i;
addEventListener('unhandledrejection', (e) => { if (STALE.test(String(e.reason?.message || e.reason || ''))) globalThis.__allpolUpdated?.(e.reason); });
addEventListener('error', (e) => { if (STALE.test(String(e.message || ''))) globalThis.__allpolUpdated?.(e.error || e.message); });
// the tab is closing or hidden: a desk change waiting on the debounce is saved now
addEventListener('pagehide', () => { S.game?.flushAutosave?.(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') S.game?.flushAutosave?.(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const m = document.getElementById('ui-more'); if (m && !m.hidden) { m.hidden = true; document.querySelector('[data-action="more"]')?.focus(); } } });

// ------------------------------------------------------------------------------------------------ boot
export async function boot() {
  S.render = render; S.go = go; S.wireGame = wireGame; S.switchGm = switchGm;
  if (S.url.has('gm')) globalThis.__ALLPOL__ = S; // test hook: only when a GM override is in the URL
  applyPrefs();
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => { applyPrefs(); });
  const root = document.getElementById('ui-root');
  root.innerHTML = `<div class="ui-loading">${heroScene({ mood: prefs.theme === 'night' ? 'night' : 'day' })}<div><div class="ui-loading-sun" aria-hidden="true"></div><p class="ui-wordmark">AllPol</p><p>Opening the doors of the Centre Block…</p></div></div>`;
  try {
    // data/parties.json is optional in the engine and not shipped yet; skip the request so a 404 does not reach the console.
    const fetchImpl = (url) => (/\/data\/parties\.json$/.test(String(url)) ? Promise.resolve(new Response('null', { status: 404 })) : fetch(url));
    S.world = await loadWorld({ fetchImpl });
  } catch (e) {
    root.innerHTML = `<section class="ui-panel ui-error"><h2>The data did not load.</h2><p>${esc(e.message)}</p></section>`;
    return;
  }
  // Online by default: is the AI game master in? (?gm=desk|mock|remote overrides; read by gmMode())
  if (gmMode() !== 'desk' && gmMode() !== 'mock') checkServer().then(() => { if (!S.game) render(); });
  // continue the last game when the route needs one
  const want = parse().name;
  if (!['title', 'zero', 'new', 'settings'].includes(want)) {
    // the newest save (the same rule as the title's Continue)
    try { const saves = await listSaves(); if (saves.length) S.game = await loadGame(S.world, saves[0].slot, { gmMode: gmMode(), now: () => new Date().toISOString() }); wireGame(); } catch { S.game = null; }
  }
  await render();
}
/** Switch the game master (header pill, settings, title): desk, or the AI with a fresh server check. */
export async function switchGm(next) {
  setPref('gm', next);
  if (!S.game) { if (next !== 'desk') await checkServer(); render(); return; }
  S.game.setGmMode(next);
  if (next === 'desk') { toast('Desk mode: your aide reads your work, at half strength, with no server.'); render(); return; }
  toast('Calling the game master…');
  const gs = await S.game.probeGm();
  toast(gs.mode === 'remote' ? 'The AI game master is in. Your writing goes to the Gallery.' : 'The AI game master is not available right now. The week goes on at your desk; it will try again in a few minutes.', { kind: gs.mode === 'remote' ? 'info' : 'error' });
  render();
}
export function wireGame() {
  const game = S.game;
  // a game put in place (new, loaded, imported or handed on) leaves nothing of the last character's builder behind
  S.successor = null; S.creation = null; S.gen = (S.gen || 0) + 1;
  create.resetBuilder(); resetStory();
  if (!game) return;
  game.noAutosave = false;
  game.autosaveMs = 700;
  if (game.wired) return;
  game.wired = true;
  // the game master falls back to the desk quietly (owner feedback 7 Dec: no online/offline status); Settings says why
  game.on('gm-notice', (n) => { S.gmNotice = n.text; });
  // On load: ask the server whether the AI game master is in (desk mode until it answers).
  if (game.gmStatus().want !== 'desk') game.probeGm().then(() => { touch(); render(); }).catch(() => {});
  game.on('change', () => touch());
  game.on('milestone', (m) => { S.milestoneQueue = [...(S.milestoneQueue || []), m]; setTimeout(showMilestones, 50); });
  ui();
}
function showMilestones() {
  const q = S.milestoneQueue || [];
  S.milestoneQueue = [];
  for (const m of q) toast(art.milestoneToast(m), { kind: 'milestone', ms: 5200 });
}
export { render as rerender };
