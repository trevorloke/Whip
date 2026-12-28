// Opens the vote of 13 December 1979 on the prepared save (batch S4): the one place that knows how the tested rules
// want it. The page, tools/bench/prepare.mjs and the tests all open it here, so what is measured is what is played.
// Thrown away with the rest of this folder (G9j); batch G4 has the engine's own count.
import { makeHouse } from './rules/house.js';
import { newBook } from './rules/rules.js';
import { openNight } from './rules/night.js';
import { fill } from './rules/say.js';

/** What each kind of line at the count is called in data/matters/december.json: 'argue-yes' is argue_yes, and so on. */
function lineOf(words, name, situation, w) {
  const of = (list) => Object.values(list).find((x) => x.name === name);
  const m = of(words.members), ours = m ? null : of(words.ours), [k, ...rest] = situation.split('-'), want = rest.join('-');
  if (ours) return ours[situation.replace(/-/g, '_')] || '';
  if (!m) return '';
  const said = k === 'ask' ? m.ask?.[want] : situation === 'promise-away' ? m.promise_away?.[m.wants[0]] : k === 'bar' ? m.bar_line : m[situation.replace(/-/g, '_')];
  return said ? fill(said, w) : '';
}

/**
 * openVote({ save, words, salt, log, reach }) → the night (ui/december/rules/night.js).
 * reach: { by, line } when somebody at the desk speaks to Mrs. Armstrong for you. salt: the luck of this game.
 */
export function openVote({ save, words = null, salt = 0, log = null, reach = null }) {
  const H = save.house, house = makeHouse(H.record, { world: { npcs: H.npcs, ridingById: H.ridings }, party: H.party, inv: H.inv });
  return openNight({
    house, vote: H.vote, youId: H.youId, day: H.day, title: H.title, noun: H.noun, salt, log,
    broker: { style: H.style, book: newBook({ standing: 60, word: 55 }) },
    who: (id) => H.who[id], deck: H.deck, rival: { name: H.rival }, mate: { name: H.mate },
    reach: reach ? { id: H.reach, ...reach } : null,
    offer: words ? { says: words.kerr.last_call.says, line: words.kerr.last_call.offer } : null,
    things: words ? (id) => Object.values(words.members).find((m) => m.name === H.who[id]?.name)?.offer || null : undefined,
    voice: words ? (situation, id, w) => lineOf(words, H.who[id]?.name, situation, w) : undefined,
  });
}
