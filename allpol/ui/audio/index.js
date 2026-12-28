// The audio engine's front door. ui/kit/stage.js imports this module inside the player's first tap or key press
// and calls start(stage, ctx) with the AudioContext it has just made in that gesture; before that nothing of sound
// is fetched. It is called again with a new context if the first was closed (both switches turned off, then on).
// A third argument is optional: two <audio> elements that stage.js made and started in the same gesture. With them an
// iPhone lets the music play from the first tap; without them music.js makes its own and asks again on later gestures.
// The engine (engine.js) listens to the stage seam, reads the stored preference (ui/kit/soundpref.js) and hands
// stage.registerAudio() its interface: { state(): { volume, music, sound, running }, setVolume, setMusic, setSound }.
import { createEngine } from './engine.js';

// Where the player lives, for the music alone, until every screen of the road sends detail.region: the game tells the
// stage (ui/app.js, livesAt), and a page without a game says nothing.
let engine = null;

/** start(stage, ctx, media): stage is the seam's interface (ui/kit/stage.js), ctx the AudioContext made in the gesture. */
export function start(stage, ctx, media) {
  try { (engine ||= createEngine(stage, { home: () => stage.home?.() || {} })).attach(ctx, media); } catch { /* audio is blocked: the game plays on in silence */ }
}
