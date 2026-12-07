// Character creation: a life told in a few taps (owner, 7 Dec: "keep simplifying the biography process and make
// character creation and backstory fun. Auto populate the biography based on selections but allow a player to make
// changes"). Five plain questions answered with cards; every answer writes the next line of the life story on the
// page beside it (the poster, the timeline, the biography, the paper back home, the press kit) and quietly sets the
// sheet. No points on screen. The first question alone starts a game; nothing is ever chosen for the player, and
// "Surprise me" fills one question only when pressed (owner rule 34).
import { S, W, art, esc, toast, rng, gmMode } from '../core.js';
import { creationCatalog, ridingsForPicker, newGame, NOMINATION_OPEN } from '../../engine/api.js';
import { openWeek } from '../forum/plan.js';
import { sunburst } from '../kit/delight.js';
import { STYLED, POSITION_CARDS, TEMPERS, FLAWS, SECOND_LANGUAGE, COLOURS, JOB, TUNE, blankLife, tradeCards, wantCards, lifeErrors, lifeToChoices, attrsFromLife, tuneMove, cleanTune, nativeFor, placesFor, bornDefault, answered, GAME_YEAR } from '../../engine/life.js';
import { OFFICES, OFFICE_GROUPS, BANNERS, PROV_NAME, PROV_ORDER, PROV_REGION, PORTFOLIOS, SCALES, ENDED, BEGAN, PROV_ELECTIONS, FED_ELECTIONS, PLACES } from '../../engine/rules/offices.js';
import { newEntry, checkRecord, applyFix, normalizeEntry, bannersFor, knownCards, bodyNames, recordEffects, titleOf, FILE_WORDS, MAX_ENTRIES } from '../../engine/record.js';
import { compose, syncBio, bioText, editBio, resolvePending, bioPending, rewriteBio, BIO_MAX } from '../../engine/biography.js';
import { lifeFromSheet } from '../../engine/backstory.js';

const ZERO_DEFAULT = { corruption: 'full', satire: 'sharp', deaths: 'offscreen', historicalDeaths: true, playerDeath: false, director: 'front_page', uiLang: 'en' };
const ATTR_WORDS = { oratory: 'Speaking', media: 'The press', retail: 'Doorsteps', organization: 'Organising', policy: 'Policy', backroom: 'The back room', stamina: 'Stamina' };
let builder = null;
let ridingFilter = { prov: null, q: '' };
// what the page is showing: the open blank of an office sentence, the story tab, a fine-tune step in hand
const ui = { open: null, blank: null, tab: 'life', tuneFrom: null, outletQ: '', seen: {}, seenT: new Set(), last: '', likeness: false };

const cat = () => (S.catalog ||= creationCatalog(W()));
const ridingsFor = (c) => ridingsForPicker(W(), c.party || 'PC', true);
const ownable = (c, r) => r.winner === (c.party || 'PC') && !r.locked;
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const dice = (f) => `<button type="button" class="ui-btn ui-btn--small ui-dice" data-action="surprise" data-field="${f}" title="Fill in this question at random">Surprise me</button>`;
let CT = null;
async function creationText() { if (CT) return CT; try { const r = await fetch(new URL('../../data/creation-text.json', import.meta.url)); CT = await r.json(); } catch { CT = {}; } return CT; }
creationText().then(() => { if (S.route?.name === 'new' || S.route?.name === 'zero') S.render?.(); });

function choices() {
  if (!S.creation) {
    S.creation = { startMode: 'backbench', position: null, outlet: null, party: null, ridingId: null, ridingDeferred: false, name: '', look: null, gmNote: '', ambitions: [],
      life: blankLife(Math.floor(Math.random() * 1e9) + 1), record: [], bioMeta: null };
  }
  return S.creation;
}
/** The answers (made on first touch for choices that arrived another way). */
function life(c) { return (c.life ||= { ...blankLife(Math.floor(Math.random() * 1e9) + 1), ...lifeFromSheet(c), fromSheet: undefined }); }
function zero() { return (S.zero ||= { ...ZERO_DEFAULT }); }
const steps = (c) => ['Who are you?', c.position === 'media' ? 'Before the Gallery' : 'Before politics', 'What you have held', 'What you are like', 'What you want'];

// ------------------------------------------------------------------------------------------------ render
export function render({ sub, args }) {
  if (sub === 'zero') return sessionZero();
  return page(Math.max(1, Math.min(5, (args[0] === 'full' || args[0] === 'q' ? +args[1] : 1) || 1)));
}
function header(t, sub2) { return `<header class="ui-create-head"><a class="ui-back" href="#title">‹ Title</a><h1>${esc(t)}</h1>${sub2 ? `<p>${sub2}</p>` : ''}</header>`; }

function sessionZero() {
  const z = zero();
  const sz = CT?.sessionZero || {};
  const cap0 = (W().cartoonCaptions || {}).seesaw || {};
  const opt = (name, val, label, desc) => `<label class="ui-opt${z[name] === val ? ' is-on' : ''}"><input type="radio" name="z-${name}" value="${esc(val)}" data-action="zero" data-field="${name}" ${z[name] === val ? 'checked' : ''}><b>${esc(label)}</b>${desc ? `<span>${esc(desc)}</span>` : ''}</label>`;
  return `<section class="ui-create">${header('The tone of the game', 'How sharp the papers are and how busy the news. You can leave these as they are.')}
  <div class="ui-grid2">
    <fieldset class="ui-fs"><legend>Satire in the papers</legend>${Object.entries(sz.satire || { dry: '', sharp: '', savage: '' }).map(([k, v]) => opt('satire', k, k, v)).join('')}
      <figure class="ui-satire-sample"><figcaption>This week's cartoon caption at this setting:</figcaption><blockquote>${esc((cap0[z.satire] || '').replace('{cast0}', 'the Prime Minister').replace('{label}', 'the energy file'))}</blockquote></figure></fieldset>
    <fieldset class="ui-fs"><legend>The director</legend>${Object.entries(sz.director || { front_page: '', slow_news: '', wire_chaos: '' }).map(([k, v]) => opt('director', k, k.replace('_', ' '), v)).join('')}</fieldset>
  </div>
  <div class="ui-create-nav"><a class="ui-btn" href="#title">Back</a><a class="ui-btn ui-btn--gold" href="#new">Continue to your character ›</a></div></section>`;
}

