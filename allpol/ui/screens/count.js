// Three evenings and the bells: the count of the House, first version (GAME-DIRECTION.md B5; design/rules/count.md).
// The evenings are played at the player's own desk by night, seen from straight above, with the whip's card in the
// lamplight; the vote is told in the chamber, over a solid band. This page takes the shape `count` (Appendix 3) and
// calls the game's own methods by name: count(id), countMove(id, who, {k, kind}), countNight(id), declare(id, how),
// lastCall(how), and bells(id) for the vote itself. It does no arithmetic of its own, and it never looks inside the
// engine: what it says is what those hand it.
//
//   useCount({ game, id, avoid, onDone })   whose count it is; the router's render() and mount() then do the rest
//   workAt(root, source)                     the same without a router: draws into root and returns { redraw, leave }
//   leave()                                 a router calls it when it goes to another page, before it sends that page's scene
//
// onDone(record): the vote is over and the player goes on. avoid: the id of the player's own photograph.
import { esc, stagePicture, PARTY_COLORS } from '../../art/index.js';
import { deskTop, deskThing, deskVars } from '../kit/deskset.js';
import { moment, hold, release, current } from '../kit/stage.js';
import { loadPlates, installPlateErrors } from '../kit/plate.js';
import { sheet } from '../kit/sheets.js';
import { face, loadFaces, lostFace } from '../desk/faces.js';
import { beats } from '../december/rules/beats.js';
import { cap, hoursOf, num } from '../december/rules/say.js';

/** The page is the whole window (ui/app.js). */
export const whole = true;
let SOURCE = null, here = null;
export function useCount(source) { SOURCE = source; }
export function render() { return '<div class="ct"></div>'; }
export async function mount(root) { if (SOURCE?.game) await workAt(root, SOURCE); }
export function leave() { here?.leave(); }
export async function workAt(root, source) {
  await Promise.all([loadPlates(), loadFaces(), sheet('bench')]);
  here?.leave();
  installPlateErrors(document);
  root.innerHTML = '<div class="ct"></div>';
  return attach(root.querySelector('.ct'), source);
}

