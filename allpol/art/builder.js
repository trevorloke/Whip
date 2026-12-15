// The player's avatar builder (ARCH §9.3, creation step "Your likeness"): live caricature preview, every LOOK field
// grouped (face, eyes, nose and mouth, hair, clothes, cartoonist), Shuffle, period presets, expression try-out and a
// campaign-poster preview. A DOM component that CLIENT mounts into an element it owns; the look it returns is plain
// LOOK v1 JSON for `choices.look`. The string half (avatarBuilderHtml) renders without the DOM for tests.
import { esc, PARTY, uid as freshId } from './util.js';
import { renderCaricature, normalizeLook, randomLook, lookOptions, LOOK_GROUPS, PRESETS, applyPreset, SKIN, EXPRESSIONS } from './caricature.js';
import { emblem } from './emblems.js';
import { INK, tokensOf } from './tokens.js';

const FIELD_LABEL = {
  skin: 'Skin tone', face: 'Face shape', headW: 'Head width', jaw: 'Jaw', chin: 'Chin', cheeks: 'Cheeks', cheekbones: 'Cheekbones', jowls: 'Jowls', ears: 'Ears', age: 'Age',
  eyes: 'Eyes', eyeColor: 'Eye colour', brow: 'Brows', browShape: 'Brow shape', glasses: 'Glasses', nose: 'Nose', mouth: 'Mouth', teeth: 'Show teeth', freckles: 'Freckles',
  hair: 'Hair', hairColor: 'Hair colour', hairVolume: 'Volume', hairline: 'Hairline', sideburns: 'Sideburns', facial: 'Facial hair', stubble: 'Stubble',
  outfit: 'Outfit', outfitColor: 'Colour', tie: 'Tie', tieColor: 'Tie colour', lapels: 'Lapels', collar: 'Collar', pearls: 'Pearls', earrings: 'Earrings', brooch: 'Brooch', prop: 'Prop',
  signature: 'The cartoonist exaggerates…', exaggerate: 'How much',
};
const HAIR_SWATCH = { black: '#1d1a19', dark_brown: '#3b2a20', brown: '#6b4a2f', auburn: '#8a3f22', blond: '#d6b16a', red: '#b5512a', grey: '#9a9a96', white: '#e8e6e0', salt_pepper: '#6f6d69' };
const CLOTH_SWATCH = { navy: '#24324f', brown: '#5b3f2a', grey: '#6b6e73', tan: '#b59a72', green: '#3f5a3a', burgundy: '#6b2430', black: '#1d1d20', cream: '#e6dcc4' };

function control(field, opt, look, uid) {
  const v = look[field];
  const name = `${uid}-${field}`;
  const lbl = `<span class="ap-ab-label">${esc(FIELD_LABEL[field] || field)}</span>`;
  if (field === 'skin' || field === 'hairColor' || field === 'outfitColor') {
    const sw = field === 'skin' ? (x) => SKIN[x] : field === 'hairColor' ? (x) => HAIR_SWATCH[x] : (x) => CLOTH_SWATCH[x];
    return `<fieldset class="ap-ab-field ap-ab-field--swatch" data-field="${field}"><legend>${lbl}</legend>${opt.map((o) => `<label class="ap-ab-sw" title="${esc(o.label)}"><input type="radio" name="${name}" value="${esc(JSON.stringify(o.value))}"${o.value === v ? ' checked' : ''}><i style="background:${esc(sw(o.value) || '#888')}"></i><span class="ap-sr">${esc(o.label)}</span></label>`).join('')}</fieldset>`;
  }
  if (opt.length === 2 && typeof opt[0].value === 'boolean') {
    return `<label class="ap-ab-field ap-ab-field--bool" data-field="${field}"><input type="checkbox" name="${name}"${v ? ' checked' : ''}>${lbl}</label>`;
  }
  if (typeof opt[0].value === 'number') {
    // stepped slider over the labelled values
    const idx = opt.reduce((best, o, i) => (Math.abs(o.value - v) < Math.abs(opt[best].value - v) ? i : best), 0);
    return `<label class="ap-ab-field ap-ab-field--range" data-field="${field}">${lbl}<input type="range" name="${name}" min="0" max="${opt.length - 1}" step="1" value="${idx}" data-values="${esc(JSON.stringify(opt.map((o) => o.value)))}" aria-valuetext="${esc(opt[idx].label)}"><output>${esc(opt[idx].label)}</output></label>`;
  }
  return `<fieldset class="ap-ab-field ap-ab-field--chips" data-field="${field}"><legend>${lbl}</legend><div class="ap-ab-chips">${opt.map((o) => `<label class="ap-ab-chip"><input type="radio" name="${name}" value="${esc(JSON.stringify(o.value))}"${o.value === v ? ' checked' : ''}><span>${esc(String(o.label).replace(/_/g, ' '))}</span></label>`).join('')}</div></fieldset>`;
}

