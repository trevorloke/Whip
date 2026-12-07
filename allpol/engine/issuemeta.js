// What the game knows about each issue beyond its title (owner feedback 7 Dec: the world moves on). The 1979 files
// have their words in the desks' own tables; the files of the years that follow carry theirs in the data
// (data/issues-1979.json: file, say, noun, topic, heads, lede, body, bill, mastery, lines). The loader registers the
// issues here once, so any desk can ask for an issue's words by id without having the world in hand.
const REG = new Map();

/** Called by the loader with the world's issues. */
export function registerIssues(list) {
  for (const i of list || []) if (i && i.id) REG.set(i.id, i);
}
/** The issue's record (or null). */
export const im = (id) => REG.get(id) || null;

/**
 * A party's lines on an issue for the side of the House it sits on: an array of variants (possibly empty).
 * `lines` in the data is {PC: {gov: [...], opp: [...]}, LIB: {...}, NDP: [...], SC: [...]}; an issue without it has
 * only the 1979 line, which fits only the 1979 House (PC in office).
 */
export function linesFor(issue, party, gov = 'PC') {
  const i = typeof issue === 'string' ? im(issue) : issue;
  if (!i || !party) return [];
  const L = i.lines?.[party];
  if (Array.isArray(L)) return L;
  if (L && typeof L === 'object') { const side = party === gov ? 'gov' : 'opp'; const v = L[side]; if (v && v.length) return v; return party === gov ? [] : L.gov?.length && !L.opp?.length ? [] : L.opp || []; }
  const one = i.partyLines?.[party];
  // the 1979 line was written for the 1979 House: the government's defence, the opposition's attack
  if (!one || /[éèêàçùûôîï]/.test(one)) return [];
  return (party === 'PC') === (gov === 'PC') || !['PC', 'LIB'].includes(party) ? [one] : [];
}
/** Every party's lines for the House as it stands: {party: [variants]} (parties with nothing to say are left out). */
export function roleLines(issue, gov = 'PC', parties = ['PC', 'LIB', 'NDP', 'SC']) {
  const out = {};
  for (const k of parties) { const v = linesFor(issue, k, gov); if (v.length) out[k] = v; }
  return out;
}
/**
 * A party's lines on an issue as they stand in THIS game: what its last policy convention adopted on the file comes
 * first (the positions the caucus is expected to hold and the whip enforces); the party's older lines follow only
 * where the convention kept the party on the same side of the question.
 */
export function lineOf(state, issue, party, gov = state?.government?.party || 'PC') {
  const id = typeof issue === 'string' ? issue : issue?.id;
  const base = linesFor(issue, party, gov);
  const a = state?.parties?.[party]?.lines?.[id];
  if (!a || !a.text) return base;
  const text = String(a.text).replace(/^stand by the party's position: to /, '');
  const adopted = [`Our members settled this${a.city ? ` at ${a.city}` : ' at convention'}: this party will ${text}.`, `The party's position is the one its convention adopted${a.bound ? ', and it binds us' : ''}: to ${text}.`];
  return a.stance >= 0 ? [...adopted, ...base] : adopted;
}
/** Every party's lines for the House as it stands in this game (see lineOf). */
export function roleLinesIn(state, issue, gov = state?.government?.party || 'PC', parties = ['PC', 'LIB', 'NDP', 'SC']) {
  const out = {};
  for (const k of parties) { const v = lineOf(state, issue, k, gov); if (v.length) out[k] = v; }
  return out;
}
