// The player's desk, seen from straight above: the game's main screen (GAME-DIRECTION.md B2 to B4 and B9;
// design/DESK.md for its look). It takes the shape `sheet` (Appendix 3) and calls the game's own methods by name:
// desk(), answer(id, how), settleWord(id, how), takeFolder(id), clearDiary(), setClaim(claim, hours), endFortnight().
// It never looks inside the engine, and it says nothing to the engine's state but through those.
//
//   useDesk({ game, open, avoid, chair, onEnd })   whose desk it is; the router's render() and mount() then do the rest
//   (strip: false where the shell brings its own strip of keys on a phone)
//   sitAt(root, source)                             the same without a router: draws into root and returns { redraw, leave }
//
// open: what the other things on the desk lead to. Each is a function; a thing without one is a thing and no button,
// so nothing on the desk is dead: { count(id), step(), rooms(), phone(), news(), drawer(), house(), shadow(), runOn() }.
// The notice, the next step and the face in the shadow open a sheet of their own where no function is given. phone,
// rooms, news, drawer and house may give back the HTML of a sheet (pieces.js, over()): it is held up like any other, and
// source.acts answers the data-dk names that are only on it.
import { esc } from '../../art/index.js';
import { DESK_LIGHTS, deskTop, deskVars, deskWarm } from '../kit/deskset.js';
import { moment } from '../kit/stage.js';
import { loadPlates, installPlateErrors } from '../kit/plate.js';
import { loadFaces, facesReady, lostFace } from '../desk/faces.js';
import { lay, seats, isStage, moreRoom } from '../desk/lay.js';
import { sitDown } from '../desk/chair.js';
import * as P from '../desk/pieces.js';

/** The page is the whole window: no rail, no margin, no second line of keys (ui/app.js). */
export const whole = true;

let SOURCE = null;
let here = null;                                       // the desk on the page: { redraw, leave }
export function useDesk(source) { SOURCE = source; }
export function render() { return SOURCE?.game ? shell(SOURCE.game.desk(), SOURCE) : '<div class="dk"></div>'; }
export async function mount(root) {
  if (!SOURCE?.game) return;
  if (!facesReady()) { await Promise.all([loadPlates(), loadFaces()]); const el = root.querySelector('.dk'); if (!el) return; el.outerHTML = render(); }
  attach(root, SOURCE);
}

/** Draw the desk into an element and work it. */
export async function sitAt(root, source) {
  await Promise.all([loadPlates(), loadFaces()]);
  root.innerHTML = shell(source.game.desk(), source);
  scrollTo(0, 0);
  return attach(root, source);
}

// ------------------------------------------------------------------------------------------------ drawing
/** The things on the desk in the order a person would read them: [name, html]. */
function things(s, light, src) {
  const open = src.open || {}, avoid = src.avoid || null;
  const six = order(s.six || []), at = seats(six.map((p) => p.side), moreRoom());
  return [
    ['surface', deskTop(light)],
    ['when', `<p class="dk-when-card dk-sheet"><b>${esc(s.when?.line || '')}</b>${s.you?.name ? `<span>${esc(s.you.name)}</span>` : ''}</p>`],
    ['notice', P.notice(s, { runOn: open.runOn })],
    ...six.map((p, i) => [`p:${p.id}`, P.person(p, i, light, { avoid }), `--l:${at[i].x}px;--t:${at[i].y}px;--r:${at[i].r}deg;--w:${at[i].w}px`]),
    ['shadow', P.shadow(s, { avoid })],
    ['plates', P.plates(s, light)],
    ['diary', P.diary(s, light)],
    ...(s.folders || []).slice(0, 2).map((f, i) => [`f:${f.id}`, P.folder(f, i, light)]),
    ['news', P.newspaper(s, light, open.news)],
    ['phone', P.prop('telephone', s.phone ? esc(s.phone) : 'Telephone', light, open.phone, 262)],
    ['rooms', P.prop('keys', s.rooms ? esc(s.rooms) : 'The rooms', light, open.rooms, 150)],
    ['drawer', P.prop('drawer', 'The drawer', light, open.drawer, 290)],
    ['end', P.endKey()],
    ['strip', src.strip === false ? '' : strip(open)],
  ];
}
/** Work first, then home, each side in the order it was dealt: that is how they lie, and how the numbers run. */
const order = (six) => [...six.filter((p) => p.side !== 'home'), ...six.filter((p) => p.side === 'home')];

