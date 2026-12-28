// The stored sound preference (style bible 2, section 11.1): what the sound key and the Sound section of Settings
// write, and what the audio engine reads. It needs no engine and makes no sound: one localStorage key,
// allpol.audio.v1 = { volume, music, sound }. A change is announced on the document as allpol:audio-pref.
// Safe in Node (no document, no storage): it then keeps the preference in memory.
export const SOUND_KEY = 'allpol.audio.v1';
/** Music and sound on, under the room tone. The volume rises only after a person has heard the score. */
export const SOUND_DEFAULTS = Object.freeze({ volume: 0.35, music: true, sound: true });

let memory = null; // the last value written, for a browser that refuses storage (private mode)
const clamp = (v) => Math.min(1, Math.max(0, v));
function clean(p) {
  const o = p && typeof p === 'object' ? p : {};
  const v = Number(o.volume);
  return {
    volume: o.volume == null || !Number.isFinite(v) ? SOUND_DEFAULTS.volume : clamp(v),
    music: typeof o.music === 'boolean' ? o.music : SOUND_DEFAULTS.music,
    sound: typeof o.sound === 'boolean' ? o.sound : SOUND_DEFAULTS.sound,
  };
}

/** The preference as it stands: { volume: 0..1, music: bool, sound: bool }. Never throws. */
export function readSoundPref() {
  try {
    const raw = globalThis.localStorage?.getItem(SOUND_KEY);
    if (raw) return clean(JSON.parse(raw));
  } catch { /* storage refused or the value is not JSON: fall through */ }
  return clean(memory);
}

/** Change part of the preference ({ volume }, { music }, { sound }), store it and announce it. Returns the new value. */
export function writeSoundPref(patch = {}) {
  const next = clean({ ...readSoundPref(), ...patch });
  memory = next;
  try { globalThis.localStorage?.setItem(SOUND_KEY, JSON.stringify(next)); } catch { /* private mode: kept in memory */ }
  try { globalThis.document?.dispatchEvent(new CustomEvent('allpol:audio-pref', { detail: { ...next } })); } catch { /* never breaks the game */ }
  return next;
}

/** The sound key: one switch for music and sound together (Settings has the two apart). It works on the stored
 *  preference alone, so it is there, and true, from the first paint. */
export function soundKey() {
  const lit = soundWanted();
  return `<button type="button" class="ui-btn pr-soundkey" role="switch" aria-checked="${lit}" data-sound="key" data-action="sound-key">Sound <b>${lit ? 'on' : 'off'}</b></button>`;
}
let heard = false;
/** A gesture has let the sound start (ui/kit/stage.js unlock): from now on the key is a plain switch. */
export function soundStarted() { heard = true; }
/** The key was pressed: everything off, or everything on; the key says which, in place. */
export function pressSoundKey(el) {
  // nothing has sounded yet on this visit: the press is the gesture that lets the sound start, and the key stays on
  const first = !heard && soundWanted();
  heard = true;
  if (first) { writeSoundPref({}); el.setAttribute('aria-checked', 'true'); return; }
  const lit = !soundWanted();
  writeSoundPref({ music: lit, sound: lit });
  el.setAttribute('aria-checked', String(lit));
  const b = el.querySelector('b'); if (b) b.textContent = lit ? 'on' : 'off';
}
/** True when the player has not switched both music and sound off (so a gesture may make an audio context). */
export const soundWanted = (p = readSoundPref()) => !!(p.music || p.sound);
