// Settings, saves, credits and privacy. Viewer conveniences (the light, motion, sound) live in this browser only; the
// game master mode and the session-zero dials live with the save. The Sound section works on the stored preference
// alone (ui/kit/soundpref.js) and says nothing about what plays. The credits are drawn from assets/credits.json, the
// list the credits tool writes from one record beside each file: a row for every record.
import { S, g, st, W, art, esc, prefs, setPref, toast, touch, weekOfLabel, gmMode } from '../core.js';
import { listSaves, importSave } from '../../engine/api.js';
import { loadSlot } from './title.js';
import { exportSave } from './week.js';
import { ui as forumUi } from '../forum/store.js';
import { setSignature } from '../forum/people.js';
import { confirmDialog } from '../kit/dialog.js';
import { gameDate, savedWhen, slotKind } from './title.js';
import { readSoundPref, writeSoundPref } from '../kit/soundpref.js';
import { ring, wheel } from '../kit/inputs.js';

let saves = null;
let credits = null;
const openCredits = new Set(); // the drawers of the credits left open, through a redraw

export function render() {
  const s = st();
  const T = W()?.templates || {};
  const radio = (name, val, label, cur) => ring({ name, value: val, label, checked: cur === val, attrs: `data-pref="${name}"` });
  const gs = s ? g().gmStatus() : null;
  const gm = gs ? (gs.want === 'desk' ? 'desk' : 'auto') : (prefs.gm === 'desk' ? 'desk' : 'auto');
  // owner, 7 Dec: no online/offline or AI status shown to the player; the setting is just who reads your writing
  const statusLine = gm === 'desk' ? 'Your aide reads your writing at half strength and never calls it a flop.'
    : 'The Gallery reads your writing in full, plays the people you talk to and writes the week\'s papers. When it cannot, your aide takes the piece and the week goes on.';
  return `<section class="ui-settings"><header class="ui-pagehead"><p class="ui-kicker"><a href="${s ? '#index' : '#title'}">‹ ${s ? 'The forum' : 'Title'}</a></p><h1>Settings</h1></header>
  <div class="pr-settings-cols">
  <div class="pr-settings-col" data-col="game"><h2 class="pr-settings-h">The game</h2>
  <fieldset class="ui-fs"><legend>Who reads your writing</legend>${radio('gm', 'auto', 'The Gallery (the full game)', gm)}${radio('gm', 'desk', 'Your aide (a quieter practice game)', gm)}<p class="ui-gm-status" data-gm-status>${esc(statusLine)}</p></fieldset>
  ${s ? `<section class="ui-panel ui-gamemenu"><h2>Your game</h2><p class="ui-help">Save, export, restart, or retire or kill off ${esc(s.player.name)} and go on with a new character: all in the Home menu. The game never ends on its own; only a death hands it to someone new, unless you choose to.</p><a class="ui-btn ui-btn--gold" href="#title">Open the Home menu</a></section>` : ''}
  ${s ? `<section class="ui-panel"><h2>Your forum signature</h2><p class="ui-help">Shown under every post you make, after your career lines. Up to 300 characters; **bold**, *italic* and new lines work.</p><label class="ui-field"><span>Signature</span><textarea class="k-lines" rows="3" maxlength="300" data-sig>${esc(forumUi().sig || '')}</textarea></label><button type="button" class="ui-btn ui-btn--small ui-btn--gold" data-action="save-sig">Save signature</button></section>` : ''}
  </div><div class="pr-settings-col" data-col="look"><h2 class="pr-settings-h">Light and sound</h2>
  <fieldset class="ui-fs"><legend>The light</legend>${radio('light', 'follow', 'Follow the day', prefs.light)}${radio('light', 'day', 'Always daylight', prefs.light)}${radio('light', 'lamp', 'Always lamplight', prefs.light)}<p class="ui-help pr-lighthelp">Following the day, the desk is in daylight while your fortnight is still open and the lamp comes on as your hours fill up. The papers bring the morning back.</p></fieldset>
  <div class="pr-looksample" aria-hidden="true"><div class="pr-ls pr-ls--day"><p><b>Daylight</b><span>Green leather, white paper.</span></p></div><div class="pr-ls pr-ls--lamp"><p><b>Lamplight</b><span>The same desk by its lamp.</span></p></div></div>
  ${soundSection()}
  <fieldset class="ui-fs"><legend>Motion</legend>${radio('motion', 'system', 'Follow my system setting', prefs.motion)}${radio('motion', 'reduce', 'Reduce motion', prefs.motion)}${radio('motion', 'full', 'Full animation', prefs.motion)}</fieldset>
  ${s ? `<section class="ui-panel ui-tone"><h2>The tone of the papers</h2><p class="ui-help">How sharp the papers are and how busy the news. Change them whenever you like.</p>
  <fieldset class="ui-fs"><legend>Satire in the papers</legend>${['dry', 'sharp', 'savage'].map((v) => ring({ name: 'tone-satire', value: v, label: v, checked: (s.settings.content?.satire || 'sharp') === v, attrs: 'data-tone="satire"' })).join('')}</fieldset>
  <fieldset class="ui-fs"><legend>How busy the news is</legend>${[['front_page', 'Front page'], ['slow_news', 'Slow news'], ['wire_chaos', 'Wire chaos']].map(([v, l]) => ring({ name: 'tone-director', value: v, label: l, checked: (s.settings.director || 'front_page') === v, attrs: 'data-tone="director"' })).join('')}</fieldset></section>` : ''}
  </div><div class="pr-settings-col" data-col="saves"><h2 class="pr-settings-h">Your saves</h2>
  <section class="ui-panel" aria-label="Saved games">${saves ? (saves.length ? `<ul class="ui-saves">${saves.map((x) => `<li><span class="pr-saveline"><b>${esc(x.player || 'A member')}</b><span>${esc(gameDate(x))}</span><small>${x.savedAt ? `Saved ${esc(savedWhen(x.savedAt))} · ` : ''}${esc(slotKind(x.slot))}</small></span><button type="button" class="ui-btn ui-btn--small" data-action="load-slot" data-slot="${esc(x.slot)}">Load</button></li>`).join('')}</ul>` : '<p class="ui-dim">No saves in this browser.</p>') : '<p class="ui-dim">Reading saves…</p>'}
  <div class="ui-tray-acts">${s ? `<button type="button" class="ui-btn" data-action="save-slot">Save to a new slot</button><button type="button" class="ui-btn" data-action="export-save">Export a file (.allpol)</button>` : ''}<label class="ui-btn ui-file">Import a file<input type="file" accept=".allpol,application/gzip,application/json" data-import hidden></label></div>
  <p class="ui-help">Saves are kept in this browser, on this device. Export a file to move a game to another one.</p></section>
  </div></div>
  <div class="pr-settings-foot">
  <section class="ui-panel"><h2>About AllPol</h2><p>${esc(T.disclaimer || 'AllPol is a work of fiction.')}</p><h3>Privacy</h3><p>${esc(T.privacy || 'Your game is stored in this browser. When the Gallery reads your writing, it is sent to the game server to be judged.')}</p></section>
  <section class="ui-panel ui-credits"><h2>Credits</h2>${credits ? credits : '<p class="ui-dim">Loading the credits…</p>'}</section>
  </div></section>`;
}
/** The Sound section: two switches and a thumbwheel, over the stored preference. Drawn whether or not anything plays. */
function soundSection() {
  const p = readSoundPref(), v = Math.round(p.volume * 100);
  const sw = (k, label, help) => `<button type="button" class="pr-switch" role="switch" aria-checked="${p[k]}" data-sound="${k}"><span class="pr-switch-t"><b>${label}</b><span>${help}</span></span><span class="pr-rocker" aria-hidden="true"><i>Off</i><i>On</i></span></button>`;
  return `<fieldset class="ui-fs pr-sound"><legend>Sound</legend>
    ${wheel({ label: 'Volume', value: v, unit: 'per cent', attrs: 'data-sound="volume"' })}
    ${sw('music', 'Music', 'The score, as the story moves')}${sw('sound', 'Sound', 'The room, the paper, the bells')}</fieldset>`;
}
/** The Sound section follows the preference in place, whoever changed it. */
function paintSound(root = document) {
  const p = readSoundPref(), v = Math.round(p.volume * 100);
  for (const k of ['music', 'sound']) root.querySelector(`.pr-switch[data-sound="${k}"]`)?.setAttribute('aria-checked', String(p[k]));
  const w = root.querySelector('.pr-wheel');
  if (!w) return;
  w.style.setProperty('--v', v);
  const i = w.querySelector('input'); i.value = String(v); i.setAttribute('aria-valuetext', `${v} per cent`);
  w.querySelector('output').textContent = String(v);
}
// ------------------------------------------------------------------------------------------------ the credits
const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
/** Text with its web addresses made into links that show the site's name (a source may be a sentence, a file or a page). */
const linked = (text) => String(text || '').split(/(https?:\/\/[^\s"<>]+[^\s"<>.,;)])/).map((x, i) => { if (i % 2 === 0) return esc(x); try { return link(x, new URL(x).hostname.replace(/^www\./, '')); } catch { return esc(x); } }).join('');
/** The credit in the very words its maker or its licence asks for: nothing is shortened, and its address is a link. */
const verbatim = (text) => String(text || '').split(/(https?:\/\/[^\s"<>]+[^\s"<>.,;)])/).map((x, i) => (i % 2 ? link(x, x) : esc(x))).join('');
/** A share-alike notice, with the file it names made into a link to that file. */
const noticed = (text) => String(text || '').split(/(assets\/[\w./-]+\.\w+)/).map((x, i) => (i % 2 ? link(new URL(`../../${x}`, import.meta.url).href, x) : esc(x))).join('');
function creditRow(r) {
  const line = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '');
  const with_ = (r.made_with || []).map((m) => `${esc(m.name)}, ${esc(m.author)} (${esc(m.licence)})`).join('; ');
  const licence = r.licence_url ? link(r.licence_url, r.licence) : esc(r.licence);
  return `<li class="pr-credit" data-credit="${esc(r.id)}"><b>${esc(r.title)}</b><dl>${line('Credit', verbatim(r.credit_line))}${line('By', esc(r.author))}${line('From', linked(r.source))}${line('Licence', licence + (r.share_alike_notice ? `. ${noticed(r.share_alike_notice)}` : r.licence_class === 'CC BY-SA' && r.our_file ? `. Our version is offered under ${esc(r.our_file)}` : ''))}${line('Changes', linked(r.changes))}${line('Made with', with_)}</dl></li>`;
}
/** assets/credits.json → the groups in the tool's own order, each closed under its count, with a row for every record. */
export function creditsHtml(c) {
  const groups = (c?.groups || []).filter((x) => x.rows?.length);
  return `<p class="ui-help">Everything seen and heard in AllPol, who made it, where it came from, its licence and what was changed.</p>${groups.map((x) => `<details class="pr-credits" data-credits="${esc(x.id)}"><summary>${esc(x.title)} <span>${x.rows.length}</span></summary>${x.note ? `<p class="ui-help">${esc(x.note)}</p>` : ''}<ul>${x.rows.map(creditRow).join('')}</ul></details>`).join('')}`;
}
export async function mount(root) {
  root.querySelectorAll('details[data-credits]').forEach((d) => { d.open = openCredits.has(d.dataset.credits); d.addEventListener('toggle', () => { if (d.open) openCredits.add(d.dataset.credits); else openCredits.delete(d.dataset.credits); }); });
  root.querySelector('.pr-wheel input')?.addEventListener('input', (e) => { writeSoundPref({ volume: Number(e.target.value) / 100 }); paintSound(root); });
  root.querySelectorAll('.pr-switch').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.sound; writeSoundPref({ [k]: b.getAttribute('aria-checked') !== 'true' }); paintSound(root); }));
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
    try { const r = await fetch(new URL('../../assets/credits.json', import.meta.url)); credits = r.ok ? creditsHtml(await r.json()) : null; } catch { credits = null; }
    if (!credits) credits = '<p>The credits did not load. They are in assets/CREDITS.md on the site.</p>';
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
