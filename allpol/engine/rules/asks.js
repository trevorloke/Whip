// The numbers of the people who ask (GAME-DIRECTION.md B4 and Appendix 1, "People"). G6 adds the deal. The word is
// here from the first, because the desk, the count in the House and the small counts all give one.
export const WORD = Object.freeze({
  weeks: 4,                 // the same hours, two fortnights on
  taken: 0.5,               // about one time in two, the day he chooses is one that is already taken
  given: 0,                 // his trust when you give it
  kept: { trust: 12, word: 3 },
  tried: { trust: -9, word: 0 },   // lost after real work: at least four hours, or two evenings, on that count
  broken: { trust: -30, word: -14, claim: -8, shut: 26 },   // claim: with everybody who shares his; shut: weeks
  moved: { trust: -5 },     // another day, once (not tested)
  try: { hours: 4, evenings: 2 },
});
/** His trust, as the player reads it. The number is never shown. */
export const TRUST_WORDS = Object.freeze([[70, 'Friend'], [58, 'Warm'], [45, 'Civil'], [33, 'Cool'], [25, 'Going'], [-1, 'Gone']]);
export const trustWord = (n) => TRUST_WORDS.find(([at]) => n >= at)[1];
/** What an answer does to his trust; the hours of a yes come with the ask itself. */
export const ANSWERS = Object.freeze({ yes: { trust: 7 }, word: { trust: 0 }, no: { trust: -9, hours: 1 }, leave: { trust: -13 } });
export const TWELVE = Object.freeze({ start: 50, spread: 6, next: 45, gone: 25, empty: 6, takes: 14, rival: 3, drift: 0.08, over: 3 });
