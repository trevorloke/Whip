// The title screen and the Home menu (owner feedback 7 Dec: "Home menu: export, save, restart, or kill off the
// character and continue the storyline with a new character"): the Peace Tower at night (original SVG), the four
// party emblems, the opening disclaimer, the saves in this browser (newest first, each with Load and Delete), and,
// while a game is open, the way back to it with save, export, restart and a new character. No real person's face
// appears here (ARCH §9.1). The game-master mode lives in Settings only.
import { S, W, art, esc, toast, gmMode, longIso } from '../core.js';
import { listSaves, loadGame, importSave, deleteSave } from '../../engine/api.js';
import { POSITION_CARDS } from '../../engine/life.js';
import { titlePoster } from '../kit/scene.js';
import { exportSave } from './week.js';
import { confirmDialog } from '../kit/dialog.js';

let saves = [];
let sig = '';
// what the card is asking: a new game over an autosave (confirm), or which way the character leaves
const ask = { fresh: false, leave: false };

/** Arriving at the title from elsewhere: nothing half-asked is left open. */
export function enter() { ask.fresh = false; ask.leave = false; }
const opts = () => ({ gmMode: gmMode(), now: () => new Date().toISOString() });
const savedWhen = (iso) => { try { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-CA', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
const posLabel = (x) => (x.position === 'media' ? `${POSITION_CARDS.media.label}${W()?.outletById?.[x.outlet]?.name ? `, ${W().outletById[x.outlet].name}` : ''}` : `${POSITION_CARDS[x.position || 'mp']?.label || 'Member of Parliament'}${x.party ? ` (${x.party === 'LIB' ? 'Liberal' : x.party})` : ''}`);
const gameDate = (x) => (x.date ? longIso(x.date) : `week ${x.week ?? ''}`);

function saveList() {
  if (!saves.length) return '';
  const live = S.game?.slot;
  return `<section class="ui-savelist" aria-label="Saved games"><h2>Saved games</h2><ul>${saves.map((x) => `<li class="${S.game && x.slot === live ? 'is-open' : ''}" data-slot="${esc(x.slot)}"><div><b>${esc(x.player || 'A character')}</b><span>${esc(posLabel(x))}</span><span>${esc(gameDate(x))}${x.savedAt ? ` · saved ${esc(savedWhen(x.savedAt))}` : ''}${S.game && x.slot === live ? ' · open now' : ''}</span><span class="ui-dim">${esc(slotKind(x.slot))}</span></div>
    <div class="ui-savelist-acts"><button type="button" class="ui-btn ui-btn--small" data-action="title-load" data-slot="${esc(x.slot)}">Load</button><button type="button" class="ui-btn ui-btn--small" data-action="title-delete" data-slot="${esc(x.slot)}" aria-label="Delete the save of ${esc(x.player || 'this character')}">Delete</button></div></li>`).join('')}</ul></section>`;
}
function homeMenu() {
  const p = S.game.state.player;
  return `<section class="ui-homemenu" aria-label="Home menu"><h2>Home menu</h2>
    <a class="ui-btn ui-btn--gold ui-btn--wide" href="#index" data-home="back">Back to the game: ${esc(p.name)}</a>
    <div class="ui-homemenu-row"><button type="button" class="ui-btn" data-action="save-slot">Save</button><button type="button" class="ui-btn" data-action="export-save">Export</button><button type="button" class="ui-btn" data-action="new-game">Restart</button></div>
    ${S.game.state.ending ? `<a class="ui-btn ui-btn--wide" href="#end">${esc(p.name)}'s story has ended: choose who goes on</a>`
    : ask.leave ? `<div class="ui-homemenu-leave"><p>${esc(p.name)} leaves the stage; the world goes on, and a new character picks up the story.</p><button type="button" class="ui-btn" data-action="game-successor" data-mode="retire">Retire ${esc(p.name)}</button><button type="button" class="ui-btn" data-action="game-successor" data-mode="death">Kill off ${esc(p.name)}</button><button type="button" class="ui-btn ui-btn--small" data-action="home-leave">Not now</button></div>`
    : '<button type="button" class="ui-btn ui-btn--wide" data-action="home-leave">Retire or kill off and continue with a new character</button>'}
  </section>`;
}
function freshAsk() {
  const auto = saves.find((x) => x.slot === 'auto') || (S.game ? { player: S.game.state.player.name } : null);
  return `<div class="ui-newgame-ask" role="alertdialog" aria-label="Start a new game?"><p><b>Start a new game?</b> ${esc(auto?.player || 'Your game')} stays in the list of saved games, under its own name and date: nothing is written over.</p>
    <div class="ui-homemenu-row"><button type="button" class="ui-btn ui-btn--gold" data-action="new-game-go">Start a new game</button><button type="button" class="ui-btn" data-action="new-game-export">Export it first</button><button type="button" class="ui-btn ui-btn--small" data-action="new-game-cancel">Cancel</button></div></div>`;
}
export function render() {
  const T = W()?.templates || {};
  const cont = saves[0];
  const inGame = !!S.game;
  return `<section class="ui-title">
    <div class="ui-title-sky">${titlePoster()}</div>
    <div class="ui-title-card">
      <p class="ui-kicker">Ottawa · June 1979</p>
      <h1 class="ui-title-name ui-wordmark">AllPol</h1>
      <p class="ui-title-band">The 31st Parliament · Ottawa</p>
      <p class="ui-title-sub">A forum game of Canadian federal politics. The Clark minority has just been sworn in: 136 seats of 282, six short of a majority. Join them in the House, the Gallery, the back rooms or back home.</p>
      <div class="ui-emblems">${['PC', 'LIB', 'NDP', 'SC'].map((p) => art.emblem(p, { size: 64 })).join('')}</div>
      ${inGame ? homeMenu() : ''}
      <div class="ui-title-actions">
        ${!inGame && cont ? `<button type="button" class="ui-btn ui-btn--gold ui-btn--wide" data-action="continue">Continue: ${esc(cont.player || 'your character')}, ${esc(gameDate(cont))}</button>` : ''}
        ${ask.fresh ? freshAsk() : `<button type="button" class="ui-btn ${cont || inGame ? '' : 'ui-btn--gold '}ui-btn--wide" data-action="new-game">New game</button>`}
        <label class="ui-btn ui-btn--wide ui-file">Import a save (.allpol)<input type="file" accept=".allpol,application/gzip,application/json" data-action="import-file" hidden></label>
      </div>
      ${saveList()}
      <details class="ui-disclaimer"${saves.length || inGame ? '' : ' open'}><summary>Before you start</summary><p>${esc(T.disclaimer || 'AllPol is a work of fiction.')}</p><p>${esc(T.privacy || '')}</p></details>
      <p class="ui-title-foot"><a href="#settings">Settings, credits and privacy</a> · <a href="../">The Whip</a></p>
    </div>
  </section>`;
}
async function relist() {
  try {
    const l = await listSaves();
    const k = JSON.stringify(l.map((x) => [x.slot, x.savedAt, x.week]));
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
      const game = await importSave(S.world, file, opts());
      // an imported game gets a slot of its own: it never writes over the autosave of another game
      game.slot = `imported-${Date.now().toString(36)}`;
      S.game = game; S.wireGame(); await S.game.save(); toast('Save imported.'); location.hash = '#index';
    } catch (e) { toast(/not a save/.test(e?.message || '') ? 'That file is not an AllPol save. Choose a .allpol file made with Export.' : 'That save could not be opened. It may be damaged or from a newer version of the game.', { kind: 'error' }); }
    f.value = '';
  });
}
/** Which kind of save a slot is, so two saves of one character can be told apart. */
const slotKind = (slot) => (slot === 'auto' ? 'Autosave' : /^imported-/.test(slot) ? 'Imported' : /^saved-/.test(slot) ? 'Autosave, set aside when a new game began' : 'Saved by you');
/** Load a slot as the game (the open game is saved first). */
export async function loadSlot(slot) {
  try {
    await S.game?.flushAutosave?.();
    S.game = await loadGame(S.world, slot, opts());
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
      else { const auto = saves.find((x) => x.slot === 'auto'); if (auto) { const keep = S.game; S.game = await loadGame(S.world, 'auto', opts()); try { await exportSave(); } finally { S.game = keep; } } }
      toast('Exported. Now start the new game when you are ready.');
    } catch (e) { toast(`Export failed: ${esc(e.message)}`, { kind: 'error' }); }
    return true;
  }
  if (act === 'home-leave') { ask.leave = !ask.leave; S.keepScroll = true; S.render(); return true; }
  return false;
}