/**
 * The campaign poster as a two-ink screenprint (style bible 7 and 11): the party's ink and black on poster paper. The
 * portrait is the newsprint cut (a coarse halftone from the shared dot screens) printed over a block of the party ink,
 * which sits 2px out of register from the black keyline; paper grain from the bond stock; the hard offset shadow is
 * kept here and on the title poster only. Every piece of type names its own ink and ground (data-fg, data-bg) so the
 * contrast can be checked: name and kicker in the party's text-on-fill colour on the fill, the rest in ink on paper.
 *
 * posterPreview(look, { party, name, riding, slogan, mode: 'card', kicker, role, neutral, size: 'large',
 *                       editable: bool (the slogan is an input), flip: bool (a press kit on the back) }) -> html
 */
export const POSTER_PAPER = '#FBF8EF';
export function posterInks(party, { neutral = false } = {}) {
  if (neutral || !PARTY[party]) return { fill: INK, on: '#F1E6A8' };
  const t = PARTY[party].tokens || tokensOf(party, PARTY[party].color);
  return { fill: t.fill, on: t.on };
}
export function posterPreview(look, opts = {}) {
  const L = normalizeLook(look);
  const card = opts.mode === 'card';
  const p = PARTY[opts.party] ? opts.party : card ? null : 'PC';
  const { fill, on } = posterInks(p, { neutral: card && (opts.neutral || !p) });
  const face = renderCaricature(L, { idPrefix: freshId('ps'), size: opts.size === 'large' ? 320 : 240, expression: 'smile', background: 'paper', frame: 'cut' });
  const kicker = card ? String(opts.kicker || '').toUpperCase() : 'VOTE';
  const name = String(opts.name || 'Your Name').toUpperCase();
  const slogan = card ? opts.slogan || '' : opts.slogan || 'A strong voice for home';
  const fg = (c, b) => ` data-fg="${c}" data-bg="${b}"`;
  const sloganHtml = opts.editable && !card
    ? `<label class="ap-sprint-slogan ap-sprint-edit"${fg(INK, POSTER_PAPER)}><span class="ap-sr">Your slogan</span><input type="text" maxlength="48" value="${esc(slogan)}" data-poster-slogan aria-label="Your poster slogan"></label>`
    : slogan ? `<span class="ap-sprint-slogan"${fg(INK, POSTER_PAPER)}>${esc(slogan)}</span>` : '';
  const line = card ? opts.role : opts.riding;
  const front = `<figure class="ap-poster ap-sprint${card ? ' ap-poster--card' : ''}${opts.size === 'large' ? ' ap-sprint--large' : ''} g-stock stock--bond"${p ? ` data-party="${esc(p)}"` : ''} style="--pf:${fill};--po:${on}">`
    + `<div class="ap-sprint-plate"><div class="ap-sprint-ink" aria-hidden="true"></div><div class="ap-sprint-face">${face}</div><div class="ap-sprint-key" aria-hidden="true"></div>${p && !card ? `<span class="ap-sprint-logo">${emblem(p, { size: 40 })}</span>` : ''}</div>`
    + `<div class="ap-sprint-band"${fg(on, fill)}>${kicker ? `<span class="ap-poster-vote">${esc(kicker)}</span>` : ''}<b class="ap-poster-name">${esc(name)}</b></div>`
    + `<div class="ap-sprint-foot">${line ? `<span class="ap-poster-riding"${fg(INK, POSTER_PAPER)}>${esc(line)}</span>` : ''}${sloganHtml}</div></figure>`;
  if (!opts.flip) return front;
  const party = p ? PARTY[p].name : '';
  const back = `<div class="ap-presskit g-stock stock--bond"${fg(INK, POSTER_PAPER)}><p class="ap-presskit-k">Press kit</p><h3>${esc(opts.name || 'Your Name')}</h3><dl>${party ? `<dt>Party</dt><dd>${esc(party)}</dd>` : ''}${line ? `<dt>${card ? 'Post' : 'Riding'}</dt><dd>${esc(line)}</dd>` : ''}${slogan ? `<dt>Slogan</dt><dd>${esc(slogan)}</dd>` : ''}${opts.bio ? `<dt>In brief</dt><dd>${esc(opts.bio)}</dd>` : ''}</dl><p class="ap-presskit-note">For the Press Gallery: one sheet, typed, with the poster on the other side.</p></div>`;
  return `<div class="ap-flip" data-flip><div class="ap-flip-front">${front}</div><div class="ap-flip-back">${back}</div><button type="button" class="ui-btn ui-btn--small ap-flip-btn" data-action="poster-flip" aria-label="Turn the poster over">Turn over</button></div>`;
}

