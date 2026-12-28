// An office as a sentence with tappable blanks (where, when, under what banner, how it began and ended, what it is
// remembered for). Every blank arrives filled with a suggestion; tapping one opens its choices underneath, and
// anything can be typed instead. Problems come with fixes, never as bare errors. Used by the character builder and
// by "Add to your story" on the Career page.
import { W, esc } from '../core.js';
import { creationCatalog } from '../../engine/api.js';
import { OFFICES, BANNERS, PROV_NAME, PROV_ORDER, PORTFOLIOS, SCALES, ENDED, BEGAN, PROV_ELECTIONS, FED_ELECTIONS, PLACES } from '../../engine/rules/offices.js';
import { normalizeEntry, bannersFor, knownCards, bodyNames, titleOf, FILE_WORDS } from '../../engine/record.js';
import { placesFor, bornDefault, GAME_YEAR } from '../../engine/life.js';

const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
let CAT = null;
const cat = () => (CAT ||= creationCatalog(W()));

/** One office as a sentence with tappable blanks, its gentle fixes, and the open blank's choices. */
export function entryView(c, e, chk, ui, { removable = true } = {}) {
  const d = OFFICES[e.kind];
  const B = (blank, text, ph = false) => `<button type="button" class="ui-blank${ui.blank?.entry === e.id && ui.blank?.blank === blank ? ' is-on' : ''}${ph ? ' is-empty' : ''}" data-action="blank" data-entry="${esc(e.id)}" data-blank="${blank}">${esc(text)}</button>`;
  const names = bodyNames(e);
  const s = [`<b>${esc(d.label)}</b>`];
  if (d.titled || names.length) s.push(`: ${B('title', e.title || 'which?', !e.title)}`);
  if (d.portfolio) s.push(` for ${B('portfolio', e.portfolio || 'which department?')}`);
  if (d.scale) s.push(`, ${B('scale', SCALES[e.scale]?.label || 'a local')}`);
  if (['town', 'seat', 'riding'].includes(d.where)) s.push(` ${d.where === 'seat' || e.kind === 'former_mp' ? 'for' : ['mayor', 'reeve'].includes(e.kind) ? 'of' : 'in'} ${B('place', e.place || 'where?', !e.place)}`);
  if (d.where !== 'none') s.push(`, ${B('prov', PROV_NAME[e.prov].replace(/^the /, ''))}`);
  s.push(`, from ${B('from', String(e.from))} ${e.to == null ? B('to', 'to this day') : `to ${B('to', String(e.to))}`}`);
  const banners = bannersFor(e);
  if (banners.length) s.push(`, ${B('banner', BANNERS[e.banner]?.short || cat().parties[e.banner]?.label || 'which banner?')}`);
  s.push(`; ${B('began', BEGAN[e.began] || 'elected')}`);
  if (e.to != null) s.push(`, and ${B('ended', ENDED[e.ended] || 'stepped down')}`);
  s.push('.');
  const k = e.known || [];
  s.push(` Known for ${B('known0', k[0] || 'add one', !k[0])}${k[0] ? ` and ${B('known1', k[1] || 'add one', !k[1])}` : ''}.`);
  if (e.current && ['mayor', 'reeve'].includes(e.kind)) s.push(` Council is ${B('council', { with: 'with you', split: 'split', against: 'against you' }[e.council || 'split'])}.`);
  if (d.pickFile) s.push(` Your subject: ${B('file', FILE_WORDS[e.file] || 'choose one', !e.file)}.`);
  const issues = chk.issues.filter((i) => i.entry === e.id);
  return `<div class="ui-office${issues.length ? ' has-note' : ''}" data-entry="${esc(e.id)}"><p class="ui-office-line">${s.join('')}</p>
  ${ui.blank?.entry === e.id ? blankEditor(c, e, ui.blank.blank) : ''}
  ${issues.map((i) => `<p class="ui-fixnote">${esc(i.text)} ${i.fixes.map((f, j) => `<button type="button" class="ui-btn ui-btn--small" data-action="fix" data-i="${chk.issues.indexOf(i)}" data-f="${j}">${esc(f.label)}</button>`).join(' ')}</p>`).join('')}
  ${removable ? `<button type="button" class="ui-office-x" data-action="drop-office" data-entry="${esc(e.id)}" aria-label="Remove ${esc(titleOf(e))}">Remove</button>` : ''}</div>`;
}
function blankEditor(c, e, blank) {
  const d = OFFICES[e.kind];
  const set = (v, label, on = false, line = '') => (line ? `<button type="button" class="ui-card${on ? ' is-on' : ''}" aria-pressed="${!!on}" data-action="set-blank" data-value="${esc(v)}"><b>${esc(label)}</b><span>${esc(line)}</span></button>` : `<button type="button" class="ui-pill${on ? ' is-on' : ''}" aria-pressed="${!!on}" data-action="set-blank" data-value="${esc(v)}">${esc(label)}</button>`);
  const typed = (ph, val = '', type = 'text', extra = '') => `<label class="ui-field ui-field--inline"><span>${type === 'number' ? 'Year' : 'Or type it'}</span><input class="k-line" type="${type}" ${extra} value="${esc(val)}" data-action="blank-text" placeholder="${esc(ph)}"></label>`;
  const born = +c.life?.born || bornDefault(c.position);
  let body = '';
  if (blank === 'prov') body = `<div class="ui-pills">${PROV_ORDER.map((p) => set(p, PROV_NAME[p].replace(/^the /, ''), e.prov === p)).join('')}</div>`;
  else if (blank === 'place') {
    if (d.where === 'riding') { const rs = (W().ridings || []).filter((r) => r.prov === e.prov); body = `<div class="ui-pills ui-pills--scroll">${rs.map((r) => set(r.name, r.name, e.place === r.name)).join('')}</div>${typed('Riding or town', '')}`; }
    else body = `<div class="ui-lifecards ui-lifecards--towns">${placesFor(W(), c, e.prov).slice(0, 12).map((p) => set(p.name, p.name, e.place === p.name, p.line || ' ')).join('')}</div>${typed(d.where === 'seat' ? 'Constituency or town' : 'Town, township or county', '')}`;
  } else if (blank === 'from' || blank === 'to') {
    const els = (d.group === 'prov' ? PROV_ELECTIONS[e.prov] : d.group === 'fed' ? FED_ELECTIONS : null) || [];
    const lo = born + d.minAge;
    const near = blank === 'from' ? e.from : e.to ?? GAME_YEAR;
    const ys = (els.length && d.began !== 'appointed' ? els : Array.from({ length: 9 }, (_, i) => near - 8 + i * 2)).filter((y) => y >= Math.max(lo, 1935) && y <= GAME_YEAR && (blank === 'from' || y >= e.from));
    const still = blank === 'to' && (e.current || (d.current || []).includes(c.position)) && e.kind !== 'premier';
    body = `<div class="ui-pills">${ys.slice(-10).map((y) => set(y, String(y), near === y && !(blank === 'to' && e.to == null))).join('')}${still ? set('still', 'Still serving', e.to == null) : ''}</div>${typed('Year', blank === 'from' ? e.from : e.to ?? '', 'number', `min="1925" max="${GAME_YEAR}"`)}`;
  } else if (blank === 'banner') body = `<div class="ui-pills">${bannersFor(e).map((b) => set(b, BANNERS[b]?.label || cat().parties[b]?.label || b, e.banner === b)).join('')}</div>`;
  else if (blank === 'began') body = `<div class="ui-pills">${Object.entries(BEGAN).map(([k, v]) => set(k, cap(v), e.began === k)).join('')}</div>`;
  else if (blank === 'ended') body = `<div class="ui-pills">${Object.entries(ENDED).filter(([k]) => k !== 'still').map(([k, v]) => set(k, cap(v), e.ended === k)).join('')}</div>`;
  else if (blank === 'known0' || blank === 'known1') { const i = +blank.slice(5); body = `<div class="ui-pills ui-pills--stack">${knownCards(e).filter((x) => x !== (e.known || [])[1 - i]).slice(0, 9).map((x) => set(x, cap(x), (e.known || [])[i] === x)).join('')}${(e.known || [])[i] ? set('', 'Nothing here') : ''}</div>${typed('What were you known for there?', '')}`; }
  else if (blank === 'title') body = `<div class="ui-pills ui-pills--stack">${bodyNames(e).map((x) => set(x, cap(x), e.title === x)).join('')}</div>${typed(d.titled ? 'The title you held' : 'Its name', e.title && !bodyNames(e).includes(e.title) ? e.title : '')}`;
  else if (blank === 'portfolio') body = `<div class="ui-pills">${PORTFOLIOS[d.group === 'fed' ? 'fed' : 'prov'].map(([n]) => set(n, cap(n.replace(/^the /, '')), e.portfolio === n)).join('')}</div>`;
  else if (blank === 'scale') body = `<div class="ui-pills">${Object.entries(SCALES).map(([k, v]) => set(k, cap(v.label), e.scale === k)).join('')}</div>`;
  else if (blank === 'council') body = `<div class="ui-pills">${[['with', 'With you'], ['split', 'Split'], ['against', 'Against you']].map(([k, v]) => set(k, v, (e.council || 'split') === k)).join('')}</div>`;
  else if (blank === 'file') body = `<div class="ui-pills">${Object.entries(FILE_WORDS).map(([k, v]) => set(k, cap(v), e.file === k)).join('')}</div>`;
  return `<div class="ui-blank-ed" data-entry="${esc(e.id)}" data-blank="${blank}">${body}</div>`;
}