/** Everything written from the answers so far (and the stored biography brought up to date with it). */
function story(c) {
  const cc = c.life ? c : { ...c, life: lifeFromSheet(c) };
  const out = compose(W(), cc);
  c.bioMeta = syncBio(c.bioMeta || null, out);
  return out;
}

function page(n) {
  const c = choices();
  const st = steps(c);
  const out = story(c);
  const errs = c.life ? lifeErrors(W(), c) : [];
  const ready = !errs.length;
  const body = [null, stepWho, stepBefore, stepHeld, stepLike, stepWant][n](c, out);
  const nav = `<div class="ui-create-nav ui-life-nav">${n > 1 ? `<a class="ui-btn" href="#new/full/${n - 1}">‹ Back</a>` : '<a class="ui-btn" href="#title">‹ Title</a>'}
    <span class="ui-life-navr">${n === 1 ? `<button type="button" class="ui-btn${ready ? '' : ' is-wait'}" data-action="take-oath" ${ready ? '' : 'aria-disabled="true"'}>Start now</button><a class="ui-btn ui-btn--gold" href="#new/full/2">Tell your story ›</a>`
    : n < 5 ? `<button type="button" class="ui-btn${ready ? '' : ' is-wait'}" data-action="take-oath">Start now</button><a class="ui-btn ui-btn--gold" href="#new/full/${n + 1}">Next: ${esc(st[n])} ›</a>`
    : '<button type="button" class="ui-btn ui-btn--gold ui-btn--big" data-action="take-oath">Begin</button>'}</span></div>`;
  // the latest line written, for the strip that follows the thumb on a small screen
  const changed = out.paras.filter((p) => ui.seen[p.key] !== undefined && ui.seen[p.key] !== p.text);
  if (changed.length) ui.last = changed[changed.length - 1].text.split(/(?<=[.!?])\s/)[0];
  else if (!ui.last && out.paras[0]) ui.last = out.paras[0].text.split(/(?<=[.!?])\s/)[0];
  return `<section class="ui-create ui-life">${header(S.successor ? 'A new character takes up the story' : 'Who will you be?', `Five short questions. Each answer writes your story; the first one is enough to start. <a href="#zero">Tone of the papers</a>`)}
  <ol class="ui-steps ui-life-steps">${st.map((t, i) => { const a = answered(c); const done = [a.who, a.before, a.held, a.like, a.want][i]; return `<li class="${i + 1 === n ? 'is-on' : done ? 'is-done' : ''}"><a href="#new/full/${i + 1}"><b>${done && i + 1 !== n ? '✓' : i + 1}</b><span>${esc(t)}</span></a></li>`; }).join('')}</ol>
  <a class="ui-life-strip" href="#ui-story" data-action="to-story"><b>Your story</b><span>${esc(ui.last || 'Your first answer starts it.')}</span></a>
  <div class="ui-life-cols"><div class="ui-life-q">${body}${n === 1 && errs.length && c.name ? `<p class="ui-life-need">To start: ${esc(errs.map((e) => e.replace(/\.$/, '')).join('; ').toLowerCase())}.</p>` : ''}${nav}</div>
  <aside class="ui-life-page" id="ui-story" aria-label="Your story so far">${storyPage(c, out)}</aside></div></section>`;
}

