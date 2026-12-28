// Character creation: a life told in a few taps (owner, 7 Dec: "keep simplifying the biography process and make
// character creation and backstory fun. Auto populate the biography based on selections but allow a player to make
// changes"). Five plain questions answered with cards; every answer writes the next line of the life story on the
// page beside it (the poster, the timeline, the biography, the paper back home, the press kit) and quietly sets the
// sheet. No points on screen. The first question alone starts a game; nothing is ever chosen for the player, and
// "Surprise me" fills one question only when pressed (owner rule 34).
import { S, W, art, esc, toast, rng, gmMode } from '../core.js';
import { creationCatalog, ridingsForPicker, newGame, archiveAutosave } from '../../engine/api.js';
import { openWeek } from '../forum/plan.js';
import { sentences } from '../../engine/util.js';
import { sheet } from '../kit/sheets.js';
import { longDate, weekStart } from '../../engine/time.js';
import { ridingFit, seatNow, SENATE_DIVISIONS, SENATE_CLOSED } from '../../engine/life.js';
import { STYLED, POSITION_CARDS, TEMPERS, FLAWS, SECOND_LANGUAGE, COLOURS, JOB, TUNE, blankLife, tradeCards, wantCards, lifeErrors, lifeToChoices, attrsFromLife, tuneMove, cleanTune, nativeFor, placesFor, bornDefault, answered, GAME_YEAR } from '../../engine/life.js';
import { OFFICES, OFFICE_GROUPS, PROV_NAME, PROV_ORDER, PROV_REGION, PLACES } from '../../engine/rules/offices.js';
import { titleOf, newEntry, checkRecord, applyFix, normalizeEntry, recordEffects, FILE_WORDS, MAX_ENTRIES } from '../../engine/record.js';
import { compose, syncBio, bioText, editBio, resolvePending, bioPending, rewriteBio, BIO_MAX } from '../../engine/biography.js';
import { lifeFromSheet } from '../../engine/backstory.js';
import { entryView as officeEntry, setBlank as officeSet } from '../kit/officeform.js';
import { regionPlateId } from '../forum/places.js';
import { loadPeople } from '../kit/plate.js';
import { ring } from '../kit/inputs.js';

const ZERO_DEFAULT = { corruption: 'full', satire: 'sharp', deaths: 'offscreen', historicalDeaths: true, playerDeath: false, director: 'front_page', uiLang: 'en' };
const AGE_MIN = 25, AGE_MAX = 68;
const ATTR_WORDS = { oratory: 'Speaking', media: 'The press', retail: 'Doorsteps', organization: 'Organising', policy: 'Policy', backroom: 'The back room', stamina: 'Stamina' };
let builder = null;
let ridingFilter = { prov: null, q: '' };
// what the page is showing: the open blank of an office sentence, the story tab, a fine-tune step in hand
const ui = { open: null, blank: null, tab: 'life', tuneFrom: null, outletQ: '', seen: {}, seenT: new Set(), last: '', likeness: false };

const cat = () => (S.catalog ||= creationCatalog(W()));
const ridingsFor = (c) => ridingsForPicker(W(), c.party || 'PC', true);
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const dice = (f) => `<button type="button" class="pr-textkey pr-dice" data-action="surprise" data-field="${f}" title="Fill in this question at random">Surprise me</button>`;
let CT = null;
async function creationText() { if (CT) return CT; try { const r = await fetch(new URL('../../data/creation-text.json', import.meta.url)); CT = await r.json(); } catch { CT = {}; } return CT; }
creationText().then(() => { if (S.route?.name === 'new' || S.route?.name === 'zero') S.render?.(); });