/**
 * avatarBuilderHtml(look, { gender, uid, name, party, riding, group }) -> html (static; tests and first paint).
 */
export function avatarBuilderHtml(look, opts = {}) {
  const L = normalizeLook(look || randomLook(opts.seed || 'player', { gender: opts.gender || 'm', born: opts.born || 1940 }));
  const uid = opts.uid || 'ab';
  const O = lookOptions();
  const group = opts.group || LOOK_GROUPS[0].id;
  const tabs = `<div class="ap-ab-tabs" role="tablist">${LOOK_GROUPS.map((g) => `<button type="button" role="tab" class="ap-ab-tab${g.id === group ? ' is-on' : ''}" data-group="${g.id}" aria-selected="${g.id === group}">${esc(g.label)}</button>`).join('')}</div>`;
  const panels = LOOK_GROUPS.map((g) => `<div class="ap-ab-panel${g.id === group ? ' is-on' : ''}" role="tabpanel" data-panel="${g.id}"${g.id === group ? '' : ' hidden'}>${g.fields.filter((f) => O[f]).map((f) => control(f, O[f], L, uid)).join('')}</div>`).join('');
  const presets = `<div class="ap-ab-presets"><span class="ap-ab-label">Period presets</span>${Object.entries(PRESETS).filter(([k]) => k !== 'prairie').map(([id, p]) => `<button type="button" class="ap-btn ap-btn--small" data-preset="${id}">${esc(p.label)}</button>`).join('')}</div>`;
  const exprs = `<div class="ap-ab-exprs" role="group" aria-label="Try an expression">${EXPRESSIONS.map((e) => `<button type="button" class="ap-ab-expr${e === 'neutral' ? ' is-on' : ''}" data-expr="${e}">${esc(e)}</button>`).join('')}</div>`;
  return `<div class="ap-ab" data-uid="${esc(uid)}"><div class="ap-ab-stage"><div class="ap-ab-preview" aria-live="polite">${renderCaricature(L, { idPrefix: freshId('ab'), size: 220, background: opts.party || 'night', expression: 'neutral' })}</div>${exprs}<div class="ap-ab-tools"><button type="button" class="ap-btn ap-btn--gold" data-ab="shuffle">Shuffle</button><button type="button" class="ap-btn" data-ab="gender">${(opts.gender || 'm') === 'f' ? 'Woman' : 'Man'} ⇄</button><button type="button" class="ap-btn" data-ab="poster">Poster</button></div><div class="ap-ab-poster" hidden></div></div><div class="ap-ab-controls">${presets}${tabs}${panels}</div></div>`;
}

