// AllPol client: boot, the hash router, the forum chrome (header, ticker, tabs, side panel), and the global
// click delegation. Screens live in ui/screens/*.js and export render(args) → html and optionally mount(el, args).
import { S, g, st, W, art, esc, setPref, applyPrefs, toast, clearToasts, touch, weekOfLabel, turnOfLabel, who, gmMode, gmLabel, checkServer } from './core.js';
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
import { side, deskCount, doneKey } from './screens/side.js';
import { resetStory } from './screens/story.js';
import { setGameYear, yearOf } from '../engine/gameyear.js';
import { ui } from './forum/store.js';
import { openWeek, hoursLeft } from './forum/plan.js';
import { warmBoards } from './forum/boards.js';
import { loadPlates, loadPeople, installPlateErrors, markPictures } from './kit/plate.js';
import { card } from '../engine/npc.js';
import { ordinalNum, homeBase, weekStart } from './bridge.js';
import { wireItems, wireHtml, mountWire, freshBulletins } from './kit/wire.js';
import { soundKey, pressSoundKey } from './kit/soundpref.js';
import { enter, stampsIn } from './kit/delight.js';
import { mountCharts } from './kit/charts.js';
import * as stage from './kit/stage.js';
import * as director from './kit/director.js';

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
  december: [null, false],   // a page by itself: openDecember()
};
export function parse(hash = location.hash) {
  const h = decodeURIComponent(String(hash || '').replace(/^#\/?/, ''));
  const parts = h.split('/').filter(Boolean);
  const name = parts[0] || (S.game ? 'index' : 'title');
  return { name: ROUTES[name] ? name : 'index', args: parts.slice(1) };
}
export function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }

// ------------------------------------------------------------------------------------------------ #december
// Two fortnights of December 1979 (ui/december/page.js), fetched when the address is opened and not before. The page
// draws the whole of #ui-root itself. Nothing of the player's game is read, written or drawn while it stands.
let december = null;
async function openDecember() {
  if (december) return;
  clearToasts(); closeDialog(); shownHash = location.hash; place = null;
  const root = document.getElementById('ui-root');
  root.innerHTML = '<i data-shot="none" hidden></i>'; director.sync();   // no photograph behind it
  december = await (await import('./december/page.js')).open(root);
}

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
    // a fill with the text colour that reads on it; the name as text and the mark, on paper (the sheet is light in
    // both looks) and on the dark grounds (the desk's furniture, the rail, the studio): print.css names the same lists
    rules.push(`:root{--party-${p.id}-fill:${T.fill};--party-${p.id}-on:${T.on}}:root,.g-chrome,.g-sheet,.g-stock,.ui-main,.ui-plain,.g-record{--party-${p.id}-text:${T.text};--party-${p.id}-mark:${T.fill}}.g-desk,.g-rail,.pr-plate,.pr-strip,.ui-tabs,.ui-foot,.g-studio{--party-${p.id}-text:${T.textNight};--party-${p.id}-mark:${T.markNight}}`
      + `.ui-seg--${p.id},.ap-ptag--${p.id},.ui-ptag--${p.id}{background:${T.fill};color:${T.on}}.ui-dot--${p.id}{background:var(--party-${p.id}-mark)}.ui-author[data-party="${p.id}"]{--bar:var(--party-${p.id}-mark)}.ap-chip.ap-party--${p.id}{border-color:${T.fill}}`);
  }
  let el = document.getElementById('ap-party-colours');
  if (!el) { el = document.createElement('style'); el.id = 'ap-party-colours'; document.head.appendChild(el); }
  el.textContent = rules.join('\n');
}
// ------------------------------------------------------------------------------------------------ the keyboard's place
// A redraw throws every control away. The one that had the focus is written down first (its data-focus-key, else its
// id, else what it does and what it is about) and the same one in the new page takes the focus back, with the caret
// where it was. A control that was switched off or taken away while it was being acted on is remembered too.
const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex]';
const SWINGS = new Set(['data-on', 'data-yes', 'data-now']); // these change when the control is used
const signOf = (el) => [el.tagName, ...[...el.attributes].filter((a) => (/^data-/.test(a.name) && !SWINGS.has(a.name)) || a.name === 'name' || a.name === 'href' || (a.name === 'value' && /^(radio|checkbox)$/.test(el.type))).map((a) => `${a.name}=${a.value}`).sort(), el.dataset.action || el.getAttribute('href') || el.name || el.tagName === 'TEXTAREA' ? '' : (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40)].join('|');
const alike = (root, sign) => [...root.querySelectorAll(FOCUSABLE)].filter((x) => signOf(x) === sign);
let place = null; // the last control in the page to have had the focus
function placeOf(el, root) {
  const sign = signOf(el), act = el.dataset.action || null;
  const peers = act ? [...root.querySelectorAll(`[data-action="${CSS.escape(act)}"]`)] : [];
  const p = { key: el.dataset.focusKey || null, id: el.id || null, sign, nth: alike(root, sign).indexOf(el), act, peer: peers.indexOf(el), peers: peers.length, from: null, to: null, dir: null };
  try { if (/^(TEXTAREA|INPUT)$/.test(el.tagName) && el.selectionStart != null) { p.from = el.selectionStart; p.to = el.selectionEnd; p.dir = el.selectionDirection; } } catch { /* not a text field */ }
  return p;
}
const usable = (el) => el && !el.disabled && !el.closest('[inert]') && (!el.checkVisibility || el.checkVisibility());
function backTo(root, p, head) {
  const now = document.activeElement;
  if (now && now !== document.body && now !== document.documentElement) return; // a screen has put it somewhere itself
  let el = null;
  if (p) {
    if (p.key) el = root.querySelector(`[data-focus-key="${CSS.escape(p.key)}"]`);
    if (!el && p.id) el = document.getElementById(p.id);
    if (!usable(el)) { const same = alike(root, p.sign); el = same[p.nth] || same[0] || null; }
    // the same control under other words (an accept that is now a decline): only when none has come or gone
    if (!usable(el) && p.act) { const peers = [...root.querySelectorAll(`[data-action="${CSS.escape(p.act)}"]`)]; el = peers.length === p.peers ? peers[p.peer] : null; }
  }
  if (usable(el)) {
    el.focus({ preventScroll: true });
    if (p.from != null) { try { el.setSelectionRange(p.from, p.to, p.dir || 'none'); } catch { /* not a text field */ } }
  } else if (p && head) { if (!head.hasAttribute('tabindex')) head.setAttribute('tabindex', '-1'); head.focus({ preventScroll: true }); }
}
document.addEventListener('focusin', (e) => { const root = document.getElementById('ui-root'); if (root?.contains(e.target) && e.target.matches?.(FOCUSABLE)) place = placeOf(e.target, root); });
// a press on the bare page puts the focus down for good
document.addEventListener('pointerdown', (e) => { if (!e.target.closest?.(`${FOCUSABLE}, label`)) place = null; }, { passive: true });

