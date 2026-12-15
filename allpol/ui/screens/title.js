// The title screen and the Home menu (owner feedback 7 Dec: "Home menu: export, save, restart, or kill off the
// character and continue the storyline with a new character"): the Hill at dusk (a picture slot: its drawn cut until
// a picture lands, wide at a desk and tall on a phone), the wordmark and one sentence, the opening disclaimer, the saves in this browser (newest first, each with Load and Delete), and,
// while a game is open, the way back to it with save, export, restart and a new character. No real person's face
// appears here (ARCH §9.1). The game-master mode lives in Settings only.
import { S, W, art, esc, toast, gmMode, longIso } from '../core.js';
import { listSaves, loadGame, importSave, deleteSave } from '../../engine/api.js';
import { POSITION_CARDS } from '../../engine/life.js';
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
const posLabel = (x) => (x.position === 'media' ? `${POSITION_CARDS.media.label}${W()?.outletById?.[x.outlet]?.name ? `, ${W().outletById[x.outlet].name}` : ''}` : `${POSITION_CARDS[x.position || 'mp']?.label || 'Member of Parliament'}${x.party ? `, ${PARTY_NAME[x.party] || art.PARTY?.[x.party]?.name || 'independent'}` : ''}`);
const PARTY_NAME = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic Party', SC: 'Social Credit', OTH: 'independent' };
const gameDate = (x) => (x.date ? longIso(x.date) : `week ${x.week ?? ''}`);

function saveList() {
  if (!saves.length) return '';
  const live = S.game?.slot;
  // each save is a card: a sig (the party's logo on its white square), the name and office, the game date large
  return `<section class="ui-savelist pr-saves" aria-label="Saved games"><h2>Saved games</h2><ul>${saves.map((x) => `<li class="pr-savecard${S.game && x.slot === live ? ' is-open' : ''}" data-slot="${esc(x.slot)}"><span class="pr-savesig">${x.look || x.pid ? art.face({ id: x.pid || `save-${x.slot}`, name: x.player || 'A character', look: x.look || undefined, gender: x.gender, born: x.born || undefined, kind: 'player', party: x.party || null }, { size: 56, frame: 'card' }) : x.party ? art.emblem(x.party, { size: 32 }) : art.icon('quill', { size: 24 })}</span><div class="pr-savetext"><b>${esc(x.player || 'A character')}</b><span>${esc(posLabel(x))}</span><span class="pr-savedate">${esc(gameDate(x))}</span><small>${x.savedAt ? `Saved ${esc(savedWhen(x.savedAt))}` : ''}${S.game && x.slot === live ? `${x.savedAt ? ' · ' : ''}open now` : ''} · ${esc(slotKind(x.slot))}</small></div>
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
/** The Night desk shows the Hill at night on the title, not the pink dusk. */
const night = () => { try { return document.documentElement.dataset.look === 'night'; } catch { return false; } };
/** The world has landed (boot draws the title before it): fill the note that quotes its text, in place. */
export function worldIn() {
  const T = W()?.templates || {};
  for (const el of document.querySelectorAll('.ui-disclaimer [data-t]')) if (T[el.dataset.t]) el.textContent = T[el.dataset.t];
}
export function render() {
  const T = W()?.templates || {};
  const cont = saves[0];
  const inGame = !!S.game;
  return `<section class="ui-title pr-title">
    <div class="pr-title-pic">${night() ? art.plate('hill-night', { className: 'pr-title-wide', ratio: '3:2', sizes: '60vw', eager: true }) + art.plate('hill-night', { className: 'pr-title-tall', ratio: '4:5', sizes: '100vw', eager: true }) : art.plate('title-hill-dusk', { className: 'pr-title-wide', sizes: '60vw', eager: true }) + art.plate('title-hill-dusk-tall', { className: 'pr-title-tall', sizes: '100vw', eager: true })}</div>
    <div class="ui-title-card">
      <h1 class="ui-title-name ui-wordmark">AllPol</h1>
      <p class="ui-title-sub">A forum game of Canadian federal politics from June 1979, when the Clark minority has just been sworn in six seats short of a majority: join them in the House, the Gallery, the back rooms or back home.</p>
      ${inGame ? homeMenu() : ''}
      <div class="ui-title-actions">
        ${!inGame && cont ? `<button type="button" class="ui-btn ui-btn--gold ui-btn--wide" data-action="continue">Continue: ${esc(cont.player || 'your character')}, ${esc(gameDate(cont))}</button>` : ''}
        ${ask.fresh ? freshAsk() : inGame ? '' : `<button type="button" class="ui-btn ${cont ? '' : 'ui-btn--gold '}ui-btn--wide" data-action="new-game">New game</button>`}
        <label class="ui-btn ui-btn--wide ui-file">Import a save (.allpol)<input type="file" accept=".allpol,application/gzip,application/json" data-action="import-file" hidden></label>
      </div>
      ${saveList()}
      <details class="ui-disclaimer"><summary>Before you start</summary><p data-t="disclaimer">${esc(T.disclaimer || 'AllPol is a work of fiction.')}</p><p data-t="privacy">${esc(T.privacy || '')}</p></details>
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
      const game = await importSave(S.world || await S.worldReady, file, opts());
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