/**
 * avatarBuilder(el, { look?, gender='m', born=1940, name, party='PC', riding, seed, onChange(look) }) -> { getLook, setLook, destroy }
 */
export function avatarBuilder(el, opts = {}) {
  let gender = opts.gender || 'm';
  let look = normalizeLook(opts.look || randomLook(opts.seed || 'player', { gender, born: opts.born || 1940 }));
  let expr = 'neutral';
  let group = LOOK_GROUPS[0].id;
  let shuffles = 0;
  const uid = 'ab' + Math.floor(Math.random() * 1e6).toString(36); // DOM ids only; never affects the look
  const render = () => {
    el.innerHTML = avatarBuilderHtml(look, { ...opts, uid, gender, group });
    el.querySelectorAll('.ap-ab-expr').forEach((b) => b.classList.toggle('is-on', b.dataset.expr === expr));
    preview();
  };
  const preview = () => {
    const box = el.querySelector('.ap-ab-preview');
    if (box) box.innerHTML = renderCaricature(look, { idPrefix: freshId('ab'), size: 220, background: opts.party || 'night', expression: expr });
    const poster = el.querySelector('.ap-ab-poster');
    if (poster && !poster.hidden) poster.innerHTML = posterPreview(look, opts);
  };
  const changed = () => { preview(); if (opts.onChange) opts.onChange({ ...look }); };
  const onInput = (e) => {
    const f = e.target.closest('[data-field]');
    if (!f) return;
    const field = f.dataset.field;
    let v;
    if (e.target.type === 'checkbox') v = e.target.checked;
    else if (e.target.type === 'range') { const vals = JSON.parse(e.target.dataset.values); v = vals[Number(e.target.value)]; const out = f.querySelector('output'); const O = lookOptions()[field]; if (out && O) out.textContent = O[Number(e.target.value)].label; }
    else v = JSON.parse(e.target.value);
    look = normalizeLook({ ...look, [field]: v });
    f.querySelectorAll('.ap-ab-chip').forEach((c) => c.classList.toggle('is-on', c.querySelector('input').checked));
    changed();
  };
  const onClick = (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.group) { group = t.dataset.group; el.querySelectorAll('.ap-ab-tab').forEach((b) => { const on = b.dataset.group === group; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); }); el.querySelectorAll('.ap-ab-panel').forEach((p) => { const on = p.dataset.panel === group; p.hidden = !on; p.classList.toggle('is-on', on); }); return; }
    if (t.dataset.expr) { expr = t.dataset.expr; el.querySelectorAll('.ap-ab-expr').forEach((b) => b.classList.toggle('is-on', b === t)); preview(); return; }
    if (t.dataset.preset) { look = applyPreset(look, t.dataset.preset, gender); render(); changed(); return; }
    if (t.dataset.ab === 'shuffle') { shuffles++; look = randomLook(`${opts.seed || 'player'}#${shuffles}`, { gender, born: opts.born || 1940 }); render(); changed(); return; }
    if (t.dataset.ab === 'gender') { gender = gender === 'm' ? 'f' : 'm'; shuffles++; look = randomLook(`${opts.seed || 'player'}#${shuffles}`, { gender, born: opts.born || 1940 }); render(); changed(); return; }
    if (t.dataset.ab === 'poster') { const p = el.querySelector('.ap-ab-poster'); p.hidden = !p.hidden; preview(); }
  };
  el.addEventListener('input', onInput);
  el.addEventListener('click', onClick);
  render();
  return {
    getLook: () => ({ ...look }),
    setLook: (l) => { look = normalizeLook(l); render(); },
    destroy: () => { el.removeEventListener('input', onInput); el.removeEventListener('click', onClick); el.innerHTML = ''; },
  };
}
