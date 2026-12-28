// The audio engine's front door. ui/kit/stage.js imports this module inside the player's first tap or key press
// and calls start(stage, ctx) with the AudioContext it has just made in that gesture; before that nothing of sound
// is fetched. It is called again with a new context if the first was closed (both switches turned off, then on).
// The engine (engine.js) listens to the stage seam, reads the stored preference (ui/kit/soundpref.js) and hands
// stage.registerAudio() its interface: { state(): { volume, music, sound, running }, setVolume, setMusic, setSound }.
import { createEngine } from './engine.js';

let engine = null;

/** start(stage, ctx): stage is the seam's interface (ui/kit/stage.js), ctx the AudioContext made in the gesture. */
export function start(stage, ctx) {
  try { (engine ||= createEngine(stage)).attach(ctx); } catch { /* audio is blocked: the game plays on in silence */ }
}
