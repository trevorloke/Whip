// What lies on the player's desk, one function to a thing: each takes the shape `sheet` (GAME-DIRECTION.md, Appendix 3)
// and gives the HTML of one object. Pure string functions with no state, safe in Node. They know nothing of the
// game's state, and nothing of the page: ui/screens/desk.js lays them out, listens, and redraws a thing when its string
// has changed. Every word that is not in the shape is written here.
//
// Every paper takes its ground from the light at the place where it lies (class dk-sheet; ui/desk/lay.js sets --x and
// --y). Controls carry data-dk, never data-act: the page's own listener reads them, and the router passes them by.
import { esc } from '../../art/index.js';
import { sentences } from '../../engine/util.js';
import { deskThing, THINGS } from '../kit/deskset.js';
import { phaseAt } from '../kit/clock.js';
import { facePhoto } from './faces.js';

// ------------------------------------------------------------------------------------------------ small tools
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
/** A folder is a whole answer: what the player has pencilled in alone gives way to it, and the sheet says so. */
const hasOwn = (s) => (s.six || []).some((p) => p.answered && !p.owed) && !(s.folders || []).some((f) => f.taken);
const OVERWRITES = 'A folder writes over the answers you have pencilled in.';
const cap = (s) => { const t = String(s || ''); return t.charAt(0).toUpperCase() + t.slice(1); };
const dot = (s) => { const t = String(s || '').trim(); return !t || /[.!?][”’"]?$/.test(t) ? t : `${t}.`; };
const words = (n) => (['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n));
/** A list as somebody would say it: Zinck, MacIsaac and Murphy. */
export const andList = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
/** A count in the line is what the eye looks for: 136 to 135. */
const counted = (s) => esc(s).replace(/\b(\d{1,3} to \d{1,3})\b/g, '<b>$1</b>');
const his = (p) => (p?.sex === 'f' ? 'her' : 'his');
const he = (p) => (p?.sex === 'f' ? 'she' : 'he');

/** The first sentence of what somebody says (and the second, where the first is only a word or two): all that stands on
 *  the slip. The card has the rest. */
export function firstWords(says) {
  let out = '';
  for (const p of sentences(says)) { out = `${out} ${p.trim()}`.trim(); if (out.split(/\s+/).length >= 4) break; }
  return out;
}

/** The light tells the time: the share of the fortnight that is spoken for. Morning under a third, afternoon under two
 *  thirds, dusk above; night when nothing is left. */
export function lightFor(diary) {
  const open = num(diary?.open), share = open > 0 ? num(diary?.planned) / open : 0;
  return share >= 1 - 1e-9 ? 'night' : phaseAt(share);
}

/** One of the set's things, drawn `w` units wide (its own size when none is given), or '' where there is no picture. */
export function thing(name, light, w) {
  const t = THINGS[name], html = t && deskThing(name, light);
  if (!html) return '';
  const k = w ? w / t.w : 1;
  return `<span class="dk-obj" style="width:${Math.round(t.w * k)}px;height:${Math.round(t.h * k)}px"><span style="display:block;transform-origin:0 0;transform:scale(${Math.round(k * 1000) / 1000})">${html}</span></span>`;
}

/** A photograph with its white border. The border is paper and takes the light; the picture takes it through the border
 *  (it is multiplied into it), so the shadow of the window's bars runs over both. */
export function print(name, { sizes, avoid, cls = '', lazy } = {}) {
  const img = facePhoto(name, { sizes, avoid, lazy });
  return `<span class="dk-print dk-sheet${cls ? ` ${cls}` : ''}${img ? '' : ' is-blank'}" aria-hidden="true">${img ? `<span class="dk-print-in">${img}</span>` : `<span class="dk-pencil">${esc(String(name || '').replace(/^\w+\. /, '').split(/\s+/).map((w) => w[0]).join('. '))}.</span>`}</span>`;
}

/** A line and its day: the day is added only where the line does not say it. */
const dated = (line, day) => (day && !String(line || '').includes(day) ? ` ${dot(day)}` : '');

// ------------------------------------------------------------------------------------------------ on the desk
export function notice(s, { runOn } = {}) {
  const n = s.notice || {}, x = s.next, q = s.quiet;
  return `<section class="dk-notice dk-sheet" aria-label="What is counted next">
    <button type="button" class="dk-notice-line" data-dk="notice" data-focus-key="dk-notice"><span>${counted(dot(n.line))} <span class="dk-day">${esc(dated(n.line, n.day).trim())}</span></span></button>
    ${q ? `<p class="dk-quiet">${esc(dot(q.line))}</p>${runOn ? `<button type="button" class="k-text dk-runon" data-dk="run-on" data-focus-key="dk-run-on">${esc(q.run || 'Run on')}</button>` : ''}` : ''}
    ${x ? `<button type="button" class="dk-next" data-dk="next" data-focus-key="dk-next"><span>Your next step: ${esc(dot(lower(x.line)))}${esc(dated(x.line, x.day))}${x.who ? ` ${esc(dot(x.who))}` : ''}</span></button>` : ''}
  </section>`;
}
// 'Parliamentary secretary at Transport.' reads on after a colon; a name or a title that is always capital stays
const lower = (t) => String(t || '').replace(/^(Parliamentary|Deputy|The|A|An|Chair|Leader|Column|Member|Minister|Vice|Whip|Critic)\b/, (m) => m.toLowerCase());

const ANSWERED = { yes: 'Yes', word: 'My word', no: 'No', leave: 'Left', keep: 'Kept', later: 'Another day', break: 'Broken' };
/** What a slip says in pencil once somebody has an answer. */
export function pencilled(p) {
  const h = String(p.hours || '').match(/^(?:\d+|an?|one) \w+/)?.[0];
  return p.answered === 'yes' && h ? `Yes. ${cap(h)}.` : `${ANSWERED[p.answered] || p.answered}.`;
}

/** One of the six: a print, and under it a slip with a name, one sentence in their own words, and the hours. */
export function person(p, i, light, { avoid } = {}) {
  const gone = p.trust === 'Gone', going = !gone && !!p.going;
  if (gone) {
    return `<div class="dk-who is-gone"><span class="dk-place" aria-hidden="true"></span><p class="dk-tag dk-sheet"><b>${esc(p.name)}.</b> <span>${esc(dot(p.why))}</span></p></div>`;
  }
  const back = going ? (thing('print-back', light, 124) || '') : '';
  const pic = going
    ? `<span class="dk-print is-down${back ? ' has-thing' : ' dk-sheet'}" aria-hidden="true">${back}<span class="dk-pencil">${esc(p.name)}</span></span>`
    : print(p.name, { sizes: '128px', avoid });
  const said = firstWords(going ? p.going : p.says);
  return `<div class="dk-who${p.answered ? ' is-answered' : ''}${going ? ' is-going' : ''}">
    <button type="button" class="dk-person" data-dk="card" data-id="${esc(p.id)}" data-focus-key="dk-p-${esc(p.id)}" aria-keyshortcuts="${i + 1}">${pic}
      <span class="dk-slip dk-sheet"><b>${esc(p.name)}</b> <span class="dk-said">${esc(said)}</span>${p.answered ? '' : ` <span class="dk-hours">${esc(p.owed ? `You gave your word${p.hours ? `: ${p.hours}` : ''}` : p.hours || '')}</span>`}</span>
    </button>
    ${p.answered ? `<button type="button" class="dk-mark dk-sheet" data-dk="rub" data-id="${esc(p.id)}" data-focus-key="dk-r-${esc(p.id)}" aria-label="${esc(`${p.name}: ${pencilled(p)} Rub it out`)}"><span class="dk-pencil">${esc(pencilled(p))}</span> <u>Rub out</u></button>` : ''}
  </div>`;
}

/** Whoever is nearest to taking something: the same kind of print, at the edge of the light. */
export function shadow(s, { avoid } = {}) {
  const w = s.shadow;
  if (!w) return '';
  return `<button type="button" class="dk-shadow" data-dk="shadow" data-focus-key="dk-shadow" aria-keyshortcuts="7">${print(w.name, { sizes: '112px', avoid })}
    <span class="dk-slip dk-sheet"><b>${esc(w.name)}</b> <span class="dk-said">${esc(dot(w.line))} ${esc(dot(w.move))}</span></span></button>`;
}

/** What you hold: brass, screwed to the wood. The crack is the largest thing on a plate that is coming loose; a plate
 *  that is gone leaves its two holes and a paler patch, and who has it now. */
export function plates(s, light) {
  const list = (s.plates || []).slice().sort((a, b) => rank(a) - rank(b)).slice(0, 3);
  if (!list.length) return '';
  return `<ul class="dk-plates" aria-label="What you hold">${list.map((p) => {
    const kind = p.gap ? 'gone' : p.weeksLeft != null ? 'cracked' : 'sound';
    const pic = thing(kind === 'gone' ? 'plate-gone' : kind === 'cracked' ? 'plate-cracked' : 'plate', light, 188);
    const note = kind === 'gone' ? dot(p.gap) : kind === 'cracked' ? `Loose. ${cap(words(num(p.weeksLeft)))} ${num(p.weeksLeft) === 1 ? 'week' : 'weeks'} left.` : '';
    return `<li class="dk-plate is-${kind}${pic ? ' has-thing' : ''}">${pic}<span class="dk-plate-in${pic ? '' : ' dk-brass'}">${kind === 'gone' ? `<span class="sb-sr">${esc(p.label)}, gone.</span>` : `<span class="dk-cut${String(p.label).length > (kind === 'cracked' ? 32 : 42) ? ' is-long' : ''}">${esc(p.label)}</span>`}</span>${note ? `<span class="dk-tag dk-sheet">${kind === 'gone' ? `<s aria-hidden="true">${esc(p.label)}</s> ` : ''}${esc(note)}</span>` : ''}</li>`;
  }).join('')}</ul>`;
}
const rank = (p) => (p.weeksLeft != null ? num(p.weeksLeft) : p.gap ? 50 : 90);

/** One aide's whole answer to the fortnight, lying shut: who, one sentence, and how often he has been right. */
export function folder(f, i, light) {
  const pic = thing('folder', light, 300);
  return `<button type="button" class="dk-folder dk-folder--${i ? 'b' : 'a'}${f.taken ? ' is-taken' : ''}${pic ? ' has-thing' : ''}" data-dk="folder" data-id="${esc(f.id)}" data-focus-key="dk-f-${esc(f.id)}" aria-keyshortcuts="${i ? 'B' : 'A'}">${pic}<span class="dk-manila" aria-hidden="true"></span>
    <span class="dk-label dk-sheet"><b>${esc(f.aide)}’s folder</b> <span class="dk-said">“${esc(f.says)}”</span>${f.taken ? ' <span class="dk-pencil">Pencilled in</span>' : num(f.of) ? ` <span class="dk-hours">Right ${esc(f.right)} times of ${esc(f.of)}</span>` : ''}</span></button>`;
}

const spoken = (d) => { const left = num(d?.open) - num(d?.planned); return !num(d?.planned) ? (d?.evenings ? 'Only the evenings are spoken for.' : 'None is spoken for.') : left > 0 ? `${left} not spoken for.` : left === 0 ? 'All of them are spoken for.' : `That is ${-left} too many.`; };
/** The diary lies open and empty. An answer goes in as a pencil line. */
export function diary(s, light) {
  const d = s.diary || {}, lines = d.lines || [], room = lines.length > 7 ? 6 : 7;
  const pic = thing('diary', light);
  return `<button type="button" class="dk-diary${pic ? ' has-thing' : ''}" data-dk="diary" data-focus-key="dk-diary" aria-keyshortcuts="D">${pic}<span class="dk-cover" aria-hidden="true"></span>
    <span class="dk-page dk-sheet"><b>${esc(s.when?.line || 'The fortnight')}</b> <span>${num(d.open)} hours. ${esc(spoken(d))}</span>${d.tired ? ` <span class="dk-warn">${esc(dot(d.tired))}</span>` : ''}${d.over ? ` <span class="dk-warn">${esc(dot(d.over))}</span>` : ''}</span>
    <span class="dk-page dk-page--r dk-sheet">${lines.slice(0, room).map((l) => `<span class="dk-line dk-pencil"><span>${esc(l.label)}</span> <i>${esc(l.hours)}</i></span>`).join(' ')}${lines.length > room ? ` <span class="dk-line dk-pencil">and ${words(lines.length - room)} more</span>` : ''}</span></button>`;
}

/** The newspaper: a masthead, one headline, and columns too grey to read. A button only where it opens something. */
export function newspaper(s, light, on) {
  const n = s.news;
  if (!n?.line) return '';
  const pic = thing('newspaper', light, 236), cls = `dk-news${pic ? ' has-thing' : ''}`;
  const body = `${pic}<span class="dk-news-in${pic ? '' : ' dk-sheet'}"><span class="dk-mast">${esc(n.paper)}</span> <span class="dk-head">${esc(n.line)}</span><span class="dk-cols" aria-hidden="true"></span></span>`;
  return on ? `<button type="button" class="${cls}" data-dk="news" data-focus-key="dk-news">${body}</button>` : `<p class="${cls}">${body}</p>`;
}

/** The telephone, the keys, the drawer: a picture where the set has one, and its tag. What opens nothing is no button. */
export function prop(name, label, light, on, w) {
  const pic = thing(name, light, w), what = { telephone: 'phone', keys: 'rooms', drawer: 'drawer' }[name];
  if (!on) return pic ? `<span class="dk-prop dk-prop--${name}" aria-hidden="true">${pic}</span>` : '';
  return `<button type="button" class="dk-prop dk-prop--${name}${pic ? ' has-thing' : ''}" data-dk="${what}" data-focus-key="dk-${what}"${what === 'drawer' ? '' : ` aria-keyshortcuts="${what === 'phone' ? 'T' : 'R'}"`}>${pic}<span class="dk-tag dk-sheet">${label}</span></button>`;
}

export const endKey = () => '<button type="button" class="k-act dk-end" data-dk="end" data-focus-key="dk-end" aria-keyshortcuts="E">End the fortnight</button>';

// ------------------------------------------------------------------------------------------------ what opens
/** A sheet that is held up: the shell of every one of them. body holds %T% where the title goes and %F% where the keys go. */
export const over = (kind, label, body, foot = '') => `<div class="dk-over dk-over--${kind}" role="dialog" aria-modal="true" aria-labelledby="dk-over-t"><div class="dk-veil" data-dk="close"></div><div class="dk-held" tabindex="-1">${body.replace('%T%', () => `<h2 id="dk-over-t">${label}</h2>`).replace('%F%', () => `<div class="dk-foot">${foot}<button type="button" class="k-text dk-close" data-dk="close" data-focus-key="dk-close">Put it down</button></div>`)}</div></div>`;

/** Whoever has asked for the last time is lost by a no and by a silence, and every place that offers one says so. Where
 *  a no is not the end (goes.no is false), the no says what it does cost. */
const forGood = (p, how) => (p.going && !(how === 'no' && p.goes?.no === false) ? `${he(p)} goes for good` : '');
/** The answers to an ask, and what each of them costs. The hours are the shape's; the rest are the rules of B4, in words. */
export function answersFor(p, sheet) {
  if (p.owed) {
    return [['keep', 'Keep it', `${p.hours || 'the hours'}${p.day ? `, ${p.day}` : ''}`], ['later', 'Ask for another day', `you can ask once; ${he(p)} thinks a little less of you`],
      ['break', `Break it, to ${his(p)} face`, `no hours; ${he(p)} will not come again, and others hear of it`]];
  }
  const out = (sheet?.six || []).find((x) => x.answered === 'word' && x.id !== p.id);
  return [['yes', 'Yes', `${p.hours || 'the hours'}${p.day ? `, ${p.day}` : ''}`],
    ['word', 'My word', out ? `it is out already, to ${out.name}: one in a fortnight` : p.word || `nothing now; the same hours in two fortnights, on a day ${he(p)} picks`, !!out],
    ['no', `No, to ${his(p)} face`, `one hour; ${forGood(p, 'no') || `${he(p)} thinks a little less of you`}`],
    ['leave', 'Leave it', `nothing; ${forGood(p) || `${he(p)} finds out in the morning, and minds more`}`]];
}

/** The card: the print turned to you, three lines, four answers. */
export function card(p, sheet, { avoid } = {}) {
  const rows = answersFor(p, sheet);
  const line = (k, t) => (t ? `<p><b>${esc(k)}</b> ${esc(dot(t))}</p>` : '');
  const when = p.day || p.odds ? `<p class="dk-when">${esc([dot(cap(p.day)), dot(p.odds)].filter(Boolean).join(' '))}</p>` : '';
  return over('card', esc(p.name), `<div class="dk-card dk-sheet">
      ${print(p.name, { sizes: '(max-width: 599px) 116px, 230px', avoid, cls: 'dk-card-print' })}
      <header>%T%<p class="dk-does">${esc(cap(p.does))}. <i>${esc(p.trust)}: ${esc(dot(p.why))}</i></p></header>
      ${p.says ? `<blockquote>“${esc(p.says)}”</blockquote>` : ''}
      ${p.going ? `<p class="dk-warn dk-last">“${esc(p.going)}” ${esc(p.goes?.line || `If it is no again, or nothing, ${he(p)} goes for good.`)}</p>` : ''}
      <div class="dk-three">${p.owed ? `<p class="dk-owed">${esc(dot(p.owed))}</p>` : ''}${line(p.sex === 'f' ? 'She wants' : 'He wants', p.wants)}${line('You give', p.gives)}${p.pays ? `<p><b>Who pays:</b> ${esc(dot(p.pays.who))} ${esc(dot(p.pays.line))}</p>` : ''}${p.reaches ? `<p class="dk-reach dk-pencil">${esc(dot(p.reaches.line))}</p>` : ''}${when}</div>
      ${p.over && !p.answered ? `<p class="dk-warn">${esc(dot(p.over))}</p>` : ''}
      <ol class="dk-answers">${rows.map(([k, label, cost, shut], i) => `<li><button type="button" class="dk-answer${p.answered === k ? ' is-on' : ''}" data-dk="answer" data-id="${esc(p.id)}" data-how="${k}" data-focus-key="dk-a-${k}" aria-pressed="${p.answered === k}" aria-keyshortcuts="${i + 1}"${shut ? ' disabled' : ''}><span class="dk-box" aria-hidden="true"></span><b>${esc(label)}</b> <span>${esc(cost)}</span></button></li>`).join('')}</ol>
      %F%
    </div>`, p.answered ? `<button type="button" class="k-text dk-back" data-dk="rub" data-id="${esc(p.id)}" data-focus-key="dk-back">Take it back</button>` : '');
}

/** A folder, open: her sentence and her bet on the left, the whole answer on the right. One key pencils all of it in;
 *  then every line can be rubbed out by itself. */
export function folderSheet(f, sheet, { rubHours = false } = {}) {
  const by = new Map((sheet.six || []).map((p) => [p.id, p]));
  const inDiary = new Set((sheet.diary?.lines || []).map((l) => l.id));
  const rub = (what, id, name) => `<button type="button" class="k-text dk-rub" data-dk="${what}" data-id="${esc(id)}" data-focus-key="dk-l-${esc(id)}" aria-label="${esc(`Rub out ${name}`)}">Rub out</button>`;
  const who = (id, how) => {
    const p = by.get(id);
    if (!p) return '';
    const on = f.taken && p.answered === how;
    return `<li class="${f.taken && !on ? 'is-out' : ''}"><span>${esc(p.name)}</span>${how === 'yes' ? ` <i>${esc(p.hours || '')}</i>` : ` <i>one hour${forGood(p, 'no') ? `; ${forGood(p, 'no')}` : ''}</i>`}${on ? rub('rub', id, p.name) : ''}</li>`;
  };
  const claim = (h) => { const id = `claim:${h.claim}`, on = f.taken && inDiary.has(id); return `<li class="${f.taken && !on ? 'is-out' : ''}"><span>${esc(h.label)}</span> <i>${esc(h.hours)} hours</i>${on && rubHours ? rub('rub-hours', h.claim, h.label) : ''}</li>`; };
  return over('folder', `${esc(f.aide)}’s folder`, `<div class="dk-open"><span class="dk-manila" aria-hidden="true"></span><div class="dk-leaf dk-sheet">
      ${print(f.aide, { sizes: '120px' })}<div class="dk-leaf-head">%T%<blockquote>“${esc(f.says)}”</blockquote></div>
      <div class="dk-three"><p><b>Goes up:</b> ${esc(dot(f.up))}</p><p><b>Goes down:</b> ${esc(dot(f.down))}</p>${f.bet ? `<p><b>${esc(String(f.aide).split(' ')[0])} bets:</b> “${esc(f.bet)}”${num(f.of) ? ` Right ${esc(f.right)} times of ${esc(f.of)}.` : ''}</p>` : ''}</div>
      %F%${f.taken ? '' : `<p class="dk-note">Nothing is done until you end the fortnight.${hasOwn(sheet) ? ` ${OVERWRITES}` : ''}</p>`}
    </div><div class="dk-leaf dk-leaf--r dk-sheet">
      <h3>Yes, for you</h3><ul class="dk-lines">${(f.yes || []).map((id) => who(id, 'yes')).join('')}</ul>
      <h3>A polite no, for you</h3><ul class="dk-lines">${(f.no || []).map((id) => who(id, 'no')).join('')}</ul>
      <h3>The rest of the hours</h3><ul class="dk-lines">${(f.hours || []).map(claim).join('')}</ul>
    </div></div>`, f.taken ? '<button type="button" class="k-key dk-go" data-dk="clear" data-focus-key="dk-clear">Rub it all out</button>' : `<button type="button" class="k-key dk-go" data-dk="take" data-id="${esc(f.id)}" data-focus-key="dk-take">Pencil it in</button>`);
}

/** The diary, open at this fortnight: what is pencilled, and what is not. */
export function diarySheet(s, { rubHours = false } = {}) {
  const d = s.diary || {}, lines = d.lines || [];
  const row = (l) => { const ask = !String(l.id).startsWith('claim:'); return `<li><span>${esc(l.label)}</span> <i>${esc(l.hours)}</i>${ask || rubHours ? `<button type="button" class="k-text dk-rub" data-dk="${ask ? 'rub' : 'rub-hours'}" data-id="${esc(ask ? l.id : String(l.id).slice(6))}" data-focus-key="dk-l-${esc(l.id)}" aria-label="${esc(`Rub out ${l.label}`)}">Rub out</button>` : ''}</li>`; };
  return over('diary', esc(cap(s.when?.line || 'The fortnight')), `<div class="dk-leaf dk-sheet dk-ruled">%T%
      <p>The fortnight has ${num(d.open)} hours. ${esc(spoken(d))}</p>${d.tired ? `<p class="dk-warn">${esc(dot(d.tired))}</p>` : ''}${d.over ? `<p class="dk-warn">${esc(dot(d.over))}</p>` : ''}
      ${lines.length ? `<ul class="dk-lines dk-pencil">${lines.map(row).join('')}</ul>` : '<p>Say yes to somebody, or take a folder, and it goes in here in pencil.</p>'}
      ${d.evenings ? `<p class="dk-note">${esc(dot(d.evenings))}</p>` : ''}${(s.owed || []).length ? `<h3>Your word is out</h3><ul class="dk-lines">${s.owed.map((o) => `<li><span>${esc(o)}</span></li>`).join('')}</ul>` : ''}
      %F%
    </div>`, lines.length ? '<button type="button" class="k-key dk-go" data-dk="clear" data-focus-key="dk-clear">Rub it all out</button>' : '');
}

export const noticeSheet = (s) => over('note', 'What is counted next', `<div class="dk-leaf dk-sheet">%T%<p class="dk-big">${counted(dot(s.notice?.line))}${esc(dated(s.notice?.line, s.notice?.day))}</p>${(s.notice?.lines || []).map((l) => `<p>${esc(dot(l))}</p>`).join('')}%F%</div>`, s.notice?.ask ? `<button type="button" class="k-key dk-go" data-dk="card" data-id="${esc(s.notice.ask.id)}" data-focus-key="dk-ask">${esc(s.notice.ask.label)}</button>` : '');
export const nextSheet = (s) => over('note', 'Your next step', `<div class="dk-leaf dk-sheet">%T%<p class="dk-big">${esc(dot(s.next?.line))}${esc(dated(s.next?.line, s.next?.day))}</p>${s.next?.who ? `<p>${esc(dot(s.next.who))}</p>` : ''}${(s.next?.lines || []).map((l) => `<p>${esc(dot(l))}</p>`).join('')}%F%</div>`);
export const shadowSheet = (s, { avoid } = {}) => over('note dk-over--shadow', esc(s.shadow?.name), `<div class="dk-leaf dk-sheet">${print(s.shadow?.name, { sizes: '150px', avoid })}%T%<p class="dk-big">${esc(dot(s.shadow?.line))}</p><p>${esc(dot(s.shadow?.move))}</p>${(s.shadow?.lines || []).map((l) => `<p>${esc(dot(l))}</p>`).join('')}%F%</div>`);

/** Hours of the fortnight that nobody has a claim on. */
const free = (s) => num(s.diary?.open) - num(s.diary?.planned);
/** Does ending the fortnight ask first? When no folder is taken and more than half of the hours are free. */
export const asksFirst = (s) => !(s.folders || []).some((f) => f.taken) && free(s) > num(s.diary?.open) / 2;
/** Before the fortnight ends: with an empty diary it asks once whose folder to take ('empty'); with somebody unanswered it
 *  says who ('left'); with everybody answered the letter E only asks ('ask'). */
export function endSheet(s, why) {
  const left = (s.six || []).filter((p) => !p.answered && p.trust !== 'Gone'), many = left.length > 1, first = (f) => esc(String(f.aide).split(' ')[0]);
  const waiting = `${esc(andList(left.map((p) => p.name)))} ${many ? 'have' : 'has'} had no answer`;
  // three kinds of silence: a word that is due is broken, whoever asked for the last time goes, the rest mind it
  const due = left.filter((p) => p.owed), going = left.filter((p) => !p.owed && p.going), rest = left.filter((p) => !p.owed && !p.going), names = (a) => andList(a.map((p) => p.name));
  const minds = !rest.length ? '' : `Left like that, ${rest.length === left.length ? (many ? 'they' : he(left[0])) : names(rest)} ${rest.length > 1 ? 'find' : 'finds'} out in the morning, and ${rest.length > 1 ? 'mind' : 'minds'} it more than a no.`;
  const cost = [due.length ? `<p class="dk-warn">${esc(`You gave ${names(due)} your word. With no answer it is broken.`)}</p>` : '', going.length ? `<p class="dk-warn">${esc(`${names(going)} ${going.length > 1 ? 'go' : 'goes'} for good.`)}</p>` : '', minds ? `<p>${esc(minds)}</p>` : ''].join('');
  const doit = (what, label, id) => `<button type="button" class="k-text" data-dk="${what}"${id ? ` data-id="${esc(id)}"` : ''} data-focus-key="dk-e-${esc(id || 'now')}">${label}</button>`;
  if (why === 'empty') {
    const f = s.folders || [], none = !num(s.diary?.planned) && !(s.diary?.lines || []).length, asRest = none ? 'leave it empty' : 'leave them as rest';
    return over('note dk-over--end', none ? 'The diary is empty' : `${free(s)} hours are not spoken for`, `<div class="dk-leaf dk-sheet">%T%<p class="dk-big">${f.length ? `Take ${f.map((x) => `${first(x)}’s`).join(', take ')}, or ${asRest}?` : `${cap(asRest)}?`}</p>${left.length ? `<p>${waiting}.</p>${cost}` : ''}${f.length && hasOwn(s) ? `<p>${OVERWRITES}</p>` : ''}
      <div class="dk-choices">${f.map((x) => doit('end-take', `Take ${first(x)}’s, and end the fortnight`, x.id)).join('')}${doit('end-now', `${cap(asRest)}, and end the fortnight`)}</div>%F%</div>`);
  }
  if (why === 'ask') return over('note dk-over--end', 'End the fortnight?', `<div class="dk-leaf dk-sheet">%T%<p>${(s.six || []).length ? 'Everybody has an answer.' : 'Nobody is waiting for an answer.'} ${free(s) > 1 ? `${free(s)} hours are not spoken for.` : free(s) === 1 ? 'One hour is not spoken for.' : 'Every hour is spoken for.'}</p><div class="dk-choices">${doit('end-now', 'End the fortnight')}</div>%F%</div>`);
  return over('note dk-over--end', waiting, `<div class="dk-leaf dk-sheet">%T%${cost}<div class="dk-choices">${doit('end-now', 'End the fortnight like that')}</div>%F%</div>`);
}
