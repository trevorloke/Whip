// The title screen and the Home menu (owner feedback 7 Dec: "Home menu: export, save, restart, or kill off the
// character and continue the storyline with a new character"). The first screen is one photograph on the stage, in the
// season and the hour of the last game played in this browser, over a solid rail: the wordmark, one sentence, the keys
// and the sound key. Below it, on the desk, lie the saves in this browser (newest first, each with Load and Delete) and
// the opening disclaimer. While a game is open the rail carries the way back to it, with save, export, restart and a
// new character, under the picture the player has come from. No real person's face appears here (ARCH §9.1). The
// game-master mode lives in Settings only.
import { S, W, art, esc, toast, gmMode, longIso } from '../core.js';
import { listSaves, loadGame, importSave, deleteSave } from '../../engine/api.js';
import { POSITION_CARDS } from '../../engine/life.js';
import { exportSave } from './week.js';
import { confirmDialog } from '../kit/dialog.js';
import { refine } from '../kit/stage.js';
import { soundWanted, writeSoundPref } from '../kit/soundpref.js';
import { PHASES, SEASONS, seasonOf } from '../kit/clock.js';

let saves = [];
let sig = '';
// what the card is asking: a new game over an autosave (confirm), or which way the character leaves
const ask = { fresh: false, leave: false };

// The light the last game was left in: { slot, phase, season, weather }, kept as the game goes from place to place, so
// that the title's very first paint, before any save is read, already stands in it.
const LIGHT_KEY = 'allpol.light.v1';
let light = (() => { try { const v = JSON.parse(globalThis.localStorage?.getItem(LIGHT_KEY) || 'null'); return v && PHASES.includes(v.phase) && SEASONS.includes(v.season) ? v : null; } catch { return null; } })();
function keepLight(v) {
  light = v;
  try { if (v) globalThis.localStorage?.setItem(LIGHT_KEY, JSON.stringify(v)); else globalThis.localStorage?.removeItem(LIGHT_KEY); } catch { /* private mode */ }
}
globalThis.document?.addEventListener?.('allpol:scene', (e) => {
  const d = e.detail || {};
  if (S.game && d.name !== 'title' && d.phase) keepLight({ slot: S.game.slot || null, phase: d.phase === 'night' ? 'dusk' : d.phase, season: d.season, weather: d.weather });
});
refine('title', () => (!S.game && light ? { phase: light.phase, season: light.season, weather: light.weather } : null));

