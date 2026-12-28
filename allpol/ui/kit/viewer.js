// The viewer: this browser's preferences (motion, light, who reads the writing, what is folded away) and the look that
// follows from them and from the hour of the scene. Taken out of ui/core.js, which hands it all on, so that a page can
// have it without the engine. It imports the art kit alone.
import * as A from '../../art/index.js';

// ------------------------------------------------------------------------------------------------ preferences
// Per-viewer conveniences only (ARCH D25): motion, light, GM mode, collapsed categories. Every access wrapped.
const PREF_KEY = 'allpol.ui.prefs';
// light: 'follow' (the default: Daylight or Lamplight as the story clock says, style bible 2, section 3), 'day' (always
// Daylight) or 'lamp' (always Lamplight).
const DEFAULT_PREFS = { motion: 'system', light: 'follow', gm: 'auto', gmChosen: false, collapsed: {}, lastSlot: null, seenIntro: false, look: 3 };
const LIGHTS = ['follow', 'day', 'lamp'];
/**
 * The old preference, "theme", becomes "light" once: 'night' was only ever a choice, so it stays Lamplight. 'poster'
 * was written into every browser with the first preference of any kind, so it says nothing about what the player
 * wants: those players follow the day, and Always daylight is one press away in Settings.
 */
function migrate(p) {
  if (p.look !== 3) { if (p.look === 2 && p.theme === 'night') p.light = 'lamp'; else p.light = 'follow'; p.look = 3; }
  if (!LIGHTS.includes(p.light)) p.light = 'follow';
  delete p.theme; delete p.faces;
  return p;
}
function readPrefs() {
  try {
    const stored = JSON.parse(globalThis.localStorage?.getItem(PREF_KEY) || 'null');
    const p = migrate({ ...DEFAULT_PREFS, ...(stored && typeof stored === 'object' ? { look: 0, ...stored } : {}) });
    if (!p.gmChosen) p.gm = 'auto'; // online by default; desk only when the player chose it
    return p;
  } catch { return { ...DEFAULT_PREFS }; }
}
export const prefs = readPrefs();
export function setPref(k, v) {
  prefs[k] = v;
  if (k === 'gm') prefs.gmChosen = true;
  try { globalThis.localStorage?.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* private mode: keep in memory */ }
  applyPrefs();
}
/** Engraved brass is an enhancement; the flat plate is the design. The lighting filter is switched on only where an
 *  SVG lighting filter can be applied to HTML, the page carries it, the engine is not iOS WebKit (where it was never
 *  run, and filters are drawn on the processor), and the device scale is 2 to 3: looked at in Chromium, the recess
 *  eats 14px letters at scale 1 and 1.5 and reads as cut metal at 2 and 3. */
export function canEngrave() {
  try {
    const dpr = globalThis.devicePixelRatio || 1;
    return typeof globalThis.SVGFESpecularLightingElement === 'function' && !!document.getElementById('engrave')
      && CSS.supports('filter', 'url(#engrave)') && !CSS.supports('-webkit-touch-callout', 'none') && dpr >= 2 && dpr <= 3;
  } catch { return false; }
}
// ------------------------------------------------------------------------------------------------ the light
// The look is Daylight (data-look "poster") or Lamplight ("night"). It is set here and nowhere else: from the
// preference, and, when the player follows the day, from the phase the director last brought (ui/kit/director.js),
// which it brings only on a change of scene.
let phase = 'morning';
const onLook = new Set();
/** The look for a light preference and a phase of the story clock. */
export const lookFor = (light = prefs.light, at = phase) => (light === 'lamp' ? 'night' : light === 'day' ? 'poster' : at === 'dusk' || at === 'night' ? 'night' : 'poster');
/** True while the page is in Lamplight. */
export const byLamp = () => lookFor() === 'night';
function applyLook() {
  const root = document.documentElement;
  const look = lookFor(), was = root.dataset.look;
  root.dataset.theme = look === 'night' ? 'night' : 'day'; // art.css: 'day' = paper tokens for ART's inserts
  root.dataset.look = look;
  if (was && was !== look) for (const fn of onLook) { try { fn(look, was); } catch { /* the page goes on */ } }
  return look;
}
/** The director brings the phase of a new scene; the look follows it unless the player holds the light. */
export function setPhase(at) { phase = at || 'morning'; return applyLook(); }
/** fn(look, was) is told each time the look flips. */
export const whenLook = (fn) => { onLook.add(fn); return () => onLook.delete(fn); };

export function applyPrefs() {
  const root = document.documentElement;
  applyLook();
  root.classList.toggle('can-engrave', canEngrave());
  A.setMotion(prefs.motion === 'reduce' ? 'reduce' : prefs.motion === 'full' ? 'full' : 'system');
  root.classList.toggle('is-reduced', A.reduced());
}
