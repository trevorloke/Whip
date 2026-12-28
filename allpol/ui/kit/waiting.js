// The waiting screen: shown while a turn resolves (the engine's steps, then the game master's writing). It says what
// is happening (the House, the Gallery, the papers, the wrap) on a telex roll that types itself, keeps the time, lets the
// wire trickle in, and offers a small game to play meanwhile: "The whip's count" (name the party of a sitting member,
// against your own best). Behind the paper is the photograph of the desk at night, with the lamp on (ui/kit/director.js).
// Nothing here moves a number in the save. The screen never traps the player: when the turn is ready it goes on by
// itself, unless a round of the game is under way, in which case it waits for the player to say so.
import { S, st, W, art, esc, who, prefs, setPref, weekOfLabel, PARTY, isoOf, gmMode } from '../core.js';
import { calm } from './wire.js';
import { hold, release, detailOf } from './stage.js';
import { sync } from './director.js';

const STAGES = [
  { id: 'world', label: 'The world turns', sub: 'Prices, premiers, the news from abroad', upTo: 4 },
  { id: 'you', label: 'Your fortnight', sub: 'Your hours, your words, your calls', upTo: 9 },
  { id: 'house', label: 'The House', sub: 'Debates, divisions and the whips', upTo: 14 },
  { id: 'gallery', label: 'The Press Gallery', sub: 'Who noticed, and what they made of it', upTo: 15 },
  { id: 'papers', label: 'The papers go to press', sub: 'Front pages, columns, the late news', upTo: 17 },
  { id: 'wrap', label: 'The game master writes it up', sub: 'The ledger, the debrief, what comes next', upTo: 99 },
];
const FILLER = ['The presses are warming up on Front Street.', 'A page runs a note down to the Whip’s office.', 'The Gallery is filing. Somebody wants a quote.', 'The bells are ringing somewhere in the Centre Block.', 'The night desk is holding page one.', 'A pollster is on the phones in Winnipeg.', 'The Clerk is reading the Order Paper.', 'Coffee is on in the Parliamentary Restaurant.'];
const reducedNow = () => document.documentElement.classList.contains('is-reduced');
let open = null;
/** The sitting members, as the game has them now (party changes and by-elections included). */
function members() {
  const s = st(), w = W();
  const out = [];
  for (const [rid, seat] of Object.entries(s?.ridings || {})) {
    const id = seat?.mp || null;
    if (!id || id === s.player.id) continue;
    const x = who(id);
    if (x && x.name && PARTY[x.party]) out.push({ ...x, riding: w.ridingById?.[rid]?.name || '' });
  }
  if (out.length >= 12) return out;
  for (const n of Object.values(w?.npcs || {})) { if (!n.ridingId || !PARTY[n.party]) continue; const x = who(n.id); if (x && PARTY[x.party]) out.push({ ...x, riding: w.ridingById?.[n.ridingId]?.name || n.riding || '' }); }
  return out;
}
function headlines(sinceWeek) {
  const s = st();
  const feed = s?.press?.feed || {};
  const fresh = [], old = [];
  for (const wk of Object.keys(feed).map(Number).sort((a, b) => b - a).slice(0, 3)) {
    for (const it of feed[wk]?.ticker || []) { const t = (typeof it === 'object' && it?.plain && it.plain !== String(it.plain).toUpperCase() ? String(it.plain).trim() : null) || calm(String((typeof it === 'string' ? it : it?.text) || '').trim()); if (t) (wk > sinceWeek ? fresh : old).push(t); }
  }
  return { fresh: [...new Set(fresh)], old: [...new Set(old)] };
}

/** The day of the fortnight on the calendar (0 to 13) after so many milliseconds: a day every two seconds, once through; then the last Sunday stays. */
export const calendarDay = (ms) => Math.min(13, Math.floor(ms / 2000));
/**
 * openWaiting({ title, sub }) → { progress({step,label}), ready(go), close() }. One at a time.
 * ready(go): the turn is done; go() runs at once when the player is not playing, else on their click.
 */
