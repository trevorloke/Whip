// The address #december (batch S4): two fortnights from Monday 3 December 1979, at the desk, on the telephone, in the
// chamber and on the morning after. It asks nothing and explains nothing. The pages are the game's own
// (ui/screens/desk.js, count.js, morning.js); what they show comes from adapter.js; where the player stands is kept in
// slot.js after every press, so whoever comes back stands where he left off. G9j takes this folder out.
//
//   boot()       for index.html: this page alone, without the rest of the game, which is fetched when he leaves it
//   open(root)   for ui/app.js, when the game is open already → { leave }
//
// The light, the music and the sound of the room follow the one event seam (ui/kit/stage.js).
import { esc } from '../../art/index.js';
import { applyPrefs } from '../kit/viewer.js';
import * as stage from '../kit/stage.js';
import * as director from '../kit/director.js';
import { installPlateErrors, loadPlates } from '../kit/plate.js';
import { dealFaces, loadFaces } from '../desk/faces.js';
import { over, lightFor } from '../desk/pieces.js';
import { sitAt } from '../screens/desk.js';
import { workAt } from '../screens/count.js';
import { readAt } from '../screens/morning.js';
import { load, december, newSlot, goodSlot } from './adapter.js';
import { readSlot, writeSlot, openRecord } from './slot.js';
import { DECEMBER_FACES } from './faces.js';

const here = () => /^#\/?december(\/|$)/.test(location.hash);
const luck = () => { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch { return Math.floor(Math.random() * 2 ** 32); } };
let words = null;
const read = async (f) => { const r = await fetch(new URL(`../../data/${f}`, import.meta.url)); if (!r.ok) throw new Error(`${f} did not load`); return r.json(); };

