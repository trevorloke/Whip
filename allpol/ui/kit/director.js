// The director (style bible 2, sections 1, 3, 6.4 and 10): it decides which photograph stands behind the page, in what
// light, and how the player arrives there. It listens to the one scene event of ui/kit/stage.js and owns everything
// inside #stage; no screen imports it and it imports no screen, so any screen that has a scene has a stage.
//
//   the light   on a new scene (never while a page is being read) it brings the story clock's phase to ui/core.js,
//               which sets the look; it sets data-phase, data-season and data-camera on <html>, says lamp-on or
//               lamp-off when the look flips, and lets the desk pass from the one light to the other in 400 ms
//   the plate   sync(), called by render() after each redraw, picks the first photograph of the scene's chain that is
//               held and whose season and hour match; a page may name its own first with art.shot(id)
//   the cut     data-shot on <html>: full (the title), tall (the swearing-in), strip (the first arrival at a place in
//               a session), half (a place seen before, and every screen that is read) or none. The page's layout
//               reads only that attribute and --st-h, the height of the shot
//   arriving    Focus pull: the first time a place is reached in a light, its photograph fills the window and comes
//               into focus (400 ms), then the sheet rises over it and the shot settles to its strip (320 ms). A place
//               already seen in this light is a cross-fade under a sheet that is simply there. Stay: the same place
//               again is nothing at all. Any key, wheel or tap ends a pull at once. Reduced motion: a cut.
//   the scroll  as the sheet covers the shot, the shot dims and blurs a little; a covered shot is not painted
//   the air     the grade of the hour and the grain (ui/styles/stage.css), the slow push-in on a Location shot, and rain
//               or snow, only when the turn's weather asks for it and the photograph is of that very season
//
// Only transform, opacity and (in here) filter are animated. Everything stops while the tab is hidden, while the
// stage is frozen for a test, and under reduced motion.
import { stagePicture, plateInfo, plateShows, plateFile, markPlateFailed } from '../../art/index.js';
import { prefs, setPhase, whenLook, byLamp } from './viewer.js';
import { motionReduced } from './motion.js';
import * as stage from './stage.js';

/** The times of a focus pull in ms (style bible 2, section 10): in focus, then settled. wait: the longest the page is
 *  held for a photograph that is still on its way; after that the sheet comes up and the photograph follows. */
export const PULL = Object.freeze({ focus: 400, settle: 320, wait: 300, fade: 400 });
const EASE = 'cubic-bezier(.2, .8, .2, 1)';

// ------------------------------------------------------------------------------------------------ which plate
export const isDark = (phase) => phase === 'dusk' || phase === 'night';
// where the camera stands for each scene; a scene not named here has no shot of its own (the newspaper page, the polls)
const CAMERA = {
  title: 'location', builder: 'desk', hill: 'location', board: 'location', thread: 'location', office: 'desk', messages: 'desk', people: 'desk',
  newsstand: 'location', broadcast: 'tube', studio: 'tube', house: 'location', 'question-period': 'location', division: 'location', campaign: 'location',
  travel: 'location', 'election-night': 'tube', results: 'tube', polls: 'desk', convention: 'location', institution: 'location', oath: 'location',
  wait: 'desk', review: 'desk', ending: 'location',
};
export const cameraOf = (name) => CAMERA[name] || 'none';
/** The screens that are read: half the shot's height. */
const READING = new Set(['thread', 'compose', 'person', 'intray']);

