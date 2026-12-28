// The audio engine's front door. This first file is a stub left for the audio chain: start() does nothing, so the
// game is silent and nothing is fetched. ui/kit/stage.js imports this module inside the player's first tap or key
// press and calls start(stage, ctx) with the AudioContext it has just made in that gesture.
//
// The engine that replaces this: listens on document for allpol:scene and allpol:moment (stage.current() gives
// the scene already on screen), reads the stored preference (ui/kit/soundpref.js) and listens for
// allpol:audio-pref, and calls stage.registerAudio({ state, setVolume, setMusic, setSound }).

/** start(stage, ctx): stage is the seam's interface (ui/kit/stage.js), ctx the AudioContext made in the gesture. */
export function start() { /* silence: the engine arrives with the audio chain */ }