let handDown = null; // resolves when the press under way is over
// A key goes down under the finger: .is-down is set from the pointer itself, so the press does not wait for :active
// (which a phone may not give), and a quick tap is still seen (90 ms at least).
const PRESSED = 'button, summary, .ui-btn, .ui-tab, .ui-more a, .ui-pill, .k-text, .pr-textlink, label.ui-comp-kind, input[type="checkbox"]';
let downAt = 0;
const letUp = () => { const els = [...document.querySelectorAll('[data-down]')]; if (els.length) setTimeout(() => { for (const e of els) { e.classList.remove('is-down'); delete e.dataset.down; } }, Math.max(0, 90 - (Date.now() - downAt))); };
document.addEventListener('pointerdown', (e) => { const k = e.target.closest?.(PRESSED); if (!k || k.disabled || k.classList.contains('is-down')) return; downAt = Date.now(); k.dataset.down = ''; k.classList.add('is-down'); }, { passive: true });
for (const k of ['pointerup', 'pointercancel', 'dragend']) document.addEventListener(k, letUp, { passive: true });
document.addEventListener('pointerdown', () => { let end; handDown = new Promise((r) => { end = r; }); handDown.end = end; }, { capture: true, passive: true });
for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, () => { handDown?.end(); handDown = null; }, { capture: true, passive: true });
const handsOff = async () => { if (handDown) await Promise.race([handDown, new Promise((r) => setTimeout(r, 700))]); await new Promise((r) => setTimeout(r)); };

