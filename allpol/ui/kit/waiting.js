// The waiting screen: shown while a turn resolves (the engine's steps, then the game master's writing). It says what
// is happening (the House, the Gallery, the papers, the wrap), runs a clock, lets the wire trickle in, and offers a
// small game to play meanwhile: "The whip's count" (name the party of a sitting member, against your own best).
// Nothing here moves a number in the save. The screen never traps the player: when the turn is ready it goes on by
// itself, unless a round of the game is under way, in which case it waits for the player to say so.
import { S, st, W, art, esc, who, prefs, setPref, weekOfLabel, PARTY, isoOf, gmMode } from '../core.js';
import { calm } from './wire.js';
import { hold, release, detailOf } from './stage.js';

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
const CX = 50, CY = 64;
/** The tower clock: a drawn tower top with a clock face and no numerals; the hands are the timer. */
function towerClock() {
  const ticks = Array.from({ length: 12 }, (_, i) => `<line x1="${CX}" y1="${CY - 25}" x2="${CX}" y2="${CY - (i % 3 ? 21 : 18)}" transform="rotate(${i * 30} ${CX} ${CY})"/>`).join('');
  return `<svg viewBox="0 0 100 132" aria-hidden="true" class="pr-tower"><path class="pr-tower-stone" d="M50 2 L56 18 L62 18 L62 30 L72 34 L72 132 L28 132 L28 34 L38 30 L38 18 L44 18 Z"/><rect class="pr-tower-stone" x="22" y="34" width="56" height="62"/><circle class="pr-tower-face" cx="${CX}" cy="${CY}" r="27"/>${ticks}<line class="ui-waiting-hh" x1="${CX}" y1="${CY}" x2="${CX}" y2="${CY - 14}" data-w="hh"/><line class="ui-waiting-mh" x1="${CX}" y1="${CY}" x2="${CX}" y2="${CY - 22}" data-w="mh"/><circle cx="${CX}" cy="${CY}" r="2.6" class="ui-waiting-pin"/><path class="pr-tower-win" d="M28 108 H72 M28 120 H72"/></svg>`;
}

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
  el.innerHTML = `<div class="ui-waiting-in g-chrome">${art.plate('event-press-hall', { ratio: '4:1', className: 'pr-waiting-plate', eager: true, sizes: '(max-width: 1040px) 100vw, 1040px' })}<header class="ui-waiting-head"><div><p class="ui-kicker">${esc(o.kicker || 'The turn is resolving')}</p><h1>${esc(o.title || 'Ottawa is at work')}</h1><p class="ui-waiting-sub" data-w="sub">${esc(o.sub || '')}</p></div>
  <div class="ui-waiting-clock pr-towerclock" role="timer" aria-label="Time waited">${towerClock()}<p><b data-w="day"></b><span data-w="elapsed">0:00</span></p></div></header>
  <section class="ui-waiting-stages pr-stagestrip" aria-label="What is happening"><ol data-w="stages">${STAGES.map((x, i) => `<li data-i="${i}"><b>${esc(x.label)}</b></li>`).join('')}</ol><p class="pr-stagestrip-now" data-w="now" aria-live="polite"></p></section>
  <div class="ui-waiting-grid"><section class="ui-waiting-game pr-tally" aria-label="A game while you wait"><h2>While you wait: the whip’s count</h2><div data-w="game"></div></section>
  <section class="ui-waiting-wirebox" aria-label="On the wire"><h2>On the wire</h2><ul class="ui-waiting-wire pr-wirewin" data-w="wire" aria-live="polite"><li class="is-quiet">The wire is quiet. The first items come in as the desks file.</li></ul></section></div>
  <footer class="ui-waiting-foot" data-w="foot"><p class="ui-dim">Nothing you do here changes your game. The turn goes on by itself when it is ready.</p></footer></div>`;
  d.body.appendChild(el);
  d.documentElement.classList.add('is-waiting');
  // a real modal: the page under it is inert (no tabbing or reading behind the overlay) and focus moves in
  const behind = ['ui-root', 'ui-toasts'].map((id) => d.getElementById(id)).filter(Boolean);
  const before = d.activeElement;
  behind.forEach((x) => { x.inert = true; x.setAttribute('aria-hidden', 'true'); });
  { const h = el.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch { /* old browser */ } } }
  const $ = (k) => el.querySelector(`[data-w="${k}"]`);

  // ---------------------------------------------------------------- progress, the clock, the wire
  function paint() {
    $('stages').querySelectorAll('li').forEach((li, i) => { li.className = done || i < stage ? 'is-done' : i === stage ? 'is-now' : ''; if (i === stage && !done) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    const cur = STAGES[Math.min(stage, STAGES.length - 1)];
    $('now').innerHTML = done ? '<b>Done.</b> Everything has been written up.' : `<b>${esc(cur.label)}.</b> ${esc(cur.sub)}.`;
    if (pass > 1 && !done) $('sub').textContent = o.passText ? o.passText(pass) : 'Now the second week of the fortnight.';
  }
  function tick() {
    if (closed) return;
    const sec = Math.floor((Date.now() - t0) / 1000);
    $('elapsed').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    // the in-game clock runs through the fortnight: a day every two seconds, the hands sweeping
    const ms = Date.now() - t0;
    const dayN = Math.floor(ms / 2000) % 14;
    try { const dt = new Date(`${isoOf(startWeek + Math.floor(dayN / 7), dayN % 7)}T12:00:00Z`); $('day').textContent = `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dt.getUTCDay()]} ${dt.getUTCDate()} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][dt.getUTCMonth()]}`; } catch { $('day').textContent = weekOfLabel(startWeek); }
    if (!reducedNow()) { const h = (ms / 2000) * 720; $('hh').setAttribute('transform', `rotate(${(h / 12) % 360} ${CX} ${CY})`); $('mh').setAttribute('transform', `rotate(${h % 360} ${CX} ${CY})`); }
    if (game.on && game.left > 0) { game.left--; const c = el.querySelector('[data-w="left"]'); if (c) c.textContent = String(game.left); if (game.left <= 0) endRound(); }
  }
  function wire() {
    if (closed) return;
    const { fresh, old } = headlines(startWeek - 1);
    const ul = $('wire');
    let line = fresh.find((t) => !shown.has(t)), tag = 'Just in';
    if (!line) { line = old.find((t) => !shown.has(t)); tag = 'Earlier'; }
    if (!line) { line = FILLER[fillerI++ % FILLER.length]; tag = 'Ottawa'; if (shown.has(line)) return; }
    shown.add(line);
    // a teletype window of fixed height: the newest line is typed at the foot and the oldest rolls off the top
    ul.querySelector('.is-quiet')?.remove();
    ul.insertAdjacentHTML('beforeend', `<li><i>${tag}</i> ${esc(line)}</li>`);
    while (ul.children.length > 5) ul.firstElementChild.remove();
  }
  const timers = [setInterval(tick, 1000), setInterval(wire, 2600)];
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
  function leave() { const f = go; close(true); if (f) f(); }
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