/** The chain of slots for a scene (section 6.4), in the order the director tries them. d: { name, phase, season }. */
export function chainFor(d) {
  const dark = isDark(d.phase), s = d.season;
  const office = dark ? (d.phase === 'night' ? ['win-night', 'win-dusk'] : ['room-mp-office.lamp', 'win-dusk', 'win-night']) : ['room-mp-office'];
  // the letters and the people are at the other end of the same desk
  const farEnd = dark ? (d.phase === 'night' ? office : ['room-mp-office.lamp-2', ...office]) : ['room-mp-office.day-2', 'room-mp-office'];
  // winter has two pictures. The daylight one stands first: the one in snow at dusk would hand the day to its own fallback
  const hill = !dark ? [...(s === 'winter' ? ['hill-winter-day'] : []), `hill-${s}`, 'place-centre-block', 'place-peace-tower']
    : d.phase === 'night' ? ['hill-night', 'hill-dusk', 'win-night', 'win-dusk'] : [s === 'winter' ? 'hill-winter' : 'hill-dusk', 'hill-dusk', 'hill-night', 'win-dusk', 'win-night'];
  switch (d.name) {
    case 'builder': return ['room-mp-office', 'place-peace-tower'];
    case 'hill': return hill;
    case 'office': return ['intray', 'compose'].includes(d.route) ? farEnd : office;
    case 'messages': case 'people': return farEnd;
    case 'newsstand': return ['newsstand-kiosk'];
    case 'house': return ['place-commons', 'place-foyer', 'place-centre-block'];
    case 'question-period': return ['place-commons-chair', 'place-commons'];
    case 'division': return ['event-division-lobby', 'place-foyer', 'place-commons'];
    case 'campaign': case 'travel': return ['event-campaign-bus'];
    case 'election-night': return ['event-election-night'];
    case 'convention': return ['event-convention-hall'];
    case 'oath': return ['oath-rideau-hall', 'inst-rideau-hall'];
    case 'wait': return ['win-night', 'win-dusk', 'hill-night'];
    case 'review': return dark ? office : ['win-morning', 'room-mp-office', `hill-${s}`];
    case 'ending': return ['place-peace-tower'];
    default: return [];
  }
}
/** The title's own chain: the season and the hour of the last save, and the summer lawn when neither has a picture. */
export function titleChain(d) {
  if (d.phase === 'night') return ['title-hill-night', 'title-hill-dusk'];
  if (d.season === 'winter') return ['title-hill-winter'];
  if (d.phase === 'dusk') return ['title-hill-dusk', 'title-hill-night'];
  return d.season === 'autumn' ? ['title-hill-autumn'] : d.season === 'spring' ? ['title-hill-spring', 'title-hill'] : ['title-hill'];
}
/** Rooms lit by their own lamps: the same picture serves an evening sitting (warmer, ui/styles/stage.css). */
export const INDOORS = new Set(['place-commons', 'place-commons-gov', 'place-commons-opp', 'place-commons-chair', 'place-senate', 'room-legislature',
  'room-council-chamber', 'room-union-hall', 'room-boardroom', 'room-campaign-office', 'room-lobby-lunch']);
/** Does a photograph's own season and hour (index tags; null: any) agree with the clock? Dusk and night are one light. */
export function fits(file, d, id = '') {
  if (!file) return false;
  if (INDOORS.has(id)) return !file.season || file.season === d.season;
  if (d.name === 'wait') return true; // the turn is written at night, whatever light the player holds the page in
  if (file.season && file.season !== d.season) return false;
  return !file.hour || isDark(file.hour) === isDark(d.phase);
}
// the same buildings from outside, by dark: a daylight view of the Centre Block gives way to the Hill at that hour
const HILL_BY_DARK = new Set(['place-centre-block', 'place-peace-tower']);
/** The first held photograph on an id's own fallback chain that agrees with the clock, or null. */
export function resolve(id, d, hill = true) {
  const seen = new Set();
  for (let cur = id; typeof cur === 'string' && plateInfo(cur) && !seen.has(cur); cur = plateInfo(cur).fallback) {
    seen.add(cur);
    // a room is seen by day; by dark the same desk looks out of its window (chainFor)
    if (!(isDark(d.phase) && cur.startsWith('room-') && !INDOORS.has(cur) && !isDark(plateFile(cur)?.hour)) && plateShows(cur) === cur && fits(plateFile(cur), d, cur)) return cur;
    if (hill && d.name !== 'wait' && isDark(d.phase) && HILL_BY_DARK.has(cur)) return pickFrom(chainFor({ ...d, name: 'hill' }), d, false);
  }
  return null;
}
function pickFrom(ids, d, hill) { for (const id of ids) { const r = resolve(id, d, hill); if (r) return r; } return null; }
/**
 * The photograph for a scene: { id, camera, cut }, id null for none. d is the scene's detail with the phase the look
 * is in; cue is the slot the page itself named; now is the id on the stage at the moment; keep asks for that one to
 * stay (the Home menu of an open game is the title's rail over the picture the player has come from). been: the ids
 * the session has already arrived at: a place seen before has half the shot, so the page starts higher.
 */
