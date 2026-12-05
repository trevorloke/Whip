// Session zero and character creation (DESIGN §3; ARCH §10 #/new). Quick start with the three PC archetypes, or the
// full route over nine steps with a running Bio Point ledger and a live sheet on every step. The BP figures come
// from the engine's catalogue and bpPreview; the descriptions from CONTENT's creation-text.json.
import { S, W, art, esc, prefs, toast, rng, gmMode } from '../core.js';
import { creationCatalog, bpPreview, applyArchetype, newGame } from '../../engine/api.js';
import { partyField } from '../kit/scene.js';
import { openWeek } from '../forum/plan.js';
import { sunburst } from '../kit/delight.js';

const STEPS = ['Start & party', 'Riding', 'Identity', 'Your likeness', 'Attributes & languages', 'Background & skills', 'Traits', 'Baggage', 'Ambitions & review'];
const ZERO_DEFAULT = { corruption: 'full', satire: 'sharp', deaths: 'offscreen', historicalDeaths: true, playerDeath: false, director: 'front_page', uiLang: 'en' };
let builder = null;
let ridingFilter = { prov: 'ON', q: '' };

const cat = () => (S.catalog ||= creationCatalog(W()));
let CT = null;
async function creationText() { if (CT) return CT; try { const r = await fetch(new URL('../../data/creation-text.json', import.meta.url)); CT = await r.json(); } catch { CT = {}; } return CT; }
creationText().then(() => { if (S.route?.name === 'new' || S.route?.name === 'zero') S.render?.(); });

function choices() {
  if (!S.creation) {
    const base = applyArchetype(W(), 'pc_peterborough_teacher');
    S.creation = { ...base, name: '', look: null, lookPreset: null, bio: '', gmNote: '' };
  }
  return S.creation;
}
function zero() { return (S.zero ||= { ...ZERO_DEFAULT }); }

// ------------------------------------------------------------------------------------------------ render
export function render({ sub, args }) {
  if (sub === 'zero') return sessionZero();
  if (args[0] === 'full') return full(Math.max(1, Math.min(9, +args[1] || 1)));
  return quick();
}
function header(t, sub2) { return `<header class="ui-create-head"><a class="ui-back" href="#title">‹ Title</a><h1>${esc(t)}</h1>${sub2 ? `<p>${esc(sub2)}</p>` : ''}</header>`; }

function sessionZero() {
  const z = zero();
  const sz = CT?.sessionZero || {};
  const cap = (W().cartoonCaptions || {}).seesaw || {};
  const opt = (name, val, label, desc) => `<label class="ui-opt${z[name] === val ? ' is-on' : ''}"><input type="radio" name="z-${name}" value="${esc(val)}" data-action="zero" data-field="${name}" ${z[name] === val ? 'checked' : ''}><b>${esc(label)}</b>${desc ? `<span>${esc(desc)}</span>` : ''}</label>`;
  const tog = (name, label, desc) => `<label class="ui-opt ui-opt--toggle${z[name] ? ' is-on' : ''}"><input type="checkbox" data-action="zero" data-field="${name}" ${z[name] ? 'checked' : ''}><b>${esc(label)}</b><span>${esc(desc || '')}</span></label>`;
  return `<section class="ui-create">${header('Session zero', 'Lines and veils, before the first week. These are code settings the game master must respect.')}
  <div class="ui-grid2">
    <fieldset class="ui-fs"><legend>Corruption</legend>${Object.entries(sz.corruption || { full: '', rumour_only: '', off: '' }).map(([k, v]) => opt('corruption', k, k.replace('_', ' '), v)).join('')}</fieldset>
    <fieldset class="ui-fs"><legend>Satire in the papers</legend>${Object.entries(sz.satire || { dry: '', sharp: '', savage: '' }).map(([k, v]) => opt('satire', k, k, v)).join('')}
      <figure class="ui-satire-sample"><figcaption>This week's cartoon caption at this setting:</figcaption><blockquote>${esc((cap[z.satire] || '').replace('{cast0}', 'the Prime Minister').replace('{label}', 'the energy file'))}</blockquote></figure></fieldset>
    <fieldset class="ui-fs"><legend>Deaths and violence</legend>${Object.entries(sz.deaths || { offscreen: '', onscreen: '' }).map(([k, v]) => opt('deaths', k, k === 'offscreen' ? 'Off screen' : 'On screen', v)).join('')}
      ${tog('historicalDeaths', 'Historical deaths', sz.historicalDeaths)}${tog('playerDeath', 'Your own character can die', sz.ownDeath)}</fieldset>
    <fieldset class="ui-fs"><legend>The director</legend>${Object.entries(sz.director || { front_page: '', slow_news: '', wire_chaos: '' }).map(([k, v]) => opt('director', k, k.replace('_', ' '), v)).join('')}</fieldset>
    <fieldset class="ui-fs"><legend>Language</legend>${opt('uiLang', 'en', 'English', 'The interface in English.')}<label class="ui-opt is-disabled"><input type="radio" disabled><b>Français</b><span>Arrives in M1b. Your writing may still be in French.</span></label></fieldset>
  </div>
  <div class="ui-create-nav"><a class="ui-btn" href="#title">Back</a><a class="ui-btn ui-btn--gold" href="#new">Continue to your member ›</a></div></section>`;
}

