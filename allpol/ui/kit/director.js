// The director (style bible 2, sections 1, 3, 6.4 and 10): it decides which photograph stands behind the page, in what
// light, and how the player arrives there. It listens to the one scene event of ui/kit/stage.js and owns everything
// inside #stage; no screen imports it and it imports no screen, so any screen that has a scene has a stage.
//
//   the light   on a new scene (never while a page is being read) it brings the story clock's phase to ui/core.js,
//               which sets the look; it sets data-phase, data-season and data-camera on <html>, says lamp-on or
//               lamp-off when the look flips, and lets the desk pass from the one light to the other in 400 ms
//   the plate   sync(), called by render() after each redraw, picks the first photograph of the scene's chain that is
//               held and whose season and hour match; a page may name its own first with art.shot(id)
//   the cut     data-shot on <html>: full (the title), strip, half (reading screens) or none. The page's layout reads
//               only that attribute and --st-h, the height of the shot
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
import { prefs, setPhase, whenLook, byLamp } from '../core.js';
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
  const office = dark ? (d.phase === 'night' ? ['win-night', 'win-dusk'] : ['win-dusk', 'win-night']) : ['room-mp-office'];
  const hill = !dark ? [`hill-${s}`, 'place-centre-block', 'place-peace-tower']
    : d.phase === 'night' ? ['hill-night', 'hill-dusk', 'win-night', 'win-dusk'] : [s === 'winter' ? 'hill-winter' : 'hill-dusk', 'hill-dusk', 'hill-night', 'win-dusk', 'win-night'];
  switch (d.name) {
    case 'builder': return ['room-mp-office', 'place-peace-tower'];
    case 'hill': return hill;
    case 'office': case 'messages': case 'people': return office;
    case 'newsstand': return ['newsstand-kiosk'];
    case 'house': return ['place-commons', 'place-foyer', 'place-centre-block'];
    case 'question-period': return ['place-commons-chair', 'place-commons'];
    case 'division': return ['event-division-lobby', 'place-foyer', 'place-commons'];
    case 'campaign': case 'travel': return ['event-campaign-bus'];
    case 'election-night': return ['event-election-night'];
    case 'convention': return ['event-convention-hall'];
    case 'oath': return ['oath-rideau-hall', 'inst-rideau-hall'];
    case 'wait': return ['win-night', 'win-dusk', 'hill-night'];
    case 'review': return ['win-morning', 'room-mp-office', `hill-${s}`];
    case 'ending': return ['place-peace-tower'];
    default: return [];
  }
}
/** The title's own chain: the season and the hour of the last save, and the summer lawn when neither has a picture. */
export function titleChain(d) {
  if (d.phase === 'night') return ['title-hill-night', 'title-hill-dusk'];
  if (d.season === 'winter') return ['title-hill-winter'];
  if (d.phase === 'dusk') return ['title-hill-dusk', 'title-hill-night'];
  return d.season === 'autumn' ? ['title-hill-autumn'] : ['title-hill'];
}
/** Does a photograph's own season and hour (index tags; null: any) agree with the clock? Dusk and night are one light. */
export function fits(file, d) {
  if (!file) return false;
  if (file.season && file.season !== d.season) return false;
  return !file.hour || (file.hour === 'day') !== isDark(d.phase);
}
// the same buildings from outside, by dark: a daylight view of the Centre Block gives way to the Hill at that hour
const HILL_BY_DARK = new Set(['place-centre-block', 'place-peace-tower']);
/** The first held photograph on an id's own fallback chain that agrees with the clock, or null. */
export function resolve(id, d, hill = true) {
  const seen = new Set();
  for (let cur = id; typeof cur === 'string' && plateInfo(cur) && !seen.has(cur); cur = plateInfo(cur).fallback) {
    seen.add(cur);
    // a room is seen by day; by dark the same desk looks out of its window (chainFor)
    if (!(isDark(d.phase) && cur.startsWith('room-')) && plateShows(cur) === cur && fits(plateFile(cur), d)) return cur;
    if (hill && isDark(d.phase) && HILL_BY_DARK.has(cur)) return pickFrom(chainFor({ ...d, name: 'hill' }), d, false);
  }
  return null;
}
function pickFrom(ids, d, hill) { for (const id of ids) { const r = resolve(id, d, hill); if (r) return r; } return null; }
/**
 * The photograph for a scene: { id, camera, cut }, id null for none. d is the scene's detail with the phase the look
 * is in; cue is the slot the page itself named; now is the id on the stage at the moment; keep asks for that one to
 * stay (the Home menu of an open game is the title's rail over the picture the player has come from).
 */