/** On a phone the strip of keys stands in for the telephone, the ring of keys and the drawer. */
function strip(open) {
  const keys = [['rooms', 'Rooms'], ['phone', 'Calls'], ['news', 'News'], ['house', 'House'], ['drawer', 'More']].filter(([k]) => open[k]);
  return keys.length ? `<nav class="dk-strip" aria-label="Keys"><button type="button" class="dk-cap is-on" data-dk="top" aria-current="page">Desk</button>${keys.map(([k, l]) => `<button type="button" class="dk-cap" data-dk="${k}">${l}</button>`).join('')}</nav>` : '';
}

const part = ([k, html, at]) => `<div class="dk-part" data-part="${esc(k)}"${at ? ` style="${at}" data-at="${at}"` : ''}>${html}</div>`;
function shell(s, src) {
  const light = P.lightFor(s.diary);
  return `<div class="dk" data-light="${light}" data-people="${(s.six || []).length}"><div class="dk-view"><div class="dk-stage" style="${esc(deskVars(light))}"><h1 class="sb-sr">Your desk, ${esc(s.when?.line || 'this fortnight')}</h1>${things(s, light, src).map(part).join('')}</div></div></div>`;
}

// ------------------------------------------------------------------------------------------------ working it
const still = () => document.documentElement.classList.contains('is-reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const after = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** The picture of a light on paper, fetched and decoded once. */
const PAPERS = new Map();
function paperOf(light) {
  if (!PAPERS.has(light)) {
    const urls = [...deskVars(light).matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]), img = new Image();        // the phone's, then the desk's
    if (urls.length) img.src = matchMedia('(max-width: 599px)').matches ? urls[0] : urls[urls.length - 1];
    PAPERS.set(light, urls.length ? img.decode().catch(() => {}) : Promise.resolve());
  }
  return PAPERS.get(light);
}
/** The desk and the paper in a light, both here: a sheet must not stand white while its light is on the way. Nobody
 *  waits for it longer than a second and a half. */
function lit(light) {
  const box = document.createElement('div');
  box.innerHTML = deskTop(light);
  const all = [paperOf(light), ...[...box.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))];
  return Promise.race([Promise.all(all), new Promise((r) => { setTimeout(r, 1500); })]);
}