function archetypeLook(a) {
  const ch = a.choices || {};
  const base = art.randomLook(`arch-${a.id}`, { gender: ch.gender || 'm', born: 1979 - (ch.age || 40) });
  return a.lookPreset ? art.applyPreset(base, a.lookPreset, ch.gender || 'm') : base;
}
function quick() {
  const arch = cat().archetypes;
  return `<section class="ui-create">${header('Choose your member', 'Take the oath as one of these members, or build your own from scratch on the full route.')}
  <div class="ui-arch-grid">${arch.filter((a) => a.enabled).map((a) => card(a)).join('')}</div>
  ${arch.some((a) => !a.enabled) ? `<details class="ui-arch-later"><summary>Coming in later milestones: ${arch.filter((a) => !a.enabled).length} more members</summary><ul>${arch.filter((a) => !a.enabled).map((a) => `<li><b>${esc(a.choices?.name || '')}</b>, ${esc(a.title)} <span class="ui-dim">(${esc(a.arrives || 'later')})</span></li>`).join('')}</ul></details>` : ''}
  <div class="ui-create-nav"><a class="ui-btn" href="#zero">‹ Session zero</a><a class="ui-btn ui-btn--gold" href="#new/full/1">Build your own member ›</a></div></section>`;
}
function card(a) {
  {
    const ch = a.choices || {};
    const r = W().ridingById[ch.ridingId];
    const look = archetypeLook(a);
    const w = { id: `pc_arch_${a.id}`, name: ch.name, kind: 'player', party: a.party, role: a.title, gender: ch.gender, born: 1979 - (ch.age || 40), look, ridingName: r?.name };
    return `<article class="ui-arch${a.enabled ? '' : ' is-disabled'}"><div class="ui-arch-portrait" style="--field:${partyField(a.party)}">${art.face(w, { size: 'lg', frame: 'card' })}<span class="ui-arch-emblem">${art.emblem(a.party, { size: 40 })}</span></div><div class="ui-arch-text"><p class="ui-arch-party">${esc(a.title)}</p><h3>${esc(ch.name)}</h3><p class="ui-arch-riding">${ch.startMode === 'activist' ? `From ${esc(ch.hometown || r?.name || '')}, ${esc(r?.prov || '')} · no seat yet` : `${esc(r?.name || '')}, ${esc(r?.prov || '')} · won by ${esc(r?.marginPct != null ? r.marginPct.toFixed(1) : '?')} points in 1979`}</p><p>${esc(a.pitch || '')}</p>${a.enabled ? `<label class="ui-field"><span>Name</span><input type="text" maxlength="60" value="${esc(ch.name)}" data-arch-name="${esc(a.id)}"></label><button type="button" class="ui-btn ui-btn--gold" data-action="quick-start" data-arch="${esc(a.id)}">Take the oath as ${esc(ch.name.split(' ')[0])}</button>` : `<p class="ui-dim">Arrives in M1b: ${esc((cat().parties[a.party] || {}).label || a.party)} play.</p>`}</div></article>`;
  }
}