/** Everything this screen remembers between renders, back to blank: a new character starts from nothing (owner rule 34). */
export function resetBuilder() {
  ridingFilter = { prov: null, q: '' };
  Object.assign(ui, { open: null, blank: null, tab: 'life', tuneFrom: null, outletQ: '', seen: {}, seenT: new Set(), last: '', likeness: false });
  builder?.destroy?.(); builder = null;
}
function choices() {
  if (!S.creation) {
    resetBuilder();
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
  const opt = (name, val, label, desc) => ring({ name: `z-${name}`, value: val, label, note: desc, checked: z[name] === val, attrs: `data-action="zero" data-field="${name}"` });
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
  // the record's own impossibilities (two offices at once, a change of government) count too: Start waits for them
  let recIssues = [];
  try { recIssues = c.life ? (checkRecord(W(), c).issues || []).map((x) => x.text) : []; } catch { recIssues = []; }
  const errs = [...(c.life ? lifeErrors(W(), c, liveState()) : []), ...recIssues];
  const ready = !errs.length;
  const body = [null, stepWho, stepBefore, stepHeld, stepLike, stepWant][n](c, out);
  const dis = ready ? '' : ' disabled aria-disabled="true" title="Not yet: see what is still needed"';
  const nav = `<div class="ui-create-nav ui-life-nav">${n > 1 ? `<a class="ui-btn" href="#new/full/${n - 1}">‹ Back</a>` : '<a class="ui-btn" href="#title">‹ Title</a>'}
    <span class="ui-life-navr">${n === 1 ? `<button type="button" class="ui-btn${ready ? '' : ' is-wait'}" data-action="take-oath"${dis}>Start now</button><a class="ui-btn ui-btn--gold" href="#new/full/2">Tell your story ›</a>`
    : n < 5 ? `<button type="button" class="ui-btn${ready ? '' : ' is-wait'}" data-action="take-oath"${dis}>Start now</button><a class="ui-btn ui-btn--gold" href="#new/full/${n + 1}">Next: ${esc(st[n])} ›</a>`
    : `<button type="button" class="ui-btn k-stamp" data-action="take-oath"${dis}>Begin</button>`}</span></div>`;
  const need = errs.length && (String(c.name || '').trim() || c.position || n > 1) ? `<p class="ui-life-need">To start: ${esc(errs.map((e) => e.replace(/\.$/, '')).join('; '))}.</p>` : '';
  // the latest line written, for the strip that follows the thumb on a small screen
  const changed = out.paras.filter((p) => ui.seen[p.key] !== undefined && ui.seen[p.key] !== p.text);
  if (changed.length) ui.last = sentences(changed[changed.length - 1].text)[0] || '';
  else if (!ui.last && out.paras[0] && String(c.name || '').trim()) ui.last = sentences(out.paras[0].text)[0] || '';
  return `<section class="ui-create ui-life">${header(liveState() ? 'A new character takes up the story' : 'Who will you be?', `Five short questions. Each answer writes your story; the first one is enough to start. <a href="#zero">Tone of the papers</a>`)}
  <ol class="ui-steps ui-life-steps">${st.map((t, i) => { const a = answered(c); const done = [a.who, a.before, a.held, a.like, a.want][i]; return `<li class="${i + 1 === n ? 'is-on' : done ? 'is-done' : ''}"><a href="#new/full/${i + 1}"${i + 1 === n ? ' aria-current="step"' : ''}><b>${i + 1}</b><span>${esc(t)}${done && i + 1 !== n ? '<span class="ui-sr"> (answered)</span>' : ''}</span></a></li>`; }).join('')}</ol>
  <a class="ui-life-strip" href="#ui-story" data-action="to-story"><b>Your story</b><span>${esc(ui.last || 'Your first answer starts it.')}</span></a>
  <div class="ui-life-cols"><div class="ui-life-q">${body}${need}${nav}</div>
  <aside class="ui-life-page" id="ui-story" aria-label="Your story so far">${storyPage(c, out, n)}</aside></div></section>`;
}

// ------------------------------------------------------------------------------------------------ the page that writes itself
function lookOf(c) {
  const g = STYLED[c.life?.styled]?.gender || c.gender || 'm';
  return c.look || art.randomLook(`player-${c.life?.seed || c.name || 'x'}`, { gender: g, born: +c.life?.born || (c.age ? GAME_YEAR - c.age : bornDefault(c.position)) });
}
/**
 * The player's name object while the character is made: a typed card (name, post, riding, party, slogan), or a press
 * pass for a journalist. Nobody is drawn. Before the player has a name the margin holds the
 * file's cover sheet instead, its lines filled in as the answers come. The print is the one chosen from the sheet.
 */
function poster(c) {
  const r = W().ridingById[c.ridingId];
  const typed = String(c.name || '').trim();
  const print = chosenPrint(c), pic = print ? `<span class="pr-namecard-print">${printImg(print, 120)}</span>` : '';
  const name = typed || 'Your name';
  if (c.position === 'media') {
    const o = W().outletById?.[c.outlet]?.name || 'Your paper';
    return `<figure class="ui-presspass"><b class="ui-presspass-top">PRESS</b>${pic}<strong>${esc(name)}</strong><span>${esc(o)}</span><i>Parliamentary Press Gallery · ${GAME_YEAR}</i></figure>`;
  }
  const P = c.party ? art.PARTY[c.party] : null;
  const riding = c.ridingDeferred ? '' : r?.name || '';
  const line = c.slogan || (P ? slogan(c) : '');
  return `<figure class="ui-presspass ui-presspass--plain pr-namecard"${P ? ` style="--edge:${P.color}"` : ''}>${pic}<strong>${esc(name)}</strong>${POSITION_CARDS[c.position]?.label ? `<span>${esc(POSITION_CARDS[c.position].label)}</span>` : ''}${riding ? `<span>${esc(riding)}</span>` : ''}${P ? `<span>${esc(P.name)}</span>` : ''}${line ? `<i>${esc(line)}</i>` : ''}</figure>`;
}
function storyPage(c, out, n = 1) {
  const meta = c.bioMeta;
  const tabs = [['life', 'Life story'], ['paper', 'The paper back home'], ['kit', 'Press kit']];
  // a page stays blank until there is a name to write about
  const blank = !String(c.name || '').trim();
  const paras = blank ? [] : (meta?.paras || []).filter((p) => p.text);
  const life = paras.length ? paras.map((p) => { const fresh = ui.seen[p.key] !== undefined && ui.seen[p.key] !== p.text; return `<p class="${fresh ? 'is-new' : ''}${p.mine ? ' is-mine' : ''}">${esc(p.text)}</p>`; }).join('') : '<p class="ui-dim">A blank page. Give yourself a name and it begins.</p>';
  const waiting = '<p class="ui-dim">A blank page. Give yourself a name and it begins.</p>';
  const paper = blank ? waiting : `<div class="ui-hpaper pr-clipping g-stock stock--newsprint">${art.plate(regionPlateId({ prov: c.life?.homeProv || c.prov }), { ratio: '3:2', className: 'pr-hpaper-plate' })}<div class="ui-hpaper-mast">${esc(out.paper.masthead)}</div><h3>${esc(out.paper.headline)}</h3>${out.paper.paras.map((p) => `<p>${esc(p)}</p>`).join('')}</div>`;
  const kit = blank ? waiting : `<p>${esc(out.kit)}</p><p class="ui-life-sig"><b>Signature:</b> ${esc(out.sig)}</p>`;
  if (blank) {
    // the cover sheet of an empty file: what is known is typed in, the rest is a ruled line
    const P = c.party ? art.PARTY[c.party]?.name : '', r = W().ridingById[c.ridingId]?.name || '';
    const rows = [['Name', ''], ['Post', POSITION_CARDS[c.position]?.label || ''], c.position === 'media' ? ['Paper', W().outletById?.[c.outlet]?.name || ''] : ['Party', P], ['Home', c.life?.hometown || ''], ['Born', c.life?.born || ''], ...(c.position === 'media' ? [] : [['Riding', r]])];
    return `<div class="pr-coversheet"><h2>Personnel file</h2><p>House of Commons, Ottawa · opened ${esc(longDate(weekStart(1), false))}</p><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><p class="pr-coversheet-note">Give yourself a name and your story begins on this page.</p></div>`;
  }
  const tl = out.timeline;
  // the last step has the poster and the life story in the page itself: the margin keeps the paper, the kit and the timeline
  const last = n >= 5;
  const shown = last ? tabs.filter(([k]) => k !== 'life') : tabs;
  const tab = last && ui.tab === 'life' ? 'kit' : ui.tab;
  const html = `${last ? '' : `<div class="ui-life-poster">${poster(c)}</div>`}
  <div class="ui-life-paper"><div class="ui-life-tabs" role="tablist">${shown.map(([k, l]) => `<button type="button" role="tab" class="ui-life-tab${tab === k ? ' is-on' : ''}" aria-selected="${tab === k}" data-action="story-tab" data-tab="${k}">${l}</button>`).join('')}</div>
  <div class="ui-life-text ui-life-text--${tab}">${tab === 'paper' ? paper : tab === 'kit' ? kit : life}</div></div>
  <ol class="ui-timeline" aria-label="Your life, and the country's"${tl.length ? '' : ' hidden'}>${tl.map((t) => { const key = `${t.year}|${t.label}`; const fresh = ui.seenT.size > 0 && !ui.seenT.has(key); return `<li class="ui-tl ui-tl--${t.kind}${fresh ? ' is-new' : ''}"><time>${t.year}${t.to && t.to !== t.year ? `–${t.still ? '' : String(t.to).slice(2)}` : ''}</time><span>${esc(t.label)}</span></li>`; }).join('')}</ol>`;
  // remember what was shown, so the next answer's lines can arrive
  ui.seen = Object.fromEntries(paras.map((p) => [p.key, p.text]));
  ui.seenT = new Set(tl.map((t) => `${t.year}|${t.label}`));
  return html;
}

// ------------------------------------------------------------------------------------------------ cards and chips
const card = (field, value, on, label, line, extra = '', head = '') => `<button type="button" class="ui-card${on ? ' is-on' : ''}" aria-pressed="${!!on}" data-action="pick" data-field="${field}" data-value="${esc(value)}" ${extra}>${head}<b>${esc(label)}</b>${line ? `<span>${esc(line)}</span>` : ''}</button>`;
const chip = (field, value, on, label, extra = '') => `<button type="button" class="ui-pill${on ? ' is-on' : ''}" aria-pressed="${!!on}" data-action="pick" data-field="${field}" data-value="${esc(value)}" ${extra}>${esc(label)}</button>`;
/** A question of the first screen: once answered it folds to one line (tap Change to reopen), so the page stays short. */
const qa = (key, done, summary, title, help, body, tool = '') => (done && ui.open !== key
  ? `<div class="ui-q ui-q--done"><span>${esc(title)}</span><b>${summary}</b><button type="button" class="ui-btn ui-btn--small" data-action="reopen" data-key="${key}">Change</button></div>`
  : q(title, help, body, tool));
const q = (title, help, body, tool = '') => `<fieldset class="ui-q"><legend>${esc(title)}</legend>${tool}${help ? `<p class="ui-help">${help}</p>` : ''}${body}</fieldset>`;

// ------------------------------------------------------------------------------------------------ 1. who you are
const DOOR_OF = { mp: 'place-commons', candidate: 'place-sparks-street', senator: 'place-senate', staffer: 'place-langevin', organiser: 'place-caucus-door', media: 'newsstand-kiosk', mla: 'room-legislature', mayor: 'inst-conference-centre', lobbyist: 'place-wellington', union: 'place-centre-block', business: 'inst-bank' };
function stepWho(c) {
  const C2 = cat(), l = c.life || {};
  const pos = c.position;
  const outlets = C2.outlets.filter((o) => !/^O-local/.test(o.id));
  const shown = outlets.filter((o) => !ui.outletQ || o.name.toLowerCase().includes(ui.outletQ.toLowerCase())).slice(0, ui.outletQ ? 40 : 14);
  const banner = !pos ? '' : pos === 'media'
    ? qa('banner', !!c.outlet, esc(W().outletById?.[c.outlet]?.name || ''), 'Which paper or network?', '', `<label class="ui-field"><span>Search</span><input class="k-line" type="search" value="${esc(ui.outletQ)}" data-action="outlet-q" placeholder="Globe, CBC, Le Devoir…"></label><div class="ui-pills">${shown.map((o) => chip('outlet', o.id, c.outlet === o.id, o.name)).join('')}${c.outlet && !shown.some((o) => o.id === c.outlet) ? chip('outlet', c.outlet, true, W().outletById?.[c.outlet]?.name || '') : ''}</div>`, dice('outlet'))
    : qa('banner', !!c.party, `${c.party ? art.partyChip(c.party) : ''} ${esc(C2.parties[c.party]?.label || '')}`, 'Under which banner?', '', `<div class="ui-party-grid">${Object.entries(C2.parties).map(([k, p]) => { const shut = pos === 'senator' && SENATE_CLOSED[k]; return `<button type="button" class="ui-party${c.party === k ? ' is-on' : ''}${shut ? ' is-shut' : ''}" aria-pressed="${c.party === k}" data-action="pick" data-field="party" data-value="${k}"${shut ? ' disabled' : ''}>${art.emblem(k, { size: 56 })}<b>${esc(p.label)}</b><span>${shut ? esc(shut) : partySeats(k, p)}</span></button>`; }).join('')}</div>`, dice('party'));
  // the doors on the position cards: photographs when every card holds one, else none (never one card with a picture among bare ones)
  const posPics = Object.fromEntries(Object.keys(POSITION_CARDS).map((k) => { return [k, art.plate(DOOR_OF[k] || '', { ratio: '3:1', className: 'pr-poscard-plate', sizes: '240px' }) || '']; }));
  if (Object.values(posPics).some((h) => !h)) for (const k of Object.keys(posPics)) posPics[k] = '';
  return `${q('Your name', '', `<div class="ui-life-name"><label class="ui-field"><span>Name</span><input class="k-line" type="text" maxlength="60" value="${esc(c.name || '')}" data-action="text" data-field="name" placeholder="Your name" autocomplete="off"></label>
    <div class="ui-pills" role="group" aria-label="Styled">${Object.entries(STYLED).map(([k, s]) => chip('styled', k, l.styled === k, s.label)).join('')}</div></div>`, dice('name'))}
  ${qa('position', !!pos, esc(POSITION_CARDS[pos]?.label || ''), 'What do you do?', '', `<div class="ui-lifecards pr-poscards">${Object.entries(POSITION_CARDS).map(([k, p]) => card('position', k, pos === k, p.label, p.line, '', posPics[k] || '')).join('')}</div>`, dice('position'))}
  ${pos === 'mayor' || pos === 'mla' ? q(pos === 'mayor' ? 'Mayor of which town?' : 'Member for which provincial seat?', 'Leave it empty and it is your home town.', `<label class="ui-field ui-field--inline"><span>${pos === 'mayor' ? 'Town or city' : 'Seat'}</span><input class="k-line" type="text" maxlength="40" value="${esc(c.presentPlace || '')}" data-action="text" data-field="presentPlace" placeholder="${esc(l.hometown || 'Your home town')}"></label>`) : ''}
  ${banner}
  ${pos && (c.party || c.outlet) ? home(c) : ''}`;
}
/** A party card's line: its seats and whether it governs, as the House stands (now, for a successor). */
function partySeats(k, p) {
  const s = liveState();
  if (!s) return `${p.seats} seats${p.govt ? ' · the government' : ''}`;
  const n = s.parties?.[k]?.seats ?? 0;
  return `${n} seat${n === 1 ? '' : 's'}${s.government?.party === k ? ' · the government' : ''}`;
}
function home(c) {
  const l = c.life || {};
  const prov = l.homeProv;
  const places = prov ? placesFor(W(), c, prov) : [];
  const born = +l.born || bornDefault(c.position);
  // the years on offer move with the year the story stands in (a successor in 2020 was not born in 1915)
  const shift = GAME_YEAR - 1979;
  const years = [1915, 1921, 1927, 1933, 1939, 1945, 1951].map((y) => y + shift);
  const homeDone = !!(prov && l.hometown);
  return `${qa('home', homeDone, `${esc(l.hometown || '')}, ${esc((PROV_NAME[prov] || '').replace(/^the /, ''))} · born ${born}`, 'Where is home?', '', `<div class="ui-pills" role="group" aria-label="Province">${PROV_ORDER.map((p) => chip('homeProv', p, prov === p, PROV_NAME[p].replace(/^the /, ''))).join('')}</div>
    ${prov ? `<div class="ui-lifecards ui-lifecards--towns">${places.slice(0, 12).map((p) => card('hometown', p.name, l.hometown === p.name, p.name, p.line || '')).join('')}</div>
    <label class="ui-field ui-field--inline"><span>Or another town</span><input class="k-line" type="text" maxlength="40" value="${esc(places.some((p) => p.name === l.hometown) ? '' : l.hometown || '')}" data-action="text" data-field="hometown" placeholder="Type its name"></label>` : ''}
    <div class="ui-life-born"><span>Born</span><div class="ui-pills">${years.map((y) => chip('born', y, born === y && !!l.born, String(y))).join('')}</div><label class="ui-field ui-field--inline"><span>or the year</span><input class="k-line" type="number" min="${GAME_YEAR - AGE_MAX}" max="${GAME_YEAR - AGE_MIN}" value="${esc(born)}" data-action="text" data-field="born" aria-label="Year of birth"></label><i>${GAME_YEAR - born} this year</i></div>`, dice('home'))}
  ${homeDone || c.ridingId || c.ridingDeferred ? ridingPicker(c) : ''}
  ${homeDone || c.ridingId || c.ridingDeferred ? photographs(c) : ''}`;
}
/** The contact sheet: the prints of the library for the way the player is styled and the age they are. */
const printsOf = (c) => art.playerPrints({ presents: STYLED[c.life?.styled]?.gender || c.gender || null, born: +c.life?.born || (c.age ? GAME_YEAR - c.age : bornDefault(c.position)) });
/** The print chosen, while it is still one of the sheet's (another age or another title has another sheet). */
const chosenPrint = (c) => (c.look?.v === 2 && c.look.portrait ? printsOf(c).find((p) => p.id === c.look.portrait) || null : null);
const printImg = (p, px) => `<img class="ap-print" data-print="${esc(p.id)}" src="${esc(p.src)}" srcset="${esc(p.srcset)}" sizes="${px}px" width="${p.w}" height="${p.h}" alt="" loading="lazy" decoding="async" style="background-color:${esc(p.avg)}">`;
/** "Your photograph": there only when the library is on and holds prints for this player; it is never asked for. */
function photographs(c) {
  const list = printsOf(c);
  if (!list.length) return '';
  const now = chosenPrint(c);
  return q('Your photograph', 'Optional. Choose a print for your file, or leave the file without one.', `<div class="pr-contact" role="group" aria-label="The contact sheet">${list.map((p, i) => `<button type="button" class="pr-contact-print${now?.id === p.id ? ' is-on' : ''}" aria-pressed="${now?.id === p.id}" aria-label="${esc(`Print ${i + 1}: ${p.says}`)}" data-action="pick" data-field="photo" data-value="${esc(p.id)}">${printImg(p, 140)}<i aria-hidden="true">${i + 1}</i></button>`).join('')}</div>`);
}
/** The live House for a successor (seats as they stand now); null for a new game (the May 1979 result). */
const liveState = () => (S.game?.state?.ending ? S.game.state : null);
/** How a riding fits the answers (life.js ridingFit): ok, closed, or (for an MP) a contest that starts as a candidate. */
const fitOf = (c, r) => (c.position === 'media' || !c.party ? { ok: true, line: '' } : ridingFit(W(), c, W().ridingById[r.id] || r, liveState()));
/** A seat the answers cannot start in (the same rule as the engine's): never offered, never picked by Surprise me. */
const seatClosed = (c, r) => { const f = fitOf(c, r); return !f.ok && !(c.position === 'mp' && f.contest); };
function ridingPicker(c) {
  if (c.position !== 'media' && !c.party) return '';
  if (c.position === 'senator') return senatePicker(c);
  const rid = ridingsFor(c);
  const provs = Object.keys(rid).sort((a, b) => PROV_ORDER.indexOf(a) - PROV_ORDER.indexOf(b));
  const f = ridingFilter;
  const prov = f.prov || c.life?.homeProv || 'ON';
  const list = (rid[prov] || []).filter((r) => !f.q || r.name.toLowerCase().includes(f.q.toLowerCase()));
  const mp = c.position === 'mp';
  const live = !!liveState();
  const later = mp ? '' : `<button type="button" class="ui-card ui-card--later${c.ridingDeferred ? ' is-on' : ''}" aria-pressed="${!!c.ridingDeferred}" data-action="riding-later"><b>Decide later</b><span>${c.position === 'media' ? 'A reporter needs no riding. You can choose a home riding later if you want one.' : 'Start with no riding: no association and no standing at home until you choose one, from My Office.'}</span></button>`;
  const title = mp ? 'Your riding' : c.position === 'candidate' ? 'Where will you run?' : 'Your home riding';
  const help = mp ? (live ? 'A new member can take only a seat that is vacant now, through its by-election. Any other seat you contest as a candidate.' : 'A seat your party won in May makes you its member. Any other seat you contest as a candidate: that choice is listed on its own, below.') : c.position === 'candidate' ? 'Any riding: challenge another party\'s member, or contest your own party\'s nomination where the party allows it.' : '';
  const rdone = !!(c.ridingId || c.ridingDeferred);
  const row = (r) => {
    const fit = fitOf(c, r), closed = seatClosed(c, r);
    return `<li class="${c.ridingId === r.id ? 'is-on' : ''}${closed ? ' is-locked' : ''}"><label><input class="k-ring" type="radio" name="riding" value="${r.id}" data-action="choose" data-field="ridingId" ${c.ridingId === r.id ? 'checked' : ''} ${closed ? 'disabled' : ''}><b>${esc(r.name)}</b><span>${esc(live ? seatNow(W(), W().ridingById[r.id], liveState())?.party || 'vacant' : r.winner || '')} · ${esc(r.margin)} · ${esc(r.setting || '')}, ${esc(r.language || '')}</span>${fit.line ? `<span class="ui-held">${esc(fit.line)}</span>` : ''}</label></li>`;
  };
  let rows;
  if (mp) {
    const own = list.filter((r) => fitOf(c, r).ok), contest = list.filter((r) => !fitOf(c, r).ok && fitOf(c, r).contest), shut = list.filter((r) => seatClosed(c, r));
    rows = `${own.length ? own.map(row).join('') : `<li class="ui-dim">${live ? 'No seat is vacant here now.' : 'Your party holds no open seat here.'}</li>`}
    ${contest.length ? `<li class="ui-rgroup" role="presentation"><b>Contest the nomination: you start as a candidate</b><span>Pick one of these and you begin as your party's candidate there, not its member: a nomination or an election to win first.</span></li>${contest.map(row).join('')}` : ''}${shut.map(row).join('')}`;
  } else rows = list.map(row).join('');
  return qa('riding', rdone, c.ridingDeferred ? 'To be decided later' : esc(W().ridingById[c.ridingId]?.name || ''), title, help, `${later}
  <div class="ui-riding-list">${art.plate(regionPlateId({ prov }), { ratio: '3:1', className: 'pr-region-plate' })}<div class="ui-pills">${provs.map((p) => `<button type="button" class="ui-pill${p === prov ? ' is-on' : ''}" aria-pressed="${p === prov}" data-action="riding-prov" data-prov="${p}">${p}</button>`).join('')}</div>
  <label class="ui-field"><span>Search ${esc(PROV_NAME[prov].replace(/^the /, ''))}</span><input class="k-line" type="search" value="${esc(f.q)}" data-action="riding-q" placeholder="Riding name"></label>
  <ul class="ui-rlist">${rows || '<li class="ui-dim">No ridings match.</li>'}</ul></div>`, dice('riding'));
}
/** A senator is summoned for a province (or a Quebec division), never a riding. */
function senatePicker(c) {
  const done = !!c.division;
  return qa('riding', done, esc((PROV_NAME[c.division] || '').replace(/^the /, '')), 'Summoned for which province?', 'A senator sits for a province (in Quebec, a senatorial division), not a riding: no voters, no association, a whole province to speak for.',
    `<div class="ui-pills" role="group" aria-label="Senate division">${SENATE_DIVISIONS.map((p) => chip('division', p, c.division === p, PROV_NAME[p].replace(/^the /, ''))).join('')}</div>`, dice('riding'));
}

// ------------------------------------------------------------------------------------------------ 2. before politics
function stepBefore(c) {
  const l = c.life || {};
  const g = STYLED[l.styled]?.gender || null;
  const cards = tradeCards(l.homeProv || W().ridingById[c.ridingId]?.prov || null, g);
  return q(c.position === 'media' ? 'What did you do before the Gallery?' : 'What did you do before politics?', 'One, or tap a second for "and also". Tap again to take it back.',
    `<div class="ui-lifecards">${cards.map((t) => card('trade', t.id, l.trade === t.id || l.trade2 === t.id, t.label, t.line)).join('')}</div>`, dice('trade'));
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
  const jobQ = job ? q(job.ask, '', `<div class="ui-lifecards">${Object.entries(job.opts).map(([k, o]) => card('job', k, l.job === k, o.label, o.line)).join('')}</div>`) : '';
  const presentQ = present ? q(c.position === 'mayor' ? 'The office you hold today' : 'Your seat today', cur ? '' : 'Tap the one you hold. Every blank is already filled with a suggestion; change any of them.',
    cur ? officeEntry(c, cur, chk, ui) : `<div class="ui-pills">${present.map((k) => `<button type="button" class="ui-btn ui-btn--small" data-action="add-office" data-kind="${k}" data-current="1">${esc(OFFICES[k].label)}</button>`).join('')}</div>`) : '';
  const past = rec.filter((e) => !e.current);
  const general = chk.issues.filter((i) => i.entry == null);
  const fresh = l.fresh === true && !past.length;
  const adder = rec.length >= MAX_ENTRIES ? '' : `<div class="ui-office-add">${Object.entries(OFFICE_GROUPS).map(([g, gl]) => `<div class="ui-office-group"><h4>${esc(gl)}</h4><div class="ui-pills">${Object.entries(OFFICES).filter(([, d]) => d.group === g).map(([k, d]) => `<button type="button" class="ui-btn ui-btn--small" data-action="add-office" data-kind="${k}">${esc(d.label)}</button>`).join('')}</div></div>`).join('')}</div>`;
  const fx = recordEffects(W(), c);
  return `${jobQ}${presentQ}
  ${q(present || job ? 'And before that: have you held office?' : 'Have you held office before?', 'Tap anything you have been. Each comes already filled in; tap a blank to change where, when, under what banner and what you were known for. A long record brings standing and expectations; a fresh face brings freedom.',
    `<button type="button" class="ui-card ui-card--later${fresh ? ' is-on' : ''}" aria-pressed="${fresh}" data-action="fresh"><b>Not yet: a fresh face</b><span>No record to defend, no old enemies, a longer honeymoon with the press.</span></button>
    ${past.map((e) => officeEntry(c, e, chk, ui)).join('')}
    ${general.map((i) => `<p class="ui-fixnote">${esc(i.text)} ${i.fixes.map((f, j) => `<button type="button" class="ui-btn ui-btn--small" data-action="fix" data-i="${chk.issues.indexOf(i)}" data-f="${j}">${esc(f.label)}</button>`).join(' ')}</p>`).join('')}
    ${past.length ? `<p class="ui-life-weight"><b>${esc(fx.style ? cap(fx.style) : 'A light record')}.</b> ${esc(fx.explain.find((x) => /expected|fresh/i.test(x.title))?.lines[0] || '')}</p>` : ''}
    ${adder}`, dice('held'))}`;
}
// ------------------------------------------------------------------------------------------------ 4. what you are like
function stepLike(c) {
  const l = c.life || {};
  const t = l.temper || [];
  const native = nativeFor(W(), c);
  const region = PROV_REGION[l.homeProv] || W().ridingById[c.ridingId]?.region || null;
  const colours = Object.entries(COLOURS).sort((a, b) => ((b[1].region || []).includes(region) ? 1 : 0) - ((a[1].region || []).includes(region) ? 1 : 0)).slice(0, 9);
  return `${q('What are you like?', 'Pick two. Each makes you better at something, and each has its catch.',
    `<div class="ui-lifecards">${Object.entries(TEMPERS).filter(([, v]) => !(v.not || []).includes(c.position)).map(([k, v]) => card('temper', k, t.includes(k), v.label, v.catch)).join('')}</div>`, dice('temper'))}
  ${q('And the catch your friends would add?', 'Optional. Nothing here is a scandal: it is temperament, and it buys you a little more ability elsewhere.', `<div class="ui-pills">${Object.entries(FLAWS).map(([k, v]) => chip('flaw', k, l.flaw === k, v.label)).join('')}</div>`)}
  ${q(native === 'fr' ? 'And in English?' : 'And in French?', '', `<div class="ui-pills">${SECOND_LANGUAGE.map((o) => chip('second', o.v, l.second === o.v, o.label)).join('')}</div>
    <p class="ui-life-native">First language: ${chip('native', 'en', native === 'en', 'English')}${chip('native', 'fr', native === 'fr', 'French')}</p>`)}
  ${c.position === 'media' ? q('Privately, which way do you lean?', 'Optional. Nobody is told; it colours, a little, who trusts you.', `<div class="ui-pills">${[['PC', 'Conservative'], ['LIB', 'Liberal'], ['NDP', 'New Democrat']].map(([k, v]) => chip('lean', k, l.lean === k, v)).join('')}</div>`) : ''}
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
  return `${q('What are you after?', 'One for now. You can add to it once you are in Ottawa.', `<div class="ui-lifecards">${wants.map((w) => card('want', w.id, have === w.id, w.label, w.line)).join('')}</div>`, dice('want'))}
  ${q(c.position === 'media' ? 'Your press pass' : 'Your name card', '', `<div class="ui-life-like"><div class="ui-poster">${poster(c)}</div>${c.position === 'media' ? '' : `<div><label class="ui-field"><span>Slogan</span><input class="k-line" type="text" maxlength="48" value="${esc(c.slogan || slogan(c))}" data-action="text" data-field="slogan"></label></div>`}</div>`)}
  ${q('Your biography', 'Written from your answers. It is yours: change any of it. What you change is never written over.',
    `${pend.map((p) => `<div class="ui-bio-pending"><p><b>Your story changed.</b> This paragraph was yours; here is how it would read now.</p><div class="ui-bio-diff"><div><h5>Yours</h5><p>${esc(p.mine || '(you removed this paragraph)')}</p></div><div><h5>From your answers</h5><p>${esc(p.update)}</p></div></div><button type="button" class="ui-btn ui-btn--small ui-btn--gold" data-action="bio-update" data-key="${esc(p.key)}">Update this paragraph</button> <button type="button" class="ui-btn ui-btn--small" data-action="bio-keep" data-key="${esc(p.key)}">Keep mine</button></div>`).join('')}
    <label class="ui-field"><span>Life story</span><textarea class="k-lines ui-bio-edit" rows="12" maxlength="${BIO_MAX}" data-action="bio-text">${esc(text)}</textarea></label>
    <p class="ui-help">Shown on your Career page and to the game master; the short version goes under your posts: <i>${esc(out.sig)}</i></p>
    ${(c.bioMeta?.paras || []).some((p) => p.mine) ? '<button type="button" class="ui-btn ui-btn--small" data-action="bio-rewrite">Rewrite it all from my answers</button>' : ''}`)}
  ${legacy ? '' : fineTune(c)}
  <details class="ui-life-more"><summary>A private note to the game master (optional)</summary><label class="ui-field"><span>Up to 60 words</span><textarea class="k-lines" rows="3" maxlength="400" data-action="text" data-field="gmNote">${esc(c.gmNote || '')}</textarea><i>${esc(CT?.gmNoteHelp || '')}</i></label></details>`;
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
  else if (f === 'riding') {
    if (c.position === 'senator') { c.division = PROV_ORDER.includes(l.homeProv) && SENATE_DIVISIONS.includes(l.homeProv) ? l.homeProv : pick(SENATE_DIVISIONS); c.ridingId = null; c.ridingDeferred = false; return; }
    // only seats the answers can start in (an MP: seats the party holds and can take); home first, then the province
    const all = Object.values(ridingsFor(c)).flat().filter((r) => !seatClosed(c, r) && (c.position !== 'mp' || fitOf(c, r).ok));
    const home = String(l.hometown || '').trim().toLowerCase();
    const town = home ? all.filter((r) => r.name.toLowerCase().split(/[—–\-\s]+/).some((w) => w && home.split(/[\s-]+/).includes(w)) || r.name.toLowerCase().includes(home)) : [];
    const byProv = all.filter((r) => l.homeProv && r.prov === l.homeProv);
    const pool = town.length ? town : byProv.length ? byProv : all;
    if (pool.length) { const r = pick(pool); c.ridingId = r.id; c.ridingDeferred = false; ridingFilter = { prov: r.prov, q: '' }; }
  }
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
  if (v === 'senator' && SENATE_CLOSED[c.party]) { c.party = null; ui.open = 'banner'; }
  if (v !== 'senator') c.division = null; else { c.ridingId = null; c.ridingDeferred = false; }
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
  // the library of prints is read when the builder first opens; the contact sheet is laid out when it is in
  if (!ui.prints) loadPeople().then((any) => { ui.prints = true; if (any && S.route?.name === 'new' && photographs(c)) again(); }, () => {});
  void args;
  // a field's change fires on blur, often from the press of the next button (a name typed, then Ms. tapped at once):
  // the page is redrawn only after that press has landed, so the tap is never swallowed
  if (!root._pressWatch) {
    root._pressWatch = true;
    root.addEventListener('pointerdown', () => { ui.pressing = true; }, true);
    window.addEventListener('pointerup', () => { if (!ui.pressing) return; ui.pressing = false; if (ui.redrawAfter) { ui.redrawAfter = false; setTimeout(() => { again(); }, 0); } }, true);
  }
  root.querySelectorAll('input[data-action="text"], textarea[data-action="text"]').forEach((i) => i.addEventListener('change', () => {
    const f = i.dataset.field;
    if (f === 'born') { const y = Math.max(GAME_YEAR - AGE_MAX, Math.min(GAME_YEAR - AGE_MIN, Math.round(+i.value) || bornDefault(c.position))); life(c).born = y; }
    else if (f === 'hometown') { if (i.value.trim()) { life(c).hometown = i.value.trim().slice(0, 40); ui.open = null; } }
    else c[f] = i.value;
    if (ui.pressing) { ui.redrawAfter = true; return; }
    again();
  }));
  // the biography is as tall as what is written in it (field-sizing in the style sheet where the browser has it)
  root.querySelectorAll('textarea.ui-bio-edit').forEach((t) => { if (globalThis.CSS?.supports?.('field-sizing', 'content')) return; const grow = () => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 4}px`; }; t.addEventListener('input', grow); grow(); });
  root.querySelectorAll('textarea[data-action="bio-text"]').forEach((i) => i.addEventListener('change', () => { story(c); c.bioMeta = editBio(c.bioMeta, i.value); again(); }));
  root.querySelectorAll('input[data-action="blank-text"]').forEach((i) => i.addEventListener('change', () => { const ed = i.closest('.ui-blank-ed'); if (ed && String(i.value).trim()) { officeSet(c, ed.dataset.entry, ed.dataset.blank, i.value, ui); again(); } }));
  const rq = root.querySelector('input[data-action="riding-q"]');
  rq?.addEventListener('input', () => { ridingFilter.q = rq.value; clearTimeout(rq._t); rq._t = setTimeout(() => again(), 250); });
  const oq = root.querySelector('input[data-action="outlet-q"]');
  oq?.addEventListener('input', () => { ui.outletQ = oq.value; clearTimeout(oq._t); oq._t = setTimeout(() => again(), 250); });
  root.querySelectorAll('input[data-action="zero"]').forEach((i) => i.addEventListener('change', () => { const z = zero(); z[i.dataset.field] = i.type === 'checkbox' ? i.checked : i.value; again(); }));
  root.querySelectorAll('input[data-action="choose"]').forEach((i) => i.addEventListener('change', () => {
    c[i.dataset.field] = i.value;
    if (i.dataset.field === 'ridingId') {
      c.ridingDeferred = false; ui.open = null;
      const r = Object.values(ridingsFor(c)).flat().find((x) => x.id === i.value);
      if (r && !c.life?.homeProv) life(c).homeProv = r.prov;
      // an MP's pick from the "contest the nomination" group: the group says so, and the page now shows a candidate
      if (r && c.position === 'mp' && !fitOf(c, r).ok) { setPosition(c, 'candidate'); toast(`You start as the candidate in ${esc(r.name)}: ${esc(fitOf(c, r).line || 'a nomination to win first.')}`); }
    }
    again();
  }));
}
export async function onAction(act, el) {
  if (act === 'take-oath') { await start({ ...choices() }); return true; }
  if (act === 'zero') return false;
  if (act === 'poster-flip') { const f = el.closest('[data-flip]'); if (f) await art.flipCard(f); return true; }
  const c = S.creation;
  if (!c) return false;
  if (act === 'to-story') { document.getElementById('ui-story')?.scrollIntoView({ behavior: document.documentElement.classList.contains('is-reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return true; }
  if (act === 'reopen') { ui.open = ui.open === el.dataset.key ? null : el.dataset.key; again(); return true; }
  if (act === 'story-tab') { ui.tab = el.dataset.tab; again(); return true; }
  if (act === 'surprise') { surprise(c, el.dataset.field); again(); return true; }
  if (act === 'pick') {
    const f = el.dataset.field, v = el.dataset.value, l = life(c);
    if (['position', 'party', 'outlet', 'hometown'].includes(f)) ui.open = null;
    if (f === 'homeProv') ui.open = 'home';
    if (f === 'position') setPosition(c, v);
    else if (f === 'party') {
      if (c.party !== v) {
        c.party = v;
        // a seat the new banner closes (or, for an MP, does not hold) is cleared and the riding question reopened
        const r = c.ridingId && W().ridingById[c.ridingId];
        if (r && (seatClosed(c, r) || (c.position === 'mp' && !fitOf(c, r).ok))) { c.ridingId = null; ui.open = 'riding'; }
      }
    }
    else if (f === 'division') { c.division = v; c.ridingId = null; c.ridingDeferred = false; ui.open = null; }
    else if (f === 'outlet') c.outlet = v;
    else if (f === 'styled') l.styled = v;
    else if (f === 'photo') c.look = c.look?.portrait === v ? null : { v: 2, portrait: v };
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
    else if (f === 'lean') l.lean = l.lean === v ? null : v;
    else if (f === 'want') l.want = l.want === v ? null : v;
    again(); return true;
  }
  if (act === 'fresh') { const l = life(c); l.fresh = !(l.fresh === true); if (l.fresh) c.record = (c.record || []).filter((e) => e.current); ui.blank = null; again(); return true; }
  if (act === 'add-office') { addOffice(c, el.dataset.kind, el.dataset.current === '1'); again(); return true; }
  if (act === 'drop-office') { c.record = (c.record || []).filter((e) => e.id !== el.dataset.entry); ui.blank = null; again(); return true; }
  if (act === 'blank') { const on = ui.blank?.entry === el.dataset.entry && ui.blank?.blank === el.dataset.blank; ui.blank = on ? null : { entry: el.dataset.entry, blank: el.dataset.blank }; again(); return true; }
  if (act === 'set-blank') { const ed = el.closest('.ui-blank-ed'); if (ed) officeSet(c, ed.dataset.entry, ed.dataset.blank, el.dataset.value, ui); again(); return true; }
  if (act === 'fix') { const chk = checkRecord(W(), c); const f = chk.issues[+el.dataset.i]?.fixes[+el.dataset.f]; if (f) { life(c); applyFix(c, f); for (const e of c.record || []) normalizeEntry(c, e); } again(); return true; }
  if (act === 'tune') {
    const k = el.dataset.attr;
    if (!ui.tuneFrom) ui.tuneFrom = k;
    else if (ui.tuneFrom === k) ui.tuneFrom = null;
    else { const t = tuneMove(W(), c, ui.tuneFrom, k); if (t) life(c).tune = t; else toast(`That is as far as ${esc(ATTR_WORDS[k])} and ${esc(ATTR_WORDS[ui.tuneFrom])} can move.`, { kind: 'warn' }); ui.tuneFrom = null; }
    again(); return true;
  }
  if (act === 'tune-reset') { life(c).tune = {}; ui.tuneFrom = null; again(); return true; }
  if (act === 'bio-update' || act === 'bio-keep') { c.bioMeta = resolvePending(c.bioMeta, el.dataset.key, act === 'bio-update'); again(); return true; }
  if (act === 'bio-rewrite') { c.bioMeta = rewriteBio(story(c)); again(); return true; }
  if (act === 'riding-later') { c.ridingDeferred = !c.ridingDeferred; if (c.ridingDeferred) c.ridingId = null; ui.open = c.ridingDeferred ? null : 'riding'; again(); return true; }
  if (act === 'riding-prov') { ridingFilter = { prov: el.dataset.prov, q: '' }; again(); return true; }
  return false;
}
/** What the player is, in the builder's own words: the position card, the office held today, the riding or paper. */
export function roleLine(ch) {
  const pos = ch.position || 'mp';
  const r = ch.ridingDeferred ? null : W().ridingById[ch.ridingId];
  const cur = (ch.record || []).find((e) => e.current && e.to == null);
  if (cur && ['mayor', 'mla'].includes(pos)) return cap(titleOf(cur));
  if (pos === 'mp') return `${POSITION_CARDS.mp.label} for ${r?.name || 'your riding'}`;
  if (pos === 'media') return `${POSITION_CARDS.media.label}, ${W().outletById?.[ch.outlet]?.name || 'your paper'}`;
  if (pos === 'senator') return `${POSITION_CARDS.senator.label} for ${(PROV_NAME[ch.division] || '').replace(/^the /, '') || 'your province'}`;
  if (pos === 'candidate') return `${POSITION_CARDS.candidate.label}${r ? ` in ${r.name}` : ''}`;
  return POSITION_CARDS[pos]?.label || 'a new voice in Ottawa';
}
async function start(ch) {
  const errs = ch.life ? lifeErrors(W(), ch, liveState()) : [];
  if (errs.length) { toast(`Not yet: ${esc(errs[0])}`, { kind: 'error' }); if (!/^#new(\/full\/1)?$/.test(location.hash)) location.hash = '#new/full/1'; return; }
  const chk = ch.life ? checkRecord(W(), ch) : { issues: [] };
  if (chk.issues.length) { toast(`One thing to settle first: ${esc(chk.issues[0].text)}`, { kind: 'warn' }); location.hash = '#new/full/3'; return; }
  if (ch.look?.v === 2 && !chosenPrint(ch)) ch.look = null;
  if (ch.life && !ch.look) ch.look = lookOf(ch);
  const z = zero();
  const settings = { historicalDeaths: ZERO_DEFAULT.historicalDeaths, playerDeath: ZERO_DEFAULT.playerDeath, director: z.director, uiLang: z.uiLang, content: { corruption: ZERO_DEFAULT.corruption, adult: false, onScreenDeath: false, satire: z.satire } };
  ui.open = null; ui.blank = null; ui.tuneFrom = null; ui.likeness = false; ui.seen = {}; ui.seenT = new Set(); ui.last = '';
  // a successor only while the old character's ending is on the page (state.ending), never from a remembered flag
  if (S.game?.state?.ending) {
    try {
      const mode = S.game.state.ending.kind === 'retired' ? 'retire' : 'death';
      await S.game.succeed(ch, { mode });
      S.successor = null; S.creation = null;
      S.wireGame();
      await S.game.save();
      toast(`${esc(ch.name)} takes up the story: ${esc(roleLine({ ...ch, ...S.game.state.player }))}.`, { kind: 'milestone' });
      // the successor lands on their own arrival in the Clerk's office: the oath or appointment, what carried over and
      // the first turn (the first character's oath and file stay there as history)
      location.hash = `#thread/cl-arrive-${S.game.state.player.id}`;
    } catch (e) { toast(`That did not work: ${esc(e.message)}`, { kind: 'error' }); }
    return;
  }
  try {
    const seed = +(S.url.get('seed') || 0) || (Date.now() % 100000) + 1;
    const game = await newGame(W(), ch, { seed, gmMode: gmMode(), settings, now: () => new Date().toISOString() });
    // the last game's autosave moves to a slot of its own, under its own name and date, before this one takes 'auto'
    try { await archiveAutosave(undefined, { stamp: new Date().toISOString() }); } catch { /* no storage */ }
    S.game = game;
    S.wireGame();
    S.creation = null;
    try { openWeek({ fresh: true }); } catch { /* the desk will clear it on the first render */ }
    await S.game.save();
    const role = roleLine(ch);
    // a new member is handed the Clerk's certificate at the head of the welcome (ui/screens/forum.js), in Rideau Hall's light
    const seat = W().ridingById[game.state.player.ridingId];
    S.sworn = (ch.position || 'mp') === 'mp' && game.state.player.position === 'mp' && seat ? { name: ch.name, riding: seat.name, prov: seat.province || PROV_NAME[seat.prov] || '', date: longDate(weekStart(game.state.week), false) } : null;
    if (S.sworn) await sheet('oath');
    toast(`${esc(ch.name)} begins: ${esc(role)}.`, { kind: 'milestone' });
    location.hash = '#thread/cl-welcome';
  } catch (e) { toast(`The Clerk could not swear you in: ${esc(e.message)}`, { kind: 'error' }); }
}