export function shotFor(d, { cue = null, now = null, keep = false, been = null } = {}) {
  const camera = cameraOf(d.name);
  if (d.name === 'title') {
    const cut = d.route === 'title' || !d.route ? 'full' : 'strip';
    if (keep && now && fits(plateFile(now), d)) return { id: now, camera, cut };
    const held = titleChain(d).find((id) => plateShows(id) === id);
    return { id: held || plateShows('title-hill'), camera, cut };
  }
  // Settings keeps the picture of the scene before it
  const id = d.name === 'settings' ? now : (cue && resolve(cue, d)) || pickFrom(chainFor(d), d);
  return { id: id || null, camera: d.name === 'settings' ? 'keep' : camera, cut: !id ? 'none' : d.name === 'wait' ? 'full' : d.name === 'oath' ? 'tall' : READING.has(d.route) || been?.has(id) ? 'half' : 'strip' };
}
// a picture under a clear blue sky carries no rain: these are the grey ones
const GREY_SKY = new Set(['hill-autumn', 'title-hill-autumn']);
// a winter picture with the sun out: no snow falls in it
const SUNNY = new Set(['hill-winter-day']);
/** Rain or snow for a photograph and a scene, or null: the photograph must be of that very season. */
export function weatherFor(id, d) {
  const f = id ? plateFile(id) : null;
  if (!f || !f.season || f.season !== d.season) return null;
  if (d.weather === 'snow') return f.season === 'winter' && !SUNNY.has(id) ? 'snow' : null;
  return d.weather === 'rain' && GREY_SKY.has(id) ? 'rain' : null;
}

// ------------------------------------------------------------------------------------------------ the scene and the light
const doc = globalThis.document || null;
const $ = (id) => doc.getElementById(id);
const root = () => doc.documentElement;
let scene = null;    // the last scene heard
let phase = 'morning'; // the phase it was reached in, which stands until the next one
let started = false;
let flipped = null;  // the look that was, when the light has turned and the page has not been drawn in it yet
/** The phase the page is lit by: the clock's, or the nearest one to the light the player holds. */
const litPhase = (at) => (prefs.light === 'day' && isDark(at) ? 'afternoon' : prefs.light === 'lamp' && !isDark(at) ? 'dusk' : at) || 'morning';
const litScene = () => (scene ? { ...scene, phase: litPhase(phase) } : null);

function onScene(e) {
  const d = e.detail, was = scene;
  scene = d;
  // the light never changes under a page being read: only another scene, or another place, may turn it
  // (the seam says when: ui/kit/stage.js detailOf keeps the phase of a page that is being read)
  if (was && was.name === d.name && was.place === d.place && (d.name !== 'title' || was.route === d.route) && (d.phase || 'morning') === phase) return;
  if (was && isDark(phase) && d.phase === 'morning') seen.clear(); // a new turn: every place is reached afresh
  phase = d.phase || 'morning';
  setPhase(phase);
  mark();
}
function mark() {
  const h = root(), d = litScene();
  h.dataset.phase = d ? d.phase : 'morning';
  h.dataset.season = d?.season || 'summer';
}

