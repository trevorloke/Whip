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
