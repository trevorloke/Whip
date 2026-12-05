// AllPol client: boot, the hash router, the forum chrome (header, ticker, tabs, side panel), and the global
// click delegation. Screens live in ui/screens/*.js and export render(args) → html and optionally mount(el, args).
import { S, g, st, W, art, esc, prefs, setPref, applyPrefs, toast, touch, weekOfLabel, who, gmMode, gmLabel, checkServer } from './core.js';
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
import * as settings from './screens/settings.js';
import { side } from './screens/side.js';
import { ui } from './forum/store.js';

// ------------------------------------------------------------------------------------------------ routes
// '#index', '#board/<id>', '#thread/<id>/<page>', '#person/<id>', '#pm', '#pm/<id>', '#news', ...
const ROUTES = {
  title: [title, false], zero: [create, false, 'zero'], new: [create, false, 'new'],
  index: [forum, true, 'index'], board: [forum, true, 'board'], thread: [forum, true, 'thread'], compose: [forum, true, 'compose'], unread: [forum, true, 'unread'], search: [forum, true, 'search'],
  office: [office, true, 'office'], intray: [office, true, 'intray'],
  pm: [talk, true, 'pm'], talk: [talk, true, 'pm'],
  news: [news, true, 'news'], papers: [news, true, 'news'],
  house: [house, true, 'house'], chamber: [house, true, 'chamber'], vote: [house, true, 'vote'], pulse: [house, true, 'pulse'],
  person: [people, true, 'person'], rolodex: [people, true, 'rolodex'], career: [people, true, 'career'],
  wrap: [week, true, 'wrap'], ff: [week, true, 'ff'], end: [week, true, 'end'],
  settings: [settings, false, 'settings'],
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
export async function render() {
  // A render asked for while one is drawing (a screen's mount that has just read its saves) runs right after it.
  if (rendering) { again = true; return; }
  rendering = true;
  try {
    S.route = parse();
    let [mod, needsGame, sub] = ROUTES[S.route.name] || ROUTES.index;
    if (needsGame && !S.game) { S.route = { name: 'title', args: [] }; [mod, needsGame, sub] = ROUTES.title; if (location.hash && location.hash !== '#title') history.replaceState(null, '', '#title'); }
    if (S.game && S.game.state.ending && !['end', 'wrap', 'settings', 'news', 'person', 'rolodex', 'career', 'board', 'thread', 'index', 'house', 'chamber', 'pulse', 'vote', 'pm'].includes(S.route.name)) { S.route = { name: 'end', args: [] }; [mod, needsGame, sub] = ROUTES.end; }
    const root = document.getElementById('ui-root');
    const inGame = !!S.game && needsGame;
    let body;
    try { body = mod.render({ sub, args: S.route.args }); } catch (e) { console.error(e); body = `<section class="ui-panel ui-error"><h2>Something went wrong drawing this page.</h2><p>${esc(e.message)}</p><p><a href="#index">Back to the forum</a></p></section>`; }
    root.innerHTML = inGame ? shell(body) : `<main class="ui-plain" id="ui-main">${body}</main>`;
    root.dataset.route = S.route.name;
    if (mod.mount) { try { await mod.mount(root, { sub, args: S.route.args }); } catch (e) { console.error(e); } }
    if (inGame) mountShell(root);
    if (!S.keepScroll) window.scrollTo(0, 0);
    S.keepScroll = false;
  } finally { rendering = false; }
  if (again) { again = false; S.keepScroll = true; await render(); }
}

function shell(body) {
  const s = st();
  const desk = S.game.view('desk');
  const left = Math.max(0, Math.round((desk.hours.free - desk.hours.plan.reduce((n, a) => n + a.hours, 0) - (s.player.hours.talkHours || 0) - (s.player.hours.cardHours || 0)) * 10) / 10);
  const feed = latestFeed();
  const tick = feed?.ticker?.length ? feed.ticker : [{ text: `${weekOfLabel(s.week).toUpperCase()} · ${desk.sessionLabel.toUpperCase()}` }];
  const unread = notifCount();
  const gm = S.game.gmStatus();
  const tabs = [['index', 'Forum', 'speech'], ['office', 'My Office', 'lamp'], ['pm', 'Messages', 'telephone'], ['news', 'Newsstand', 'newspaper'], ['house', 'The House', 'mace'], ['more', 'More', 'star']];
  const cur = S.route.name;
  const active = (id) => id === cur || (id === 'index' && ['board', 'thread', 'compose', 'unread', 'search'].includes(cur)) || (id === 'house' && ['chamber', 'vote', 'pulse'].includes(cur)) || (id === 'more' && ['rolodex', 'person', 'career', 'settings'].includes(cur));
  return `<a class="ui-skip" href="#ui-main">Skip to content</a>
  <div class="ui-top">${art.forumHeader({ site: 'AllPol', dateLine: `Ottawa · ${weekOfLabel(s.week)}${desk.sitting ? ' · The House sits' : ' · Recess'}`, player: who(s.player.id), hoursLeft: left, hoursTotal: desk.hours.budget, unread })}
    <div class="ui-top-tools">${(() => { const L = gmLabel(gm); return `<button type="button" class="ui-gm-pill ${L.online ? 'is-online' : 'is-desk'}" data-action="gm-mode" title="${L.online ? 'Switch to desk mode' : 'Switch the AI game master on'}"><span class="ui-long">${esc(L.long)}</span><span class="ui-short">${esc(L.short)}</span></button>`; })()}<a class="ui-iconbtn" href="#settings" aria-label="Settings">${art.icon('key', { size: 18 })}</a></div></div>
  <div class="ui-ticker">${art.ticker(tick, { label: 'THE WIRE' })}</div>
  <nav class="ui-tabs" aria-label="Main">${tabs.map(([id, label, ic]) => id === 'more'
    ? `<button type="button" class="ui-tab${active(id) ? ' is-on' : ''}" data-action="more">${art.icon(ic, { size: 18 })}<span>${label}</span></button>`
    : `<a class="ui-tab${active(id) ? ' is-on' : ''}" href="#${id}"${active(id) ? ' aria-current="page"' : ''}>${art.icon(ic, { size: 18 })}<span>${label}</span>${id === 'pm' && pendingPm() ? `<b class="ui-badge">${pendingPm()}</b>` : ''}${id === 'house' && s.house.pendingVotes.length ? '<b class="ui-badge">!</b>' : ''}</a>`).join('')}</nav>
  <div class="ui-more" id="ui-more" hidden><a href="#rolodex">${art.icon('people', { size: 16 })} Rolodex</a><a href="#career">${art.icon('star', { size: 16 })} Career &amp; milestones</a><a href="#pulse">${art.icon('ballot_box', { size: 16 })} Polls &amp; the map</a><a href="#chamber">${art.icon('mace', { size: 16 })} The chamber</a><a href="#unread">${art.icon('bell', { size: 16 })} Unread posts</a><a href="#settings">${art.icon('key', { size: 16 })} Settings &amp; saves</a></div>
  <div class="ui-layout"><main class="ui-main" id="ui-main">${body}</main><aside class="ui-side" aria-label="This week">${side()}</aside></div>
  <footer class="ui-foot"><p>AllPol is alternate-history fiction. Real people of 1979 appear in their public roles; words the game gives them are invented, not quotations. The newspapers, networks and shows are real outlets of the period, but every story, headline, byline and quote they carry here is invented; poll figures are simulated. <a href="#settings">Credits, privacy and settings</a>.</p></footer>`;
}
export function latestFeed() { const s = st(); const ws = Object.keys(s.press.feed || {}).map(Number).sort((a, b) => b - a); return ws.length ? s.press.feed[ws[0]] : null; }
const pendingPm = () => (st().inbox.slips || []).filter((x) => !x.answered && (x.lapseWeek == null || x.lapseWeek >= st().week)).length;
function notifCount() { const s = st(); return pendingPm() + s.house.pendingVotes.filter((v) => !v.playerVote).length + (s.hand || []).length; }
function mountShell(root) {
  const t = root.querySelector('.ap-ticker');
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
  if (act === 'more') { const m = document.getElementById('ui-more'); if (m) m.hidden = !m.hidden; return; }
  if (act === 'gm-mode') { await switchGm(S.game.gmStatus().want === 'desk' ? 'auto' : 'desk'); return; }
  if (act === 'end-week') { location.hash = '#office/end'; return; }
  if (act === 'unread') { location.hash = '#unread'; return; }
  for (const mod of [forum, office, talk, news, house, people, week, settings, create, title]) {
    if (mod.onAction) { const handled = await mod.onAction(act, a, e); if (handled) return; }
  }
});
window.addEventListener('hashchange', () => render());

// ------------------------------------------------------------------------------------------------ boot
export async function boot() {
  S.render = render; S.go = go; S.wireGame = wireGame; S.switchGm = switchGm;
  if (S.url.has('gm')) globalThis.__ALLPOL__ = S; // test hook: only when a GM override is in the URL
  applyPrefs();
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => { applyPrefs(); });
  const root = document.getElementById('ui-root');
  root.innerHTML = '<div class="ui-loading"><div class="ui-loading-tower" aria-hidden="true"></div><p>Opening the doors of the Centre Block…</p></div>';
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
    try { const saves = await listSaves(); if (saves.length) S.game = await loadGame(S.world, saves.find((x) => x.slot === 'auto')?.slot || saves[0].slot, { gmMode: gmMode(), now: () => new Date().toISOString() }); wireGame(); } catch { S.game = null; }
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
  if (!game) return;
  game.noAutosave = false;
  game.on('gm-notice', (n) => toast(esc(n.text), { kind: 'gm', ms: 6000 }));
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