// ------------------------------------------------------------------------------------------------ small things
const STAGE = { w: 1280, h: 800, least: 0.9 };                      // the desk's own stage (design/DESK.md), scaled as one
const isStage = () => innerWidth >= STAGE.w * STAGE.least;
const still = () => document.documentElement.classList.contains('is-reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
/** A photograph with its white border, or nothing: a person without one has a name. */
function print(p, sizes, avoid) {
  const f = face(p.name, { avoid });
  return f ? `<span class="ct-print"><img src="${esc(f.src)}" srcset="${esc(f.srcset)}" sizes="${sizes}" width="512" height="640" alt="" data-face="${esc(f.id)}" decoding="async"></span>` : '';
}
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
/** The second press of a double click falls on whatever has taken the place of the first thing: it is not an answer.
 *  A mouse counts its own clicks; two taps of a finger are told by the time and the place. */
const pressed = { x: 0, y: 0, at: -1e9 };
const twice = (e) => { const same = e.detail > 1 || (e.detail > 0 && e.pointerType !== 'mouse' && e.timeStamp - pressed.at < 400 && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 24); Object.assign(pressed, { x: e.clientX, y: e.clientY, at: e.timeStamp }); return same; };
const SPENDS = ['move', 'night', 'pick', 'refuse', 'take', 'house'];   // what costs something or cannot be taken back
const NIGHTS = ['The first evening. Find out where they stand.', 'The second evening. See what it takes.', 'The last evening. After tonight there are only the bells.'];
const YOURS = { side: 'With your side', away: 'In the corridor', against: 'Against' };

// ------------------------------------------------------------------------------------------------ the desk by night
/** The seven lines of the shape's bar are one stroke of a soft pencil along a ruled line, with a tick where it turns. */
const bar = (b) => `<div class="ct-bar" aria-hidden="true" style="--at:${b.at}%;--soft:${b.soft}%"><i></i><u></u><span>${esc(b.ends?.[0] || '')}</span><span>${esc(b.ends?.[1] || '')}</span></div>`;

/** The names that moved are printed large, with what they were in pencil struck out. On the first evening that is all of them. */
const loudOnes = (v) => (v.phase !== 'evening' ? [] : v.people.filter((p) => v.round === 1 || p.moved));
function row(p, big, U) {
  const on = U.open === p.id;
  return `<li class="ct-row${big ? '' : ' is-quiet'}${on ? ' is-on' : ''}"><button type="button" class="ct-name" data-do="open" data-who="${esc(p.id)}" data-fk="n-${esc(p.id)}" aria-expanded="${on}">`
    + `${big ? print(p, '56px', U.avoid) || '<i class="ct-noprint"></i>' : ''}<span class="ct-name-who"><b>${esc(p.name)}</b>${big ? `<small>${esc(p.want ? `Wants ${p.want}` : p.place)}</small>` : ''}</span>`
    + `<span class="ct-lean is-${esc(p.pen)}">${p.moved ? `<s>${esc(p.moved)}</s> ` : ''}<em>${esc(p.lean)}</em><span class="sb-sr">${esc(p.sure)}</span></span></button></li>`;
}
/** The player's own vote: one of three, and the chosen one is ringed in pencil. */
function own(you) {
  if (!you.may.length) return '';
  return `<div class="ct-own"><p id="ct-own-k">Your own vote, ${esc(you.sir)}</p><div role="radiogroup" aria-labelledby="ct-own-k">${you.may.map((h) => `<button type="button" role="radio" class="ct-vote" data-do="vote" data-how="${h}" data-fk="v-${h}" aria-checked="${you.how === h}" tabindex="${you.how === h ? 0 : -1}"><span>${YOURS[h]}</span></button>`).join('')}</div>${you.cost ? `<p class="ct-own-cost">${esc(you.cost)}</p>` : ''}</div>`;
}
function card(v, U) {
  const day = v.phase !== 'evening', since = day ? v.heard || [] : v.round > 1 ? [...v.heard, ...v.mate.did] : [];
  const loud = loudOnes(v), rest = v.people.filter((p) => !loud.includes(p));
  const key = ` <span>${[v.people.some((p) => p.pen === 'faint') && 'Pencil: they say.', v.people.some((p) => p.pen === 'ink') && 'Underlined: they told you.'].filter(Boolean).join(' ')}</span>`;
  const faces = loud.some((p) => face(p.name, { avoid: U.avoid }));
  const list = (a, label, big, k) => (a.length ? `<p class="ct-rest"><span>${label}</span>${k}</p><ul class="ct-names${big && faces ? ' has-faces' : ''}" aria-label="${label}">${a.map((p) => row(p, big, U)).join('')}</ul>` : '');
  return `<section class="ct-card ct-paper" aria-labelledby="ct-line"><p class="ct-when"><span>${esc(v.evening)}</span><span>${esc(v.title)}</span></p>`
    + `<p class="ct-kind">${day ? 'The House votes tonight. This is the last of the card.' : esc(NIGHTS[v.round - 1] || '')}</p>`
    + `<h1 id="ct-line" class="ct-line" tabindex="-1">${esc(v.line).replace(/(\d+ to \d+|\bby [a-z]+(?=\.$))/, '<b>$1</b>')}</h1>`
    + `<p class="ct-need"><b>${esc(v.need)}</b> ${esc(v.guess)}</p>${bar(v.bar)}`
    + (since.length ? `<div class="ct-since"><b>Since last night</b> ${since.map((t) => `<span>${esc(t)}</span>`).join(' ')}</div>` : '')
    + (day ? `<ul class="ct-names is-last" aria-label="The names on the card">${v.people.map((p) => `<li class="ct-row is-quiet"><span class="ct-name"><span class="ct-name-who"><b>${esc(p.name)}</b></span><span class="ct-lean is-${esc(p.pen)}"><em>${esc(p.lean)}</em></span></span></li>`).join('')}</ul>`
      : !v.people.length ? '<p class="ct-rest"><span>Nobody is near enough to a change of mind to be worth a call.</span></p>'
        : `${list(loud, v.round > 1 ? 'The names that moved' : v.people.length > 1 ? `${cap(num(v.people.length))} names. Choose one.` : 'One name', true, key)}${list(rest, loud.length ? 'As they were' : 'Nobody has moved since', false, loud.length ? '' : key)}`)
    + `${own(v.you)}</section>`;
}
/** One name, opened: what is known, and what can be done about it tonight. */
function slip(v, U) {
  const p = v.people.find((q) => q.id === U.open);
  if (!p || v.phase !== 'evening') return '';
  const can = p.moves.filter((m) => m.can), plain = can.filter((m) => !m.tier);
  // two ways lie open, the likeliest and one of the other kind (a promise beside a call that promises nothing); the rest is a click away
  const other = plain.slice(1).find((m) => (m.k === 'promise') !== (plain[0].k === 'promise')) || plain[1], near = [plain[0], other].filter(Boolean), far = can.filter((m) => !near.includes(m));
  const line = (m, i, terse) => {
    // on the last evening the price is what stands out
    const last = v.round === v.rounds, strong = (t, on) => (on ? `<b>${esc(t)}</b>` : esc(t));
    const under = [strong(m.hours ? `${cap(hoursOf(m.hours))}${last ? ' out of your home' : ''}.` : 'None of your hours.', last && m.hours), m.guess ? strong(`${m.guess}.`, !last) : ''].filter(Boolean).join(' ');
    const owe = (terse && m.short) || m.owe, text = [terse ? '' : under, owe && strong(owe, last && m.k === 'promise')].filter(Boolean).join(' ');
    return `<li><button type="button" class="ct-move${i || p.settled ? '' : ' k-key'}" data-do="move" data-k="${esc(m.k)}" data-kind="${esc(m.kind || '')}" data-fk="m-${i}"${i < 9 ? ` aria-keyshortcuts="${i + 1}"` : ''}><span>${esc(m.label)}</span></button>${text ? `<p>${text}</p>` : ''}</li>`;
  };
  // the rest stands under what it is worth and what it takes tonight, said once
  const head = (m) => `${[m.guess, m.hours ? `${hoursOf(m.hours)}${v.round === v.rounds ? ' out of your home' : ''}` : 'none of your hours'].filter(Boolean).join(', ')}.`;
  const rest = !U.more ? '' : [...new Set(far.map(head))].map((h) => { const of = far.filter((m) => head(m) === h);
    return `<h3 class="ct-worth">${esc(cap(of.length > 1 ? h.replace(/(hours?)( out|\.)/, '$1 each$2') : h))}</h3><ol class="ct-moves is-rest">${of.map((m) => line(m, near.length + far.indexOf(m), true)).join('')}</ol>`; }).join('');
  const facts = [p.wants && ['Wants', p.wants], p.putsOff && ['What puts him off', p.putsOff], p.seenWith && ['Seen', p.seenWith]].filter(Boolean).map(([k, t]) => [k === 'What puts him off' && p.he === 'she' ? 'What puts her off' : k, t]);
  return `<section class="ct-slip ct-paper" aria-labelledby="ct-who"><button type="button" class="k-text ct-back" data-do="shut" data-fk="shut">Back to the card</button><p class="ct-slip-hours">${esc(v.hoursLine.replace(/( tonight|,).*$/, ''))}</p>`
    + `<header>${print(p, '132px', U.avoid)}<div><h2 id="ct-who" tabindex="-1">${esc(p.name)}</h2><p>${esc([p.age, p.party, p.place].filter(Boolean).join(', '))}</p><p class="ct-lean is-${esc(p.pen)}"><em>${esc(p.lean)}</em><small>${esc(low(p.sure))}</small></p></div></header>`
    + (U.ringing === p.id ? '<p class="ct-said is-ringing">It is ringing.</p>' : p.said ? `<blockquote class="ct-said">“${esc(p.said)}”</blockquote>` : '')
    + (U.after?.id === p.id && U.after.line ? `<p class="ct-after">${esc(U.after.line)}</p>` : '')
    + (U.after?.id === p.id && U.after.card ? `<p class="ct-after is-card">On the card: ${esc(U.after.card)}</p>` : '')
    + (facts.length ? `<dl class="ct-facts">${facts.map(([k, t]) => `<div><dt>${esc(k)}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl>` : '')
    + [...p.promised, p.note].filter(Boolean).map((t) => `<p class="ct-note">${esc(t)}</p>`).join('')
    + (near.length ? `<ol class="ct-moves">${near.map((m, i) => line(m, i)).join('')}</ol>` : '') + rest + (can.length ? '' : `<p class="ct-note">${!v.hoursLeft ? 'There is no hour left for it tonight.' : p.moves.length ? `What is left to try with ${p.he === 'she' ? 'her' : 'him'} takes longer than you have tonight.` : `There is nothing more to do about ${p.he === 'she' ? 'her' : 'him'} tonight.`}</p>`)
    + (far.length ? `<button type="button" class="k-text ct-more" data-do="more" data-fk="more" aria-expanded="${!!U.more}">${U.more ? 'Fewer' : `More you could try (${far.length})`}</button>` : '') + '</section>';
}
/** What lies under the telephone: the whip's word on the first evening, your own promises on the second, the bill on the third. */
function notes(v) {
  if (v.phase === 'call') return '';
  const iou = v.owed.filter((o) => o.when === 'if'), old = v.owed.filter((o) => o.when !== 'if'), last = v.phase !== 'evening' || v.round === v.rounds;
  const out = [];
  if (v.phase === 'evening' && v.round === 1) out.push(`<section class="ct-memo ct-paper"><h2>${esc(v.mate.who)}, for the whip</h2>${v.mate.did.map((t) => `<p>${esc(t)}</p>`).join('')}<p>${esc(v.rival.next)}</p></section>`);
  if (last) {
    out.push(`<section class="ct-bill ct-paper"><h2>What it has cost</h2><p>${esc(v.cost.home)}</p>${iou.length ? `<ul>${iou.map((o) => `<li>${esc(o.to)}: ${esc(o.line)}.${o.hours ? ` ${esc(o.hours)}.` : ''}</li>`).join('')}</ul><p>${iou.length > 1 ? 'Each falls due only if they keep their own word.' : `It falls due only if ${iouWho(v, iou[0])} keeps ${iouWho(v, iou[0]) === 'she' ? 'her' : 'his'} own word.`}</p>` : '<p>You have promised nobody anything.</p>'}${old.length ? `<p>From before: ${old.map((o) => `${esc(o.to)}, ${esc(o.line)}`).join('; ')}.</p>` : ''}</section>`);
  } else iou.forEach((o, i) => out.push(`<section class="ct-iou ct-paper" style="--i:${i}"><h2>I owe ${esc(o.to)}</h2><p>${esc(cap(o.line))}, if ${iouWho(v, o)} keeps ${iouWho(v, o) === 'she' ? 'her' : 'his'} own word.${o.hours ? ` ${esc(o.hours)}.` : ''}</p></section>`));
  return out.join('');
}
const iouWho = (v, o) => v.people.find((p) => p.sir === o.to)?.he || 'he';
function foot(v) {
  if (v.phase === 'call') return '';
  if (v.phase !== 'evening') return `<div class="ct-foot is-day ct-paper"><p>${v.you.may.length ? 'Your own vote can still change here. After the bells it cannot.' : 'You have no seat in this House. You will watch it from the gallery.'}</p><button type="button" class="k-key ct-go" data-do="house" data-fk="go">Go down to the House</button></div>`;
  return `<div class="ct-foot ct-paper"><p>${v.home ? `<b>${esc(v.home)}</b>` : esc(v.hoursLine)}</p><button type="button" class="k-key ct-go" data-do="night" data-fk="go" aria-keyshortcuts="n">Call it a night</button></div>`;
}
/** The last call: the telephone, then the voice. */
function call(v, U) {
  if (v.phase !== 'call') return '';
  const c = v.lastCall, one = v.you.how === 'side' ? 'Your side would count one empty seat tomorrow, and it would be yours.' : '';
  if (!U.picked) return '<section class="ct-call ct-paper" aria-labelledby="ct-call-h"><h2 id="ct-call-h" tabindex="-1">The telephone is ringing.</h2><p>It is past eleven, and the list is put away.</p><div class="ct-call-acts"><button type="button" class="k-key" data-do="pick" data-fk="pick">Pick it up</button><button type="button" class="k-text" data-do="refuse" data-fk="ring">Let it ring</button></div></section>';
  return `<section class="ct-call ct-paper" aria-labelledby="ct-call-h">${print({ name: c.who }, '132px', U.avoid)}<h2 id="ct-call-h" tabindex="-1">${esc(c.who)}</h2><blockquote class="ct-said">“${esc(c.says)}”</blockquote><p>${esc(c.offer)} ${esc(one)}</p><div class="ct-call-acts"><button type="button" class="k-key" data-do="refuse" data-fk="no">Put the telephone down</button><button type="button" class="k-text" data-do="take" data-fk="yes">Stay at home tomorrow</button></div></section>`;
}

// ------------------------------------------------------------------------------------------------ working it
function attach(root, src) {
  const { game, id } = src;
  const U = { open: null, more: false, ringing: null, after: null, picked: false, avoid: src.avoid || null };
  let v = game.count(id), house = null, gone = false, busy = false;
  const drawn = new Map(), timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (!gone) fn(); }, ms); timers.add(t); return t; };
  const q = (s) => root.querySelector(s);

  root.innerHTML = `<div class="ct-view"><main class="ct-stage" id="ui-main" style="${esc(deskVars('night'))}"><div class="ct-top" aria-hidden="true">${deskTop('night')}</div>${['phone', 'card', 'notes', 'slip', 'foot', 'call'].map((k) => `<div class="ct-part" data-part="${k}"></div>`).join('')}<p class="sb-sr" role="status" data-live></p></main></div>`;
  const stage = q('.ct-stage');
  const say = (t) => { const el = q('[data-live]'); if (el) el.textContent = t; };

  /** Draw again only what has changed. The focus stays where it was, or goes to the thing that took its place. */
  function draw() {
    const held = document.activeElement, mine = root.contains(held), key = held?.dataset?.fk, name = held?.id;
    const parts = { phone: deskThing('telephone', 'night'), card: v.phase === 'call' ? '' : card(v, U), notes: notes(v), slip: slip(v, U), foot: foot(v), call: call(v, U) };
    for (const [k, html] of Object.entries(parts)) if (drawn.get(k) !== html) { const el = q(`[data-part="${k}"]`), from = el.querySelector('.ct-slip')?.scrollTop; el.innerHTML = html; if (from) el.querySelector('.ct-slip')?.scrollTo(0, from); drawn.set(k, html); }
    // on a phone the opened name lies over the card, and what is under it cannot be reached until it is put back
    const over = !!U.open && !isStage() && v.phase === 'evening'; for (const k of ['card', 'notes', 'foot']) q(`[data-part="${k}"]`).inert = over;
    if (over) { const d = q('.ct-slip'); d?.setAttribute('role', 'dialog'); d?.setAttribute('aria-modal', 'true'); }
    root.dataset.night = String(v.phase === 'evening' ? v.round : v.rounds); root.dataset.phase = v.phase; root.dataset.open = U.open ? '1' : '';
    stage.style.setProperty('--night', String(v.phase === 'evening' ? v.round - 1 : v.rounds - 1));
    if (mine && (!root.contains(held) || held.closest('[inert]'))) ((key && q(`[data-fk="${CSS.escape(key)}"]`)) || (name && q(`#${CSS.escape(name)}`)) || q('.ct-moves button') || q('#ct-who') || q('.ct-line'))?.focus({ preventScroll: true });
    lay();
  }
  /** The stage's scale, and the piece of lamplight that falls on each sheet where it lies. */
  function lay() {
    if (house) return;
    const wide = isStage(), view = q('.ct-view');
    if (wide) {
      const s = Math.max(STAGE.least, Math.min(innerWidth / STAGE.w, innerHeight / STAGE.h));
      stage.style.setProperty('--s', s.toFixed(5)); stage.style.setProperty('--vw', `${Math.ceil(view.clientWidth / s)}px`);
      const end = (k, room) => { const el = q(`[data-part="${k}"]`); return el.childElementCount ? el.offsetTop + el.offsetHeight + room : 0; };
      // the hours and the key lie at the foot of the window, under the notes: a long slip or a long card never pushes them out of it
      const lies = q('[data-part="foot"]'), night = v.phase === 'evening';
      // and where the telephone leaves the notes too little room above the key, they lie over the foot of it, by as much as they need
      stage.style.setProperty('--up', '0px'); stage.style.setProperty('--up', `${night ? Math.ceil(Math.min(170, Math.max(0, end('notes', 14) - (innerHeight / s - 14 - lies.offsetHeight)))) : 0}px`);
      const at = Math.max(innerHeight / s - 14 - lies.offsetHeight, end('notes', 14)); stage.style.setProperty('--ft', `${Math.floor(at)}px`);
      const low = Math.max(end('card', 18), end('notes', 18), end('slip', 18), night ? at + lies.offsetHeight + 14 : 0), h = Math.max(STAGE.h, innerHeight / s, low);
      stage.style.setProperty('--vh', `${Math.ceil(h)}px`); stage.style.setProperty('--wh', `${Math.ceil(Math.max(STAGE.h, innerHeight / s))}px`); view.style.height = `${Math.floor(h * s)}px`;
    } else { for (const k of ['--s', '--vw', '--vh', '--wh', '--ft', '--up']) stage.style.removeProperty(k); view.style.height = ''; }
    const at = [...stage.querySelectorAll('.ct-paper')].map((el) => { let x = 0, y = 0; for (let e = el; e && e !== stage; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return [el, x, y]; });
    for (const [el, x, y] of at) { el.style.setProperty('--x', `${x}px`); el.style.setProperty('--y', `${y}px`); }
  }
  /** The name that lies open when the evening begins: on the first the first; later one who has told him what he wants and is not settled. */
  const first = () => { const left = v.people.filter((p) => !p.settled && p.moves.some((m) => m.can)); return (left.find((p) => v.round > 1 && p.want) || left.find((p) => p.moved) || left[0] || v.people[0])?.id || null; };
  /** On a wide desk one name always lies open, so the first thing to do is in sight. On a phone the card comes first. */
  function settle() { U.more = false; U.after = null; U.open = isStage() && v.phase === 'evening' ? first() : null; }
  function open(who, focus = true) {
    const same = U.open === who;
    if (!same) { U.open = who; U.more = false; U.after = null; moment('open-sheet'); }
    draw();
    if (focus) q(isStage() ? '.ct-moves button' : '#ct-who')?.focus({ preventScroll: true });
    if (!isStage()) q('.ct-slip')?.scrollTo(0, 0);
  }
  function shut() {
    const who = U.open; if (!who) return;
    if (!isStage()) { U.open = null; moment('close-sheet'); draw(); }
    q(`[data-fk="n-${CSS.escape(who)}"]`)?.focus();
  }

  function move(k, kind) {
    const who = U.open; if (busy || !who) return;
    const act = () => {
      busy = false; U.ringing = null;
      const was = v.line, short = v.need, r = game.countMove(id, who, { k, kind: kind || null });
      if (!r?.ok) { moment('denied'); U.after = { id: who, line: r?.why || '' }; draw(); return; }
      v = game.count(id); U.after = { id: who, line: r.line, card: v.need === short ? '' : v.line }; U.more = false;
      moment('call-end'); draw();
      const p = v.people.find((x) => x.id === who);
      say(`${p?.said ? `${p.name}: ${p.said} ` : ''}${r.line || ''} ${v.line !== was ? v.line : ''} ${v.hoursLine}`);
      q('.ct-card')?.classList.toggle('is-news', v.need !== short);
      if (!isStage()) q('.ct-slip')?.scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' });
    };
    moment('call-pickup');
    if (still()) { act(); return; }
    busy = true; U.ringing = who; q('.ct-slip')?.setAttribute('aria-busy', 'true');
    const said = q('.ct-said'); if (said) { said.classList.add('is-ringing'); said.textContent = 'It is ringing.'; } else q('.ct-slip header')?.insertAdjacentHTML('afterend', '<p class="ct-said is-ringing">It is ringing.</p>');
    drawn.delete('slip'); later(act, 520);
  }
  /** The evening is over. The lamp goes down, and comes up lower on what the others did. */
  function night() {
    if (busy || v.phase !== 'evening') return;
    const go = () => {
      game.countNight(id); v = game.count(id); settle(); say('');   // what was read out last belongs to the page before
      if (v.phase === 'call') U.picked = false;
      draw(); root.classList.remove('is-between'); busy = false; scrollTo(0, 0);
      if (v.phase === 'call') { moment('message-in', { place: 'call' }); q('#ct-call-h')?.focus({ preventScroll: true }); } else { moment(v.phase === 'evening' ? 'page-turn' : 'lamp-off'); q('.ct-line')?.focus({ preventScroll: true }); }
      if (v.phase !== 'evening') warm();
    };
    if (still()) { go(); return; }
    busy = true; root.classList.add('is-between'); later(go, 620);
  }
  function answer(how) { say(''); if (how === 'home') moment('call-end'); game.lastCall(how); if (U.picked && how !== 'home') moment('call-end'); v = game.count(id); draw(); q('.ct-line')?.focus({ preventScroll: true }); }
  function vote(how, focus) { game.declare(id, how); v = game.count(id); draw(); if (focus) q(`[data-fk="v-${how}"]`)?.focus({ preventScroll: true }); say(`${YOURS[how]}. ${v.line} ${v.guess}`); }

  const warm = () => ['place-commons', 'place-commons-gov', 'place-commons-opp', 'place-commons-chair'].forEach((p) => { const box = document.createElement('div'); box.innerHTML = stagePicture(p)?.html || ''; });
  function goDown() {
    if (house) return;
    const b = game.bells(id); if (!b) return;
    house = chamber(root, b, { avoid: U.avoid, onDone: src.onDone ? () => { leave(); src.onDone(b); } : null });
  }

  const acts = {
    open: (el) => open(el.dataset.who), shut, more: () => { const n = root.querySelectorAll('.ct-move').length; U.more = !U.more; draw(); if (U.more) q(`[data-fk="m-${n}"]`)?.focus({ preventScroll: true }); },
    move: (el) => move(el.dataset.k, el.dataset.kind), vote: (el) => vote(el.dataset.how, true), night, house: goDown,
    pick: () => { U.picked = true; moment('call-pickup'); draw(); q('#ct-call-h')?.focus({ preventScroll: true }); }, refuse: () => answer('no'), take: () => answer('home'),
  };
  const onClick = (e) => { if (house) return; const el = e.target.closest?.('[data-do]'), again = twice(e); if (el && root.contains(el) && !(again && SPENDS.includes(el.dataset.do))) acts[el.dataset.do]?.(el); };
  function onKey(e) {
    if (!root.isConnected) { leave(); return; }
    if (house || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (e.repeat && (/^[1-9n]$/i.test(e.key) || (e.key === 'Enter' && SPENDS.includes(e.target.closest?.('[data-do]')?.dataset.do)))) { e.preventDefault(); return; }
    const t = e.target, radio = t.closest?.('[role="radio"]'), name = t.closest?.('.ct-name[data-who]');
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (radio && step) { const all = v.you.may, i = all.indexOf(radio.dataset.how); e.preventDefault(); vote(all[(i + step + all.length) % all.length], true); return; }
    if (step && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && (name || t === document.body || t.classList?.contains('ct-line'))) {
      const all = [...root.querySelectorAll('.ct-name[data-who]')], i = name ? all.indexOf(name) : step > 0 ? -1 : all.length;
      if (all.length) { e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, i + step))].focus(); } return;
    }
    if (v.phase === 'evening' && /^[1-9]$/.test(e.key)) { const el = root.querySelectorAll('.ct-moves .ct-move')[e.key - 1]; if (el) { e.preventDefault(); el.focus({ preventScroll: true }); el.click(); } return; }
    if (v.phase === 'evening' && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); night(); return; }
    if (e.key === 'Escape' && U.open) { e.preventDefault(); shut(); }
  }
  const onError = (e) => { const f = e.target?.dataset?.face; if (f) { lostFace(f); e.target.closest('.ct-print')?.remove(); } };
  let frame = 0, wasStage = isStage();
  const onSize = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { if (gone) return; if (!root.isConnected) { leave(); return; } if (isStage() !== wasStage) { wasStage = isStage(); if (wasStage && !U.open && v.phase === 'evening') U.open = first(); drawn.clear(); draw(); } else lay(); }); };
  root.addEventListener('click', onClick); document.addEventListener('keydown', onKey); root.addEventListener('error', onError, true); addEventListener('resize', onSize);
  document.fonts?.ready?.then(() => { if (!gone) lay(); });
  // another page has taken this one's place and nobody said so: no key, no sound and no count goes on behind it
  const watch = new MutationObserver(() => { if (!root.isConnected) leave(); });
  if (root.parentNode) watch.observe(root.parentNode, { childList: true });

  function leave() {
    if (gone) return;
    gone = true; watch.disconnect(); timers.forEach(clearTimeout); house?.leave(); house = null; if (['office', 'division'].includes(current()?.name)) release(); cancelAnimationFrame(frame);
    root.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); root.removeEventListener('error', onError, true); removeEventListener('resize', onSize);
    if (here === api) here = null;
  }
  const api = { redraw: () => { v = game.count(id); draw(); }, leave };
  here = api;
  hold('office', { phase: 'night' }); moment('lamp-on');
  settle(); draw();
  if (v.rung) goDown();                                // the bells have rung already: the vote is told again, and nothing on the card is asked twice
  return api;
}

