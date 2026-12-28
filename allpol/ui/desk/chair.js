// The first sight of the desk in a session: the room as it is seen from the chair, for about a second, and then the
// head bends down to the desk. One movement of one pair of eyes: the wall and the desk are two faces of the same room,
// joined at the far edge of the desk, and both turn about the place where the player's head is. One tap or any key
// ends it at once; with reduced motion, or when the picture is slow to come, it does not happen.
import { esc, plateFile } from '../../art/index.js';

const KEY = 'allpol.chair';
let sat = false;
const seen = (win) => { if (sat) return true; try { return win.sessionStorage.getItem(KEY) === '1'; } catch { return false; } };
const mark = (win) => { sat = true; try { win.sessionStorage.setItem(KEY, '1'); } catch { /* the page's own memory holds it */ } };
/** Forget that the player has sat down (a test, or a new life that begins). */
export function standUp(win = globalThis) { sat = false; try { win.sessionStorage.removeItem(KEY); } catch { /* nothing kept */ } }

// where the blank plate stands in each room that has one: its middle and its width, in per cent of the picture
const PLATES = { 'room-mp-office': { wide: [50.35, 77.1, 24.7], tall: [76.1, 70.2, 41.5] } };
const src = (n) => `assets/gen/${n}`;
const set = (files) => Object.entries(files || {}).map(([w, n]) => `${esc(src(n))} ${Number(w)}w`).join(', ');

/** The room, by day or by lamp, with the player's name on its plate; '' when there is no picture of it. */
export function chairHtml({ room = 'room-mp-office', name = '', light = 'morning' } = {}) {
  const lamp = light === 'dusk' || light === 'night';
  const f = (lamp && plateFile(`${room}.lamp`)) || plateFile(room);
  if (!f?.files) return '';
  const at = PLATES[room], last = Object.entries(f.webp || f.files).sort((a, b) => a[0] - b[0]).pop()[1];
  const v = at ? `--px:${at.wide[0]}%;--py:${at.wide[1]}%;--pw:${at.wide[2]}%;--tx:${at.tall[0]}%;--ty:${at.tall[1]}%;--tw:${at.tall[2]}%` : '';
  return `<div class="dk-chair${lamp ? ' is-lamp' : ''}" style="${v}"><div class="dk-room"><picture>${f.tall?.files ? `<source media="(max-width: 599px)" type="image/avif" srcset="${set(f.tall.files)}">` : ''}<source type="image/avif" srcset="${set(f.files)}" sizes="100vw"><img src="${esc(src(last))}" width="${Number(f.w)}" height="${Number(f.h)}" alt="" decoding="async" fetchpriority="high"></picture>${at && name ? `<span class="dk-room-name"><span class="m-brass-cut">${esc(name)}</span></span>` : ''}</div></div>`;
}

/** A name is cut as large as its plate allows: a long one smaller, a very long one in two lines, clear of the screws. */
function fitName(chair, win) {
  const el = chair.querySelector('.dk-room-name'), cut = el?.firstElementChild;
  if (!cut) return;
  const room = el.offsetWidth * 0.84, wide = cut.getBoundingClientRect().width, size = Number.parseFloat(win.getComputedStyle(el).fontSize), k = room / wide;
  if (k >= 1) return;
  el.classList.toggle('is-two', k < 0.66);
  el.style.fontSize = `${Math.floor(size * (k < 0.66 ? Math.min(0.72, k * 1.7) : k) * 10) / 10}px`;
}

const still = (win) => win.document.documentElement.classList.contains('is-reduced') || !!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const after = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** The tap that ends the view is over when the finger comes up, and by then the desk lies under it: that click is nobody's. */
function swallow(win) {
  const eat = (e) => { e.preventDefault(); e.stopPropagation(); };
  win.addEventListener('click', eat, { capture: true, once: true });
  after(700).then(() => win.removeEventListener('click', eat, true));
}

/**
 * sitDown(root, { room, name, light, hold, force }) → a promise that ends when the eyes are on the desk. root holds
 * .dk-view, which stays where it is; the room is laid over it and taken away again.
 */
export async function sitDown(root, { room, name, light, hold = 950, wait = 800, force = false, win = globalThis } = {}) {
  const view = root.querySelector('.dk-view');
  if (!view || (!force && (seen(win) || still(win)))) return false;
  mark(win);
  const html = chairHtml({ room, name, light });
  if (!html) return false;
  const box = win.document.createElement('div');
  box.innerHTML = html;
  const chair = box.firstElementChild, img = chair.querySelector('img');
  let skip; const skipped = new Promise((ok) => { skip = () => ok('skip'); });
  const stop = (e) => { if (e.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); if (e.type === 'pointerdown') swallow(win); skip(); };
  const types = ['pointerdown', 'click', 'keydown'];
  const done = () => { for (const t of types) win.removeEventListener(t, stop, true); chair.remove(); root.classList.remove('is-sitting'); };
  root.classList.add('is-sitting');                 // the desk is not seen before the room is
  root.appendChild(chair);
  const ready = await Promise.race([img.decode().then(() => 'ok', () => 'no'), after(wait).then(() => 'no')]);
  if (ready !== 'ok' || !root.isConnected) { done(); return false; }
  for (const t of types) win.addEventListener(t, stop, true);
  fitName(chair, win);
  chair.classList.add('is-here');
  const wall = chair.firstElementChild;
  // settling into the chair: the picture comes a hair nearer
  const settle = wall.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.022)' }], { duration: hold + 60, easing: 'cubic-bezier(.3,0,.3,1)', fill: 'forwards' });
  if ((await Promise.race([after(hold), skipped])) !== 'skip' && root.isConnected) {
    const h = win.innerHeight, far = h * 0.62, ease = 'cubic-bezier(.45,.02,.2,1)', ms = 820;
    root.classList.add('is-bending');
    root.style.setProperty('--far', `${far}px`);
    const turn = (a) => `rotateX(${a}deg)`, at = `50% ${h / 2}px ${far}px`;
    wall.style.transformOrigin = at; view.style.transformOrigin = at;
    settle.cancel();
    const a = wall.animate([{ transform: `${turn(0)} scale(1.022)`, opacity: 1, offset: 0 }, { opacity: 1, offset: 0.9 }, { transform: `${turn(-78)} scale(1.022)`, opacity: 0, offset: 1 }], { duration: ms, easing: ease, fill: 'forwards' });
    const b = view.animate([{ transform: turn(78), opacity: 0, offset: 0 }, { opacity: 1, offset: 0.34 }, { transform: turn(0), opacity: 1, offset: 1 }], { duration: ms, easing: ease, fill: 'backwards' });
    await Promise.race([Promise.all([a.finished, b.finished]).catch(() => {}), skipped]);
    a.cancel(); b.cancel();
    view.style.transformOrigin = '';
    root.classList.remove('is-bending');
  }
  done();
  return true;
}