/** Arriving at the title from elsewhere: nothing half-asked is left open. */
export function enter() { ask.fresh = false; ask.leave = false; }
const opts = () => ({ gmMode: gmMode(), now: () => new Date().toISOString() });
/** When a save was made, on the player's own clock: 28 December 2026, 9:08. */
export const savedWhen = (iso) => { const d = new Date(iso), two = (n) => String(n).padStart(2, '0'); return isNaN(d) ? '' : `${longIso(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`)}, ${d.getHours()}:${two(d.getMinutes())}`; };
const posLabel = (x) => (x.position === 'media' ? `${POSITION_CARDS.media.label}${W()?.outletById?.[x.outlet]?.name ? `, ${W().outletById[x.outlet].name}` : ''}` : `${POSITION_CARDS[x.position || 'mp']?.label || 'Member of Parliament'}${x.party ? `, ${PARTY_NAME[x.party] || art.PARTY?.[x.party]?.name || 'independent'}` : ''}`);
const PARTY_NAME = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic Party', SC: 'Social Credit', OTH: 'independent' };
export const gameDate = (x) => (x.date ? longIso(x.date) : `week ${x.week ?? ''}`);

function saveList() {
  if (!saves.length) return '';
  const live = S.game?.slot;
  // each save is a card: a sig (the party's logo on its white square), the name and office, the game date large
  return `<section class="ui-savelist pr-saves" id="saved-games" aria-label="Saved games"><h2 tabindex="-1">Saved games</h2><ul>${saves.map((x) => `<li class="pr-savecard${S.game && x.slot === live ? ' is-open' : ''}" data-slot="${esc(x.slot)}"><span class="pr-savesig">${x.look || x.pid ? art.face({ id: x.pid || `save-${x.slot}`, name: x.player || 'A character', look: x.look || undefined, gender: x.gender, born: x.born || undefined, kind: 'player', party: x.party || null }, { size: 56, frame: 'card' }) : x.party ? art.emblem(x.party, { size: 32 }) : art.icon('quill', { size: 24 })}</span><div class="pr-savetext"><b>${esc(x.player || 'A character')}</b><span>${esc(posLabel(x))}</span><span class="pr-savedate">${esc(gameDate(x))}</span><small>${x.savedAt ? `Saved ${esc(savedWhen(x.savedAt))}` : ''}${S.game && x.slot === live ? `${x.savedAt ? ' · ' : ''}open now` : ''} · ${esc(slotKind(x.slot))}</small></div>
    <div class="ui-savelist-acts"><button type="button" class="ui-btn ui-btn--small ui-btn--ink" data-action="title-load" data-slot="${esc(x.slot)}">Load</button><button type="button" class="ui-btn ui-btn--small pr-btn-danger" data-action="title-delete" data-slot="${esc(x.slot)}" aria-label="Delete the save of ${esc(x.player || 'this character')}">Delete</button></div></li>`).join('')}</ul></section>`;
}
function homeMenu() {
  const p = S.game.state.player;
  return `<section class="ui-homemenu pr-homemenu" aria-label="Home menu"><h2>Home menu</h2>
    <a class="ui-btn ui-btn--gold ui-btn--wide" href="#index" data-home="back">Back to the game: ${esc(p.name)}</a>
    <div class="ui-homemenu-row"><button type="button" class="ui-btn" data-action="save-slot">Save</button><button type="button" class="ui-btn" data-action="export-save">Export</button><button type="button" class="ui-btn" data-action="new-game">New game (Restart)</button></div>
    ${S.game.state.ending ? `<a class="ui-btn ui-btn--wide" href="#end">${esc(p.name)}'s story has ended: choose who goes on</a>`
    : ask.leave ? `<div class="ui-homemenu-leave pr-leave"><p>${esc(p.name)} leaves the stage; the world goes on, and a new character picks up the story.</p><div class="pr-leave-cards"><div class="pr-leave-card g-stock stock--bond"><h3>Retire</h3><p>A farewell in the papers; ${esc(p.name)} goes home.</p><button type="button" class="ui-btn ui-btn--ink" data-action="game-successor" data-mode="retire">Retire ${esc(p.name)}</button></div><div class="pr-leave-card g-stock stock--bond"><h3>Kill off</h3><p>An obituary; the story passes to someone new.</p><button type="button" class="ui-btn pr-btn-danger" data-action="game-successor" data-mode="death">Kill off ${esc(p.name)}</button></div></div><button type="button" class="pr-textkey" data-action="home-leave">Not now</button></div>`
    : '<button type="button" class="ui-btn ui-btn--wide" data-action="home-leave">Retire or kill off and continue with a new character</button>'}
  </section>`;
}
function freshAsk() {
  const auto = saves.find((x) => x.slot === 'auto') || (S.game ? { player: S.game.state.player.name } : null);
  return `<div class="pr-dialog-veil pr-dialog-veil--inline"><div class="ui-newgame-ask pr-dialog g-stock stock--bond" role="alertdialog" aria-modal="true" aria-labelledby="newgame-t" tabindex="-1"><p class="pr-dialog-k">Memorandum <span>· the Home menu</span></p><h2 id="newgame-t">Start a new game?</h2><div class="pr-dialog-body"><p>${esc(auto?.player || 'Your game')} stays in the list of saved games, under its own name and date: nothing is written over.</p></div>
    <div class="pr-dialog-keys"><button type="button" class="ui-btn ui-btn--small" data-action="new-game-cancel">Cancel</button><button type="button" class="ui-btn" data-action="new-game-export">Export it first</button><button type="button" class="ui-btn ui-btn--ink" data-action="new-game-go">Start a new game</button></div></div></div>`;
}
/** The world has landed (boot draws the title before it): fill the note that quotes its text, in place. */
export function worldIn() {
  const T = W()?.templates || {};
  for (const el of document.querySelectorAll('.ui-disclaimer [data-t]')) if (T[el.dataset.t]) el.textContent = T[el.dataset.t];
}
/** The title is a whole page of its own (ui/app.js): its first screen is the photograph and the rail under it. */
export const whole = true;
/** The sound key: it works on the stored preference alone, so it is there, and true, from the first paint. */
export function soundKey() {
  const on = soundWanted();
  return `<button type="button" class="ui-btn pr-soundkey" role="switch" aria-checked="${on}" data-sound="key" data-action="sound-key">Sound <b>${on ? 'on' : 'off'}</b></button>`;
}
export function render() {
  const T = W()?.templates || {};
  const cont = saves[0];
  const inGame = !!S.game;
  // the window: the shot stands behind it, and no word is ever over it. The Home menu of an open game keeps the
  // picture the player has come from.
  return `<section class="ui-title pr-title${inGame ? ' is-home' : ''}" data-rise>
    <div class="pr-title-first">
      <div class="pr-title-window" data-shot-full="${inGame ? 'keep' : 'title'}" aria-hidden="true"></div>
      <div class="pr-title-rail g-rail"><div class="pr-title-rail-in">
        <div class="pr-title-lead">
          <h1 class="ui-title-name ui-wordmark">AllPol</h1>
          <p class="ui-title-sub">A forum game of Canadian federal politics from June 1979, when the Clark minority has just been sworn in six seats short of a majority: join them in the House, the Gallery, the back rooms or back home.</p>
        </div>
        <div class="ui-title-actions pr-title-keys">
          ${inGame ? homeMenu() : `${cont ? `<button type="button" class="ui-btn ui-btn--gold ui-btn--wide" data-action="continue">Continue: ${esc(cont.player || 'your character')}, ${esc(gameDate(cont))}</button>` : ''}<button type="button" class="ui-btn ${cont ? '' : 'ui-btn--gold '}ui-btn--wide" data-action="new-game">New game</button>`}
          <label class="ui-btn ui-btn--wide ui-file">Import a save<input type="file" accept=".allpol,application/gzip,application/json" data-action="import-file" hidden></label>
        </div>
        <div class="pr-title-small">${soundKey()}${saves.length ? `<button type="button" class="pr-railkey" data-action="title-saves">Saved games (${saves.length})</button>` : ''}<a class="pr-railkey" href="#settings">Settings</a></div>
      </div></div>
    </div>
    <div class="m-desk"><i class="m-leather" aria-hidden="true"></i><div class="ui-title-card m-sheet g-sheet">
      ${saveList()}
      <details class="ui-disclaimer"><summary>Before you start</summary><p data-t="disclaimer">${esc(T.disclaimer || 'AllPol is a work of fiction.')}</p><p data-t="privacy">${esc(T.privacy || '')}</p></details>
      <p class="ui-title-foot"><a href="#settings">Settings, credits and privacy</a> · <a href="../">The Whip</a></p>
    </div></div>
    ${ask.fresh ? freshAsk() : ''}
  </section>`;
}
async function relist() {
  try {
    const l = await listSaves();
    const k = JSON.stringify(l.map((x) => [x.slot, x.savedAt, x.week]));
    // the light is the light of a save that is still here; one kept before there was any says at least its season
    if (!S.game && l.length && !l.some((x) => x.slot === light?.slot)) keepLight({ slot: l[0].slot, phase: 'morning', season: seasonOf(l[0].date), weather: 'clear' });
    else if (!S.game && !l.length && light) keepLight(null);
    if (k !== sig) { sig = k; saves = l; S.keepScroll = true; S.render(); }
  } catch { /* no storage */ }
}
export async function mount(root) {
  await relist();
  const f = root.querySelector('input[data-action="import-file"]');
  f?.addEventListener('change', async () => {
    const file = f.files?.[0];
    if (!file) return;
    try {
      await S.game?.flushAutosave?.();
      const game = await importSave(S.world || await S.worldReady, file, opts());
      // an imported game gets a slot of its own: it never writes over the autosave of another game
      game.slot = `imported-${Date.now().toString(36)}`;
      S.game = game; S.wireGame(); await S.game.save(); toast('Save imported.'); location.hash = '#index';
    } catch (e) { toast(/not a save/.test(e?.message || '') ? 'That file is not an AllPol save. Choose a .allpol file made with Export.' : 'That save could not be opened. It may be damaged or from a newer version of the game.', { kind: 'error' }); }
    f.value = '';
  });
}
/** Which kind of save a slot is, so two saves of one character can be told apart. */
export const slotKind = (slot) => (slot === 'auto' ? 'Autosave' : /^imported-/.test(slot) ? 'Imported' : /^saved-/.test(slot) ? 'Autosave, set aside when a new game began' : 'Saved by you');
/** Load a slot as the game (the open game is saved first). */
export async function loadSlot(slot) {
  try {
    await S.game?.flushAutosave?.();
    S.game = await loadGame(S.world || await S.worldReady, slot, opts());
    S.wireGame(); location.hash = '#index';
  } catch (e) { toast(/not a save/.test(e?.message || '') ? 'That saved game is damaged and cannot be opened. You can delete it from the list.' : `Could not load: ${esc(e.message)}`, { kind: 'error' }); }
}
/** Leave the open game (saved first) for a blank builder; a new game's start moves the autosave aside (create.js). */
async function newGame() {
  ask.fresh = false;
  if (S.game) { await S.game.flushAutosave(true); }
  S.game = null; S.wireGame();
  location.hash = '#new';
}
export async function onAction(act, el) {
  if (act === 'sound-key') {
    // one key for both: it switches everything off, or everything on (Settings has the two apart)
    const on = !soundWanted();
    writeSoundPref({ music: on, sound: on });
    el.setAttribute('aria-checked', String(on)); const b = el.querySelector('b'); if (b) b.textContent = on ? 'on' : 'off';
    return true;
  }
  if (act === 'title-saves') { const s = document.getElementById('saved-games'); s?.scrollIntoView({ block: 'start', behavior: document.documentElement.classList.contains('is-reduced') ? 'auto' : 'smooth' }); s?.querySelector('h2')?.focus({ preventScroll: true }); return true; }
  if (act === 'continue') { if (saves[0]) await loadSlot(saves[0].slot); return true; }
  if (act === 'title-load') { await loadSlot(el.dataset.slot); return true; }
  if (act === 'title-delete') {
    const x = saves.find((y) => y.slot === el.dataset.slot);
    if (!x || !(await confirmDialog({ title: 'Delete this save?', body: `The save of ${x.player || 'this character'} (${gameDate(x)}) will be gone for good. Export it first to keep a copy.`, confirm: 'Delete the save', cancel: 'Keep it', danger: true }))) return true;
    if (S.game && S.game.slot === x.slot) { toast('That game is open now: go back to it, or start another, before deleting its save.', { kind: 'warn' }); return true; }
    await deleteSave(x.slot); sig = ''; toast('Save deleted.'); await relist(); return true;
  }
  if (act === 'new-game') {
    // a game in this browser is never lost by accident: ask, and offer to export it first
    if (saves.some((x) => x.slot === 'auto') || S.game) { if (S.route.name !== 'title') { location.hash = '#title'; await new Promise((r) => setTimeout(r, 0)); } ask.fresh = true; S.keepScroll = true; S.render(); return true; }
    await newGame(); return true;
  }
  if (act === 'new-game-go') { await newGame(); return true; }
  if (act === 'new-game-cancel') { ask.fresh = false; S.keepScroll = true; S.render(); return true; }
  if (act === 'new-game-export') {
    try {
      if (S.game) await exportSave();
      else { const auto = saves.find((x) => x.slot === 'auto'); if (auto) { const keep = S.game; S.game = await loadGame(S.world || await S.worldReady, 'auto', opts()); try { await exportSave(); } finally { S.game = keep; } } }
      toast('Exported. Now start the new game when you are ready.');
    } catch (e) { toast(`Export failed: ${esc(e.message)}`, { kind: 'error' }); }
    return true;
  }
  if (act === 'home-leave') { ask.leave = !ask.leave; S.keepScroll = true; S.render(); return true; }
  return false;
}