// ------------------------------------------------------------------------------------------------ the bells
/** The vote, told in the chamber: the photograph above, the count over a solid band below it, and three keys that work from the first moment. */
function chamber(root, b, { avoid, onDone }) {
  const list = beats(b), pics = [...new Set(list.map((x) => x.pic))], laid = [];
  let i = -1, timer = 0, from = 0, rest = 0, paused = false, over = false, gone = false;
  const picture = (id) => { const p = stagePicture(id); return p?.html ? `<div class="ct-pic" data-pic="${esc(id)}" style="--fx:${Math.round((p.focal?.[0] ?? 0.5) * 100)}%;--fy:${Math.round((p.focal?.[1] ?? 0.5) * 100)}%">${p.html}</div>` : ''; };
  root.innerHTML = `<main class="ct-house" id="ui-main" data-k="ring"><h1 class="sb-sr">${esc(b.title)}, ${esc(b.dayLine)}</h1><div class="ct-sight" aria-hidden="true">${pics.map(picture).join('')}</div>`
    + '<div class="ct-band g-rail"><div class="ct-tally"><p><span>Yeas</span><b data-y>0</b></p><p><span>Nays</span><b data-n>0</b></p></div><div class="ct-call-out" data-out></div><ol class="ct-laid" data-laid aria-label="The names already called"></ol>'
    + '<div class="ct-keys"><button type="button" class="k-text" data-go="pause" aria-pressed="false">Pause</button><button type="button" class="k-text" data-go="skip">Skip</button><button type="button" class="k-key" data-go="next">Next</button></div></div><p class="sb-sr" role="status" aria-live="polite" data-live></p></main>';
  const q = (s) => root.querySelector(s), house = q('.ct-house'), next = q('[data-go="next"]');
  hold('division', { route: 'vote', phase: 'night' });

  const word = { yea: 'Yea', nay: 'Nay', away: 'Away' };
  function show(x) {
    house.dataset.k = x.k;
    for (const p of root.querySelectorAll('.ct-pic')) p.classList.toggle('is-on', p.dataset.pic === x.pic);
    q('[data-y]').textContent = x.yeas; q('[data-n]').textContent = x.nays;
    const w = x.who, tag = x.vote && x.k !== 'block' ? `<span class="ct-verdict is-${esc(x.vote)}">${word[x.vote]}</span>` : '', shot = w ? print(w, '170px', avoid) : '';
    q('[data-out]').innerHTML = x.k === 'fall' ? '' : `<div class="ct-beat" data-beat="${esc(x.k)}"${x.party ? ` style="--pc:${esc(PARTY_COLORS?.[x.party] || '#77736B')}"` : ''}>${shot ? `<div class="ct-shot">${shot}${tag}</div>` : ''}<div>${x.over ? `<p class="ct-over">${esc(x.over)}</p>` : ''}<h2>${esc(x.head)}${shot ? '' : tag}</h2>${x.sub ? `<p>${esc(x.sub)}</p>` : ''}${x.note ? `<p class="ct-beat-note">${esc(x.note)}</p>` : ''}${x.more ? `<p>${esc(x.more)}</p>` : ''}</div></div>`;
    if (x.k === 'face' && !laid.includes(x)) { laid.push(x); q('[data-laid]').insertAdjacentHTML('beforeend', `<li class="is-${esc(x.vote)}">${print(w, '56px', avoid)}<span>${esc(w.sir.replace(/^\S+\s/, ''))}</span><b>${word[x.vote]}</b></li>`); }
    next.textContent = x.stand ? 'Stand up' : 'Next';
    q('[data-live]').textContent = [x.over, x.head, x.vote && x.k !== 'block' ? word[x.vote] : '', x.sub, x.note, x.more].filter(Boolean).join(' ');
    for (const [m, d] of x.moments || []) moment(m, d);
  }
  const wait = (ms) => { clearTimeout(timer); rest = ms; from = performance.now(); if (!paused && !document.hidden) timer = setTimeout(step, ms); };
  const halt = () => { clearTimeout(timer); rest = Math.max(200, rest - (performance.now() - from)); };
  function step() { if (gone || over) return; i++; if (i >= list.length) { end(); return; } show(list[i]); wait(list[i].ms); }
  function pause(on = !paused) {
    if (over || on === paused) return;
    if (on) halt(); paused = on;
    const el = q('[data-go="pause"]'); el.textContent = on ? 'Go on' : 'Pause'; el.setAttribute('aria-pressed', String(on));
    if (!on) wait(rest);
  }
  /** To the end at once. What the House decided is still heard. */
  function skip() {
    if (over) return;
    const last = list.filter((x) => x.k === 'speaker' || x.k === 'fall').at(-1), first = list.find((x) => x.tick);
    if (first && i < list.indexOf(first)) for (const [m, d] of first.moments) moment(m, d); // only a count stops the bells
    if (i < list.indexOf(last)) for (const [m, d] of last.moments) moment(m, d);
    end();
  }
  function end() {
    if (over) return;
    over = true; clearTimeout(timer);
    const f = b.first;
    house.dataset.k = 'end';
    for (const p of root.querySelectorAll('.ct-pic')) p.classList.toggle('is-on', p.dataset.pic === 'place-commons');
    q('.ct-band').remove();
    house.insertAdjacentHTML('beforeend', `<section class="ct-first" aria-labelledby="ct-first-h"><p class="ct-first-day">${esc(b.dayLine)}. ${esc(b.title)}.</p><h2 id="ct-first-h" tabindex="-1">${esc(f.result)}</h2><p>${esc(f.changed)}</p><p>${f.owe.map(esc).join(' ')}</p>${[f.yourVote, f.nearest, f.odds].filter(Boolean).length ? `<div class="ct-first-more">${[f.yourVote, f.nearest, f.odds].filter(Boolean).map((t) => `<p>${esc(t)}</p>`).join('')}</div>` : ''}${onDone ? '<button type="button" class="k-key" data-go="done">Go on</button>' : ''}</section>`);
    q('[data-live]').textContent = '';
    q('#ct-first-h').focus({ preventScroll: true });
    scrollTo(0, 0);
  }
  const go = { pause: () => pause(), next: () => { clearTimeout(timer); step(); }, skip, done: () => onDone?.() };
  const onClick = (e) => { const el = e.target.closest?.('[data-go]'); if (el) go[el.dataset.go]?.(); };
  function onKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || over) return;
    if (e.repeat) { if (/^(ArrowRight|Enter|p|P| )$/.test(e.key)) e.preventDefault(); return; }   // a held key does not run through the names
    if (e.key === 'ArrowRight') { e.preventDefault(); go.next(); } else if (e.key === 'p' || e.key === 'P') { e.preventDefault(); pause(); } else if (e.key === 'Escape') { e.preventDefault(); skip(); }
    else if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); pause(); }
  }
  const onHide = () => { if (over || paused) return; if (document.hidden) halt(); else wait(rest); };
  const onError = (e) => { const f = e.target?.dataset?.face; if (f) { lostFace(f); e.target.closest('.ct-print')?.remove(); } else e.target?.closest?.('.ct-pic')?.remove(); };
  root.addEventListener('click', onClick); document.addEventListener('keydown', onKey); document.addEventListener('visibilitychange', onHide); root.addEventListener('error', onError, true);
  scrollTo(0, 0); step(); next.focus({ preventScroll: true });
  return { leave() { gone = true; clearTimeout(timer); root.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onHide); root.removeEventListener('error', onError, true); } };
}
