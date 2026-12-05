// The title screen: the Peace Tower at night (original SVG), the four party emblems, the opening disclaimer,
// Continue / New / Import, and the game-master switch. No real person's face appears here (ARCH §9.1).
import { S, W, art, esc, prefs, setPref, toast, gmMode } from '../core.js';
import { listSaves, loadGame, importSave } from '../../engine/api.js';

let saves = [];
export function render() {
  const T = W()?.templates || {};
  const cont = saves[0];
  return `<section class="ui-title">
    <div class="ui-title-sky" aria-hidden="true">${tower()}</div>
    <div class="ui-title-card">
      <p class="ui-kicker">Ottawa · June 1979</p>
      <h1 class="ui-title-name">AllPol</h1>
      <p class="ui-title-sub">A forum game of Canadian federal politics. The Clark minority has just been sworn in: 136 seats of 282, six short of a majority. You are one of them.</p>
      <div class="ui-emblems">${['PC', 'LIB', 'NDP', 'SC'].map((p) => art.emblem(p, { size: 72 })).join('')}</div>
      <div class="ui-title-actions">
        ${cont ? `<button type="button" class="ap-btn ap-btn--gold ap-btn--wide" data-action="continue">Continue: ${esc(cont.player || 'your member')}, week ${esc(cont.week ?? cont.savedWeek ?? '')}</button>` : ''}
        <a class="ap-btn ${cont ? '' : 'ap-btn--gold '}ap-btn--wide" href="#zero">New game</a>
        <label class="ap-btn ap-btn--wide ui-file">Import a save (.allpol)<input type="file" accept=".allpol,application/gzip,application/json" data-action="import-file" hidden></label>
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
function tower() {
  // An original silhouette of a Gothic clock tower over a parliament roofline, with stars. Not a photo, no faces.
  const stars = Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 97) % 800}" cy="${(i * 53) % 260}" r="${(i % 3) * 0.5 + 0.6}" fill="#f6d27a" opacity="${0.3 + (i % 5) / 8}"/>`).join('');
  return `<svg viewBox="0 0 800 420" preserveAspectRatio="xMidYMax slice" role="img" aria-label="A clock tower over a parliament roofline at night"><defs><linearGradient id="ui-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0e15"/><stop offset="1" stop-color="#1d2433"/></linearGradient></defs><rect width="800" height="420" fill="url(#ui-sky)"/>${stars}<circle cx="640" cy="80" r="26" fill="#efe3c2" opacity=".85"/><circle cx="650" cy="74" r="24" fill="#141a26"/>
  <g fill="#0a0d13"><path d="M0 420 V330 h60 v-20 h20 v20 h80 v-30 l20 -20 l20 20 v30 h70 V300 h30 V420 Z"/><path d="M800 420 V330 h-60 v-20 h-20 v20 h-80 v-30 l-20 -20 l-20 20 v30 h-70 V300 h-30 V420 Z"/>
  <path d="M370 420 V170 h-8 v-20 h8 v-30 l30 -40 l30 40 v30 h8 v20 h-8 V420 Z"/><path d="M386 80 L400 20 L414 80 Z"/></g>
  <circle cx="400" cy="150" r="13" fill="#e3b54a" opacity=".9"/><path d="M400 150 v-9 M400 150 h6" stroke="#0a0d13" stroke-width="2"/>
  ${[200, 230, 260, 540, 570, 600].map((x) => `<rect x="${x}" y="345" width="8" height="14" fill="#e3b54a" opacity=".55"/>`).join('')}${[380, 392, 404, 416].map((x) => `<rect x="${x}" y="200" width="5" height="12" fill="#e3b54a" opacity=".45"/>`).join('')}</svg>`;
}
