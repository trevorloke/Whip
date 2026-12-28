// The stage seam (style bible 2, section 11.2). Two document events, and nothing else, connect the game to its
// plates, its light and its sound:
//   allpol:scene   where the player is; it replaces the last one. detail = { name, ...the detail schema }
//   allpol:moment  something happened, once.                      detail = { name, ...the detail schema }
// The director (plates and light) and the audio engine listen; screens dispatch through scene() and moment() and
// never import either listener. The vocabulary is fixed here: a name is added in this file and in its two tests
// (tests/art/stage.test.js, tests/audio/seam.test.js) in one commit.
//
// This module also owns the unlock of sound, because an audio context must be made inside the player's gesture
// (section 11.1 rule 4), and the shot height and the freeze hook that the readable-text guard uses.
// It imports no screen and is safe in Node (no document: nothing is dispatched, nothing is listened for).
import { storyClock, PHASES, SEASONS } from './clock.js';
import { readSoundPref, soundWanted, soundStarted } from './soundpref.js';

// ------------------------------------------------------------------------------------------------ vocabulary
/** The 27 scenes. */
export const SCENES = Object.freeze(['title', 'builder', 'hill', 'board', 'thread', 'office', 'messages', 'people', 'newsstand', 'paper', 'broadcast', 'polls', 'house', 'question-period', 'division', 'campaign', 'travel', 'election-night', 'results', 'convention', 'institution', 'studio', 'oath', 'wait', 'review', 'ending', 'settings']);
/** The 42 moments. */
export const MOMENTS = Object.freeze(['press', 'open-sheet', 'close-sheet', 'page-turn', 'denied', 'post-sent', 'draft-saved', 'aide-read', 'message-sent', 'message-in', 'call-pickup', 'call-end', 'typing', 'hear', 'shame', 'plan-set', 'plan-cleared', 'stamp', 'filed', 'hired', 'turn-commit', 'turn-stage', 'turn-ready', 'turn-next', 'paper-lands', 'wire-urgent', 'on-air', 'bells', 'count-tick', 'division-result', 'order', 'seat-called', 'declared', 'sworn', 'leader', 'government-falls', 'milestone', 'death', 'lamp-on', 'lamp-off', 'cut-to-air', 'cut-from-air']);
/** Every route of ui/app.js and the scene it stands in. A route added to ROUTES is added here in the same commit. */
export const ROUTE_SCENE = Object.freeze({
  title: 'title', zero: 'builder', new: 'builder',
  index: 'hill', unread: 'hill', search: 'hill',
  board: 'board', thread: 'thread', compose: 'thread',
  office: 'office', intray: 'office',
  pm: 'messages', talk: 'messages',
  person: 'people', rolodex: 'people', career: 'people', cabinet: 'people', leader: 'people', party: 'people',
  news: 'newsstand', papers: 'paper',
  polls: 'polls', pulse: 'polls',
  house: 'house', chamber: 'house', qp: 'question-period', vote: 'division',
  campaign: 'campaign', nomination: 'campaign', seat: 'campaign', by: 'campaign', race: 'campaign',
  night: 'election-night', results: 'results', convention: 'convention',
  civic: 'institution', senate: 'institution',
  live: 'broadcast', wrap: 'review', ff: 'wait', end: 'ending', settings: 'settings',
  december: 'office',
});
/** The detail schema. place is the board or institution id; phase, season and weather come from the story clock. */
export const DETAIL_KEYS = Object.freeze(['route', 'place', 'phase', 'season', 'weather', 'region', 'progress', 'own', 'won']);

const strict = () => !!globalThis.__allpolStrict;
const doc = () => globalThis.document || null;
/** A wrong name or key is an error for a test (window.__allpolStrict) and is passed over in play. */
function fault(msg) { if (strict()) throw new Error(`stage: ${msg}`); return null; }
/** Only the keys of the schema, with the values a listener may rely on. */
function clean(detail) {
  const out = {};
  if (detail == null) return out;
  if (typeof detail !== 'object') { fault('a detail is an object'); return out; }
  for (const [k, v] of Object.entries(detail)) {
    if (!DETAIL_KEYS.includes(k)) { fault(`"${k}" is not in the detail schema`); continue; }
    if (v === undefined) continue;
    if (k === 'phase' && v != null && !PHASES.includes(v)) { fault(`"${v}" is not a phase`); continue; }
    if (k === 'season' && v != null && !SEASONS.includes(v)) { fault(`"${v}" is not a season`); continue; }
    out[k] = v;
  }
  return out;
}
const blank = () => ({ route: null, place: null, phase: null, season: null, weather: null, region: null, progress: null, own: null, won: null });
function send(type, detail) {
  try { doc()?.dispatchEvent(new CustomEvent(type, { detail })); } catch (e) { if (strict()) throw e; /* a listener's error never breaks the game */ }
}