export function openWaiting(o = {}) {
  if (open) open.close();
  // from End the turn until the report lands it is night, for the light and for the sound
  hold('wait', detailOf(S, { phase: 'night', progress: 0 }));
  const d = document;
  const s0 = st();
  const startWeek = s0?.week || 0;
  const el = d.createElement('div');
  el.className = 'ui-waiting';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'The turn is being resolved');
  const t0 = Date.now();
  const pool = members();
  const parties = [...new Set(pool.map((m) => m.party))].filter((p) => pool.filter((m) => m.party === p).length >= 2).slice(0, 5);
  const game = { on: false, score: 0, streak: 0, asked: 0, cur: null, locked: false, best: +prefs.whipBest || 0, left: 0 };
  let stage = 0, lastStep = 0, pass = 1, done = false, go = null, shown = new Set(), fillerI = Math.floor(Math.random() * FILLER.length), closed = false;
  el.innerHTML = `<div class="ui-waiting-window" data-shot-full aria-hidden="true"></div><div class="ui-waiting-in g-chrome"><section class="pr-telex" aria-label="What is happening"><header class="ui-waiting-head"><p class="ui-kicker">${esc(o.kicker || 'The turn is resolving')}</p><h1>${esc(o.title || 'Ottawa is at work')}</h1><p class="ui-waiting-sub" data-w="sub">${esc(o.sub || '')}</p>
  <p class="pr-telex-time" role="timer" aria-label="Time waited"><b data-w="day"></b><span data-w="elapsed">0:00</span></p></header>
  <ol data-w="stages">${STAGES.map((x, i) => `<li data-i="${i}" data-word=""><b>${esc(x.label)}</b><i aria-hidden="true"></i></li>`).join('')}</ol><p class="pr-telex-now" data-w="now" aria-hidden="true"></p><p class="pr-sr" data-w="said" aria-live="polite"></p></section>
  <div class="ui-waiting-left"><section class="ui-waiting-game pr-tally" aria-label="A game while you wait"><h2>While you wait: the whip’s count</h2><div data-w="game"></div></section>
  <footer class="ui-waiting-foot" data-w="foot"><p class="ui-dim">Nothing you do here changes your game. The turn goes on by itself when it is ready.</p></footer></div>
  <section class="ui-waiting-wirebox" aria-label="On the wire"><h2>On the wire</h2><ul class="ui-waiting-wire pr-wirewin" data-w="wire"><li class="is-quiet">The wire is quiet. The first items come in as the desks file.</li></ul></section></div>`;
  d.body.appendChild(el);
  d.documentElement.classList.add('is-waiting');
  // the page is put away and the photograph has the window: the desk at night, the lamp on
  sync();
  // a real modal: the page under it is inert (no tabbing or reading behind the overlay) and focus moves in
  const behind = ['ui-root', 'ui-toasts'].map((id) => d.getElementById(id)).filter(Boolean);
  const before = d.activeElement;
  behind.forEach((x) => { x.inert = true; x.setAttribute('aria-hidden', 'true'); });
  { const h = el.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch { /* old browser */ } } }
  const $ = (k) => el.querySelector(`[data-w="${k}"]`);

  // ---------------------------------------------------------------- progress, the clock, the wire
  function paint() {
    $('stages').querySelectorAll('li').forEach((li, i) => { li.className = done || i < stage ? 'is-done' : i === stage ? 'is-now' : ''; li.dataset.word = done || i < stage ? 'done' : i === stage ? 'writing' : ''; if (i === stage && !done) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    if (pass > 1 && !done) $('sub').textContent = o.passText ? o.passText(pass) : 'Now the second week of the fortnight.';
    const cur = STAGES[Math.min(stage, STAGES.length - 1)];
    const word = done ? 'Done.' : `${cur.label}.`, rest = done ? 'Everything has been written up.' : `${cur.sub}.`;
    if ($('said').textContent === `${word} ${rest}`) return;
    $('said').textContent = `${word} ${rest}`;
    $('now').innerHTML = `<b>${esc(word)}</b> <span data-type>${esc(rest)}</span>`;
    typeOut($('now'), rest);
  }
  function tick() {
    if (closed) return;
    const sec = Math.floor((Date.now() - t0) / 1000);
    $('elapsed').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    // the days of the fortnight go by, one every two seconds; a long wait ends on the last of them, it does not start again
    const ms = Date.now() - t0;
    const dayN = calendarDay(ms);
    try { const dt = new Date(`${isoOf(startWeek + Math.floor(dayN / 7), dayN % 7)}T12:00:00Z`); $('day').textContent = `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dt.getUTCDay()]} ${dt.getUTCDate()} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][dt.getUTCMonth()]}`; } catch { $('day').textContent = weekOfLabel(startWeek); }
    if (game.on && game.left > 0) { game.left--; const c = el.querySelector('[data-w="left"]'); if (c) c.textContent = String(game.left); if (game.left <= 0) endRound(); }
  }
  // the ribbon types the newest line; a player who asks for less motion has it whole
  function typeOut(li, text) {
    const n = li.querySelector('[data-type]');
    if (reducedNow() || !n) return;
    let k = 0;
    const put = () => { n.innerHTML = `${esc(text.slice(0, k))}<span class="is-ahead">${esc(text.slice(k))}</span>`; };
    put();
    const t = setInterval(() => { k = Math.min(text.length, k + 2); if (closed || !li.isConnected || k >= text.length) { clearInterval(t); n.textContent = text; } else put(); }, 45);
  }
  function wire() {
    if (closed) return;
    const { fresh, old } = headlines(startWeek - 1);
    const ul = $('wire');
    // the turn's own news first, then what is already known, then the building; when all of it has gone by it comes round again
    const next = () => {
      const f = fresh.find((t) => !shown.has(t)); if (f) return [f, 'Just in'];
      const o1 = old.find((t) => !shown.has(t)); if (o1) return [o1, 'Earlier'];
      for (let i = 0; i < FILLER.length; i++) { const q = FILLER[fillerI++ % FILLER.length]; if (!shown.has(q)) return [q, 'Ottawa']; }
      return null;
    };
    let got = next();
    if (!got) { const last = ul.lastElementChild?.dataset.line; shown = new Set(last ? [last] : []); got = next(); }
    if (!got) return;
    const [line, tag] = got;
    shown.add(line);
    // a teletype window of fixed height: the newest line is typed at the foot and the oldest rolls off the top
    ul.querySelector('.is-quiet')?.remove();
    ul.insertAdjacentHTML('beforeend', `<li><i>${tag}</i><span data-type>${esc(line)}</span></li>`);
    ul.lastElementChild.dataset.line = line;
    typeOut(ul.lastElementChild, line);
    while (ul.children.length > 7) ul.firstElementChild.remove();
  }
  const timers = [setInterval(tick, 1000), setInterval(wire, 4000)];
  tick(); wire(); paint();

  // ---------------------------------------------------------------- the whip's count
  function intro() {
    $('game').innerHTML = pool.length < 8 || parties.length < 2 ? '<p class="ui-dim">The whip has no list tonight.</p>' : `<p>The whip wants to know you can count. A member’s name comes up; say which party’s lobby they walk through. Thirty seconds on the clock.</p>${game.asked ? `<p class="ui-waiting-score"><b>${game.score}</b> right of ${game.asked}${game.score && game.score >= game.best ? ' · your best yet' : ''}</p>` : ''}<p class="ui-dim">Your best: ${game.best}.</p><button type="button" class="ui-btn ui-btn--gold" data-w="start">${game.asked ? 'Count again' : 'Start the count'}</button>`;
  }
  function next() {
    game.locked = false;
    let m = pool[Math.floor(Math.random() * pool.length)];
    for (let i = 0; i < 8 && (m === game.cur || !parties.includes(m.party)); i++) m = pool[Math.floor(Math.random() * pool.length)];
    game.cur = m;
    let face = '';
    try { face = art.face(m, { size: 'sm' }); } catch { face = ''; }
    $('game').innerHTML = `<div class="ui-waiting-hud"><span>Right <b data-w="score">${game.score}</b></span><span>Run <b data-w="streak">${game.streak}</b></span><span>Clock <b data-w="left">${game.left}</b></span></div>
    <div class="ui-waiting-card pr-tallycard" data-w="card"><div class="ui-waiting-face">${face.replace(/\sdata-person="[^"]*"/, '')}</div><div class="pr-tallycard-who"><h3>${esc(m.name)}</h3><p>${esc(m.riding ? `Member for ${m.riding}` : 'Member of Parliament')}</p></div><span class="pr-tallystamp" data-w="stamp" aria-hidden="true"></span></div>
    <p class="pr-tally-ask">Which lobby do they walk through?</p>
    <div class="ui-waiting-answers pr-doors" role="group" aria-label="Which party?">${parties.map((p) => `<button type="button" class="ui-btn ui-waiting-ans pr-door" data-w-party="${esc(p)}" style="--c:var(--party-${esc(p)}-fill, ${esc(art.markOf(p))})"><span class="pr-door-leaf" aria-hidden="true"></span><span class="pr-door-name">${esc(PARTY[p].name || p)}</span></button>`).join('')}</div><p class="ui-waiting-say" data-w="say" aria-live="polite"></p>`;
  }
  function answer(p) {
    if (game.locked || !game.cur || !game.on) return;
    game.locked = true; game.asked++;
    const right = p === game.cur.party;
    if (right) { game.score++; game.streak++; } else game.streak = 0;
    el.querySelectorAll('[data-w-party]').forEach((b) => { b.disabled = true; if (b.dataset.wParty === game.cur.party) b.classList.add('is-right'); else if (b.dataset.wParty === p) b.classList.add('is-wrong'); });
    const stamp = $('stamp'); if (stamp) { stamp.textContent = right ? '✓' : '✗'; stamp.className = `pr-tallystamp ${right ? 'is-right' : 'is-wrong'}`; }
    if (right && game.streak >= 2) { try { art.pulse($('streak')); } catch { /* decoration */ } }
    const sk = $('streak'); if (sk) sk.textContent = String(game.streak);
    const sc = $('score'); if (sc) sc.textContent = String(game.score);
    const say = $('say'); if (say) say.textContent = right ? ['Right.', 'Counted.', 'The whip nods.', 'Correct.'][game.score % 4] + (game.streak >= 3 ? ` ${game.streak} in a row.` : '') : `No: ${PARTY[game.cur.party].name || game.cur.party}.`;
    setTimeout(() => { if (!closed && game.on) next(); }, right ? 420 : 1100);
  }
  function endRound() {
    game.on = false;
    if (game.score > game.best) { game.best = game.score; try { setPref('whipBest', game.best); } catch { /* keep in memory */ } }
    intro();
    foot();
  }
  function foot() {
    if (!done) return;
    $('foot').innerHTML = `<p><b>${esc(o.readyText || 'The turn is ready.')}</b>${game.on ? ' Finish your count, or go now.' : ''}</p><button type="button" class="ui-btn ui-btn--gold" data-w="go">${esc(o.goLabel || 'Read the wrap ›')}</button>`;
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.w === 'start') { Object.assign(game, { on: true, score: 0, streak: 0, asked: 0, left: 30 }); next(); return; }
    if (b.dataset.wParty) { answer(b.dataset.wParty); return; }
    if (b.dataset.w === 'go') { leave(); }
  });
  el.addEventListener('keydown', (e) => { if (game.on && /^[1-5]$/.test(e.key)) { const p = parties[+e.key - 1]; if (p) answer(p); } });
  intro();
  // on: the player goes on to a new page, which brings its own light; otherwise the page under the sheet is drawn again
  function close(on = false) {
    if (closed) return; closed = true; release(); timers.forEach(clearInterval); el.remove(); d.documentElement.classList.remove('is-waiting'); if (open === ctl) open = null;
    behind.forEach((x) => { x.inert = false; x.removeAttribute('aria-hidden'); });
    try { if (before && before.isConnected) before.focus({ preventScroll: true }); } catch { /* gone */ }
    if (on !== true && S.render) { S.keepScroll = true; S.render(); }
  }
  // the page the turn leads to is drawn before the desk is cleared, so the old page is never seen under the last sheet
  function leave() {
    const f = go, h = d.documentElement; close(true);
    if (!f) return;
    h.classList.add('is-waiting');
    const show = () => { removeEventListener('hashchange', show); clearTimeout(t); if (!open) h.classList.remove('is-waiting'); };
    const t = setTimeout(show, 500);
    addEventListener('hashchange', show);
    const at = location.hash; f(); if (location.hash === at) show();
  }
  const ctl = {
    progress(p) {
      const n = Number(p?.step) || 0;
      if (n && n < lastStep) pass++;
      if (n) lastStep = n;
      const i = n ? STAGES.findIndex((x) => n <= x.upTo) : stage;
      stage = i < 0 ? stage : i;
      if (p?.phase === 'fallback') $('sub').textContent = 'The copy desk is setting the last pages.';
      paint();
    },
    ready(f) {
      go = f; done = true; paint();
      $('sub').textContent = o.readyText || 'The turn is ready.';
      // a desk-mode turn is quick: the screen stays two seconds so it reads as a transition, not a flicker
      const min = o.minMs ?? (gmMode() === 'desk' ? 2000 : 700);
      if (!game.on && !game.asked) { setTimeout(leave, Math.max(0, min - (Date.now() - t0))); return; }
      foot();
      el.querySelector('[data-w="go"]')?.focus?.();
    },
    close,
    get playing() { return game.on; },
  };
  open = ctl;
  return ctl;
}