// ------------------------------------------------------------------------------------------------ the shot
let up = null;       // the photograph on the stage: { id, cut, pic, layer }
let coming = Promise.resolve();
let turn = 0;        // each change of picture; an older one that arrives late is dropped
let pull = null;     // the focus pull in hand
const seen = new Set();
const been = new Set(); // the photographs the session has arrived at, in any light
let arrived = null;     // the address of the last arrival, and the cut it was given
const layers = () => [...$('stage').querySelectorAll('.st-plate')];
// the title leaves a window above its rail; the wait after End the turn has all of it
const windowOf = () => doc.querySelector('.ui-waiting [data-shot-full]') || doc.querySelector('#ui-root [data-shot-full]') || null;
const viewPx = () => parseFloat(root().style.getPropertyValue('--view')) || globalThis.innerHeight || 800;
const TALL = 0.44; // of the window's height (ui/styles/stage.css says the same)
const isStill = () => motionReduced() || stage.isFrozen() || doc.visibilityState === 'hidden';

/**
 * Called by render() after every redraw, before the browser paints. fresh: the player has just arrived on this page
 * (the scroll is at its top), so the arrival may be staged; a redraw of the page under the player's hands never is.
 */
export function sync({ fresh = false } = {}) {
  if (!started || !scene) return null;
  const d = litScene();
  const cue = scene.name === 'wait' ? null : doc.querySelector('#ui-root [data-shot]')?.dataset.shot || null;
  const full = windowOf();
  const want = shotFor(d, { cue, now: up?.id || null, keep: full?.dataset.shotFull === 'keep', been });
  const h = root(), box = $('stage');
  // the page under the player's hands, and the same address drawn again, keep the height they arrived with
  if (arrived && want.id && (!fresh || arrived.hash === globalThis.location.hash) && /^(strip|half)$/.test(want.cut) && /^(strip|half)$/.test(arrived.cut)) want.cut = arrived.cut;
  if (want.cut === 'full' && !full) want.cut = 'strip';
  if (fresh) { arrived = { hash: globalThis.location.hash, cut: want.cut }; if (want.id) been.add(want.id); }
  // where the player comes from; null only for the very first page, which is simply there
  const before = up ? { id: up.id, cut: h.dataset.shot } : h.dataset.shot ? { id: null, cut: 'none' } : null;
  h.dataset.shot = want.id ? want.cut : 'none';
  if (want.camera !== 'keep') h.dataset.camera = want.camera;
  mark();
  box.classList.toggle('st-none', !want.id);
  measure();
  const was = flipped; flipped = null;
  if (!want.id) { endPull(); clearStage(); onScroll(); if (was && !isStill()) turnLight(was); return null; }
  const same = before && before.id === want.id;
  const key = `${want.id}|${byLamp() ? 'lamp' : 'day'}|${want.cut === 'full' ? 'full' : 'page'}`;
  const first = !seen.has(key);
  if (fresh) seen.add(key);
  if (pull && !fresh) { if (pull.id === want.id) { holdSheet(); return want.id; } endPull(); }
  else if (fresh) endPull();
  const staged = fresh && first && before && !isStill() && !(same && before.cut === want.cut);
  if (staged) startPull(want, before, same);
  if (!same) coming = show(want, { staged });
  else { up.cut = want.cut; air(); if (staged) focus(); }
  onScroll();
  if (was && !staged && !isStill()) turnLight(was);
  once(want.id);
  return want.id;
}
/** The desk as it was lit fades from over the desk as it is; the sheets on it are simply in the new light. */
function turnLight(was) {
  for (const desk of doc.querySelectorAll('#ui-root .m-leather')) {
    const i = doc.createElement('i');
    i.dataset.was = was;
    desk.append(i);
    const gone = () => i.remove();
    i.animate([{ opacity: 1 }, { opacity: 0 }], { duration: PULL.fade, easing: 'linear' }).finished.then(gone, gone);
  }
}
/** Resolves when the photograph last asked for is on the stage, or after ms: a curtain lifts on the picture, not before it. */
export const inView = (ms = 700) => Promise.race([coming, new Promise((r) => setTimeout(r, ms))]).catch(() => {});
/** One picture once on a screen: a band or a postcard on the page that shows the photograph of the stage goes. */
function once(id) {
  for (const f of doc.querySelectorAll('#ui-root .pl-head, #ui-root .pl-postcard, #ui-root .pr-cat-band')) {
    if (f.dataset.shows !== id) continue;
    const wrap = f.parentElement?.closest('[data-pl-wrap]');
    f.remove();
    if (wrap && !wrap.querySelector('.pl')) wrap.remove();
  }
}
/** The height of a full shot is the window the title leaves above its rail. */
function measure() {
  const w = windowOf();
  if (w && !stage.isFrozen()) root().style.setProperty('--st-full', `${Math.round(w.getBoundingClientRect().height)}px`);
}