// ------------------------------------------------------------------------------------------------ scenes
let last = null;   // the last scene sent: { name, ...detail }
let held = false;  // a staged sequence holds its own scene: redraws do not replace it
let loose = false; // a sequence has just let go: the light it held is over, wherever the player stands
const refiners = new Map();

/**
 * A screen that knows more than its route says so once, when its module loads: refine('campaign', (args, S) =>
 * tripOpen(S) ? 'travel' : null). The function returns a scene name, or { scene, place, region, progress, own, won },
 * or nothing to leave the table's answer alone. It is asked on every redraw, so it must be cheap and must not write.
 */
export function refine(route, fn) {
  if (!(route in ROUTE_SCENE)) return fault(`"${route}" is not a route`);
  if (typeof fn === 'function') refiners.set(route, fn); else refiners.delete(route);
  return true;
}
function refined(S) {
  const route = S?.route?.name;
  const fn = refiners.get(route);
  if (!fn) return null;
  let r = null;
  try { r = fn(S?.route?.args || [], S); } catch (e) { if (strict()) throw e; }
  return typeof r === 'string' ? { scene: r } : r && typeof r === 'object' ? r : null;
}
// what the address alone says about the newsstand: a page open, or the set on
const NEWS_PAGES = { paper: 'paper', wire: 'paper', gossip: 'paper', hansard: 'paper', tv: 'broadcast', radio: 'broadcast', polls: 'polls' };

/** The scene the session stands in: the table's answer for the route, unless the address or the screen knows better. */
export function sceneOf(S) {
  const route = S?.route?.name || 'title';
  const r = refined(S);
  if (r?.scene) return r.scene;
  // the title's statement carries into the builder: the builder is its own scene only once a name is typed
  if ((route === 'zero' || route === 'new') && !String(S?.creation?.name || '').trim()) return 'title';
  if (route === 'news') return NEWS_PAGES[S?.route?.args?.[0]] || 'newsstand';
  return ROUTE_SCENE[route] || null;
}

/**
 * The detail for the session as it stands: the route, the place, and the story clock. extra overrides any key.
 * The light never changes under a page being read (style bible 2, section 3, rule 7): while the player stays where
 * the last scene was, its phase stands, however many hours are planned there; the clock is read again on arrival
 * at the next scene. The plates, the light and the sound all follow this one event, so they move together.
 * One page turns it itself: on My Office the player's own planning is what moves the clock, so the plan that crosses
 * into the afternoon or the evening lets the light turn there and then, and the dateline says so (ui/app.js).
 */
export function detailOf(S, extra) {
  const route = S?.route?.name || 'title';
  const args = S?.route?.args || [];
  const clock = storyClock(S?.game?.state || null);
  const place = route === 'board' || route === 'civic' ? args[0] || null : route === 'senate' ? 'senate' : null;
  const r = refined(S);
  const more = r ? Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'scene')) : null;
  const d = { ...blank(), route, place, phase: clock.phase, season: clock.season, weather: clock.weather, ...clean(more) };
  // (the builder still stands in the title's scene until a name is typed, but it is an arrival: the light may turn)
  const planning = route === 'office' && last?.route === 'office';
  if (!loose && !planning && last && last.phase && last.name === sceneOf(S) && last.place === d.place && (last.name !== 'title' || last.route === route)) d.phase = last.phase;
  return { ...d, ...clean(extra) };
}

// a scene is its name, place and phase; a region reached, a result known or a count that moves on is told again too
const IDENTITY = ['name', 'place', 'phase', 'region', 'won', 'progress'];
const same = (a, b) => !!a && !!b && IDENTITY.every((k) => a[k] === b[k]);
function put(name, detail) {
  if (!SCENES.includes(name)) return fault(`"${name}" is not a scene`);
  const c = clean(detail);
  loose = false;
  // a caller that names no clock keeps the light of the scene before it (or a summer morning at the very start)
  const clock = last || storyClock(null);
  const next = { name, ...blank(), phase: clock.phase, season: clock.season, weather: clock.weather, ...c };
  if (same(last, next)) return false;
  last = next;
  send('allpol:scene', { ...next });
  return true;
}
/**
 * scene(name, detail): called from render() on every redraw, and sends allpol:scene only when the name, the place or
 * the phase differs from the last one sent, or the region, the result (won) or the progress does (the music depends on
 * them). Returns true when an event went out. While a sequence holds the stage (hold()), it does nothing.
 */