export function shotFor(d, { cue = null, now = null, keep = false } = {}) {
  const camera = cameraOf(d.name);
  if (d.name === 'title') {
    const cut = d.route === 'title' || !d.route ? 'full' : 'strip';
    if (keep && now && fits(plateFile(now), d)) return { id: now, camera, cut };
    const held = titleChain(d).find((id) => plateShows(id) === id);
    return { id: held || plateShows('title-hill'), camera, cut };
  }
  // Settings keeps the picture of the scene before it
  const id = d.name === 'settings' ? now : (cue && resolve(cue, d)) || pickFrom(chainFor(d), d);
  return { id: id || null, camera: d.name === 'settings' ? 'keep' : camera, cut: !id ? 'none' : READING.has(d.route) ? 'half' : 'strip' };
}
// a picture under a clear blue sky carries no rain: these are the grey ones
const GREY_SKY = new Set(['hill-autumn', 'title-hill-autumn']);
/** Rain or snow for a photograph and a scene, or null: the photograph must be of that very season. */
export function weatherFor(id, d) {
  const f = id ? plateFile(id) : null;
  if (!f || !f.season || f.season !== d.season) return null;
  if (d.weather === 'snow') return f.season === 'winter' ? 'snow' : null;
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
  if (was && was.name === d.name && was.place === d.place && (d.name !== 'title' || was.route === d.route)) return;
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
let turn = 0;        // each change of picture; an older one that arrives late is dropped
let pull = null;     // the focus pull in hand
const seen = new Set();
const layers = () => [...$('stage').querySelectorAll('.st-plate')];
const windowOf = () => doc.querySelector('#ui-root [data-shot-full]') || null;
const viewPx = () => parseFloat(root().style.getPropertyValue('--view')) || globalThis.innerHeight || 800;
const isStill = () => motionReduced() || stage.isFrozen() || doc.visibilityState === 'hidden';

/**
 * Called by render() after every redraw, before the browser paints. fresh: the player has just arrived on this page
 * (the scroll is at its top), so the arrival may be staged; a redraw of the page under the player's hands never is.
 */
export function sync({ fresh = false } = {}) {
  if (!started || !scene) return null;
  const d = litScene();
  const cue = doc.querySelector('#ui-root [data-shot]')?.dataset.shot || null;
  const full = windowOf();
  const want = shotFor(d, { cue, now: up?.id || null, keep: full?.dataset.shotFull === 'keep' });
  const h = root(), box = $('stage');
  if (want.cut === 'full' && !full) want.cut = 'strip';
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
  if (!same) show(want, { staged });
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
  layer.style.cssText = `background-color:${pic.avg};--st-pos:${pos(pic.focal)};--st-pos-tall:${pos(pic.tall ? pic.tall.focal : pic.focal)}`;
  layer.insertAdjacentHTML('afterbegin', pic.html);
  const img = layer.querySelector('img');
  up = { id: want.id, cut: want.cut, pic, layer };
  box.dataset.plate = pic.id; box.dataset.season = pic.season || ''; box.dataset.hour = pic.hour || '';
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
  const still = isStill();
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
const stripPx = (cut) => { const s = parseFloat(root().style.getPropertyValue('--shot')) || 220; return cut === 'half' ? s / 2 : cut === 'none' ? 0 : s; };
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
  const to = (h) => { const c = cover(img, tall, h); return `translate(${c.x}px, ${c.y}px) scale(${c.s / at.s})`; };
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
  const k = px > 0 ? Math.min(1, Math.max(0, y / px)) : 0;
  box.classList.toggle('is-under', k >= 1);
  const dim = k > 0 && k < 1 && !motionReduced();
  box.classList.toggle('is-dim', dim);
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
const MOST = 120; // particles
let sky = null;   // { kind, ctx, w, h, bits, raf, t }
function weather(kind) {
  const c = $('stage')?.querySelector('.st-weather');
  if (!c) return;
  if (!kind) { if (sky) cancelAnimationFrame(sky.raf); sky = null; c.classList.remove('is-on'); delete $('stage').dataset.weather; return; }
  const w = Math.round(globalThis.innerWidth), h = Math.round(heightOf(root().dataset.shot));
  if (sky && sky.kind === kind && sky.w === w && sky.h === h) return;
  if (sky) cancelAnimationFrame(sky.raf);
  c.width = w; c.height = h; $('stage').dataset.weather = kind; c.classList.add('is-on');
  const n = Math.min(MOST, Math.round((w * h) / (kind === 'snow' ? 3400 : 3000)));
  const bits = Array.from({ length: n }, () => { const z = 0.35 + Math.random() * 0.65; return { x: Math.random() * w, y: Math.random() * h, z, p: Math.random() * 6.28 }; });
  sky = { kind, ctx: c.getContext('2d'), w, h, bits, raf: 0, t: 0 };
  sky.raf = requestAnimationFrame(fall);
}
function fall(now) {
  if (!sky) return;
  const { ctx, w, h, bits, kind } = sky;
  const idle = doc.visibilityState === 'hidden' || stage.isFrozen() || $('stage').classList.contains('is-under');
  const dt = Math.min(0.05, sky.t ? (now - sky.t) / 1000 : 0.016);
  if (now - sky.t < 30 && sky.t) { sky.raf = requestAnimationFrame(fall); return; } // thirty pictures a second are enough
  sky.t = now;
  if (!idle) {
    ctx.clearRect(0, 0, w, h);
    if (kind === 'snow') {
      for (const b of bits) {
        b.y += (26 + 46 * b.z) * dt; b.p += dt; b.x += (Math.sin(b.p) * 9 - 10 * b.z) * dt;
        if (b.y > h + 4) { b.y = -4; b.x = Math.random() * w; } if (b.x < -4) b.x = w + 4;
        const r = 0.7 + 1.7 * b.z * b.z;
        ctx.globalAlpha = 0.28 + 0.5 * b.z; ctx.fillStyle = '#F4F1F4';
        ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, 6.284); ctx.fill();
      }
    } else {
      ctx.strokeStyle = '#E4EAEC'; ctx.lineCap = 'round';
      for (const b of bits) {
        b.y += (420 + 380 * b.z) * dt; b.x -= 70 * b.z * dt;
        if (b.y > h + 20) { b.y = -20 - Math.random() * 40; b.x = Math.random() * (w + 60); }
        ctx.globalAlpha = 0.08 + 0.2 * b.z; ctx.lineWidth = 0.6 + 0.7 * b.z;
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - 1.6 * b.z, b.y + 9 + 13 * b.z); ctx.stroke();
      }
    }
  }
  sky.raf = requestAnimationFrame(fall);
}

// ------------------------------------------------------------------------------------------------ boot
/** What the stage shows, for a test or for a screen that wants to know: { id, cut, pulling, weather }. */
export const state = () => ({ id: up?.id || null, cut: doc ? root().dataset.shot || 'none' : 'none', pulling: !!pull, weather: sky?.kind || null, seen: [...seen] });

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
  doc.addEventListener('visibilitychange', () => { const off = doc.visibilityState === 'hidden'; $('stage').classList.toggle('is-paused', off); if (off) endPull(); else air(); });
  doc.addEventListener('allpol:freeze', () => { endPull(); air(); doc.querySelectorAll('.m-leather > i').forEach((i) => i.remove()); });
  for (const g of ['pointerover', 'pointerdown', 'focusin']) doc.addEventListener(g, warm, { passive: true });
  addEventListener('scroll', scrolled, { passive: true });
  for (const g of ['pointerdown', 'wheel', 'touchmove', 'keydown', 'scroll']) addEventListener(g, hurry, { capture: true, passive: true });
  addEventListener('resize', () => { if (stage.isFrozen()) return; endPull(); measure(); air(); scrolled(); });
  return true;
}