/** Put a value in a blank (and close it). */
export function setBlank(c, id, blank, raw, ui) {
  const e = (c.record || []).find((x) => x.id === id);
  if (!e) return;
  const v = String(raw ?? '').trim();
  if (blank === 'from') e.from = Math.round(+v) || e.from;
  else if (blank === 'to') { if (v === 'still') { e.to = null; e.ended = 'still'; } else { e.to = Math.round(+v) || e.to; if (e.ended === 'still') e.ended = 'retired'; } }
  else if (blank === 'known0' || blank === 'known1') { const i = +blank.slice(5); const k = (e.known || []).slice(); k[i] = v.replace(/\.$/, ''); e.known = k.filter(Boolean); }
  else if (blank === 'prov') { e.prov = v; if (!['none', 'prov'].includes(OFFICES[e.kind].where) && !(PLACES[v] || []).some((p) => p.name === e.place)) e.place = (PLACES[v] || [])[0]?.name || ''; const nm = bodyNames(e); if (nm.length && e.title && !nm.includes(e.title)) e.title = nm[0]; }
  else if (['place', 'banner', 'began', 'ended', 'title', 'portfolio', 'scale', 'council', 'file'].includes(blank)) { e[blank] = v; if (blank === 'scale') { const nm = bodyNames(e); if (nm.length) e.title = nm[0]; } }
  normalizeEntry(c, e);
  ui.blank = null;
}