export async function open(root) {
  loadPlates(); loadFaces();                              // the desk waits for them: they are on their way while the words come
  const record = openRecord(), D = await (words ||= load(read).catch((e) => { words = null; throw e; }));
  let slot = readSlot(), G = null, up = null, gone = false;
  const begin = () => { slot = newSlot(luck()); writeSlot(slot); record.add('begin', slot.luck); };
  if (!goodSlot(slot)) begin(); else record.add('come back', `${slot.at} ${slot.half + 1}`);

  // ---- the hour: the desk's own light, and with it the photographs, the music and the room
  const winter = { route: 'december', season: 'winter', weather: 'clear' };
  const hour = () => { if (slot.at === 'desk') stage.scene('office', { ...winter, phase: lightFor(G.game.desk().diary) }); };
  const play = () => { G = december(D, slot, { changed: () => { writeSlot(slot); hour(); } }); };

  // ---- the pages
  /** An empty page for the next one. The count brings its own <main>. */
  function sheet(own) {
    up?.leave(); up = null;
    root.dataset.route = 'december';
    root.innerHTML = own ? '' : '<main class="ui-whole" id="ui-main"></main>';
    return own ? root : root.firstElementChild;
  }
  /** The key that brought him to this page is gone: the focus goes to its first line. */
  const arrive = (sel) => { const el = root.querySelector(sel); if (!el) return; el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); };
  let shown = false;
  async function show() {
    const at = slot.at, turned = shown; shown = true;
    if (at === 'desk') { hour(); up = await sitAt(sheet(), { game: G.game, open: { phone: slips, drawer }, acts, onEnd: show }); if (turned && !gone) arrive('h1'); }
    else if (at === 'morning') { stage.scene('review', { ...winter, phase: 'morning' }); up = await readAt(sheet(), last()); }
    else {
      stage.scene('office', { ...winter, phase: 'night' });
      const count = G.count(), begun = slot.log.some((e) => e[0] === 'b');
      up = await workAt(sheet(true), { game: count, id: G.voteId, onDone: () => { G.counted(); go('the morning after'); } });
      if (begun && !gone) root.querySelector('[data-do="house"]')?.click();     // the bells had rung already: he is in the chamber
      else if (turned) arrive('.ct-line');
    }
    if (gone) { up?.leave(); up = null; }
  }
  const go = (what) => { record.add('page', what); show().catch(broken); };
  const again = () => { begin(); play(); go('begin again'); };
  const title = () => { record.add('page', 'the title page'); location.hash = '#title'; };
  /** The morning page: after the first fortnight to the desk, after the second begin again or the title page. */
  function last() {
    const page = G.morning();
    return slot.half ? { page: { ...page, desk: 'Begin again', more: 'The title page' }, open: { more: title }, onDesk: again } : { page, onDesk: () => { G.next(); go('the second desk'); } };
  }

  // ---- what the telephone and the drawer open
  const slips = () => over('note', 'While you were out', `<div class="dk-leaf dk-sheet">%T%${G.slips().map((t) => `<p>${esc(t)}</p>`).join('')}%F%</div>`);
  const key = (act, label, focus) => `<button type="button" class="k-text" data-dk="${act}" data-focus-key="dk-${focus}">${label}</button>`;
  const drawer = () => over('note', 'The drawer', `<div class="dk-leaf dk-sheet">%T%<p>What you press here is written down, with the time and any error. It is kept in this browser, and nothing is sent.</p>
      <div class="dk-choices">${key('save-record', 'Save the record as a file', 'record')}${key('again', 'Begin again on Monday 3 December', 'again')}${key('title', 'The title page', 'title')}</div>%F%</div>`);
  const acts = {
    'save-record': () => {
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([record.text()], { type: 'application/json' }));
      a.href = url; a.download = 'allpol-december.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    },
    again, title,
  };

  // ---- the record of play: every press, and every error
  const onPress = (e) => {
    const el = e.target.closest?.('[data-dk], [data-do], [data-go]'); if (!el || !root.contains(el)) return;
    const d = el.dataset; record.add(d.dk || d.do || d.go, [d.id || d.who, d.how || d.k, d.kind].filter(Boolean).join(' '));
  };
  const onKey = (e) => { if (/^[0-9a-z]$/i.test(e.key) && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) record.add('key', e.key); };
  const onFault = (e) => record.add('error', String(e.reason?.stack || e.error?.stack || e.reason || e.message || e.type).slice(0, 600));
  root.addEventListener('click', onPress, true); document.addEventListener('keydown', onKey, true);
  addEventListener('error', onFault); addEventListener('unhandledrejection', onFault);
  function broken(e) { console.error(e); record.add('error', String(e?.stack || e).slice(0, 600)); }

  dealFaces(DECEMBER_FACES);
  // a slot from before a change of the rules may lead nowhere: then it is Monday again, and never an empty page
  try { play(); ({ desk: () => G.game.desk(), count: () => G.count().count(), morning: () => G.morning() })[slot.at](); }
  catch (e) { record.add('error', String(e?.stack || e).slice(0, 600)); begin(); play(); }
  await show();
  return {
    leave() {
      if (gone) return;
      gone = true; up?.leave(); up = null; stage.release(); dealFaces(null);
      root.removeEventListener('click', onPress, true); document.removeEventListener('keydown', onKey, true); removeEventListener('error', onFault); removeEventListener('unhandledrejection', onFault);
      delete root.dataset.route; root.innerHTML = '';
    },
  };
}

/** The page by itself. The rest of the game is not fetched, and none of its saves is opened, until the address changes. */
export async function boot() {
  applyPrefs();
  stage.setShot(); addEventListener('resize', stage.setShot); globalThis.__allpolFreeze = stage.freeze;
  director.start(); installPlateErrors();
  const root = document.getElementById('ui-root'), card = root.innerHTML, at = await open(root);
  const press = (e) => { if (e.target.closest?.('a[href], button')) stage.moment('press'); };   // as ui/app.js says it of every button
  document.addEventListener('click', press);
  const leave = () => {
    if (here()) return;
    removeEventListener('hashchange', leave); document.removeEventListener('click', press);
    at.leave(); root.innerHTML = card;
    import('../app.js').then((m) => m.boot()).catch((e) => globalThis.__allpolUpdated?.(e));
  };
  addEventListener('hashchange', leave);
  leave();
}
