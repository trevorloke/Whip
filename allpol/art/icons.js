// The icon seam (realism plan, V3). The game draws no pictograms: a control, a tab and a heading say what they are
// in words. icon() stays as the one place an icon used to come from and returns an empty string, so nothing that
// still calls it can put a sticker back on a screen. glyph() keeps the broadcast words, which were always set beside
// their mark; the word is what is left.
import { esc } from './util.js';

/** icon(id, opts) → '' always. The words beside it carry the meaning. */
export function icon() { return ''; }

/** The words of the broadcast board, the night and the results. */
export const BROADCAST_ICONS = { bc_onair: 'On air', bc_up: 'Up', bc_down: 'Down', bc_level: 'No change', bc_gain: 'Gain', bc_hold: 'Hold', bc_declared: 'Declared', bc_majority: 'Majority', bc_polls_closed: 'Polls closed', bc_swing: 'Swing', bc_pin: 'Riding', bc_too_close: 'Too close to call' };
/** glyph(id, { word }) → a broadcast word in its own type ('' when it is given no word to say). */
export function glyph(id, { word } = {}) {
  const w = word ?? BROADCAST_ICONS[id] ?? '';
  return w ? `<span class="sb-glyph sb-glyph--${esc(id)}"><span>${esc(w)}</span></span>` : '';
}
