// The morning after (GAME-DIRECTION.md B3, B4 and B8): one page that says what was counted, whether the player changed it,
// what people did about it and why, what is owed, and what was lost. G10 writes it; this is its shape, with the few things
// that are known today. And the turn's words, when they come late.
import { weekStart, longDate, addDays } from './time.js';

export function ensure() { /* the page is made from the turn when it is read */ }
/** The page: the shape `morning` of Appendix 3, every string ready to print. */
export function page(state, world) {
  void world;
  const w = state.lastWrap;
  const did = (w?.people || []).slice(0, 5).map((x) => { const [line, ...more] = String(x.text || '').split(/(?<=[.!?]["”']?)\s+/); return { who: x.id || null, name: x.name, line: line || '', because: null, more: more.join(' ') || null }; });
  // the Monday after the turn it tells of, also when the next desk is open already
  return { when: { line: longDate(addDays(weekStart(w?.week ?? state.week), w ? 7 : 0)) }, story: null, first: null, did, loss: null, back: null, bet: null, news: null, more: w ? 'The rest of the fortnight' : null };
}

/** The name of a turn that is written: the week it ended in. */
export const turnId = (state) => (state.lastWrap ? `t${state.lastWrap.week}` : null);
/**
 * Better words for a turn that is already written, laid down only while that turn is still the one on the page. They are
 * words and nothing else: no rule reads them. Returns whether they found their turn.
 */
export function words(state, id, texts) {
  if (!id || turnId(state) !== id || !texts || typeof texts !== 'object') return false;
  const own = Object.fromEntries(Object.entries(texts).filter(([, t]) => typeof t === 'string' && t.trim()));
  if (!Object.keys(own).length) return false;
  state.lastWrap.words = { ...(state.lastWrap.words || {}), ...own };
  return true;
}