function attach(root, src) {
  here?.leave();
  const desk = root.querySelector('.dk'), stage = desk.querySelector('.dk-stage'), { game } = src, open = src.open || {};
  let s = game.desk(), light = P.lightFor(s.diary), up = null, busy = false, asked = false, turns = 0, moved = performance.now(), last = null, pressed = null;
  const drawn = new Map(things(s, light, src).map(([k, html]) => [k, html]));
  installPlateErrors(document);

  const relay = () => lay(desk);
  const by = (key) => key && stage.querySelector(`[data-focus-key="${CSS.escape(key)}"]`);

  /** Draw again only what has changed, so nothing else on the desk moves, flickers or loses the focus. */
  function put(next) {
    const list = things(next, light, src), want = new Set(list.map(([k]) => k));
    const held = document.activeElement, key = held?.dataset?.focusKey || null, inside = held && stage.contains(held);
    for (const el of [...stage.querySelectorAll(':scope > [data-part]')]) if (!want.has(el.dataset.part)) { el.remove(); drawn.delete(el.dataset.part); }
    let before = null;
    for (const [k, html, at] of list) {
      let el = stage.querySelector(`:scope > [data-part="${CSS.escape(k)}"]`);
      if (!el) { el = document.createElement('div'); el.className = 'dk-part'; el.dataset.part = k; (before ? before.after(el) : stage.prepend(el)); }
      if (at && el.dataset.at !== at) { el.setAttribute('style', at); el.dataset.at = at; }
      if (k !== 'surface' && drawn.get(k) !== html) { el.innerHTML = html; if (/^p:|^diary/.test(k)) el.classList.add('is-fresh'); }
      drawn.set(k, html); before = el;
    }
    desk.dataset.people = String((next.six || []).length);
    // a pencil mark that was rubbed out hands the focus back to its photograph
    if (inside && !held.isConnected && key) (by(key) || by(key.replace(/^dk-r-/, 'dk-p-')) || by('dk-notice'))?.focus({ preventScroll: true });
  }

  /** The light turns with the hours that are spoken for. The whole desk goes over from one light to the other at once,
   *  papers and all; where the browser cannot do that, the surface fades and the papers follow it. */
  function turn(next, draw) {
    const was = light;
    light = next;
    const change = (fade) => {
      desk.dataset.light = light;
      stage.setAttribute('style', `${deskVars(light)}`);
      const el = stage.querySelector(':scope > [data-part="surface"]');
      if (el) el.innerHTML = deskTop(light, fade ? { previous: was } : {});
      draw(); relay();
    };
    if (still() || !document.startViewTransition || document.visibilityState !== 'visible') { change(!still()); return; }
    document.documentElement.classList.add('dk-turning');
    const t = document.startViewTransition(() => change(false));
    t.finished.finally(() => document.documentElement.classList.remove('dk-turning'));
    t.ready.catch(() => {});
  }

  function redraw() {
    s = game.desk();
    put(s); relay();
    const next = P.lightFor(s.diary), mine = ++turns;
    if (next !== light) lit(next).then(() => { if (mine === turns && desk.isConnected) turn(next, () => put(s)); });
  }

  // ---- one thing in the hand at a time
  const make = {
    card: (id) => { const p = (s.six || []).find((x) => x.id === id); return p && P.card(p, s, { avoid: src.avoid }); },
    folder: (id) => { const f = (s.folders || []).find((x) => x.id === id); return f && P.folderSheet(f, s, { rubHours: !!game.setClaim }); },
    diary: () => P.diarySheet(s, { rubHours: !!game.setClaim }),
    notice: () => P.noticeSheet(s), next: () => P.nextSheet(s), shadow: () => s.shadow && P.shadowSheet(s, { avoid: src.avoid }),
    end: (why) => P.endSheet(s, why),
  };
  const OTHER = ['phone', 'rooms', 'news', 'drawer', 'house'];
  for (const k of OTHER) make[k] = () => { const html = open[k]?.(); return typeof html === 'string' ? html : null; };
  function hold(kind, id, { quiet } = {}) {
    const html = make[kind]?.(id);
    if (!html) return;
    const again = up && up.kind === kind && up.id === id;
    const opener = up ? up.opener : pressed || document.activeElement?.dataset?.focusKey || null;
    const key = again ? document.activeElement?.dataset?.focusKey : null;
    up?.el.remove();
    const box = document.createElement('div');
    box.innerHTML = html;
    const el = box.firstElementChild;
    stage.appendChild(el);
    for (const k of stage.children) if (k !== el) k.inert = true;
    up = { kind, id, el, opener };
    if (!again) moved = performance.now();
    relay();
    const sheet = el.querySelector('.dk-held');
    if (again) { (key && el.querySelector(`[data-focus-key="${CSS.escape(key)}"]`) || sheet).focus({ preventScroll: true }); return; }
    if (!quiet) moment('open-sheet');
    if (!still()) lift(sheet, by(opener));
    sheet.focus({ preventScroll: true });
  }
  /** It comes up from where it lay. */
  function lift(sheet, from) {
    const a = from?.getBoundingClientRect(), b = sheet.getBoundingClientRect();
    const dx = a ? (a.left + a.width / 2 - b.left - b.width / 2) : 0, dy = a ? (a.top + a.height / 2 - b.top - b.height / 2) : 40, k = isStage() ? 0.5 : 0.2;
    sheet.animate([{ transform: `translate(${dx * k}px, ${dy * k}px) scale(.82) rotate(-1.2deg)`, opacity: 0 }, { opacity: 1, offset: 0.45 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    up.el.querySelector('.dk-veil')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
  }
  function lower({ quiet } = {}) {
    if (!up) return;
    const { el, opener } = up;
    up = null; moved = performance.now();
    el.remove();
    for (const k of stage.children) k.inert = false;
    if (!quiet) moment('close-sheet');
    (by(opener) || by('dk-notice'))?.focus({ preventScroll: true });
  }

  // ---- what the player does
  async function reply(id, how) {
    const p = (s.six || []).find((x) => x.id === id);
    if (!p || busy) return;
    const next = p.answered === how ? null : how;
    busy = true;
    try {
      await (p.owed ? game.settleWord(id, next) : game.answer(id, next));
      moment(next ? 'plan-set' : 'plan-cleared');
      if (up?.kind === 'card' && next) {              // the pencil is seen to do it, and then the card goes back
        for (const b of up.el.querySelectorAll('.dk-answer')) { const on = b.dataset.how === next; b.classList.toggle('is-on', on); b.classList.toggle('is-now', on); b.setAttribute('aria-pressed', String(on)); }
        if (!still()) await after(420);
        lower({ quiet: true });
      }
      redraw();
      if (up) hold(up.kind, up.id, { quiet: true });
    } finally { busy = false; }
  }
  async function change(fn, name) { if (busy) return; busy = true; try { await fn(); moment(name); redraw(); if (up) hold(up.kind, up.id, { quiet: true }); } finally { busy = false; } }

  /** End the fortnight: it asks once if the diary is empty, and says who has had no answer. Then the lamp goes down.
   *  The red key ends it at one stroke; the letter E, which a hand can fall on, always asks. */
  function end(byLetter) {
    const left = (s.six || []).some((p) => !p.answered && p.trust !== 'Gone');
    if (!asked && P.asksFirst(s)) { asked = true; hold('end', 'empty'); } else if (left) hold('end', 'left'); else if (byLetter) { hold('end', 'ask'); by('dk-e-now')?.focus({ preventScroll: true }); } else finish();
  }
  async function finish() {
    if (busy) return;
    busy = true;
    lower({ quiet: true });
    moment('turn-commit');
    desk.classList.add('is-over');
    stage.inert = true;
    let next = false;                                    // is there a page to come? if not, the desk is lit again
    try {
      const [result] = await Promise.all([game.endFortnight(), still() ? null : after(900)]);
      next = !!src.onEnd;
      await src.onEnd?.(result);
    } catch (e) { next = false; throw e; } finally { busy = false; if (desk.isConnected && !next) { desk.classList.remove('is-over'); stage.inert = false; redraw(); } }
  }

  const go = {
    notice: () => (open.count && s.notice?.id ? open.count(s.notice.id) : hold('notice')),
    next: () => (open.step ? open.step() : hold('next')),
    shadow: () => (open.shadow ? open.shadow() : hold('shadow')),
    card: (el) => hold('card', el.dataset.id), folder: (el) => hold('folder', el.dataset.id), diary: () => hold('diary'),
    answer: (el) => reply(el.dataset.id, el.dataset.how),
    rub: (el) => { const p = (s.six || []).find((x) => x.id === el.dataset.id); if (p?.answered) return reply(p.id, p.answered); return null; },
    'rub-hours': (el) => change(() => game.setClaim(el.dataset.id, 0), 'plan-cleared'),
    take: (el) => change(() => game.takeFolder(el.dataset.id), 'plan-set'),
    clear: () => change(() => game.clearDiary(), 'plan-cleared'),
    end: () => end(), 'end-now': finish, 'end-take': async (el) => { await change(() => game.takeFolder(el.dataset.id), 'plan-set'); await finish(); },
    close: () => lower(), top: () => scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' }), 'run-on': () => open.runOn?.(),
  };
  for (const k of OTHER) go[k] = () => hold(k);

  function onClick(e) {
    const el = e.target.closest?.('[data-dk]');
    if (!el || !desk.contains(el) || el.disabled) return;
    // the second half of a double click belongs to what the first half pressed, never to what came up under the pointer
    const quick = performance.now() - moved < 500, same = last && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24;
    if (e.detail && quick && (e.detail > 1 || same)) return;
    last = e.detail ? { x: e.clientX, y: e.clientY } : null;
    if (!isStage() && el.dataset.dk === 'rub' && el.classList.contains('dk-mark')) el.blur();
    pressed = el.dataset.focusKey || null;                // not every browser gives a button the focus when it is clicked
    (go[el.dataset.dk] || src.acts?.[el.dataset.dk])?.(el);
    pressed = null;
  }
  const typing = (el) => !!el && (/^(input|select|textarea)$/i.test(el.tagName) || el.isContentEditable);
  function onKey(e) {
    if (!desk.isConnected) { leave(); return; }
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || desk.classList.contains('is-sitting')) return;
    if (e.repeat && e.key !== 'Tab') return;              // a key that is held down is pressed once
    if (document.querySelector('.pr-dialog-veil')) return;
    if (up) {
      if (e.key === 'Escape') { e.preventDefault(); lower(); return; }
      if (e.key === 'Tab') return keepIn(e);
      if (up.kind === 'card' && /^[1-4]$/.test(e.key)) { const b = up.el.querySelectorAll('.dk-answer')[Number(e.key) - 1]; if (b && !b.disabled) { e.preventDefault(); b.click(); } }
      return;
    }
    const six = order(s.six || []), k = e.key.toLowerCase();
    if (/^[1-6]$/.test(k)) { const p = six[Number(k) - 1]; if (p && p.trust !== 'Gone') { e.preventDefault(); by(`dk-p-${p.id}`)?.focus(); hold('card', p.id); } return; }
    if (k === 'e') { e.preventDefault(); by('dk-end')?.focus(); end(true); return; }
    const press = { 7: 'dk-shadow', n: 'dk-notice', d: 'dk-diary', t: 'dk-phone', r: 'dk-rooms', a: `dk-f-${s.folders?.[0]?.id}`, b: `dk-f-${s.folders?.[1]?.id}` }[k];
    const el = by(press);
    if (el) { e.preventDefault(); el.focus(); el.click(); }
  }
  function keepIn(e) {
    const all = [...up.el.querySelectorAll('button:not([disabled]), a[href]')].filter((b) => b.offsetParent !== null || b.getClientRects().length);
    if (!all.length) { e.preventDefault(); return; }
    const at = all.indexOf(document.activeElement), last = all.length - 1;
    if (e.shiftKey ? at <= 0 : at === last || at < 0 && false) { e.preventDefault(); all[e.shiftKey ? last : 0].focus(); }
  }
  const onError = (e) => { const t = e.target; if (t?.classList?.contains('dk-photo')) { lostFace(t.dataset.face); redraw(); if (up) hold(up.kind, up.id, { quiet: true }); } };
  let frame = 0;
  const onSize = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { put(s); relay(); }); };

  desk.addEventListener('click', onClick);
  desk.addEventListener('error', onError, true);
  document.addEventListener('keydown', onKey);
  addEventListener('resize', onSize);
  function leave() {
    document.removeEventListener('keydown', onKey); removeEventListener('resize', onSize); cancelAnimationFrame(frame);
    document.documentElement.classList.remove('dk-turning');
    if (here === me) here = null;
  }
  const me = { redraw, leave, relay, get light() { return light; } };
  here = me;
  relay();
  document.fonts?.ready?.then(() => { if (desk.isConnected) relay(); });
  deskWarm(light);
  (window.requestIdleCallback || ((f) => setTimeout(f, 2000)))(() => { if (!navigator.connection?.saveData) for (const l of DESK_LIGHTS) paperOf(l); });
  if (src.chair !== false) sitDown(desk, { room: s.you?.room, name: s.you?.name, light }).then((sat) => { if (sat && desk.isConnected) relay(); });
  return me;
}