/** Put a photograph on the layer that is free, and bring it up when it is in. */
async function show(want, { staged }) {
  const run = ++turn, box = $('stage');
  const wide = want.cut === 'full' && Math.min(globalThis.devicePixelRatio || 1, 2) * globalThis.innerWidth > 1400 && globalThis.innerWidth >= 600;
  const pic = stagePicture(want.id, { max: wide ? 1280 : 0, tall: want.cut === 'full' });
  if (!pic) return;
  const [a, b] = layers();
  const old = up?.layer || null, layer = old === a ? b : a;
  layer.classList.remove('is-up', 'is-push');
  layer.replaceChildren();
  layer.style.cssText = `background-color:${pic.avg};--st-pos:${pos(pic.focal)};--st-pos-tall:${pos(pic.tall ? pic.tall.focal : pic.focal)};--st-pos-strip:${pos(pic.strip)};--st-pos-half:${pos(pic.half)}`;
  layer.insertAdjacentHTML('afterbegin', pic.html);
  const img = layer.querySelector('img');
  up = { id: want.id, cut: want.cut, pic, layer };
  box.dataset.plate = pic.id; box.dataset.season = pic.season || ''; box.dataset.hour = pic.hour || ''; box.toggleAttribute('data-indoors', INDOORS.has(pic.id));
  // the new picture lies over the old one; while a pull waits for its file the window holds the picture's own colour
  layer.style.zIndex = '1'; if (old) old.style.zIndex = '0';
  if (staged) {
    layer.classList.add('is-full', 'is-up'); img.style.opacity = '0';
    layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'linear' });
  }
  const ok = await inHand(img);
  if (run !== turn) return;
  if (!ok) { // the file did not come: this slot shows its fallback, or the page has no shot
    markPlateFailed(pic.id); layer.replaceChildren(); up = old ? { id: null, cut: 'none', pic: null, layer: old } : null; endPull(); sync(); return;
  }
  img.style.opacity = '';
  box.classList.add('is-on');
  layer.classList.add('is-up');
  const still = isStill() || $('curtain').classList.contains('is-on'); // (nothing is seen to change behind the curtain)
  if (staged && pull) focus();
  else if (!still) layer.animate([{ opacity: 0, filter: old ? 'none' : 'blur(10px)' }, { opacity: 1, offset: 0.5 }, { opacity: 1, filter: old ? 'none' : 'blur(0)' }], { duration: PULL.fade, easing: EASE });
  tidy(old, still || !old ? 0 : PULL.fade + 60, run);
  air();
  if (wide) sharpen(run, want.id);
}
const pos = ([x, y]) => `${Math.round(x * 100)}% ${Math.round(y * 100)}%`;
async function inHand(img) {
  if (!img) return false;
  try { await img.decode(); return true; } catch { return img.complete && img.naturalWidth > 0; }
}
/** The layer that has been covered lets its picture go. */
function tidy(old, after, run) {
  if (!old) return;
  const go = () => { if (run === turn) { old.replaceChildren(); old.style.cssText = ''; old.classList.remove('is-up', 'is-push', 'is-full'); } };
  if (after) setTimeout(go, after); else go();
}
function clearStage() {
  turn++; up = null; weather(null);
  const box = $('stage');
  box.classList.remove('is-on'); delete box.dataset.plate; delete box.dataset.season; delete box.dataset.hour;
  for (const l of layers()) { l.classList.remove('is-up', 'is-push', 'is-full'); l.replaceChildren(); l.style.cssText = ''; }
}
/** On a wide screen the title's 1920 file replaces the 1280 one once the page has finished loading. */
async function sharpen(run, id) {
  if (doc.readyState !== 'complete') await new Promise((r) => addEventListener('load', r, { once: true }));
  await new Promise((r) => (globalThis.requestIdleCallback ? requestIdleCallback(r, { timeout: 2000 }) : setTimeout(r, 400)));
  if (run !== turn || !up?.layer) return;
  const pic = stagePicture(id, { tall: true });
  if (!pic || Math.max(...pic.widths) <= 1280) return;
  const hold = doc.createElement('div');
  hold.innerHTML = pic.html;
  if (!(await inHand(hold.querySelector('img'))) || run !== turn || pull) return;
  up.layer.replaceChildren(...hold.childNodes);
}