// ------------------------------------------------------------------------------------------------ the page that writes itself
function lookOf(c) {
  const g = STYLED[c.life?.styled]?.gender || c.gender || 'm';
  return c.look || art.randomLook(`player-${c.life?.seed || c.name || 'x'}`, { gender: g, born: +c.life?.born || (c.age ? GAME_YEAR - c.age : bornDefault(c.position)) });
}
function poster(c) {
  const r = W().ridingById[c.ridingId];
  const look = lookOf(c);
  const name = c.name || 'Your name';
  if (c.position === 'media') {
    const o = W().outletById?.[c.outlet]?.name || 'Your paper';
    return `<figure class="ui-presspass"><b class="ui-presspass-top">PRESS</b><div class="ui-presspass-face">${art.renderCaricature(art.normalizeLook(look), { idPrefix: 'pp', size: 120, expression: 'neutral' })}</div><strong>${esc(name)}</strong><span>${esc(o)}</span><i>Parliamentary Press Gallery · 1979</i></figure>`;
  }
  return art.posterPreview(look, { party: c.party || 'PC', name, riding: c.ridingDeferred ? '' : r?.name || '', slogan: c.slogan || slogan(c) });
}
function storyPage(c, out) {
  const meta = c.bioMeta;
  const tabs = [['life', 'Life story'], ['paper', 'The paper back home'], ['kit', 'Press kit']];
  const paras = (meta?.paras || []).filter((p) => p.text);
  const life = paras.length ? paras.map((p) => { const fresh = ui.seen[p.key] !== undefined && ui.seen[p.key] !== p.text; return `<p class="${fresh ? 'is-new' : ''}${p.mine ? ' is-mine' : ''}">${esc(p.text)}</p>`; }).join('') : '<p class="ui-dim">A blank page. Give yourself a name and it begins.</p>';
  const paper = `<div class="ui-hpaper"><div class="ui-hpaper-mast">${esc(out.paper.masthead)}</div><h3>${esc(out.paper.headline)}</h3>${out.paper.paras.map((p) => `<p>${esc(p)}</p>`).join('')}</div>`;
  const kit = `<p>${esc(out.kit)}</p><p class="ui-life-sig"><b>Signature:</b> ${esc(out.sig)}</p>`;
  const tl = out.timeline;
  const html = `<div class="ui-life-poster">${poster(c)}</div>
  <div class="ui-life-paper"><div class="ui-life-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="ui-life-tab${ui.tab === k ? ' is-on' : ''}" aria-selected="${ui.tab === k}" data-action="story-tab" data-tab="${k}">${l}</button>`).join('')}</div>
  <div class="ui-life-text ui-life-text--${ui.tab}">${ui.tab === 'paper' ? paper : ui.tab === 'kit' ? kit : life}</div></div>
  <ol class="ui-timeline" aria-label="Your life, and the country's">${tl.map((t) => { const key = `${t.year}|${t.label}`; const fresh = ui.seenT.size > 0 && !ui.seenT.has(key); return `<li class="ui-tl ui-tl--${t.kind}${fresh ? ' is-new' : ''}"><time>${t.year}${t.to && t.to !== t.year ? `–${t.still ? '' : String(t.to).slice(2)}` : ''}</time><span>${esc(t.label)}</span></li>`; }).join('')}</ol>`;
  // remember what was shown, so the next answer's lines can arrive
  ui.seen = Object.fromEntries(paras.map((p) => [p.key, p.text]));
  ui.seenT = new Set(tl.map((t) => `${t.year}|${t.label}`));
  return html;
}

// ------------------------------------------------------------------------------------------------ cards and chips
const card = (field, value, on, label, line, extra = '') => `<button type="button" class="ui-card${on ? ' is-on' : ''}" aria-pressed="${!!on}" data-action="pick" data-field="${field}" data-value="${esc(value)}" ${extra}><b>${esc(label)}</b>${line ? `<span>${esc(line)}</span>` : ''}</button>`;
const chip = (field, value, on, label, extra = '') => `<button type="button" class="ui-pill${on ? ' is-on' : ''}" aria-pressed="${!!on}" data-action="pick" data-field="${field}" data-value="${esc(value)}" ${extra}>${esc(label)}</button>`;
/** A question of the first screen: once answered it folds to one line (tap Change to reopen), so the page stays short. */
const qa = (key, done, summary, title, help, body, tool = '') => (done && ui.open !== key
  ? `<div class="ui-q ui-q--done"><span>${esc(title)}</span><b>${summary}</b><button type="button" class="ui-btn ui-btn--small" data-action="reopen" data-key="${key}">Change</button></div>`
  : q(title, help, body, tool));
const q = (title, help, body, tool = '') => `<fieldset class="ui-q"><legend>${esc(title)}</legend>${tool}${help ? `<p class="ui-help">${help}</p>` : ''}${body}</fieldset>`;

// ------------------------------------------------------------------------------------------------ 1. who you are
function stepWho(c) {
  const C2 = cat(), l = c.life || {};
  const pos = c.position;
  const outlets = C2.outlets.filter((o) => !/^O-local/.test(o.id));
  const shown = outlets.filter((o) => !ui.outletQ || o.name.toLowerCase().includes(ui.outletQ.toLowerCase())).slice(0, ui.outletQ ? 40 : 14);
  const banner = !pos ? '' : pos === 'media'
    ? qa('banner', !!c.outlet, esc(W().outletById?.[c.outlet]?.name || ''), 'Which paper or network?', '', `<label class="ui-field"><span>Search</span><input type="search" value="${esc(ui.outletQ)}" data-action="outlet-q" placeholder="Globe, CBC, Le Devoir…"></label><div class="ui-pills">${shown.map((o) => chip('outlet', o.id, c.outlet === o.id, o.name)).join('')}${c.outlet && !shown.some((o) => o.id === c.outlet) ? chip('outlet', c.outlet, true, W().outletById?.[c.outlet]?.name || '') : ''}</div>`, dice('outlet'))
    : qa('banner', !!c.party, `${c.party ? art.partyChip(c.party) : ''} ${esc(C2.parties[c.party]?.label || '')}`, 'Under which banner?', '', `<div class="ui-party-grid">${Object.entries(C2.parties).map(([k, p]) => `<button type="button" class="ui-party${c.party === k ? ' is-on' : ''}" aria-pressed="${c.party === k}" data-action="pick" data-field="party" data-value="${k}">${art.emblem(k, { size: 56 })}<b>${esc(p.label)}</b><span>${p.seats} seats${p.govt ? ' · the government' : ''}</span></button>`).join('')}</div>`, dice('party'));
  return `${q('Your name', '', `<div class="ui-life-name"><label class="ui-field"><span>Name</span><input type="text" maxlength="60" value="${esc(c.name || '')}" data-action="text" data-field="name" placeholder="Your name" autocomplete="off"></label>
    <div class="ui-pills" role="group" aria-label="Styled">${Object.entries(STYLED).map(([k, s]) => chip('styled', k, l.styled === k, s.label)).join('')}</div></div>`, dice('name'))}
  ${qa('position', !!pos, esc(POSITION_CARDS[pos]?.label || ''), 'What do you do?', '', `<div class="ui-cards">${Object.entries(POSITION_CARDS).map(([k, p]) => card('position', k, pos === k, p.label, p.line)).join('')}</div>`, dice('position'))}
  ${banner}
  ${pos && (c.party || c.outlet) ? home(c) : ''}`;
}
function home(c) {
  const l = c.life || {};
  const prov = l.homeProv;
  const places = prov ? placesFor(W(), c, prov) : [];
  const born = +l.born || bornDefault(c.position);
  const years = [1915, 1921, 1927, 1933, 1939, 1945, 1951];
  const homeDone = !!(prov && l.hometown);
  return `${qa('home', homeDone, `${esc(l.hometown || '')}, ${esc((PROV_NAME[prov] || '').replace(/^the /, ''))} · born ${born}`, 'Where is home?', '', `<div class="ui-pills" role="group" aria-label="Province">${PROV_ORDER.map((p) => chip('homeProv', p, prov === p, PROV_NAME[p].replace(/^the /, ''))).join('')}</div>
    ${prov ? `<div class="ui-cards ui-cards--towns">${places.slice(0, 12).map((p) => card('hometown', p.name, l.hometown === p.name, p.name, p.line || '')).join('')}</div>
    <label class="ui-field ui-field--inline"><span>Or another town</span><input type="text" maxlength="40" value="${esc(places.some((p) => p.name === l.hometown) ? '' : l.hometown || '')}" data-action="text" data-field="hometown" placeholder="Type its name"></label>` : ''}
    <div class="ui-life-born"><span>Born</span><div class="ui-pills">${years.map((y) => chip('born', y, born === y && !!l.born, String(y))).join('')}</div><label class="ui-field ui-field--inline"><span>or the year</span><input type="number" min="1911" max="1954" value="${esc(born)}" data-action="text" data-field="born" aria-label="Year of birth"></label><i>${GAME_YEAR - born} this year</i></div>`, dice('home'))}
  ${homeDone || c.ridingId || c.ridingDeferred ? ridingPicker(c) : ''}`;
}
function ridingPicker(c) {
  if (c.position !== 'media' && !c.party) return '';
  const rid = ridingsFor(c);
  const provs = Object.keys(rid).sort((a, b) => PROV_ORDER.indexOf(a) - PROV_ORDER.indexOf(b));
  const f = ridingFilter;
  const prov = f.prov || c.life?.homeProv || 'ON';
  const list = (rid[prov] || []).filter((r) => !f.q || r.name.toLowerCase().includes(f.q.toLowerCase()));
  const mp = c.position === 'mp';
  const later = mp ? '' : `<button type="button" class="ui-card ui-card--later${c.ridingDeferred ? ' is-on' : ''}" aria-pressed="${!!c.ridingDeferred}" data-action="riding-later"><b>Decide later</b><span>${c.position === 'media' ? 'A reporter needs no riding. You can choose a home riding later if you want one.' : 'Start with no riding: no association and no standing at home until you choose one, from My Office.'}</span></button>`;
  const title = mp ? 'Your riding' : c.position === 'candidate' ? 'Where will you run?' : 'Your home riding';
  const help = mp ? 'A seat your party won in May makes you its member. Pick another party\'s seat and you become a candidate there.' : c.position === 'candidate' ? 'Any riding: challenge another party\'s member, or contest your own party\'s nomination where the party allows it.' : '';
  const rdone = !!(c.ridingId || c.ridingDeferred);
  return qa('riding', rdone, c.ridingDeferred ? 'To be decided later' : esc(W().ridingById[c.ridingId]?.name || ''), title, help, `${later}
  <div class="ui-riding-list"><div class="ui-pills">${provs.map((p) => `<button type="button" class="ui-pill${p === prov ? ' is-on' : ''}" data-action="riding-prov" data-prov="${p}">${p}</button>`).join('')}</div>
  <label class="ui-field"><span>Search ${esc(PROV_NAME[prov].replace(/^the /, ''))}</span><input type="search" value="${esc(f.q)}" data-action="riding-q" placeholder="Riding name"></label>
  <ul class="ui-rlist">${list.map((r) => {
    const own = r.winner === c.party, mine = ownable(c, r) && mp;
    const closed = c.position !== 'media' && own && !mine && !NOMINATION_OPEN[c.party] && (mp || c.position === 'candidate');
    const inc = r.locked && r.heldBy ? W().npcs[r.heldBy]?.name : r.member1979;
    const note = !mp && c.position !== 'candidate' ? `Held by ${esc(inc || 'the sitting member')} (${esc(r.winner || '')}).` : mine ? (r.member1979 ? `You take ${esc(r.member1979)}'s place.` : '') : closed ? 'Your party protects its sitting member\'s nomination.' : own ? `Contest the nomination against ${esc(inc || 'the sitting member')}.` : `Challenge ${esc(inc || 'the incumbent')} (${esc(r.winner || '')}).`;
    return `<li class="${c.ridingId === r.id ? 'is-on' : ''}${closed ? ' is-locked' : ''}"><label><input type="radio" name="riding" value="${r.id}" data-action="choose" data-field="ridingId" ${c.ridingId === r.id ? 'checked' : ''} ${closed ? 'disabled' : ''}><b>${esc(r.name)}</b><span>${esc(r.winner || '')} · ${esc(r.margin)} · ${esc(r.setting || '')}, ${esc(r.language || '')}</span>${note ? `<span class="ui-held">${note}</span>` : ''}</label></li>`;
  }).join('') || '<li class="ui-dim">No ridings match.</li>'}</ul></div>`, dice('riding'));
}

// ------------------------------------------------------------------------------------------------ 2. before politics
function stepBefore(c) {
  const l = c.life || {};
  const g = STYLED[l.styled]?.gender || null;
  const cards = tradeCards(l.homeProv || W().ridingById[c.ridingId]?.prov || null, g);
  return q(c.position === 'media' ? 'What did you do before the Gallery?' : 'What did you do before politics?', 'One, or tap a second for "and also". Tap again to take it back.',
    `<div class="ui-cards">${cards.map((t) => card('trade', t.id, l.trade === t.id || l.trade2 === t.id, t.label, t.line)).join('')}</div>`, dice('trade'));
}

// ------------------------------------------------------------------------------------------------ 3. what you have held
const PRESENT = { mayor: ['mayor', 'reeve'], mla: ['member', 'minister', 'opposition', 'party_leader'] };
function stepHeld(c) {
  const l = c.life || {};
  const rec = c.record || [];
  const chk = checkRecord(W(), c);
  const job = JOB[c.position];
  const present = PRESENT[c.position];
  const cur = rec.find((e) => e.current);
  const jobQ = job ? q(job.ask, '', `<div class="ui-cards">${Object.entries(job.opts).map(([k, o]) => card('job', k, l.job === k, o.label, o.line)).join('')}</div>`) : '';
  const presentQ = present ? q(c.position === 'mayor' ? 'The office you hold today' : 'Your seat today', cur ? '' : 'Tap the one you hold. Every blank is already filled with a suggestion; change any of them.',
    cur ? entryView(c, cur, chk) : `<div class="ui-pills">${present.map((k) => `<button type="button" class="ui-pill" data-action="add-office" data-kind="${k}" data-current="1">${esc(OFFICES[k].label)}</button>`).join('')}</div>`) : '';
  const past = rec.filter((e) => !e.current);
  const general = chk.issues.filter((i) => i.entry == null);
  const fresh = l.fresh === true && !past.length;
  const adder = rec.length >= MAX_ENTRIES ? '' : `<div class="ui-office-add">${Object.entries(OFFICE_GROUPS).map(([g, gl]) => `<div class="ui-office-group"><h4>${esc(gl)}</h4><div class="ui-pills">${Object.entries(OFFICES).filter(([, d]) => d.group === g).map(([k, d]) => `<button type="button" class="ui-pill" data-action="add-office" data-kind="${k}">${esc(d.label)}</button>`).join('')}</div></div>`).join('')}</div>`;
  const fx = recordEffects(W(), c);
  return `${jobQ}${presentQ}
  ${q(present || job ? 'And before that: have you held office?' : 'Have you held office before?', 'Tap anything you have been. Each comes already filled in; tap a blank to change where, when, under what banner and what you were known for. A long record brings standing and expectations; a fresh face brings freedom.',
    `<button type="button" class="ui-card ui-card--later${fresh ? ' is-on' : ''}" aria-pressed="${fresh}" data-action="fresh"><b>Not yet: a fresh face</b><span>No record to defend, no old enemies, a longer honeymoon with the press.</span></button>
    ${past.map((e) => entryView(c, e, chk)).join('')}
    ${general.map((i) => `<p class="ui-fixnote">${esc(i.text)} ${i.fixes.map((f, j) => `<button type="button" class="ui-btn ui-btn--small" data-action="fix" data-i="${chk.issues.indexOf(i)}" data-f="${j}">${esc(f.label)}</button>`).join(' ')}</p>`).join('')}
    ${past.length ? `<p class="ui-life-weight"><b>${esc(fx.style ? cap(fx.style) : 'A light record')}.</b> ${esc(fx.explain.find((x) => /expected|fresh/i.test(x.title))?.lines[0] || '')}</p>` : ''}
    ${adder}`, dice('held'))}`;
}
/** One office as a sentence with tappable blanks, its gentle fixes, and the open blank's choices. */
function entryView(c, e, chk) {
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
  <button type="button" class="ui-office-x" data-action="drop-office" data-entry="${esc(e.id)}" aria-label="Remove ${esc(titleOf(e))}">Remove</button></div>`;
}
function blankEditor(c, e, blank) {
  const d = OFFICES[e.kind];
  const set = (v, label, on = false, line = '') => (line ? `<button type="button" class="ui-card${on ? ' is-on' : ''}" data-action="set-blank" data-value="${esc(v)}"><b>${esc(label)}</b><span>${esc(line)}</span></button>` : `<button type="button" class="ui-pill${on ? ' is-on' : ''}" data-action="set-blank" data-value="${esc(v)}">${esc(label)}</button>`);
  const typed = (ph, val = '', type = 'text', extra = '') => `<label class="ui-field ui-field--inline"><span>${type === 'number' ? 'Year' : 'Or type it'}</span><input type="${type}" ${extra} value="${esc(val)}" data-action="blank-text" placeholder="${esc(ph)}"></label>`;
  const born = +c.life?.born || bornDefault(c.position);
  let body = '';
  if (blank === 'prov') body = `<div class="ui-pills">${PROV_ORDER.map((p) => set(p, PROV_NAME[p].replace(/^the /, ''), e.prov === p)).join('')}</div>`;
  else if (blank === 'place') {
    if (d.where === 'riding') { const rs = (W().ridings || []).filter((r) => r.prov === e.prov); body = `<div class="ui-pills ui-pills--scroll">${rs.map((r) => set(r.name, r.name, e.place === r.name)).join('')}</div>${typed('Riding or town', '')}`; }
    else body = `<div class="ui-cards ui-cards--towns">${placesFor(W(), c, e.prov).slice(0, 12).map((p) => set(p.name, p.name, e.place === p.name, p.line || ' ')).join('')}</div>${typed(d.where === 'seat' ? 'Constituency or town' : 'Town, township or county', '')}`;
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

// ------------------------------------------------------------------------------------------------ 4. what you are like
function stepLike(c) {
  const l = c.life || {};
  const t = l.temper || [];
  const native = nativeFor(W(), c);
  const region = PROV_REGION[l.homeProv] || W().ridingById[c.ridingId]?.region || null;
  const colours = Object.entries(COLOURS).sort((a, b) => ((b[1].region || []).includes(region) ? 1 : 0) - ((a[1].region || []).includes(region) ? 1 : 0)).slice(0, 9);
  return `${q('What are you like?', 'Pick two. Each makes you better at something, and each has its catch.',
    `<div class="ui-cards">${Object.entries(TEMPERS).filter(([, v]) => !(v.not || []).includes(c.position)).map(([k, v]) => card('temper', k, t.includes(k), v.label, v.catch)).join('')}</div>`, dice('temper'))}
  ${q('And the catch your friends would add?', 'Optional. Nothing here is a scandal: it is temperament, and it buys you a little more ability elsewhere.', `<div class="ui-pills">${Object.entries(FLAWS).map(([k, v]) => chip('flaw', k, l.flaw === k, v.label)).join('')}</div>`)}
  ${q(native === 'fr' ? 'And in English?' : 'And in French?', '', `<div class="ui-pills">${SECOND_LANGUAGE.map((o) => chip('second', o.v, l.second === o.v, o.label)).join('')}</div>
    <p class="ui-life-native">First language: ${chip('native', 'en', native === 'en', 'English')}${chip('native', 'fr', native === 'fr', 'French')}</p>`)}
  ${q('One more thing about you', 'Optional: a line of colour.', `<div class="ui-pills">${colours.map(([k, v]) => chip('colour', k, l.colour === k, v.label)).join('')}</div>`)}`;
}

// ------------------------------------------------------------------------------------------------ 5. what you want, and the finished page
function stepWant(c, out) {
  const l = c.life || {};
  const legacy = !c.life;
  const wants = wantCards(c.position || 'mp', c.party);
  const have = l.want || (c.ambitions || [])[0];
  const pend = bioPending(c.bioMeta);
  const text = bioText(c.bioMeta);
  return `${q('What are you after?', 'One for now. You can add to it once you are in Ottawa.', `<div class="ui-cards">${wants.map((w) => card('want', w.id, have === w.id, w.label, w.line)).join('')}</div>`, dice('want'))}
  ${q('Your likeness', '', `<div class="ui-life-like"><div class="ui-poster">${poster(c)}</div><div><button type="button" class="ui-btn" data-action="shuffle-look">Shuffle</button> <button type="button" class="ui-btn" data-action="open-likeness">${ui.likeness ? 'Done' : 'Set every feature'}</button>
    ${c.position === 'media' ? '' : `<label class="ui-field"><span>Poster slogan</span><input type="text" maxlength="48" value="${esc(c.slogan || slogan(c))}" data-action="text" data-field="slogan"></label>`}</div></div><div id="ui-builder" class="ui-builder"${ui.likeness ? '' : ' hidden'}></div>`)}
  ${q('Your biography', 'Written from your answers. It is yours: change any of it. What you change is never written over.',
    `${pend.map((p) => `<div class="ui-bio-pending"><p><b>Your story changed.</b> This paragraph was yours; here is how it would read now.</p><div class="ui-bio-diff"><div><h5>Yours</h5><p>${esc(p.mine || '(you removed this paragraph)')}</p></div><div><h5>From your answers</h5><p>${esc(p.update)}</p></div></div><button type="button" class="ui-btn ui-btn--small ui-btn--gold" data-action="bio-update" data-key="${esc(p.key)}">Update this paragraph</button> <button type="button" class="ui-btn ui-btn--small" data-action="bio-keep" data-key="${esc(p.key)}">Keep mine</button></div>`).join('')}
    <label class="ui-field"><span>Life story</span><textarea class="ui-bio-edit" rows="12" maxlength="${BIO_MAX}" data-action="bio-text">${esc(text)}</textarea></label>
    <p class="ui-help">Shown on your Career page and to the game master; the short version goes under your posts: <i>${esc(out.sig)}</i></p>
    ${(c.bioMeta?.paras || []).some((p) => p.mine) ? '<button type="button" class="ui-btn ui-btn--small" data-action="bio-rewrite">Rewrite it all from my answers</button>' : ''}`)}
  ${legacy ? '' : fineTune(c)}
  <details class="ui-life-more"><summary>A private note to the game master (optional)</summary><label class="ui-field"><span>Up to 60 words</span><textarea rows="3" maxlength="400" data-action="text" data-field="gmNote">${esc(c.gmNote || '')}</textarea><i>${esc(CT?.gmNoteHelp || '')}</i></label></details>`;
}
function fineTune(c) {
  const a = attrsFromLife(W(), c).attrs;
  const tune = cleanTune(c.life?.tune);
  const used = Object.values(tune).filter((n) => n > 0).reduce((s, n) => s + n, 0);
  const sheet = lifeToChoices(W(), c);
  const words = [...sheet.traits.map((t) => cat().traits[t]?.label), ...sheet.skills.map((s) => (s.id === 'file' ? `${cap(FILE_WORDS[s.file] || s.file)} (a file you know)` : cat().skills[s.id]?.label))].filter(Boolean);
  return `<details class="ui-life-more ui-tune"${ui.tuneFrom || used ? ' open' : ''}><summary>Fine-tune (optional)</summary>
  <p class="ui-help">Your answers set these. Every path gives the same total, so nothing here needs adding up. To nudge: tap the one to take a step from, then the one to give it to. ${TUNE.moves - used} of ${TUNE.moves} moves left.</p>
  <div class="ui-pips">${Object.keys(a).map((k) => `<button type="button" class="ui-pip-row${ui.tuneFrom === k ? ' is-from' : ''}" data-action="tune" data-attr="${k}" aria-label="${esc(ATTR_WORDS[k])}: ${a[k]} of 10"><b>${esc(ATTR_WORDS[k])}</b><span class="ui-pip-dots" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i class="${i < a[k] ? 'is-on' : ''}"></i>`).join('')}</span>${tune[k] ? `<em>${tune[k] > 0 ? '+' : ''}${tune[k]}</em>` : ''}</button>`).join('')}</div>
  <p class="ui-help">${ui.tuneFrom ? `Taking one step from ${esc(ATTR_WORDS[ui.tuneFrom])}: tap where it goes.` : used ? '<button type="button" class="ui-btn ui-btn--small" data-action="tune-reset">Put them back</button>' : ''}</p>
  ${words.length ? `<p class="ui-help">Also yours: ${esc(words.join(', '))}.</p>` : ''}</details>`;
}
const slogan = (c) => rng('slogan', c.name || '').pick(['A strong voice for home', 'Working for you in Ottawa', 'Real change, right here', 'Common sense. Hard work.', 'Ours, in Ottawa']);

// ------------------------------------------------------------------------------------------------ surprise me (one question at a time, only when pressed)
const FIRST = { m: ['Donald', 'Gordon', 'Bruce', 'Pierre', 'Walter', 'Raymond', 'Stanley', 'Lucien', 'Murdoch', 'Henry'], f: ['Margaret', 'Jean', 'Louise', 'Hélène', 'Carol', 'Joan', 'Dorothy', 'Thérèse', 'Sheila', 'Ruth'] };
function surprise(c, f) {
  const C2 = cat(), l = life(c);
  const realNames = new Set(Object.values(W().npcs || {}).filter((n) => n.real).map((n) => n.name));
  if (f === 'name') {
    const g = STYLED[l.styled]?.gender || pick(['m', 'f']);
    const region = PROV_REGION[l.homeProv] || W().ridingById[c.ridingId]?.region || pick(['Atlantic', 'Quebec', 'Ontario', 'Prairies', 'BC']);
    const lang = region === 'Quebec' ? 'fr' : 'en';
    const lasts = W().names?.last?.[region]?.[lang] || W().names?.last?.Ontario?.en || ['MacLeod', 'Fraser', 'Campbell'];
    const firsts = W().names?.first?.[lang]?.[g]?.['1930s'] || FIRST[g];
    for (let i = 0; i < 20; i++) { c.name = `${pick(firsts)} ${pick(lasts)}`; if (!realNames.has(c.name)) break; }
    if (!l.styled) l.styled = g === 'm' ? 'mr' : pick(['mrs', 'miss', 'ms']);
  } else if (f === 'position') { setPosition(c, pick(Object.keys(POSITION_CARDS))); }
  else if (f === 'outlet') c.outlet = pick(C2.outlets.filter((o) => !/^O-local/.test(o.id))).id;
  else if (f === 'party') { c.party = pick(Object.keys(C2.parties)); c.ridingId = null; }
  else if (f === 'home') { l.homeProv = pick(PROV_ORDER.slice(0, 10)); l.hometown = pick(PLACES[l.homeProv]).name; ridingFilter = { prov: l.homeProv, q: '' }; }
  else if (f === 'riding') { const all = Object.values(ridingsFor(c)).flat().filter((r) => (l.homeProv ? r.prov === l.homeProv : true) && (c.position !== 'mp' || ownable(c, r))); const any = all.length ? all : Object.values(ridingsFor(c)).flat().filter((r) => c.position !== 'mp' || ownable(c, r)); if (any.length) { const r = pick(any); c.ridingId = r.id; c.ridingDeferred = false; ridingFilter = { prov: r.prov, q: '' }; } }
  else if (f === 'trade') { l.trade = pick(tradeCards(l.homeProv).slice(0, 8)).id; l.trade2 = null; }
  else if (f === 'held') { if (Math.random() < 0.35) { l.fresh = true; c.record = (c.record || []).filter((e) => e.current); } else if ((c.record || []).length < MAX_ENTRIES) { l.fresh = false; const kinds = Object.keys(OFFICES).filter((k) => !['other', 'premier', 'fed_minister', 'national_president', 'senator'].includes(k)); addOffice(c, pick(kinds), false); } if (JOB[c.position] && !l.job) l.job = pick(Object.keys(JOB[c.position].opts)); }
  else if (f === 'temper') { const ks = Object.keys(TEMPERS).filter((k) => !(TEMPERS[k].not || []).includes(c.position)); const a = pick(ks); l.temper = [a, pick(ks.filter((k) => k !== a))]; }
  else if (f === 'want') l.want = pick(wantCards(c.position || 'mp', c.party)).id;
}
function setPosition(c, v) {
  const l = life(c);
  c.position = v;
  l.job = null;
  if (v === 'mp') c.ridingDeferred = false;
  if (v === 'media') c.party = null; else c.outlet = null;
  // a present office belongs to the position that holds it
  c.record = (c.record || []).filter((e) => !e.current || (PRESENT[v] || []).includes(e.kind));
  if (l.want && !wantCards(v, c.party).some((w) => w.id === l.want)) l.want = null;
  l.temper = (l.temper || []).filter((t) => !(TEMPERS[t].not || []).includes(v));
}
function addOffice(c, kind, current) {
  c.record ||= [];
  if (c.record.length >= MAX_ENTRIES) { toast(`A life has room for ${MAX_ENTRIES} offices here.`, { kind: 'warn' }); return null; }
  const e = newEntry(W(), { ...c, life: life(c) }, kind, { current: !!current });
  if (current && ['mayor', 'reeve'].includes(kind)) e.council = 'split';
  c.record.push(e);
  life(c).fresh = false;
  ui.blank = null;
  return e;
}

// ------------------------------------------------------------------------------------------------ wiring
function again() { S.keepScroll = true; return S.render(); }
export function mount(root, { args }) {
  const c = choices();
  if (ui.likeness) {
    const el = root.querySelector('#ui-builder');
    if (el) {
      const r = W().ridingById[c.ridingId];
      builder?.destroy?.();
      builder = art.avatarBuilder(el, { look: lookOf(c), gender: STYLED[c.life?.styled]?.gender || c.gender || 'm', born: +c.life?.born || 1940, name: c.name || 'Your name', party: c.party || 'PC', riding: r?.name || '', seed: `player-${c.life?.seed || c.name || 'x'}`, onChange: (look) => { c.look = look; const box = document.querySelector('.ui-life-like .ui-poster'); if (box) box.innerHTML = poster(c); } });
    }
  }
  void args;
  root.querySelectorAll('input[data-action="text"], textarea[data-action="text"]').forEach((i) => i.addEventListener('change', () => {
    const f = i.dataset.field;
    if (f === 'born') { const y = Math.max(1911, Math.min(1954, Math.round(+i.value) || bornDefault(c.position))); life(c).born = y; }
    else if (f === 'hometown') { if (i.value.trim()) { life(c).hometown = i.value.trim().slice(0, 40); ui.open = null; } }
    else c[f] = i.value;
    again();
  }));
  root.querySelectorAll('textarea[data-action="bio-text"]').forEach((i) => i.addEventListener('change', () => { story(c); c.bioMeta = editBio(c.bioMeta, i.value); again(); }));
  root.querySelectorAll('input[data-action="blank-text"]').forEach((i) => i.addEventListener('change', () => { const ed = i.closest('.ui-blank-ed'); if (ed && String(i.value).trim()) { setBlank(c, ed.dataset.entry, ed.dataset.blank, i.value); again(); } }));
  const refocus = (sel) => () => { const n = document.querySelector(sel); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch { /* not a text field */ } } };
  const rq = root.querySelector('input[data-action="riding-q"]');
  rq?.addEventListener('input', () => { ridingFilter.q = rq.value; clearTimeout(rq._t); rq._t = setTimeout(() => again().then(refocus('input[data-action="riding-q"]')), 250); });
  const oq = root.querySelector('input[data-action="outlet-q"]');
  oq?.addEventListener('input', () => { ui.outletQ = oq.value; clearTimeout(oq._t); oq._t = setTimeout(() => again().then(refocus('input[data-action="outlet-q"]')), 250); });
  root.querySelectorAll('input[data-action="zero"]').forEach((i) => i.addEventListener('change', () => { const z = zero(); z[i.dataset.field] = i.type === 'checkbox' ? i.checked : i.value; again(); }));
  root.querySelectorAll('input[data-action="choose"]').forEach((i) => i.addEventListener('change', () => {
    c[i.dataset.field] = i.value;
    if (i.dataset.field === 'ridingId') {
      c.ridingDeferred = false; ui.open = null;
      const r = Object.values(ridingsFor(c)).flat().find((x) => x.id === i.value);
      if (r && !c.life?.homeProv) life(c).homeProv = r.prov;
      if (r && c.position === 'mp' && !ownable(c, r)) { setPosition(c, 'candidate'); toast(r.winner === c.party ? 'You will contest the nomination as a candidate.' : 'You will challenge the incumbent as a candidate.'); }
    }
    again();
  }));
}
function setBlank(c, id, blank, raw) {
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
export async function onAction(act, el) {
  if (act === 'take-oath') { await start({ ...choices() }); return true; }
  if (act === 'zero') return false;
  const c = S.creation;
  if (!c) return false;
  if (act === 'to-story') { document.getElementById('ui-story')?.scrollIntoView({ behavior: 'smooth' }); return true; }
  if (act === 'reopen') { ui.open = ui.open === el.dataset.key ? null : el.dataset.key; again(); return true; }
  if (act === 'story-tab') { ui.tab = el.dataset.tab; again(); return true; }
  if (act === 'surprise') { surprise(c, el.dataset.field); again(); return true; }
  if (act === 'pick') {
    const f = el.dataset.field, v = el.dataset.value, l = life(c);
    if (['position', 'party', 'outlet', 'hometown'].includes(f)) ui.open = null;
    if (f === 'homeProv') ui.open = 'home';
    if (f === 'position') setPosition(c, v);
    else if (f === 'party') { if (c.party !== v) { c.party = v; if (c.position === 'mp') c.ridingId = null; } }
    else if (f === 'outlet') c.outlet = v;
    else if (f === 'styled') l.styled = v;
    else if (f === 'homeProv') { l.homeProv = v; if (!(PLACES[v] || []).some((p) => p.name === l.hometown)) l.hometown = ''; ridingFilter = { prov: v, q: '' }; }
    else if (f === 'hometown') l.hometown = v;
    else if (f === 'born') l.born = +v;
    else if (f === 'trade') { if (l.trade === v) { l.trade = l.trade2; l.trade2 = null; } else if (l.trade2 === v) l.trade2 = null; else if (!l.trade) l.trade = v; else if (!l.trade2) l.trade2 = v; else { l.trade = v; l.trade2 = null; } }
    else if (f === 'job') l.job = l.job === v ? null : v;
    else if (f === 'temper') { const t = (l.temper || []).slice(); if (t.includes(v)) l.temper = t.filter((x) => x !== v); else { t.push(v); l.temper = t.slice(-2); } }
    else if (f === 'flaw') l.flaw = l.flaw === v ? null : v;
    else if (f === 'second') l.second = +v;
    else if (f === 'native') l.native = v;
    else if (f === 'colour') l.colour = l.colour === v ? null : v;
    else if (f === 'want') l.want = l.want === v ? null : v;
    again(); return true;
  }
  if (act === 'fresh') { const l = life(c); l.fresh = !(l.fresh === true); if (l.fresh) c.record = (c.record || []).filter((e) => e.current); ui.blank = null; again(); return true; }
  if (act === 'add-office') { addOffice(c, el.dataset.kind, el.dataset.current === '1'); again(); return true; }
  if (act === 'drop-office') { c.record = (c.record || []).filter((e) => e.id !== el.dataset.entry); ui.blank = null; again(); return true; }
  if (act === 'blank') { const on = ui.blank?.entry === el.dataset.entry && ui.blank?.blank === el.dataset.blank; ui.blank = on ? null : { entry: el.dataset.entry, blank: el.dataset.blank }; again(); return true; }
  if (act === 'set-blank') { const ed = el.closest('.ui-blank-ed'); if (ed) setBlank(c, ed.dataset.entry, ed.dataset.blank, el.dataset.value); again(); return true; }
  if (act === 'fix') { const chk = checkRecord(W(), c); const f = chk.issues[+el.dataset.i]?.fixes[+el.dataset.f]; if (f) { life(c); applyFix(c, f); for (const e of c.record || []) normalizeEntry(c, e); } again(); return true; }
  if (act === 'tune') {
    const k = el.dataset.attr;
    if (!ui.tuneFrom) ui.tuneFrom = k;
    else if (ui.tuneFrom === k) ui.tuneFrom = null;
    else { const t = tuneMove(W(), c, ui.tuneFrom, k); if (t) life(c).tune = t; else toast(`That is as far as ${esc(ATTR_WORDS[k])} and ${esc(ATTR_WORDS[ui.tuneFrom])} can move.`, { kind: 'warn' }); ui.tuneFrom = null; }
    again(); return true;
  }
  if (act === 'tune-reset') { life(c).tune = {}; ui.tuneFrom = null; again(); return true; }
  if (act === 'shuffle-look') { const g = STYLED[c.life?.styled]?.gender || c.gender || 'm'; c.look = art.randomLook(`shuffle-${Math.random()}`, { gender: g, born: +c.life?.born || bornDefault(c.position) }); again(); return true; }
  if (act === 'open-likeness') { ui.likeness = !ui.likeness; if (!ui.likeness) builder?.destroy?.(); if (ui.likeness && !c.look) c.look = lookOf(c); again(); return true; }
  if (act === 'bio-update' || act === 'bio-keep') { c.bioMeta = resolvePending(c.bioMeta, el.dataset.key, act === 'bio-update'); again(); return true; }
  if (act === 'bio-rewrite') { c.bioMeta = rewriteBio(story(c)); again(); return true; }
  if (act === 'riding-later') { c.ridingDeferred = !c.ridingDeferred; if (c.ridingDeferred) c.ridingId = null; ui.open = c.ridingDeferred ? null : 'riding'; again(); return true; }
  if (act === 'riding-prov') { ridingFilter = { prov: el.dataset.prov, q: '' }; again(); return true; }
  return false;
}
async function start(ch) {
  const errs = ch.life ? lifeErrors(W(), ch) : [];
  if (errs.length) { toast(`Not yet: ${esc(errs[0])}`, { kind: 'error' }); if (!/^#new(\/full\/1)?$/.test(location.hash)) location.hash = '#new/full/1'; return; }
  const chk = ch.life ? checkRecord(W(), ch) : { issues: [] };
  if (chk.issues.length) { toast(`One thing to settle first: ${esc(chk.issues[0].text)}`, { kind: 'warn' }); location.hash = '#new/full/3'; return; }
  if (ch.life && !ch.look) ch.look = lookOf(ch);
  const z = zero();
  const settings = { historicalDeaths: ZERO_DEFAULT.historicalDeaths, playerDeath: ZERO_DEFAULT.playerDeath, director: z.director, uiLang: z.uiLang, content: { corruption: ZERO_DEFAULT.corruption, adult: false, onScreenDeath: false, satire: z.satire } };
  ui.open = null; ui.blank = null; ui.tuneFrom = null; ui.likeness = false; ui.seen = {}; ui.seenT = new Set(); ui.last = '';
  if (S.successor && S.game) {
    try {
      const mode = S.successor;
      await S.game.succeed(ch, { mode });
      S.successor = null; S.creation = null;
      S.wireGame();
      await S.game.save('auto');
      toast(`${esc(ch.name)} takes up the story.`, { kind: 'milestone' });
      location.hash = '#office';
    } catch (e) { toast(`That did not work: ${esc(e.message)}`, { kind: 'error' }); }
    return;
  }
  try {
    const seed = +(S.url.get('seed') || 0) || (Date.now() % 100000) + 1;
    S.game = await newGame(W(), ch, { seed, gmMode: gmMode(), settings, now: () => new Date().toISOString() });
    S.wireGame();
    S.creation = null;
    try { openWeek({ fresh: true }); } catch { /* the desk will clear it on the first render */ }
    await S.game.save('auto');
    const isMp = (ch.position || 'mp') === 'mp';
    const role = isMp ? `Member for ${W().ridingById[ch.ridingId]?.name || 'your riding'}` : cat().positions[ch.position]?.label || 'a new voice in Ottawa';
    sunburst(isMp ? 'Sworn in!' : 'You begin!', { tone: 'blue', sub: `${ch.name}, ${role}` });
    toast(`${esc(ch.name)} begins as ${esc(role)}.`, { kind: 'milestone' });
    location.hash = '#thread/cl-welcome';
  } catch (e) { toast(`The Clerk could not swear you in: ${esc(e.message)}`, { kind: 'error' }); }
}
