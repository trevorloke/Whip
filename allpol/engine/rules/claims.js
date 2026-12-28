// The claims on the player's hours: which bars of the engine they stand on, which old rules they retire, and the one
// list of the rules that may move such a bar (GAME-DIRECTION.md B9, D and Appendix 3; design/rules/week SPEC section 6).
//
// This file imports nothing, so that effects.js, activities.js and turn.js can all ask it the one question that
// separates the old rules from the new. The numbers of the week itself come with the claims (G5).

/** Does this game play by the new rules? It does when the player has the record of the claims, and never otherwise. */
export const newWeek = (state) => !!state?.player?.claims;

/** The six claims on the working hours, and home, which has what is left. */
export const WORK_CLAIMS = Object.freeze(['riding', 'assoc', 'house', 'file', 'caucus', 'press']);
export const CLAIMS = Object.freeze([...WORK_CLAIMS, 'home']);
/** The bar that each claim stands on, by its short path in the ledger (effects.js). */
export const BAR = Object.freeze({ riding: 'local', assoc: 'association', house: 'whip', file: 'leader.competence', caucus: 'caucus', press: 'press', home: 'family' });
/** The bars that the claims use: those seven, and the strain, which is copied to the old one each week. */
export const CLAIM_BARS = Object.freeze([...Object.values(BAR), 'stress']);
const BARS = new Set(CLAIM_BARS);

/**
 * Every rule that may move one of those bars in a game with the new rules, by the name that its line in the ledger
 * carries. A batch that adds a rule adds its name here, and tests/engine/ledger.test.js holds the engine to the list.
 */
export const RULES = Object.freeze({
  // the new rules, by the module that owns them
  claims: 'the hours a claim was given, and what it lost without them (claims.js)',
  tired: 'tiredness, and the fortnight in bed (claims.js)',
  person: 'somebody who left, and took some of the claim with him (twelve.js)',
  ask: 'an answer given at the desk (asks.js)',
  word: 'a word kept, tried or broken (word.js)',
  count: 'a vote in the House, and the player\'s own (count.js)',
  contest: 'a small count, won or lost (contests.js)',
  question: 'a Question argued in a room (question.js)',
  rival: 'a rival\'s move (rivals.js)',
  // what stays from the old rules: something that happened, or that the player did, once
  event: 'something that happened to the player',
  card: 'a card played from the hand',
  office: 'a request, a letter or a piece of the office\'s own work',
  writing: 'something the player wrote',
  talk: 'a conversation',
  lobby: 'a lobbyist\'s errand',
  quest: 'a favour done for somebody',
  live: 'a scene the player played',
  menace: 'a rumour about the player',
  tested: 'a high standing at home, tested by events',
  missed: 'a recorded vote the player missed',
  objectives: 'the quarter\'s objectives, at 35 per cent of what they were',
  past: 'something from before the game that is only now told',
  setback: 'a clean slate: a new riding, a new party, a hall that did not come along',
});

/** The rules that the new week retires. They are named so that nobody brings one back by accident; none is ever run. */
export const RETIRED = Object.freeze({
  hours: 'points for each hour of an activity',
  caucus_roll: 'national caucus attended or missed, and House duty done',
  fades: 'a standing at home that fades, or that asks more of a popular member',
  executive: 'no meeting of the riding executive this week',
  old_cases: 'cases older than a month',
  away: 'a week in Ottawa, taken from home',
  good_week: 'a good week that relieves the strain',
  long_hours: 'long hours',
  absentee: 'the absentee member',
});

const DRIFTS = Object.freeze({
  'Not at national caucus': 'caucus_roll', 'At national caucus': 'caucus_roll', 'House duty done': 'caucus_roll',
  'Memories fade': 'fades', 'The riding expects more of a popular member': 'fades',
  'No executive meeting this week': 'executive', 'Away in Ottawa': 'away', 'A good week': 'good_week',
  'Long hours': 'long_hours', 'The absentee MP': 'absentee',
});
// what an old call to applyDelta says about itself, and the rule that it stands for
const BY_KIND = Object.freeze({ event: 'event', card: 'card', office: 'office', ai: 'talk', lobby: 'lobby', quest: 'quest', bio: 'setback' });
const BY_SOURCE = Object.freeze({ hours: 'hours', writing: 'writing', live: 'live', card: 'card' });
const BY_REASON = Object.freeze([
  [/cases older than a month/, 'old_cases'], [/ objectives (?:met|missed)$/, 'objectives'], [/^Missed a recorded division/, 'missed'],
  [/^Still widely suspected/, 'menace'], [/^(?:The plant in .+ is closing|A scandal in the riding association|Your old opponent is organising)$/, 'tested'],
  [/^(?:Hear, hear|"Shame!") withdrawn$/, 'talk'],
]);

/**
 * The name of the rule behind one change, on RULES or on RETIRED; null when nobody has named it, which the ledger test
 * does not let pass. New rules name themselves (`rule` in the change); the old ones are known by what they say.
 */
export function ruleOf(d) {
  if (d.rule) return d.rule;
  const why = String(d.reason || '');
  if (DRIFTS[why]) return DRIFTS[why];
  if (d.source === 'hours' || (d.kind === 'hours' && d.source !== 'writing')) return 'hours';
  for (const [re, name] of BY_REASON) if (re.test(why)) return name;
  return BY_SOURCE[d.source] || BY_KIND[d.kind] || null;
}
/** Is this a bar that a claim stands on? */
export const isClaimBar = (path) => BARS.has(path);
/** In a game with the new rules: does this change belong to a rule that is retired? Then nothing moves. */
export const retired = (d) => BARS.has(d.path) && Object.hasOwn(RETIRED, ruleOf(d) || '');
/** What is left of a quarter's objectives: hours must decide, not a bonus (the tested week, section 6). */
export const OBJECTIVES_LEFT = 0.35;