// ------------------------------------------------------------------------------------------------ the full route
function ledger(c) {
  const p = bpPreview(W(), c);
  const sh = p.sheet || {};
  return `<aside class="ui-ledger" aria-label="Bio Points"><div class="ui-bp ${p.remaining < 0 ? 'is-over' : p.remaining === 0 ? 'is-even' : ''}"><b>${p.spent}</b><span>/ ${p.budget} BP</span><i>${p.remaining >= 0 ? `${p.remaining} left` : `${-p.remaining} over`}</i></div>
  <ol class="ui-ledger-lines">${p.lines.map((l) => `<li><span>${esc(l.label)}</span><b class="${l.bp < 0 ? 'is-refund' : ''}">${l.bp > 0 ? '+' : ''}${l.bp}</b></li>`).join('') || '<li class="ui-dim">Nothing spent yet.</li>'}</ol>
  ${p.errors.length ? `<ul class="ui-errors">${p.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : '<p class="ui-ok">Ready to take the oath.</p>'}
  ${sh.meters ? `<details class="ui-sheet" open><summary>Starting sheet</summary><dl>${[['Local', sh.meters.local], ['Caucus', sh.meters.caucus], ['Whip', sh.meters.whip], ['Press', sh.meters.press], ['Profile', sh.meters.profile], ['Weekly hours', sh.hours]].map(([k, v]) => `<dt>${k}</dt><dd>${Math.round(v ?? 0)}</dd>`).join('')}</dl></details>` : ''}</aside>`;
}
function stepNav(n) {
  return `<ol class="ui-steps">${STEPS.map((t, i) => `<li class="${i + 1 === n ? 'is-on' : i + 1 < n ? 'is-done' : ''}"><a href="#new/full/${i + 1}"><b>${i + 1}</b><span>${esc(t)}</span></a></li>`).join('')}</ol>`;
}
function full(n) {
  const c = choices();
  const body = [null, stepStart, stepRiding, stepIdentity, stepLikeness, stepAttrs, stepBackground, stepTraits, stepBaggage, stepReview][n](c);
  return `<section class="ui-create ui-create--full">${header(`Build your member · ${n}. ${STEPS[n - 1]}`, 'A running Bio Point total and your starting sheet are on every step.')}${stepNav(n)}
  <div class="ui-create-cols"><div class="ui-create-body">${body}</div>${ledger(c)}</div>
  <div class="ui-create-nav">${n > 1 ? `<a class="ui-btn" href="#new/full/${n - 1}">‹ Back</a>` : '<a class="ui-btn" href="#new">‹ Quick start</a>'}${n < 9 ? `<a class="ui-btn ui-btn--gold" href="#new/full/${n + 1}">Next: ${esc(STEPS[n])} ›</a>` : '<button type="button" class="ui-btn ui-btn--gold" data-action="take-oath">Take the oath</button>'}</div></section>`;
}
const radio = (name, val, cur, label, desc, extra2 = '') => `<label class="ui-opt${cur === val ? ' is-on' : ''}${extra2.includes('disabled') ? ' is-disabled' : ''}"><input type="radio" name="${name}" value="${esc(val)}" data-action="choose" data-field="${name}" ${cur === val ? 'checked' : ''} ${extra2}><b>${esc(label)}</b>${desc ? `<span>${esc(desc)}</span>` : ''}</label>`;
const check = (name, val, on, label, desc, bp) => `<label class="ui-opt ui-opt--check${on ? ' is-on' : ''}"><input type="checkbox" value="${esc(val)}" data-action="toggle" data-field="${name}" ${on ? 'checked' : ''}><b>${esc(label)}${bp != null ? ` <i class="ui-bp-chip ${bp < 0 ? 'is-refund' : ''}">${bp > 0 ? '+' : ''}${bp} BP</i>` : ''}</b>${desc ? `<span>${esc(desc)}</span>` : ''}</label>`;

function stepStart(c) {
  const C2 = cat();
  return `<fieldset class="ui-fs"><legend>Start mode</legend>${Object.entries(C2.startModes).map(([k, m]) => radio('startMode', k, c.startMode, `${m.label} (${m.bp} BP)`, (CT?.startModes?.[k]?.effects || '') + (m.enabled ? '' : ` Arrives in ${m.arrives}.`), m.enabled ? '' : 'disabled')).join('')}</fieldset>
  <fieldset class="ui-fs"><legend>Party</legend><div class="ui-party-grid">${Object.entries(C2.parties).map(([k, p]) => `<label class="ui-party${c.party === k ? ' is-on' : ''}${p.enabled ? '' : ' is-disabled'}"><input type="radio" name="party" value="${k}" data-action="choose" data-field="party" ${c.party === k ? 'checked' : ''} ${p.enabled ? '' : 'disabled'}>${art.emblem(k, { size: 64 })}<b>${esc(p.label)}</b><span>${p.seats} seats · ${esc(p.difficulty)}${p.enabled ? '' : ` · arrives in ${esc(p.arrives)}`}</span></label>`).join('')}</div></fieldset>`;
}
function stepRiding(c) {
  const rid = cat().ridings;
  const provs = Object.keys(rid).sort();
  const f = ridingFilter;
  const list = (rid[f.prov] || []).filter((r) => !f.q || r.name.toLowerCase().includes(f.q.toLowerCase()));
  const mv = { provinces: Object.fromEntries(provs.map((p) => [p, { seats: { PC: rid[p].length, LIB: 0, NDP: 0, SC: 0, OTH: 0 }, leader: 'PC', playerHere: p === f.prov, label: p }])), hemicycle: {} };
  return `<p class="ui-help">${esc(CT?.ridingPrice ? 'Ridings your party won on 22 May 1979. The safer the seat, the more BP it costs: ' + Object.entries(CT.ridingPrice).map(([k, v]) => `${k} ${v.bp}`).join(', ') + '. Seats held by ministers and House officers are locked.' : '')}</p>
  <div class="ui-riding-pick"><div class="ui-riding-map">${art.provinceMap(mv, { highlight: f.prov, interactive: true, labels: true, title: 'PC seats won in 1979, by province' })}<div class="ui-chips">${provs.map((p) => `<button type="button" class="ui-btn ui-btn--small${p === f.prov ? ' ui-btn--gold' : ''}" data-action="riding-prov" data-prov="${p}">${p} · ${rid[p].length}</button>`).join('')}</div></div>
  <div class="ui-riding-list"><label class="ui-field"><span>Search ${esc(f.prov)}</span><input type="search" value="${esc(f.q)}" data-action="riding-q" placeholder="Riding name"></label>
  <ul class="ui-rlist">${list.map((r) => {
    const holder = r.locked && r.heldBy ? art.face({ id: r.heldBy, name: W().npcs[r.heldBy]?.name || '', kind: 'real', party: 'PC', real: true, gender: W().npcs[r.heldBy]?.gender, born: W().npcs[r.heldBy]?.born }, { size: 'xs' }) : '';
    return `<li class="${c.ridingId === r.id ? 'is-on' : ''}${r.locked ? ' is-locked' : ''}"><label><input type="radio" name="riding" value="${r.id}" data-action="choose" data-field="ridingId" ${c.ridingId === r.id ? 'checked' : ''} ${r.locked ? 'disabled' : ''}><b>${esc(r.name)}</b><span>${esc(r.margin)} · PC ${Math.round((r.shares?.PC || 0) * 100)}% · ${r.price} BP · ${esc(r.setting || '')}, ${esc(r.language || '')}</span>${r.locked ? `<span class="ui-held">${holder} held by ${esc(W().npcs[r.heldBy]?.name || 'a minister')} (${esc(r.lockReason || '')})</span>` : r.member1979 ? `<span class="ui-dim">You replace ${esc(r.member1979)} in this timeline.</span>` : ''}</label></li>`;
  }).join('') || '<li class="ui-dim">No PC seats match.</li>'}</ul></div></div>`;
}
function stepIdentity(c) {
  const C2 = cat();
  return `<div class="ui-form">
  <label class="ui-field"><span>Name</span><input type="text" maxlength="60" value="${esc(c.name || '')}" data-action="text" data-field="name" placeholder="As it will appear in Hansard"></label>
  <fieldset class="ui-fs ui-fs--row"><legend>Gender</legend>${radio('gender', 'f', c.gender, 'Woman', '')}${radio('gender', 'm', c.gender, 'Man', '')}</fieldset>
  <label class="ui-field"><span>Age (${C2.ages.min}–${C2.ages.max})</span><input type="number" min="${C2.ages.min}" max="${C2.ages.max}" value="${esc(c.age || 40)}" data-action="text" data-field="age"></label>
  <fieldset class="ui-fs ui-fs--row"><legend>Family</legend>${radio('family', 'single', c.family, 'Single', '')}${radio('family', 'married', c.family, 'Married', '')}${radio('family', 'married_children', c.family, 'Married, children', '')}</fieldset>
  <fieldset class="ui-fs"><legend>Prior service</legend>${Object.entries(C2.priorService).map(([k, v]) => radio('priorService', k, c.priorService, `${v.label} (${v.bp} BP)`, CT?.priorService?.[k]?.effects || '')).join('')}</fieldset>
  <label class="ui-field"><span>Hometown</span><input type="text" maxlength="60" value="${esc(c.hometown || '')}" data-action="text" data-field="hometown"></label>
  <label class="ui-field"><span>Note for the game master (up to 60 words)</span><textarea rows="3" maxlength="400" data-action="text" data-field="gmNote">${esc(c.gmNote || '')}</textarea><i>${esc(CT?.gmNoteHelp || '')}</i></label>
  <label class="ui-field"><span>Biography (shown on your Career page; never sent to the GM)</span><textarea rows="4" maxlength="1200" data-action="text" data-field="bio">${esc(c.bio || '')}</textarea></label></div>`;
}
function stepLikeness(c) {
  return `<p class="ui-help">Your face in every post, paper and cartoon. Editorial caricature, affectionate and period: try a preset, shuffle, or set every feature.</p><div id="ui-builder" class="ui-builder"></div>`;
}
function stepAttrs(c) {
  const C2 = cat();
  const attrs = { ...Object.fromEntries(C2.attrs.map((a) => [a, 3])), ...(c.attrs || {}) };
  return `<p class="ui-help">${esc(CT?.attrCostNote || '')}</p><div class="ui-attrs">${C2.attrs.map((a) => `<div class="ui-attr"><div><b>${esc(a[0].toUpperCase() + a.slice(1))}</b><span>${esc(CT?.attributes?.[a] || '')}</span></div><div class="ui-stepper"><button type="button" class="ui-btn ui-btn--small" data-action="attr" data-attr="${a}" data-d="-1" aria-label="Lower ${a}">−</button><output>${attrs[a]}</output><button type="button" class="ui-btn ui-btn--small" data-action="attr" data-attr="${a}" data-d="1" aria-label="Raise ${a}">+</button><i>${C2.attrCost[attrs[a]] > 0 ? '+' : ''}${C2.attrCost[attrs[a]]} BP</i></div></div>`).join('')}</div>
  <fieldset class="ui-fs"><legend>Languages</legend><p class="ui-help">${esc(CT?.languageNote || '')}</p>${['en', 'fr'].map((l) => `<div class="ui-attr"><div><b>${l === 'en' ? 'English' : 'French'}${(c.native || 'en') === l ? ' (native)' : ''}</b></div><div class="ui-stepper">${(c.native || 'en') === l ? '<output>3</output>' : `<button type="button" class="ui-btn ui-btn--small" data-action="lang" data-lang="${l}" data-d="-1">−</button><output>${c.lang?.[l] ?? 0}</output><button type="button" class="ui-btn ui-btn--small" data-action="lang" data-lang="${l}" data-d="1">+</button><i>+${C2.langCost[c.lang?.[l] ?? 0]} BP</i>`}</div></div>`).join('')}
  <fieldset class="ui-fs ui-fs--row"><legend>Native language</legend>${radio('native', 'en', c.native || 'en', 'English', '')}${radio('native', 'fr', c.native || 'en', 'French', '')}</fieldset></fieldset>`;
}
function stepBackground(c) {
  const C2 = cat();
  const bgs = c.background || [];
  const skills = (c.skills || []).map((s) => (typeof s === 'string' ? { id: s } : s));
  return `<fieldset class="ui-fs"><legend>Background (one, or two: the second at 2 BP for half its effects)</legend><div class="ui-checkgrid">${Object.entries(C2.backgrounds).map(([k, b]) => check('background', k, bgs.includes(k), b.label, CT?.backgrounds?.[k]?.effects || '', bgs.indexOf(k) === 1 ? 2 : b.bp)).join('')}</div></fieldset>
  <fieldset class="ui-fs"><legend>Skills</legend><div class="ui-checkgrid">${Object.entries(C2.skills).filter(([k]) => k !== 'file').map(([k, s]) => check('skills', k, skills.some((x) => x.id === k), s.label, CT?.skills?.[k]?.effects || '', s.bp)).join('')}</div>
  <h4>File mastery (1 BP each, up to three)</h4><div class="ui-chips">${C2.files.map((f) => { const on = skills.some((x) => x.id === 'file' && x.file === f); return `<button type="button" class="ui-btn ui-btn--small${on ? ' ui-btn--gold' : ''}" data-action="file" data-file="${f}" aria-pressed="${on}">${esc(CT?.files?.[f] || f)}</button>`; }).join('')}</div></fieldset>`;
}
function stepTraits(c) {
  const C2 = cat();
  const ts = c.traits || [];
  const pos = Object.entries(C2.traits).filter(([, t]) => t.kind === '+'), neg = Object.entries(C2.traits).filter(([, t]) => t.kind === '-');
  return `<p class="ui-help">${esc(CT?.traitLimitsNote || '')}</p><div class="ui-grid2"><fieldset class="ui-fs"><legend>Strengths</legend><div class="ui-checkgrid">${pos.map(([k, t]) => check('traits', k, ts.includes(k), t.label, CT?.traits?.[k]?.effects || '', t.bp)).join('')}</div></fieldset>
  <fieldset class="ui-fs"><legend>Flaws (refund BP)</legend><div class="ui-checkgrid">${neg.map(([k, t]) => check('traits', k, ts.includes(k), t.label, CT?.traits?.[k]?.effects || '', t.bp)).join('')}</div></fieldset></div>`;
}
function stepBaggage(c) {
  const C2 = cat();
  const bg = c.baggage || [];
  return `<p class="ui-help">${esc(CT?.baggageCapsNote || '')}</p>${bg.length > 1 ? '<p class="ui-warn">Stacking: each item beyond the first raises the starting exposure of every item.</p>' : ''}<div class="ui-checkgrid ui-checkgrid--baggage">${Object.entries(C2.baggage).map(([k, b]) => `<label class="ui-opt ui-opt--check ui-baggage${bg.includes(k) ? ' is-on' : ''}"><input type="checkbox" value="${k}" data-action="toggle" data-field="baggage" ${bg.includes(k) ? 'checked' : ''}><b>${esc(b.label)} <i class="ui-bp-chip is-refund">−${b.refund} BP</i> <i class="ui-sev ui-sev--${esc(b.severity)}">${esc(b.severity)}</i></b><span>${esc(CT?.baggage?.[k]?.effects || '')}</span>${CT?.baggage?.[k]?.story ? `<em>${esc(CT.baggage[k].story)}</em>` : ''}</label>`).join('')}</div>`;
}
function stepReview(c) {
  const C2 = cat();
  const am = c.ambitions || [];
  const r = W().ridingById[c.ridingId];
  const look = c.look || art.randomLook(`player-${c.name || 'x'}`, { gender: c.gender || 'm', born: 1979 - (c.age || 40) });
  return `<div class="ui-review"><div class="ui-poster">${art.posterPreview(look, { party: c.party, name: c.name || 'Your name', riding: r?.name || '', slogan: c.slogan || slogan(c) })}</div>
  <div><fieldset class="ui-fs"><legend>Ambitions (1–3, free)</legend><p class="ui-help">${esc(CT?.ambitionsNote || '')}</p><div class="ui-checkgrid">${Object.entries(C2.ambitions).map(([k, a]) => check('ambitions', k, am.includes(k), a, '', null)).join('')}</div></fieldset>
  <label class="ui-field"><span>Poster slogan</span><input type="text" maxlength="48" value="${esc(c.slogan || slogan(c))}" data-action="text" data-field="slogan"></label></div></div>`;
}
const slogan = (c) => rng('slogan', c.name || '').pick(['A strong voice for home', 'Working for you in Ottawa', 'Real change, right here', 'Common sense. Hard work.', 'Ours, in Ottawa']);

// ------------------------------------------------------------------------------------------------ wiring
export function mount(root, { args }) {
  if (args[0] === 'full' && +args[1] === 4) {
    const el = root.querySelector('#ui-builder');
    const c = choices();
    const r = W().ridingById[c.ridingId];
    builder?.destroy?.();
    builder = art.avatarBuilder(el, { look: c.look || undefined, gender: c.gender || 'm', born: 1979 - (c.age || 40), name: c.name || 'Your member', party: c.party || 'PC', riding: r?.name || '', seed: `player-${c.name || 'member'}`, onChange: (look) => { c.look = look; } });
    if (!c.look) c.look = builder.getLook();
  }
  root.querySelectorAll('input[data-action="text"], textarea[data-action="text"]').forEach((i) => i.addEventListener('change', () => { const c = choices(); const f = i.dataset.field; c[f] = f === 'age' ? +i.value : i.value; S.keepScroll = true; S.render(); }));
  const q = root.querySelector('input[data-action="riding-q"]');
  q?.addEventListener('input', () => { ridingFilter.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { S.keepScroll = true; S.render().then(() => { const n = document.querySelector('input[data-action="riding-q"]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }); }, 250); });
  root.querySelectorAll('[data-prov]').forEach((el) => { if (el.tagName !== 'BUTTON') el.addEventListener('click', () => { ridingFilter = { prov: el.dataset.prov, q: '' }; S.keepScroll = true; S.render(); }); });
  root.querySelectorAll('input[data-action="zero"]').forEach((i) => i.addEventListener('change', () => { const z = zero(); z[i.dataset.field] = i.type === 'checkbox' ? i.checked : i.value; S.keepScroll = true; S.render(); }));
  root.querySelectorAll('input[data-action="choose"]').forEach((i) => i.addEventListener('change', () => { const c = choices(); c[i.dataset.field] = i.value; S.keepScroll = true; S.render(); }));
  root.querySelectorAll('input[data-action="toggle"]').forEach((i) => i.addEventListener('change', () => {
    const c = choices(); const f = i.dataset.field;
    if (f === 'skills') { const l = (c.skills || []).map((s) => (typeof s === 'string' ? { id: s } : s)); c.skills = i.checked ? [...l, { id: i.value }] : l.filter((s) => s.id !== i.value); }
    else { const l = c[f] || []; c[f] = i.checked ? [...l.filter((x) => x !== i.value), i.value] : l.filter((x) => x !== i.value); }
    S.keepScroll = true; S.render();
  }));
}
export async function onAction(act, el) {
  const c = S.creation;
  if (act === 'quick-start') {
    const id = el.dataset.arch;
    const ch = applyArchetype(W(), id);
    const nameIn = document.querySelector(`input[data-arch-name="${id}"]`);
    if (nameIn?.value.trim()) ch.name = nameIn.value.trim();
    const a = cat().archetypes.find((x) => x.id === id);
    ch.look = archetypeLook(a);
    await start(ch);
    return true;
  }
  if (act === 'take-oath') { await start({ ...choices() }); return true; }
  if (!c) return false;
  if (act === 'attr') { const a = el.dataset.attr; c.attrs = { ...(c.attrs || {}) }; c.attrs[a] = Math.max(1, Math.min(10, (c.attrs[a] ?? 3) + +el.dataset.d)); S.keepScroll = true; S.render(); return true; }
  if (act === 'lang') { const l = el.dataset.lang; c.lang = { ...(c.lang || {}) }; c.lang[l] = Math.max(0, Math.min(3, (c.lang[l] ?? 0) + +el.dataset.d)); S.keepScroll = true; S.render(); return true; }
  if (act === 'file') { const f = el.dataset.file; const l = (c.skills || []).map((s) => (typeof s === 'string' ? { id: s } : s)); const has = l.some((s) => s.id === 'file' && s.file === f); c.skills = has ? l.filter((s) => !(s.id === 'file' && s.file === f)) : [...l, { id: 'file', file: f }]; S.keepScroll = true; S.render(); return true; }
  if (act === 'riding-prov') { ridingFilter = { prov: el.dataset.prov, q: '' }; S.keepScroll = true; S.render(); return true; }
  return false;
}
async function start(ch) {
  const prev = bpPreview(W(), ch);
  if (prev.errors.length) { toast(`Not yet: ${esc(prev.errors[0])}`, { kind: 'error' }); return; }
  const z = zero();
  const settings = { historicalDeaths: z.historicalDeaths, playerDeath: z.playerDeath, director: z.director, uiLang: z.uiLang, content: { corruption: z.corruption, adult: false, onScreenDeath: z.deaths === 'onscreen', satire: z.satire } };
  try {
    const seed = +(S.url.get('seed') || 0) || (Date.now() % 100000) + 1;
    S.game = await newGame(W(), ch, { seed, gmMode: gmMode(), settings, now: () => new Date().toISOString() });
    S.wireGame();
    S.creation = null;
    try { openWeek({ fresh: true }); } catch { /* the desk will clear it on the first render */ }
    await S.game.save('auto');
    sunburst('Sworn in!', { tone: 'blue', sub: `${ch.name}, Member for ${W().ridingById[ch.ridingId]?.name || ''}` });
    toast(`${esc(ch.name)} is sworn in as the Member for ${esc(W().ridingById[ch.ridingId]?.name || '')}.`, { kind: 'milestone' });
    location.hash = '#thread/cl-welcome';
  } catch (e) { toast(`The Clerk could not swear you in: ${esc(e.message)}`, { kind: 'error' }); }
}