let shownHash = null;
let peopleAsked = null;
export async function render() {
  // A render asked for while one is drawing (a screen's mount that has just read its saves) runs right after it.
  if (rendering) { again = true; return; }
  rendering = true;
  try {
    // what was typed is taken when the player leaves the line, by Tab or by pressing something else: the page is drawn
    // again only once that key has moved the focus, or that press has done its work
    if (globalThis.event?.type === 'change') await handsOff();
    const prevRoute = S.route?.name;
    S.route = parse();
    if (S.route.name === 'december') { await openDecember(); S.route = parse(); if (S.route.name === 'december') return; }
    if (december) { december.leave(); december = null; }
    // every page but the title needs the world (boot draws the title before the data is in)
    if (!S.world && S.worldReady && S.route.name !== 'title') { try { await S.worldReady; } catch { return; } S.route = parse(); }
    // the two print indexes are read once, before the first screen of a game is drawn (never at first load), so no
    // screen is ever drawn a second time under the player's hands; a slow or failed read does not hold the game up
    if (S.game && !peopleAsked) { peopleAsked = loadPeople().catch(() => false); await Promise.race([peopleAsked, new Promise((r) => setTimeout(r, 1200))]); S.route = parse(); }
    // whatever was asked for while this one waited (the player moved on to another page) is what is drawn now, once:
    // the address and the state are read from here on, so a second draw would only close what the first one opened
    again = false;
    // a new page: strips left from the page before are cleared, and an unanswered question is a cancel
    let newPage = false;
    if (location.hash !== shownHash) { shownHash = location.hash; newPage = true; clearToasts(); closeDialog(); if (S.sworn && !/^#thread\/cl-welcome/.test(location.hash)) S.sworn = null; }
    // leaving the game for the Home menu always saves it first (and the title then lists it as it is now)
    if (S.route.name === 'title' && prevRoute !== 'title') { title.enter(); if (S.game && prevRoute !== 'december') { try { await S.game.flushAutosave(true); } catch { /* storage */ } } }
    let [mod, needsGame, sub] = ROUTES[S.route.name] || ROUTES.index;
    if (needsGame && !S.game) { S.route = { name: 'title', args: [] }; [mod, needsGame, sub] = ROUTES.title; if (location.hash && location.hash !== '#title') history.replaceState(null, '', '#title'); }
    if (needsGame && S.game && S.game.state.ending && !['end', 'wrap', 'settings', 'news', 'person', 'rolodex', 'career', 'party', 'board', 'thread', 'index', 'house', 'chamber', 'pulse', 'vote', 'pm'].includes(S.route.name)) { S.route = { name: 'end', args: [] }; [mod, needsGame, sub] = ROUTES.end; }
    if (S.game) syncParties(S.game.state);
    // the year the story stands in, for the builder, the record and the faces (a successor's 2020 is not 1979)
    { const yr = S.game ? yearOf(S.game.state) : 1979; setGameYear(yr); art.setGameYear?.(yr); }
    // whose file holds a print is decided by role (art/people.js), from the game on screen
    if (S.game) {
      const gm = S.game;
      art.bindPeople({ state: gm.state, cardOf: (id) => card(gm.state, S.world, id) });
    } else art.bindPeople(null);
    const root = document.getElementById('ui-root');
    const inGame = !!S.game && needsGame;
    if (inGame) { try { openWeek(); } catch (e) { console.warn('plan', e); } }
    let body;
    try { body = mod.render({ sub, args: S.route.args }); } catch (e) { console.error(e); body = `<section class="ui-panel ui-error"><h2>Something went wrong drawing this page.</h2><p>${esc(e.message)}</p><p><a href="#index">Back to the forum</a></p></section>`; }
    { const f = document.activeElement; if (f && f !== document.body && root.contains(f) && f.matches(FOCUSABLE)) place = placeOf(f, root); }
    root.innerHTML = inGame ? shell(body) : mod.whole ? `<main class="ui-whole" id="ui-main">${body}</main>` : onDesk(`<header class="st-rail g-rail"><a href="#title" aria-label="AllPol: the title screen">AllPol</a></header><main class="ui-plain" id="ui-main">${body}</main>`);
    root.dataset.route = S.route.name;
    // where the player is now, for the plates, the light and the sound (sent only when the scene changes)
    stage.scene(stage.sceneOf(S), stage.detailOf(S));
    // the shot behind the page, and how the player arrives at it (a new page starts at its top)
    if (!S.keepScroll) window.scrollTo(0, 0);
    director.sync({ fresh: !S.keepScroll });
    markPictures();
    if (mod.mount) { try { await mod.mount(root, { sub, args: S.route.args }); } catch (e) { console.error(e); } }
    if (inGame) mountShell(root);
    mountCharts(root);
    stampsIn(root);
    // a file with more tabs than the sheet is wide opens at the tab in hand
    for (const f of root.querySelectorAll('.k-pages, .ui-steps')) { const t = f.querySelector('.is-on'); if (t && f.scrollWidth > f.clientWidth) f.scrollLeft = t.getBoundingClientRect().left - f.getBoundingClientRect().left - (f.clientWidth - t.offsetWidth) / 2; }
    const mainHead = oneHeading(root);
    if (!S.keepScroll) {
      window.scrollTo(0, 0); enter(root.querySelector('#ui-main'));
      // a new page: say only its title (the root is no live region) and put focus on its heading
      if (S.route.name !== prevRoute || newPage) {
        const h = mainHead || root.querySelector('#ui-main') || root.querySelector('#ui-root > *'); // a page with no heading: the page itself, never the body
        const say = document.getElementById('ui-announce');
        if (say) say.textContent = (mainHead?.textContent || document.title || '').trim().replace(/\s+/g, ' ');
        place = null;
        if (h && !document.querySelector('.ui-waiting')) { if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
      }
    }
    // the same page drawn again: the keyboard is where it was
    if (!newPage && place && !document.querySelector('.ui-waiting, .pr-dialog-veil[data-dialog]')) backTo(root, place, mainHead);
    S.keepScroll = false;
  } finally { rendering = false; }
  if (again) { again = false; S.keepScroll = true; await render(); }
  warm();
}
// The first look at the index and at My Office is the dear one: some thirty boards to write out, and a page of code
// that has never run. Both are gone through once in idle moments on whatever page comes before, a piece at a time and
// thrown away, so the page itself comes up at once. Never while a turn is being worked out.
let warming = 0, warmed = -1, officeOnce = null;
function warm() {
  clearTimeout(warming);
  if (!S.game || S.busy || S.game.state.ending) return;
  const steps = () => {
    if (officeOnce !== S.game && S.route?.name !== 'office') { officeOnce = S.game; office.render({ sub: 'office', args: [] }); return true; }
    if (S.route?.name === 'index') return false;
    if (warmed !== S.version) { warmed = S.version; side(); return true; }
    return warmBoards();
  };
  warming = setTimeout(function next() {
    const idle = globalThis.requestIdleCallback || ((f) => setTimeout(f, 60));
    idle(() => { if (!S.game || S.busy || S.game.midTurn || rendering || document.hidden) return; try { if (steps()) warming = setTimeout(next, 16); } catch { /* the page writes itself */ } });
  }, 300);
}

/**
 * The page lies on the desk, and the desk under the shot: the gap is the height the shot takes (none without one),
 * and everything from the rail down is one piece of leather that passes over the photograph as the page is scrolled.
 */
const onDesk = (html) => `<div class="st-gap" aria-hidden="true"></div><div class="m-desk" data-rise><i class="m-leather" aria-hidden="true"></i>${html}</div>`;

// One page, one level-one heading: the page's own title. Mastheads and boards drawn inside a page step down to
// level two; a page that draws no h1 lends that level to its first heading.
function oneHeading(root) {
  const main = root.querySelector('#ui-main') || root;
  const all = [...main.querySelectorAll('h1')];
  const first = all.find((h) => !h.classList.contains('ap-mh-name')) || all[0];
  for (const h of all) if (h !== first) { h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '2'); }
  if (first) return first;
  const lend = main.querySelector('h2, h3, [role="heading"]');
  if (lend) { lend.setAttribute('role', 'heading'); lend.setAttribute('aria-level', '1'); }
  return lend;
}

/** The story clock in a word, on the dateline: it moves as the turn's hours are planned (ui/kit/clock.js). */
const HOUR_WORD = { morning: 'Morning', afternoon: 'Late afternoon', dusk: 'Evening', night: 'Night' };
/** The turn's dates as a phone's rail has room for them: no year, and the long months cut as a diary cuts them. */
const shortTurn = (t) => String(t).replace(/,? \d{4}/g, '').replace(/\b(Jan|Feb|Aug|Sept|Oct|Nov|Dec)(?:uary|ruary|ust|ember|ober)\b/g, '$1.');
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
  // five words and More (owner: plain Canadian names): [id, the word on the bar, what it opens, in full]
  // Canadian names with a plain tooltip (owner feedback 7 Dec): the forum is the Hill; the office is where this position works
  const pos = s.player.position || 'mp';
  const officeTip = { mp: 'My Office: your room in the Confederation Building and the constituency office at home. Plan the turn here.', media: 'My Office: your desk in the Hot Room, the Press Gallery newsroom. Plan the turn here.', senator: 'My Office: your Senate office in the East Block. Plan the turn here.', candidate: 'My Office: the campaign office. Plan the turn here.' }[pos] || 'My Office: your desk, your staff and your diary. Plan the turn here.';
  const tabs = [['index', 'Hill', 'The Hill: the forum, every room on and off Parliament Hill'], ['office', 'Office', officeTip], ['pm', 'Calls', 'The message centre: calls, notes, letters and private conversations'], ['news', 'News', 'The Sparks Street newsstand: this week\'s papers and newscasts'], ['house', 'House', 'The Commons Chamber: who sits where, the votes, and what is on now'], ['more', 'More', 'More: who\'s who, your career, polls, the map, settings']];
  const cur = S.route.name;
  const active = (id) => id === cur || (id === 'index' && ['board', 'thread', 'compose', 'unread', 'search'].includes(cur)) || (id === 'house' && ['chamber', 'vote', 'pulse', 'live', 'qp', 'race', 'campaign', 'nomination', 'seat', 'by', 'night', 'civic', 'senate', 'convention'].includes(cur)) || (id === 'office' && ['intray'].includes(cur)) || (id === 'more' && ['rolodex', 'person', 'career', 'cabinet', 'leader', 'settings', 'party', 'polls'].includes(cur));
  // what waits there: a typed numeral on the corner of a pink slip, and in words for whoever cannot see it
  const waiting = { pm: [pendingPm(), 'waiting for an answer'], house: [s.house.pendingVotes.filter((v) => !v.playerVote).length, 'to vote on'], news: [newPapers() ? (feed?.pages?.length || 1) : 0, 'new on the stand'] };
  const badge = (id) => { const [n, words] = waiting[id] || [0]; return n ? `<b class="ui-badge"><span aria-hidden="true">${n > 99 ? 99 : n}</span><span class="ui-sr"> (${n} ${words})</span></b>` : ''; };
  const sits = desk.sitting ? 'The House sits' : 'The House is in recess';
  const parl = s.flags?.govt_defeated ? 'Parliament dissolved' : `The ${ordinalNum(s.parliament || 31)} Parliament`;
  const hours = s.phase === 'open' ? `<a href="#office"><b>${esc(left)} h</b> free a week</a>` : '<a href="#wrap">the turn is done</a>';
  const tools = `<div class="ui-hero-tools"><a class="ui-btn ui-homebtn" href="#title" title="Home menu: continue, load, new game">Home</a><a class="ui-btn ui-setbtn" href="#settings">Settings</a>${soundKey()}</div>`;
  const poster = cur === 'index';
  // one nameplate on every screen: the solid edge between the shot above it and the sheet below
  const plateHead = `<header class="pr-plate"><a class="pr-plate-mark" href="#index" aria-label="AllPol: the forum index">AllPol</a>
    <p class="pr-plate-folio"><span class="pr-plate-date m-typed"><span class="pr-plate-long">${esc(turnOfLabel(s.week))}</span><span class="pr-plate-short" aria-hidden="true">${esc(shortTurn(turnOfLabel(s.week)))}</span></span> <span class="pr-plate-hour">${HOUR_WORD[stage.detailOf(S).phase] || 'Morning'}</span> <span class="pr-plate-who">${esc(s.player.name || '')}</span> <span class="pr-plate-parl"><span>${esc(parl.replace(/^The /, ''))}</span> <span>${esc(sits)}</span> <span class="pr-plate-hours">${hours}</span></span></p>
    ${tools}</header>`;
  // the margin: beside the page on a wide screen. On a narrow one only the index carries it whole; every other page
  // gets a slim strip (hours, what is on the desk, End the turn) that opens it as a drawer.
  // a stage screen (election night, a by-election, a division, the campaign and the convention floor) gives up the
  // margin at every width: the slim strip carries it, and the page runs to 1200px on the studio ground
  const wide = STAGE.has(cur) || (cur === 'news' && S.route.args?.[0] === 'tv');
  // on a wide screen a stage keeps the margin as a full-width bar above the page (the same cards as the rail, in a
  // row); on a narrow screen every page but the index gets the strip
  const drawer = isNarrow() && !poster;
  const railbar = wide && !drawer;
  const n = deskCount();
  const end = s.ending ? '<a class="ui-btn pr-strip-end" href="#end">How it ends</a>' : s.phase !== 'open' ? doneKey('pr-strip-end') : (cur === 'office' && S.route.args?.[0] === 'end') ? '' : '<a class="ui-btn pr-strip-end k-act" href="#office/end">End the turn</a>';
  const strip = drawer ? `<div class="pr-strip" role="group" aria-label="This turn">${s.phase === 'open' && !s.ending ? `<a class="pr-strip-hours" href="#office" title="Plan the turn in My Office"><b>${esc(left)}</b> h free</a>` : ''}<button type="button" class="pr-strip-desk" data-action="margin" aria-expanded="false" aria-controls="pr-drawer">${n ? `<b>${n}</b> on your desk` : 'This turn'}<span class="pr-caret" aria-hidden="true">▾</span></button>${end}</div>
  <aside class="ui-side pr-drawer" id="pr-drawer" aria-label="This turn" hidden></aside>` : '';
  return `<a class="ui-skip" href="#ui-main">Skip to content</a>${onDesk(`
  ${plateHead}
  ${wireHtml(wire, { fallback: `${turnOfLabel(s.week)} · ${desk.sessionLabel}` })}
  <nav class="ui-tabs" aria-label="Main">${tabs.map(([id, word, tip]) => id === 'more'
    ? `<button type="button" class="ui-tab${active(id) ? ' is-on' : ''}" data-action="more" aria-expanded="false" aria-controls="ui-more" title="${esc(tip)}">${word}</button>`
    : `<a class="ui-tab${active(id) ? ' is-on' : ''}" href="#${id}"${active(id) ? ' aria-current="page"' : ''} title="${esc(tip)}">${word}${badge(id)}</a>`).join('')}</nav>
  <div class="ui-more" id="ui-more" hidden>${[['rolodex', 'Who\'s who: the Rolodex'], ['career', 'Career and milestones'], s.player.position === 'media' ? null : ['party', 'Your party'], ['live', 'On now: live events'], ['convention', 'The party conventions'], ['pulse', 'Polls and the map'], ['chamber', 'The chamber'], ['unread', 'What\'s new'], ['search/', 'Search the forum'], ['title', 'Home menu: save, export, restart, a new character'], ['settings', 'Settings']].filter(Boolean).map(([to, word]) => `<a href="#${to}">${esc(word)}</a>`).join('')}</div>
  ${strip}${railbar ? `<aside class="ui-side is-slim pr-railbar" aria-label="This turn">${side({ full: false })}</aside>` : ''}
  <div class="ui-layout${drawer || railbar ? ' is-single' : ''}${wide ? ' ui-layout--stage' : ''}"><main class="ui-main" id="ui-main" tabindex="-1">${body}</main>${drawer || railbar ? '' : `<aside class="ui-side${poster ? '' : ' is-slim'}" aria-label="This turn">${side({ full: poster })}</aside>`}</div>
  <footer class="ui-foot"><p><a href="#settings">Credits, privacy and settings</a></p></footer>`)}`;
}
/** True on a screen too narrow to carry the margin beside the page (the shell is drawn again when this changes). */
const NARROW = '(max-width: 999px)';
/** The routes drawn as a stage (style bible 5): no margin beside the page, the page to 1200px (the newscast too). */
const STAGE = new Set(['night', 'by', 'vote', 'results']);
const isNarrow = () => { try { return matchMedia(NARROW).matches; } catch { return false; } };
export function latestFeed() { const s = st(); const ws = Object.keys(s.press.feed || {}).map(Number).sort((a, b) => b - a); return ws.length ? s.press.feed[ws[0]] : null; }
const newPapers = () => { const s = st(); const latest = Object.keys(s.press.feed || {}).map(Number).sort((a, b) => b - a)[0]; return latest && (s.ui?.seen?.news || 0) < latest; };
const pendingPm = () => (st().inbox.slips || []).filter((x) => !x.answered && (x.lapseWeek == null || x.lapseWeek >= st().week)).length;
function mountShell(root) {
  mountWire(root, { reduced: document.documentElement.classList.contains('is-reduced') });
  // a bulletin has come over the wire since the player last looked: the bell, once, whatever page it finds them on
  const feed = latestFeed();
  if (feed && freshBulletins(wireItems(feed.ticker || []), feed.week).length) stage.moment('wire-urgent');
}
/** Open or shut the margin drawer under the strip (narrow screens); returns whether it was open. */
function margin(open) {
  const d = document.getElementById('pr-drawer');
  const b = document.querySelector('[data-action="margin"]');
  if (!d || !b) return false;
  const was = !d.hidden;
  d.hidden = open == null ? was : !open;
  // the margin is drawn when the drawer opens and taken away when it shuts: a shut drawer holds nothing
  d.innerHTML = d.hidden ? '' : side();
  b.setAttribute('aria-expanded', String(!d.hidden));
  return was;
}

// ------------------------------------------------------------------------------------------------ global delegation
document.addEventListener('click', async (e) => {
  if (e.target.closest?.('a[href], button, summary, [data-action]')) stage.moment('press');
  const a = e.target.closest('[data-action]');
  if (!a) {
    const p = e.target.closest('figure.ap-face[data-person]');
    if (p && S.game && !e.target.closest('a,button')) { location.hash = `#person/${p.dataset.person}`; }
    return;
  }
  const act = a.dataset.action;
  if (SENDS.has(act)) carriage();
  if (act === 'sound-key') { pressSoundKey(a); return; }
  if (act === 'margin') { margin(null); return; }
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
// the typewriter: the carriage comes back at the end of a line and when a sheet is sent, never on a key, and never more
// than twice in a second
let lastLine = 0;
const carriage = () => { const t = performance.now(); if (t - lastLine < 500) return; lastLine = t; stage.moment('typing'); };
document.addEventListener('input', (e) => { if (e.target.tagName === 'TEXTAREA' && /^insert(LineBreak|Paragraph)$/.test(e.inputType || '')) carriage(); });
const SENDS = new Set(['pm-send', 'pm-open', 'comp-submit', 'presser', 'party-apply', 'party-press', 'story-commit']);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const m = document.getElementById('ui-more'); if (m && !m.hidden) { m.hidden = true; document.querySelector('[data-action="more"]')?.focus(); } else if (margin(false)) document.querySelector('[data-action="margin"]')?.focus(); } });

