// Motion rules (style bible 9). One place for the durations, the "played once per event" memory and the
// reduced-motion test, so every screen moves the same way. Motion means a result arriving; nothing loops.
import { reduced as artReduced } from '../../art/index.js';

/** Durations in ms and the easings; mirrored as CSS custom properties in ui/styles/motion.css. */
export const MOTION = Object.freeze({
  press: 120, sheet: 160, page: 160, enter: 240, frontPage: 320, stamp: 140, bar: 600,
  count: 1100, flap: 60, stagger: 60, staggerMax: 8, picture: 320,
  ease: 'cubic-bezier(.2,.8,.2,1)', thump: 'cubic-bezier(.3,1.5,.5,1)',
});

/** True when motion is reduced: the Settings choice (html.is-reduced), the system preference or art's override. */
export function motionReduced() {
  try { if (globalThis.document?.documentElement?.classList.contains('is-reduced')) return true; } catch { /* no DOM */ }
  try { return !!artReduced(); } catch { return false; }
}

const seen = new Set();
const STORE = 'allpol:once';
function readStore() { try { return JSON.parse(globalThis.sessionStorage?.getItem(STORE) || '[]'); } catch { return []; } }
let loaded = false;
/**
 * once(key) → true the first time a key is asked for in this browser session, false after. Each reveal (a big moment,
 * a count-up, a stamp) is keyed by its event so a re-render or a return visit shows the final state, not a replay.
 */
export function once(key) {
  if (!key) return false;
  if (!loaded) { loaded = true; for (const k of readStore()) seen.add(k); }
  const k = String(key);
  if (seen.has(k)) return false;
  seen.add(k);
  try { globalThis.sessionStorage?.setItem(STORE, JSON.stringify([...seen].slice(-400))); } catch { /* private mode */ }
  return true;
}
/** For tests: forget what has played. */
export function resetOnce() { seen.clear(); loaded = true; try { globalThis.sessionStorage?.removeItem(STORE); } catch { /* ignore */ } }

/** The four big moments (ui/kit/delight.js bigMoment); everything else is a plain slip. */
export const BIG_MOMENTS = Object.freeze(['sworn', 'declared', 'leader', 'fallen']);
