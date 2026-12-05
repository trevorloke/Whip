// The title screen: the Peace Tower at night (original SVG), the four party emblems, the opening disclaimer,
// Continue / New / Import, and the game-master switch. No real person's face appears here (ARCH §9.1).
import { S, W, art, esc, prefs, setPref, toast, gmMode } from '../core.js';
import { listSaves, loadGame, importSave } from '../../engine/api.js';
import { titlePoster } from '../kit/scene.js';

let saves = [];
export function render() {
  const T = W()?.templates || {};
  const cont = saves[0];
  return `<section class="ui-title">
    <div class="ui-title-sky">${titlePoster()}</div>
    <div class="ui-title-card">
      <p class="ui-kicker">Ottawa · June 1979</p>
      <h1 class="ui-title-name ui-wordmark">AllPol</h1>
      <p class="ui-title-band">The 31st Parliament · Ottawa</p>
      <p class="ui-title-sub">A forum game of Canadian federal politics. The Clark minority has just been sworn in: 136 seats of 282, six short of a majority. You are one of them.</p>
      <div class="ui-emblems">${['PC', 'LIB', 'NDP', 'SC'].map((p) => art.emblem(p, { size: 64 })).join('')}</div>
      <div class="ui-title-actions">
        ${cont ? `<button type="button" class="ui-btn ui-btn--gold ui-btn--wide" data-action="continue">Continue: ${esc(cont.player || 'your member')}, week ${esc(cont.week ?? cont.savedWeek ?? '')}</button>` : ''}
        <a class="ui-btn ${cont ? '' : 'ui-btn--gold '}ui-btn--wide" href="#zero">New game</a>
        <label class="ui-btn ui-btn--wide ui-file">Import a save (.allpol)<input type="file" accept=".allpol,application/gzip,application/json" data-action="import-file" hidden></label>
      </div>
      <fieldset class="ui-gm-choose"><legend>Game master</legend>
        <p class="ui-gm-status">${prefs.gm === 'desk' ? 'Desk mode is on.' : !S.server?.checked ? 'Checking whether the game master is in…' : S.server.ok ? 'The AI game master is in.' : 'The AI game master is not available right now. You can still play at your desk.'}</p>
        <label><input type="radio" name="gm" value="auto" ${prefs.gm !== 'desk' ? 'checked' : ''} data-action="gm-pref"> <b>AI game master (online)</b><span>Your writing is judged and the world turned by the AI game master. Falls back to the desk when the server is unreachable.</span></label>
        <label><input type="radio" name="gm" value="desk" ${prefs.gm === 'desk' ? 'checked' : ''} data-action="gm-pref"> <b>Desk mode (offline)</b><span>No server: your aide reads your work at half strength and the world turns on its own rules.</span></label>
      </fieldset>
      <details class="ui-disclaimer" open><summary>Before you start</summary><p>${esc(T.disclaimer || 'AllPol is alternate-history fiction.')}</p><p>${esc(T.privacy || '')}</p></details>
      <p class="ui-title-foot"><a href="#settings">Settings, credits and privacy</a> · <a href="../">The Whip</a></p>
    </div>
  </section>`;
}
export async function mount(root) {
  try { const l = await listSaves(); if (l.length !== saves.length || (l[0] && l[0].week !== saves[0]?.week)) { saves = l; S.render(); } } catch { /* no storage */ }
  const f = root.querySelector('input[data-action="import-file"]');
  f?.addEventListener('change', async () => {
    const file = f.files?.[0];
    if (!file) return;
    try { S.game = await importSave(S.world, file, { gmMode: gmMode(), now: () => new Date().toISOString() }); S.wireGame(); await S.game.save('auto'); toast('Save imported.'); location.hash = '#index'; } catch (e) { toast(`That file did not load: ${esc(e.message)}`, { kind: 'error' }); }
  });
}
export async function onAction(act, el) {
  if (act === 'continue') {
    try { S.game = await loadGame(S.world, saves[0].slot, { gmMode: gmMode(), now: () => new Date().toISOString() }); S.wireGame(); location.hash = '#index'; } catch (e) { toast(`Could not load: ${esc(e.message)}`, { kind: 'error' }); }
    return true;
  }
  if (act === 'gm-pref') { await S.switchGm(el.value); return true; }
  return false;
}