// ------------------------------------------------------------------------------------------------ boot
export async function boot() {
  S.render = render; S.go = go; S.wireGame = wireGame; S.switchGm = switchGm;
  if (S.url.has('gm')) globalThis.__ALLPOL__ = S; // test hook: only when a GM override is in the URL
  applyPrefs();
  // the shot's height in px (never raw vh in a style sheet), and the hook that holds the stage still for a test
  stage.setShot(); addEventListener('resize', stage.setShot); globalThis.__allpolFreeze = stage.freeze;
  // for the music alone: where the player lives, read and never written; in the builder, the home province chosen so far
  stage.livesAt(() => {
    const s = S.game?.state;
    if (!s) return { prov: S.creation?.life?.homeProv || null, fr: false, month: null };
    const h = homeBase(s, S.world);
    return { prov: h.prov, fr: !!h.riding && h.lang === 'fr', month: Number(weekStart(s.week).slice(5, 7)) || null };
  });
  director.start();
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => { applyPrefs(); });
  // the margin moves between the side of the page and the drawer as the window crosses the narrow width
  matchMedia(NARROW).addEventListener?.('change', () => { if (S.game) { S.keepScroll = true; render(); } });
  const root = document.getElementById('ui-root');
  // the test card in index.html stays up while the data loads (put back if a second boot finds the root empty)
  if (!root.querySelector('.pr-testcard')) root.innerHTML = '<div class="pr-testcard" role="status"><div class="pr-testcard-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><p class="pr-testcard-name">AllPol</p><p class="pr-testcard-line">Please stand by</p></div>';
  // the slot list and the file index load beside the data; a slot shows its photograph or is not there (live art is off)
  installPlateErrors();
  const plates = loadPlates();
  try {
    // data/parties.json is optional in the engine and not shipped yet; skip the request so a 404 does not reach the console.
    const fetchImpl = (url) => (/\/data\/parties\.json$/.test(String(url)) ? Promise.resolve(new Response('null', { status: 404 })) : fetch(url));
    // the world (2 MB of data) loads behind the title: the title is drawn as soon as the code is in, and every other
    // page waits for the world in render(); the Before you start note fills in when it lands
    S.worldReady = loadWorld({ fetchImpl }).then((w) => { S.world = w; title.worldIn(); return w; });
    if (!['title', ''].includes(location.hash.replace(/^#\/?/, '').split('/')[0])) await S.worldReady;
    await plates;
  } catch (e) {
    root.innerHTML = `<section class="ui-panel ui-error"><h2>The data did not load.</h2><p>${esc(e.message)}</p></section>`;
    return;
  }
  S.worldReady.catch((e) => { root.innerHTML = `<section class="ui-panel ui-error"><h2>The data did not load.</h2><p>${esc(e.message)}</p></section>`; });
  // Online by default: is the AI game master in? (?gm=desk|mock|remote overrides; read by gmMode())
  if (gmMode() !== 'desk' && gmMode() !== 'mock') checkServer().then(() => { if (!S.game) render(); });
  // continue the last game when the route needs one
  const want = parse().name;
  if (!['title', 'zero', 'new', 'settings'].includes(want)) {
    await S.worldReady;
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
  if (next === 'desk') { toast('Your aide reads your writing from now on.'); render(); return; }
  // no online/offline status for the player (owner, 7 Dec): the choice is made, the game sorts out the rest quietly
  toast('The Gallery reads your writing from now on.');
  await S.game.probeGm().catch(() => {});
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