export function scene(name, detail) {
  if (held) return false;
  return put(name, detail);
}
/** A staged sequence (the swearing-in, the wait after End the turn) takes the stage: its scene stays through redraws. */
export function hold(name, detail) {
  if (!SCENES.includes(name)) return fault(`"${name}" is not a scene`);
  held = false;
  const sent = put(name, detail);
  held = true;
  return sent;
}
/** The sequence is over: the next redraw's scene() is sent as usual, in the light the story clock then says. */
export function release() { if (held) loose = true; held = false; }
/** True while a staged sequence holds the stage: a slip that wants the player's eye waits (ui/core.js). */
export const staged = () => held;
/** The scene on screen now, { name, ...detail }, or null before the first one. For a listener that arrives late. */
export const current = () => (last ? { ...last } : null);

// ------------------------------------------------------------------------------------------------ moments
/** moment(name, detail): sends allpol:moment. The route, place and clock of the scene on screen are filled in. */
export function moment(name, detail) {
  if (!MOMENTS.includes(name)) return fault(`"${name}" is not a moment`);
  const c = clean(detail);
  const at = last || {};
  send('allpol:moment', { name, ...blank(), route: at.route ?? null, place: at.place ?? null, phase: at.phase ?? null, season: at.season ?? null, weather: at.weather ?? null, ...c });
  return true;
}

// ------------------------------------------------------------------------------------------------ the curtain
/**
 * curtain(true) draws the curtain across the window in the very next frame and resolves once that frame is painted,
 * so the press is answered before any heavy work begins; curtain(false) lifts it. Under reduced motion it is simply
 * there, and simply gone (ui/styles/stage.css).
 */
export function curtain(on = true) {
  const c = doc()?.getElementById?.('curtain');
  if (!c) return Promise.resolve(false);
  clearTimeout(c._t);
  if (!on) {
    if (!c.classList.contains('is-on')) return Promise.resolve(false);
    c.classList.add('is-lifting');
    c._t = setTimeout(() => c.classList.remove('is-on', 'is-lifting'), 420);
    return Promise.resolve(true);
  }
  c.classList.remove('is-lifting');
  c.classList.add('is-on');
  // two frames: the first paints it, the second begins after that paint; a hidden tab has no frames
  return new Promise((resolve) => {
    let done = false;
    const go = () => { if (!done) { done = true; resolve(true); } };
    setTimeout(go, 160);
    if (globalThis.requestAnimationFrame) requestAnimationFrame(() => requestAnimationFrame(go)); else go();
  });
}

// ------------------------------------------------------------------------------------------------ the audio interface
let lives = null;
/** The game says where its player lives and which month it is, for the music: livesAt(() => ({ prov, fr, month })). */
export const livesAt = (fn) => { lives = typeof fn === 'function' ? fn : null; };
/** What the sound engine reads. A page without a game knows nothing, and that is no fault. */
export const home = () => { try { return lives?.() || {}; } catch { return {}; } };
let audioApi = null;
/** The engine hands over { state(): { volume, music, sound, running }, setVolume, setMusic, setSound }. */
export function registerAudio(api) {
  audioApi = api && typeof api === 'object' ? api : null;
  send('allpol:audio-ready', { ready: !!audioApi });
  return !!audioApi;
}
/** The engine's interface, or null while no engine is in (the sound key then works on the stored preference alone). */
export const audio = () => audioApi;

// ------------------------------------------------------------------------------------------------ the unlock
// Nothing sounds before the first tap or key: until then there is no context and no request for audio code.
// On a gesture, if music or sound is on, one context is made in the handler itself, resumed, and handed to the
// engine. The listeners stay until the context runs (an iPhone may leave it suspended after the first gesture), and
// each later gesture resumes it again. With both switches off no context is ever made.
//
// A press on a sound control ([data-sound]) is left to the control: pressing "Sound off" first of all must not start
// the music on the way. The control writes the preference, and a preference that asks for sound unlocks it there and
// then, still inside the press. On an iPhone or in Safari two <audio> elements are started and paused in the same
// gesture and handed over with the context: only an element that was started in a gesture may play a piece there later.
// Every other browser lets the page play once it has been touched, so there the engine makes its own.
const GESTURES = ['pointerup', 'click', 'touchend', 'keydown'];
let ctx = null;
let armedOn = null;
// the engine is fetched on the first gesture and never before (a test hands in its own loader)
let loadEngine = () => import('../audio/index.js');
function settle() { if (ctx && ctx.state === 'running') disarm(); }
function disarm() {
  if (!armedOn) return;
  for (const g of GESTURES) armedOn.removeEventListener(g, unlock, true);
  armedOn.removeEventListener('allpol:audio-pref', unlock);
  armedOn = null;
}
/** Two <audio> elements, played and paused inside the gesture; null where the browser asks for no gesture of its own
 *  for each element (GestureEvent exists only in WebKit, which every browser on an iPhone is), or cannot make them. */