// ------------------------------------------------------------------------------------------------ the focus pull
/** Where the whole picture lies when it covers a box of the window's width and height h, held on its focal point. */
function cover(img, focal, h) {
  const w = globalThis.innerWidth, iw = img.naturalWidth || 16, ih = img.naturalHeight || 9;
  const s = Math.max(w / iw, h / ih);
  return { s, w: iw * s, h: ih * s, x: (w - iw * s) * focal[0], y: (h - ih * s) * focal[1] };
}
/** The parts of the page that rise: every block of it that is not pinned to the window (a phone's tab bar stays). */
const risers = () => [...doc.querySelectorAll('#ui-root [data-rise] > *')].filter((el) => { const p = getComputedStyle(el); return p.position !== 'fixed' && p.display !== 'none'; });

function startPull(want, before, same) {
  const h = want.cut === 'full' ? parseFloat(root().style.getPropertyValue('--st-full')) || viewPx() : stripPx(want.cut);
  pull = { id: want.id, step: 'wait', same, from: heightOf(before.cut), to: h, drop: Math.max(0, viewPx() - h), sheet: [], timer: 0, img: null, at: 0 };
  $('stage').classList.add('is-pull');
  root().classList.add('is-arriving'); // the sheet is out of the window: nothing on it takes a press until it comes
  holdSheet();
  // the wait is counted from the first picture the browser paints of the new page: a slow phone that needs half a second
  // to draw it has not been kept waiting for the photograph
  const mine = pull;
  requestAnimationFrame(() => { if (pull === mine && mine.step === 'wait') mine.timer = setTimeout(() => { if (pull === mine && mine.step === 'wait') endPull(); }, PULL.wait); });
}
const stripPx = (cut) => { const s = parseFloat(root().style.getPropertyValue('--shot')) || 220; return cut === 'tall' ? Math.round(viewPx() * TALL) : cut === 'half' ? s / 2 : cut === 'none' ? 0 : s; };
const heightOf = (cut) => (cut === 'full' ? parseFloat(root().style.getPropertyValue('--st-full')) || viewPx() : stripPx(cut));
/** Keep the page below the window until the picture is in focus; asked again when a redraw replaces the page. */
function holdSheet() {
  if (!pull) return;
  for (const a of pull.sheet) a.cancel();
  pull.sheet = risers().map((el) => el.animate([{ transform: `translateY(${pull.drop}px)` }, { transform: 'none' }], { duration: PULL.settle, easing: EASE, fill: 'backwards' }));
  for (const a of pull.sheet) { if (pull.step === 'settle') a.currentTime = performance.now() - pull.at; else a.pause(); }
}
function focus() {
  if (!pull || pull.step !== 'wait' || !up?.layer) return;
  clearTimeout(pull.timer);
  const layer = up.layer, img = layer.querySelector('img');
  if (!img) { endPull(); return; }
  const tall = up.pic.tall && globalThis.innerWidth < 600 ? up.pic.tall.focal : up.pic.focal;
  const view = viewPx(), at = cover(img, tall, view);
  // its corner stays at the corner of the window and only its transform moves, so the pull is no shift of the layout
  // the strip of a wide window is five or nine times as wide as it is high: it is held on a point of its own
  const wideWin = globalThis.innerWidth >= 1000, whole = stripPx('strip');
  const at2 = (h) => (h === view || h > whole ? tall : h < whole ? (wideWin ? up.pic.half : up.pic.strip) : wideWin ? up.pic.strip : tall);
  const to = (h) => { const c = cover(img, at2(h), h); return `translate(${c.x}px, ${c.y}px) scale(${c.s / at.s})`; };
  pull.step = 'focus'; pull.img = img; pull.layer = layer;
  layer.classList.add('is-full');
  img.style.cssText = `width:${at.w}px;height:${at.h}px;object-fit:fill;transform-origin:0 0`;
  pull.anims = [img.animate(pull.same
    ? [{ transform: to(pull.from), filter: 'blur(0)' }, { filter: 'blur(7px)', offset: 0.4 }, { transform: to(view), filter: 'blur(0)' }]
    : [{ transform: to(view), filter: 'blur(18px)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: to(view), filter: 'blur(0)', opacity: 1 }], { duration: PULL.focus, easing: EASE, fill: 'forwards' })];
  const mine = pull;
  pull.anims[0].finished.then(() => {
    if (pull !== mine) return;
    mine.step = 'settle'; mine.at = performance.now(); root().classList.remove('is-arriving');
    for (const a of mine.sheet) { try { a.play(); } catch { /* the page was redrawn */ } }
    const last = img.animate([{ transform: to(view) }, { transform: to(mine.to) }], { duration: PULL.settle, easing: EASE, fill: 'forwards' });
    mine.anims.push(last);
    return last.finished.then(() => { if (pull === mine) endPull(); });
  }).catch(() => { /* cut short */ });
}
/** The pull is over, or is cut short: the page is in its place and the shot is its strip. */
function endPull() {
  if (!pull) return;
  const p = pull; pull = null;
  clearTimeout(p.timer);
  for (const a of [...(p.anims || []), ...p.sheet]) { try { a.cancel(); } catch { /* gone */ } }
  if (p.img) p.img.style.cssText = '';
  for (const l of layers()) l.classList.remove('is-full');
  $('stage').classList.remove('is-pull');
  root().classList.remove('is-arriving');
  air();
}
// a player in a hurry: a key, a wheel, a drag or a tap on the picture shows the page at once. While the sheet is moving
// it is left to land: nothing jumps from under a finger.
function hurry(e) { if (pull && pull.step !== 'settle' && !(e.type === 'scroll' && globalThis.scrollY < 2)) endPull(); }

// ------------------------------------------------------------------------------------------------ the scroll
let ticking = false;
function onScroll() {
  const h = root(), box = $('stage');
  const px = heightOf(h.dataset.shot || 'none'), y = globalThis.scrollY || 0;
  const k = px > 0 && !h.classList.contains('is-waiting') ? Math.min(1, Math.max(0, y / px)) : 0;
  box.classList.toggle('is-under', k >= 1);
  const dim = k > 0 && k < 1 && !motionReduced();
  box.classList.toggle('is-dim', dim);
  rest();
  if (dim) box.style.setProperty('--st-k', k.toFixed(3)); else box.style.removeProperty('--st-k');
  // the menu bar that has reached the top of the window stands on the pages passing under it: it takes a ground
  const tabs = doc.querySelector('#ui-root .ui-tabs');
  if (tabs) tabs.classList.toggle('is-stuck', y > 0 && getComputedStyle(tabs).position === 'sticky' && tabs.getBoundingClientRect().top <= 0.5);
}
const scrolled = () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; onScroll(); }); };

// ------------------------------------------------------------------------------------------------ the next place
const warmed = new Set();
/** A key or a tab under the player's pointer or focus: the photograph of the place it leads to is sent for, so the
 *  pull has it in hand. Only on that sign of intent, one file, once; never on a connection that asks to save data. */
function warm(e) {
  const a = e.target?.closest?.('#ui-root a[href^="#"]');
  if (!a || !scene || isStill() || globalThis.navigator?.connection?.saveData) return;
  const route = a.getAttribute('href').slice(1).split('/')[0], name = stage.ROUTE_SCENE[route];
  if (!name || name === 'title' || name === 'settings' || name === scene.name) return;
  const id = pickFrom(chainFor({ ...litScene(), name }), litScene());
  if (!id || warmed.has(id) || id === up?.id) return;
  warmed.add(id);
  const box = doc.createElement('div');
  box.innerHTML = stagePicture(id, { tall: false })?.html || '';
  box.querySelector('img')?.decode?.().catch(() => { /* it is sent for again when it is shown */ });
}

// ------------------------------------------------------------------------------------------------ the air
/** The push-in and the weather of the photograph that is up. */
function air() {
  if (!up?.layer || !up.layer.classList.contains('is-up') || pull) return;
  const d = litScene();
  if (d && root().dataset.camera === 'location' && d.name !== 'question-period') up.layer.classList.add('is-push');
  weather(isStill() ? null : weatherFor(up.id, d));
}
let falls = null; // what falls: { kind, w, h }
let sky = null;   // the one who draws it (ui/kit/weather.js, fetched the first time anything falls)
function weather(kind) {
  const c = $('stage')?.querySelector('.st-weather');
  if (!c) return;
  if (!kind) { if (falls) { falls = null; c.classList.remove('is-on'); delete $('stage').dataset.weather; rest(); } return; }
  const w = Math.round(globalThis.innerWidth), h = Math.round(heightOf(root().dataset.shot));
  if (falls && falls.kind === kind && falls.w === w && falls.h === h) return;
  falls = { kind, w, h };
  $('stage').dataset.weather = kind; c.classList.add('is-on');
  sky ||= import('./weather.js').then((m) => m.createWeather(c)).catch(() => null);
  rest();
}
/** Nothing is drawn while nobody can see it, or while a test holds the stage. */
let resting = '';
function rest() {
  if (!sky) return;
  const quiet = doc.visibilityState === 'hidden' || stage.isFrozen() || $('stage').classList.contains('is-under');
  const now = JSON.stringify([falls, quiet]);
  if (now === resting) return;
  resting = now;
  const word = { ...(falls || { kind: null }), rest: quiet };
  sky.then((say) => say?.(word));
}

// ------------------------------------------------------------------------------------------------ boot
/** What the stage shows, for a test or for a screen that wants to know: { id, cut, pulling, weather }. */
export const state = () => ({ id: up?.id || null, cut: doc ? root().dataset.shot || 'none' : 'none', pulling: !!pull, weather: falls?.kind || null, seen: [...seen] });

/** Called once by boot(), before the first render. */
export function start() {
  if (started || !doc) return false;
  started = true;
  doc.addEventListener('allpol:scene', onScene);
  whenLook((look) => {
    mark();
    if (!scene) return; // the look the page opens in is not a lamp being switched
    flipped = look === 'night' ? 'day' : 'lamp';
    // after the scene itself has reached every listener
    queueMicrotask(() => stage.moment(look === 'night' ? 'lamp-on' : 'lamp-off'));
  });
  doc.addEventListener('visibilitychange', () => { const off = doc.visibilityState === 'hidden'; $('stage').classList.toggle('is-paused', off); if (off) endPull(); else air(); rest(); });
  doc.addEventListener('allpol:freeze', () => { endPull(); air(); rest(); doc.querySelectorAll('.m-leather > i').forEach((i) => i.remove()); });
  for (const g of ['pointerover', 'pointerdown', 'focusin']) doc.addEventListener(g, warm, { passive: true });
  addEventListener('scroll', scrolled, { passive: true });
  for (const g of ['pointerdown', 'wheel', 'touchmove', 'keydown', 'scroll']) addEventListener(g, hurry, { capture: true, passive: true });
  addEventListener('resize', () => { if (stage.isFrozen()) return; endPull(); measure(); air(); scrolled(); });
  return true;
}
