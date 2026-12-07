// Settings, saves, credits and privacy. Viewer conveniences (motion, look) live in this browser only; the
// game master mode and the session-zero dials live with the save. Credits are read from assets/CREDITS.md.
import { S, g, st, W, art, esc, prefs, setPref, toast, touch, weekOfLabel, gmMode, gmLabel } from '../core.js';
import { listSaves, loadGame, importSave } from '../../engine/api.js';
import { exportSave } from './week.js';
import { ui as forumUi } from '../forum/store.js';
import { setSignature } from '../forum/people.js';

let saves = null;
let credits = null;

export function render() {
  const s = st();
  const T = W()?.templates || {};
  const radio = (name, val, label, cur) => `<label class="ui-opt${cur === val ? ' is-on' : ''}"><input type="radio" name="${name}" value="${val}" data-pref="${name}" ${cur === val ? 'checked' : ''}><b>${esc(label)}</b></label>`;
  const gs = s ? g().gmStatus() : null;
  const gm = gs ? (gs.want === 'desk' ? 'desk' : 'auto') : (prefs.gm === 'desk' ? 'desk' : 'auto');
  const L = gs ? gmLabel(gs) : null;
  const server = S.server;
  const statusLine = gm === 'desk' ? 'You are playing at your desk. Nothing is sent to the server.'
    : L ? (L.online ? `The AI game master is in.${gs.ink?.cap ? ` GM ink left today: ${Math.round(100 * gs.ink.centsLeft / gs.ink.cap)}%.` : ''}` : `${L.long.replace(/^Desk mode · /, 'Right now ').replace(/^./, (c) => c.toUpperCase())}; the week goes on at your desk, and the game tries again every few minutes.`)
    : server?.checked ? (server.ok ? 'The AI game master is in.' : 'The AI game master is not available right now; a new game starts at the desk.') : 'Checking the game master…';
  return `<section class="ui-settings"><header class="ui-pagehead"><p class="ui-kicker"><a href="${s ? '#index' : '#title'}">‹ ${s ? 'The forum' : 'Title'}</a></p><h1>Settings</h1></header>
  <div class="ui-grid2">
  <fieldset class="ui-fs"><legend>Game master</legend>${radio('gm', 'auto', 'AI game master', gm)}${radio('gm', 'desk', 'Desk mode', gm)}<p class="ui-gm-status" data-gm-status>${esc(statusLine)}</p>${gm !== 'desk' ? '<button type="button" class="ui-btn ui-btn--small" data-action="gm-recheck">Check again</button>' : ''}<p class="ui-help">The AI game master (Claude) judges your writing, plays the people you talk to and writes the week's news. Desk mode needs no server: your aide reads your writing at half strength and never calls it a flop. When the AI cannot answer (the server is down or today's GM ink is used up), that piece goes to the desk and the game carries on.</p></fieldset>
  <fieldset class="ui-fs"><legend>Motion</legend>${radio('motion', 'system', 'Follow my system setting', prefs.motion)}${radio('motion', 'reduce', 'Reduce motion', prefs.motion)}${radio('motion', 'full', 'Full animation', prefs.motion)}</fieldset>
  <fieldset class="ui-fs"><legend>Look</legend>${radio('theme', 'poster', 'Parliament Hill poster (warm paper)', prefs.theme)}${radio('theme', 'night', 'Night sitting (the same poster after dark)', prefs.theme)}<p class="ui-help">Everyone in AllPol is drawn, never photographed.</p></fieldset>
  </div>
  ${s ? `<section class="ui-panel ui-gamemenu"><h2>Your game</h2><p class="ui-help">The game never ends on its own: elections come and go and the story runs on. Only a death hands it to someone new, unless you choose to.</p>
  <div class="ui-tray-acts"><button type="button" class="ui-btn ui-btn--gold" data-action="save-slot">Save</button><button type="button" class="ui-btn" data-action="export-save">Export save file</button><button type="button" class="ui-btn" data-action="game-restart">Restart (new game)</button></div>
  <div class="ui-tray-acts"><button type="button" class="ui-btn" data-action="game-successor" data-mode="retire">Retire ${esc(s.player.name)} and continue with a new character</button><button type="button" class="ui-btn" data-action="game-successor" data-mode="death">Kill off ${esc(s.player.name)} and continue with a new character</button></div>
  <p class="ui-help">A new character joins the same world: the same Parliament, parties, people and papers. ${esc(s.player.name)}'s seat, if any, goes to a by-election.</p></section>` : ''}
  ${s ? `<section class="ui-panel"><h2>Your forum signature</h2><p class="ui-help">Shown under every post you make, after your career lines. Up to 300 characters; **bold**, *italic* and new lines work.</p><label class="ui-field"><span>Signature</span><textarea rows="3" maxlength="300" data-sig>${esc(forumUi().sig || '')}</textarea></label><button type="button" class="ui-btn ui-btn--small ui-btn--gold" data-action="save-sig">Save signature</button></section>` : ''}
  <section class="ui-panel"><h2>Saves</h2>${saves ? (saves.length ? `<ul class="ui-saves">${saves.map((x) => `<li><b>${esc(x.player || 'A member')}</b> · week ${esc(x.week)} · ${esc(x.slot)}${x.savedAt ? ` · ${esc(String(x.savedAt).slice(0, 16).replace('T', ' '))}` : ''}<button type="button" class="ui-btn ui-btn--small" data-action="load-slot" data-slot="${esc(x.slot)}">Load</button></li>`).join('')}</ul>` : '<p class="ui-dim">No saves in this browser.</p>') : '<p class="ui-dim">Reading saves…</p>'}
  <div class="ui-tray-acts">${s ? `<button type="button" class="ui-btn" data-action="save-slot">Save to a new slot</button><button type="button" class="ui-btn" data-action="export-save">Export a file (.allpol)</button>` : ''}<label class="ui-btn ui-file">Import a file<input type="file" accept=".allpol,application/gzip,application/json" data-import hidden></label></div>
  <p class="ui-help">Saves live in this browser (IndexedDB). Export a file to move a game to another device.</p></section>
  ${s ? `<section class="ui-panel"><h2>Session zero</h2><p>Set at the start of the game; they bind the game master.</p><dl class="ui-dl"><dt>Corruption</dt><dd>${esc(s.settings.content?.corruption)}</dd><dt>Satire</dt><dd>${esc(s.settings.content?.satire)}</dd><dt>Deaths on screen</dt><dd>${s.settings.content?.onScreenDeath ? 'yes' : 'no'}</dd><dt>Historical deaths</dt><dd>${s.settings.historicalDeaths ? 'yes' : 'no'}</dd><dt>Your character can die</dt><dd>${s.settings.playerDeath ? 'yes' : 'no'}</dd><dt>Director</dt><dd>${esc(String(s.settings.director).replace('_', ' '))}</dd></dl></section>` : ''}
  <section class="ui-panel"><h2>About AllPol</h2><p>${esc(T.disclaimer || 'AllPol is a work of fiction.')}</p><h3>Privacy</h3><p>${esc(T.privacy || 'Your game is stored in this browser. With the AI game master, your writing is sent to the game server to be judged.')}</p></section>
  <section class="ui-panel ui-credits"><h2>Credits</h2>${credits ? credits : '<p class="ui-dim">Loading the credits…</p>'}</section></section>`;
}
function md(text) {
  const out = [];
  let list = false;
  for (const line of String(text).split('\n')) {
    const t = line.trim();
    if (!t) { if (list) { out.push('</ul>'); list = false; } continue; }
    const inline = (x) => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/\[(.+?)\]\((https?:[^)]+)\)/g, '$1');
    if (/^#{1,3} /.test(t)) { if (list) { out.push('</ul>'); list = false; } const n = Math.min(4, t.match(/^#+/)[0].length + 1); out.push(`<h${n}>${inline(t.replace(/^#+ /, ''))}</h${n}>`); continue; }
    if (/^[-*] /.test(t)) { if (!list) { out.push('<ul>'); list = true; } out.push(`<li>${inline(t.slice(2))}</li>`); continue; }
    if (/^\|/.test(t)) { out.push(`<p class="ui-dim ui-credit-row">${inline(t.replace(/\|/g, ' ').trim())}</p>`); continue; }
    out.push(`<p>${inline(t)}</p>`);
  }
  if (list) out.push('</ul>');
  return out.join('');
}
export async function mount(root) {
  root.querySelectorAll('input[data-pref]').forEach((i) => i.addEventListener('change', () => {
    const k = i.dataset.pref;
    setPref(k, i.value);
    if (k === 'gm') { S.keepScroll = true; S.switchGm(i.value); return; }
    S.keepScroll = true; S.render();
  }));
  const f = root.querySelector('input[data-import]');
  f?.addEventListener('change', async () => {
    const file = f.files?.[0];
    if (!file) return;
    try { S.game = await importSave(S.world, file, { gmMode: gmMode(), now: () => new Date().toISOString() }); S.wireGame(); await S.game.save('auto'); toast('Save imported.'); location.hash = '#index'; } catch (e) { toast(`That file did not load: ${esc(e.message)}`, { kind: 'error' }); }
  });
  if (!saves) { try { saves = await listSaves(); } catch { saves = []; } S.keepScroll = true; S.render(); return; }
  if (!credits) {
    try { const r = await fetch(new URL('../../assets/CREDITS.md', import.meta.url)); credits = r.ok ? md(await r.text()) : '<p>Credits are in assets/CREDITS.md.</p>'; } catch { credits = '<p>Credits are in assets/CREDITS.md.</p>'; }
    S.keepScroll = true; S.render();
  }
}
export async function onAction(act, el) {
  if (act === 'save-sig') { setSignature(document.querySelector('[data-sig]')?.value || ''); touch(); toast('Signature saved.'); return true; }
  if (act === 'load-slot') {
    try { S.game = await loadGame(S.world, el.dataset.slot, { gmMode: gmMode(), now: () => new Date().toISOString() }); S.wireGame(); touch(); location.hash = '#index'; } catch (e) { toast(`Could not load: ${esc(e.message)}`, { kind: 'error' }); }
    return true;
  }
  if (act === 'game-restart') { if (!confirm('Start a new game? Your current game stays in its autosave until a new one replaces it; export it first to keep it.')) return true; S.successor = null; location.hash = '#zero'; return true; }
  if (act === 'game-successor') {
    const mode = el.dataset.mode === 'death' ? 'death' : 'retire';
    if (!confirm(mode === 'death' ? `${st().player.name} dies. You will read the obituary, then choose who picks up the story. Continue?` : `${st().player.name} retires from public life. You will read the farewell, then choose who picks up the story. Continue?`)) return true;
    // the papers print the obituary (or the farewell) from the record; the new character is chosen from that page
    g().endCharacter(mode); touch(); S.successor = mode; S.creation = null; location.hash = '#end'; return true;
  }
  if (act === 'gm-recheck') { S.keepScroll = true; await S.switchGm('auto'); return true; }
  if (act === 'save-slot') { const slot = `slot-${Date.now().toString(36)}`; await g().save(slot); saves = null; toast(`Saved: ${esc(st().player.name)}, ${esc(weekOfLabel(st().week))}.`); S.keepScroll = true; S.render(); return true; }
  if (act === 'export-save' && S.route.name === 'settings') { await exportSave(); return true; }
  return false;
}