function mediaPair() {
  try {
    if (typeof globalThis.GestureEvent === 'undefined') return null;
    const pair = [0, 1].map(() => {
      const el = globalThis.document.createElement('audio');
      el.preload = 'none';
      const p = el.play(); // it holds nothing yet: the promise is refused, and the element may play from here on
      p?.catch?.(() => { /* nothing to play */ });
      el.pause();
      return el;
    });
    return pair;
  } catch { return null; }
}
function unlock(e) {
  try {
    if (e?.type !== 'allpol:audio-pref' && e?.target?.closest?.('[data-sound]')) return;
    soundStarted();
    if (!soundWanted(readSoundPref())) return;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) { disarm(); return; }
    if (ctx && ctx.state === 'closed') ctx = null;
    if (!ctx) {
      const made = new AC();
      ctx = made;
      try { if (globalThis.navigator?.audioSession) globalThis.navigator.audioSession.type = 'playback'; } catch { /* not an iPhone */ }
      try { made.addEventListener?.('statechange', settle); } catch { /* an old context */ }
      const media = mediaPair();
      Promise.resolve().then(loadEngine).then((m) => m.start(api, made, media)).catch(() => { /* no engine: the game plays on in silence */ });
    }
    if (ctx.state !== 'running') { const r = ctx.resume?.(); if (r && typeof r.then === 'function') r.then(settle, () => { /* refused: the next gesture asks again */ }); }
    settle();
  } catch { /* audio is blocked: the game plays on in silence */ }
}
/** Listen for the first gestures on the document (done once when this module loads in a browser). */
export function installUnlock(target = doc(), load = null) {
  if (typeof load === 'function') loadEngine = load;
  if (!target?.addEventListener || armedOn === target) return false;
  disarm();
  armedOn = target;
  // in the capture phase, so no handler on the page can stop the gesture from reaching the unlock
  for (const g of GESTURES) target.addEventListener(g, unlock, true);
  target.addEventListener('allpol:audio-pref', unlock);
  return true;
}
/** The engine asks for the gesture listeners again (a context suspended by the system needs a new gesture). */
export function rearm() { return installUnlock(doc()); }
/** The context made in the gesture, or null before one (and for good when both switches are off). */
export const context = () => ctx;

// ------------------------------------------------------------------------------------------------ the shot and the freeze
let frozen = false;
let stale = false; // the window was resized while the shot was held
/** The shot's height in px for a window: min(34svh, 320) at 1000 px wide and over, min(26svh, 220) under it. */
export const shotPx = (width, svh) => Math.round(width >= 1000 ? Math.min(0.34 * svh, 320) : Math.min(0.26 * svh, 220));
/** Set --shot (the shot's height on a first arrival; a place seen before keeps half of it) and --view (the window's) on <html>, in px, so that no layout reads raw vh. Called at
 *  boot and on resize; held while frozen. */
export function setShot() {
  const d = doc();
  if (frozen) { stale = true; return null; }
  if (!d?.documentElement || !d.body) return null;
  stale = false;
  let svh = globalThis.innerHeight || 0;
  try {
    // the small viewport height (the page with the browser's bars showing), where the browser knows the unit
    const probe = d.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
    d.body.appendChild(probe);
    svh = probe.getBoundingClientRect().height || svh;
    probe.remove();
  } catch { /* keep the window's height */ }
  const px = shotPx(globalThis.innerWidth || 0, svh);
  d.documentElement.style.setProperty('--shot', `${px}px`);
  d.documentElement.style.setProperty('--view', `${Math.round(svh)}px`);
  return px;
}
/**
 * window.__allpolFreeze(): stop everything that moves on the stage (plates, grade, grain, the weather canvas) and
 * hold the shot's height, so a test can resize the window and sample pixels of one still picture. freeze(false)
 * lets it go again. Listeners that draw (the director's canvas) stop on the allpol:freeze event.
 */
export function freeze(on = true) {
  frozen = on !== false;
  // the class goes on the two nodes themselves, so holding the stage restyles the stage and not the whole page
  try { for (const id of ['stage', 'curtain']) doc()?.getElementById?.(id)?.classList.toggle('is-frozen', frozen); } catch { /* no page */ }
  send('allpol:freeze', { frozen });
  if (!frozen && stale) setShot();
  return frozen;
}
export const isFrozen = () => frozen;

/** What the audio engine is handed as "stage": the seam and nothing of the screens. */
const api = Object.freeze({ SCENES, MOMENTS, ROUTE_SCENE, DETAIL_KEYS, scene, moment, hold, release, current, registerAudio, audio, home, context, rearm });

if (doc()) installUnlock();
