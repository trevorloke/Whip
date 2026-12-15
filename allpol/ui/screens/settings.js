// Settings, saves, credits and privacy. Viewer conveniences (motion, look) live in this browser only; the
// game master mode and the session-zero dials live with the save. Credits are read from assets/CREDITS.md.
import { S, g, st, W, art, esc, prefs, setPref, toast, touch, weekOfLabel, gmMode, gmLabel } from '../core.js';
import { listSaves, importSave } from '../../engine/api.js';
import { loadSlot } from './title.js';
import { exportSave } from './week.js';
import { ui as forumUi } from '../forum/store.js';
import { setSignature } from '../forum/people.js';
import { confirmDialog } from '../kit/dialog.js';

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
  <div class="pr-settings-cols">
  <div class="pr-settings-col" data-col="game"><h2 class="pr-settings-h">The game</h2>
  <fieldset class="ui-fs"><legend>Game master</legend>${radio('gm', 'auto', 'AI game master', gm)}${radio('gm', 'desk', 'Desk mode', gm)}<p class="ui-gm-status" data-gm-status>${esc(statusLine)}</p>${gm !== 'desk' ? '<button type="button" class="ui-btn ui-btn--small" data-action="gm-recheck">Check again</button>' : ''}<p class="ui-help">The AI game master judges your writing, plays the people you talk to and writes the week's news. Desk mode needs no server: your aide reads your writing at half strength and never calls it a flop. When the AI cannot answer (the server is down or today's GM ink is used up), that piece goes to the desk and the game carries on.</p></fieldset>
  ${s ? `<section class="ui-panel ui-gamemenu"><h2>Your game</h2><p class="ui-help">Save, export, restart, or retire or kill off ${esc(s.player.name)} and go on with a new character: all in the Home menu. The game never ends on its own; only a death hands it to someone new, unless you choose to.</p><a class="ui-btn ui-btn--gold" href="#title">Open the Home menu</a></section>` : ''}
  ${s ? `<section class="ui-panel"><h2>Your forum signature</h2><p class="ui-help">Shown under every post you make, after your career lines. Up to 300 characters; **bold**, *italic* and new lines work.</p><label class="ui-field"><span>Signature</span><textarea rows="3" maxlength="300" data-sig>${esc(forumUi().sig || '')}</textarea></label><button type="button" class="ui-btn ui-btn--small ui-btn--gold" data-action="save-sig">Save signature</button></section>` : ''}
  </div><div class="pr-settings-col" data-col="look"><h2 class="pr-settings-h">The look</h2>
  <fieldset class="ui-fs"><legend>Look</legend>${radio('theme', 'poster', 'Day edition (ink on warm paper)', prefs.theme)}${radio('theme', 'night', 'Night desk (the same sheet under a lamp)', prefs.theme)}<p class="ui-help">Everyone in AllPol is drawn, never photographed.</p></fieldset>
  <div class="pr-looksample" aria-hidden="true"><div class="pr-ls pr-ls--day"><b>Day edition</b><span>Ink on warm paper.</span><i>End the turn</i></div><div class="pr-ls pr-ls--night"><b>Night desk</b><span>The same sheet under a lamp.</span><i>End the turn</i></div></div>
  <fieldset class="ui-fs"><legend>Motion</legend>${radio('motion', 'system', 'Follow my system setting', prefs.motion)}${radio('motion', 'reduce', 'Reduce motion', prefs.motion)}${radio('motion', 'full', 'Full animation', prefs.motion)}</fieldset>
  ${s ? `<section class="ui-panel ui-tone"><h2>The tone of the papers</h2><p class="ui-help">How sharp the papers are and how busy the news. Change them whenever you like.</p>
  <fieldset class="ui-fs"><legend>Satire in the papers</legend>${['dry', 'sharp', 'savage'].map((v) => `<label class="ui-opt${(s.settings.content?.satire || 'sharp') === v ? ' is-on' : ''}"><input type="radio" name="tone-satire" value="${v}" data-tone="satire" ${(s.settings.content?.satire || 'sharp') === v ? 'checked' : ''}><b>${v}</b></label>`).join('')}</fieldset>
  <fieldset class="ui-fs"><legend>How busy the news is</legend>${[['front_page', 'Front page'], ['slow_news', 'Slow news'], ['wire_chaos', 'Wire chaos']].map(([v, l]) => `<label class="ui-opt${(s.settings.director || 'front_page') === v ? ' is-on' : ''}"><input type="radio" name="tone-director" value="${v}" data-tone="director" ${(s.settings.director || 'front_page') === v ? 'checked' : ''}><b>${l}</b></label>`).join('')}</fieldset></section>` : ''}
  </div><div class="pr-settings-col" data-col="saves"><h2 class="pr-settings-h">Your saves</h2>
  <section class="ui-panel"><h2>Saves</h2>${saves ? (saves.length ? `<ul class="ui-saves">${saves.map((x) => `<li><b>${esc(x.player || 'A member')}</b> · week ${esc(x.week)} · ${esc(x.slot)}${x.savedAt ? ` · ${esc(String(x.savedAt).slice(0, 16).replace('T', ' '))}` : ''}<button type="button" class="ui-btn ui-btn--small" data-action="load-slot" data-slot="${esc(x.slot)}">Load</button></li>`).join('')}</ul>` : '<p class="ui-dim">No saves in this browser.</p>') : '<p class="ui-dim">Reading saves…</p>'}
  <div class="ui-tray-acts">${s ? `<button type="button" class="ui-btn" data-action="save-slot">Save to a new slot</button><button type="button" class="ui-btn" data-action="export-save">Export a file (.allpol)</button>` : ''}<label class="ui-btn ui-file">Import a file<input type="file" accept=".allpol,application/gzip,application/json" data-import hidden></label></div>
  <p class="ui-help">Saves are kept in this browser, on this device. Export a file to move a game to another one.</p></section>
  </div></div>
  <div class="pr-settings-foot">
  <section class="ui-panel"><h2>About AllPol</h2><p>${esc(T.disclaimer || 'AllPol is a work of fiction.')}</p><h3>Privacy</h3><p>${esc(T.privacy || 'Your game is stored in this browser. With the AI game master, your writing is sent to the game server to be judged.')}</p></section>
  <section class="ui-panel ui-credits"><h2>Credits</h2>${credits ? credits : '<p class="ui-dim">Loading the credits…</p>'}</section>
  </div></section>`;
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
  root.querySelectorAll('input[data-tone]').forEach((i) => i.addEventListener('change', () => {
    if (i.dataset.tone === 'satire') g().settings({ content: { satire: i.value } }); else g().settings({ director: i.value });
    toast('The papers will take that tone from the next edition.'); S.keepScroll = true; S.render();
  }));
  const f = root.querySelector('input[data-import]');
  f?.addEventListener('change', async () => {
    const file = f.files?.[0];
    if (!file) return;
    try { await S.game?.flushAutosave?.(); const game = await importSave(S.world, file, { gmMode: gmMode(), now: () => new Date().toISOString() }); game.slot = `imported-${Date.now().toString(36)}`; S.game = game; S.wireGame(); await S.game.save(); toast('Save imported.'); location.hash = '#index'; } catch (e) { toast(/not a save/.test(e?.message || '') ? 'That file is not an AllPol save. Choose a .allpol file made with Export.' : 'That save could not be opened. It may be damaged or from a newer version of the game.', { kind: 'error' }); }
  });
  if (!saves) { try { saves = await listSaves(); } catch { saves = []; } S.keepScroll = true; S.render(); return; }
  if (!credits) {
    try { const r = await fetch(new URL('../../assets/CREDITS.md', import.meta.url)); credits = r.ok ? md(await r.text()) : '<p>Credits are in assets/CREDITS.md.</p>'; } catch { credits = '<p>Credits are in assets/CREDITS.md.</p>'; }
    S.keepScroll = true; S.render();
  }
}
export async function onAction(act, el) {
  if (act === 'save-sig') { setSignature(document.querySelector('[data-sig]')?.value || ''); touch(); toast('Signature saved.'); return true; }
  if (act === 'load-slot') { await loadSlot(el.dataset.slot); return true; }
  if (act === 'game-successor') {
    const mode = el.dataset.mode === 'death' ? 'death' : 'retire';
    if (!(await confirmDialog(mode === 'death' ? { title: `${st().player.name} dies`, body: 'You will read the obituary, then choose who picks up the story.', confirm: 'Write the obituary', cancel: 'Not yet', danger: true } : { title: `${st().player.name} retires`, body: 'You will read the farewell, then choose who picks up the story.', confirm: 'Retire from public life', cancel: 'Not yet', danger: true }))) return true;
    // the papers print the obituary (or the farewell) from the record; the new character is chosen from that page
    g().endCharacter(mode); touch(); S.successor = null; S.creation = null; location.hash = '#end'; return true;
  }
  if (act === 'gm-recheck') { S.keepScroll = true; await S.switchGm('auto'); return true; }
  if (act === 'save-slot') { const slot = `slot-${Date.now().toString(36)}`; await g().save(slot); saves = null; toast(`Saved: ${esc(st().player.name)}, ${esc(weekOfLabel(st().week))}.`); S.keepScroll = true; S.render(); return true; }
  if (act === 'export-save' && S.route.name === 'settings') { await exportSave(); return true; }
  return false;
}
