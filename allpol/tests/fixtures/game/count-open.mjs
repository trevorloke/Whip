// Opens a recorded vote (count-house.json) on the page's own rules: for tests/ui/count.test.mjs in Node and for the
// bare stand (tests/ui/stand/count.html) in a browser. S4's adapter does the same with its prepared save.
import { makeHouse } from '../../../ui/december/rules/house.js';
import { newBook } from '../../../ui/december/rules/rules.js';
import { openNight } from '../../../ui/december/rules/night.js';

const world = (rec) => ({ npcs: rec.npcs, ridingById: rec.ridings });
/** The house of a recorded vote. */
export const houseOf = (rec, x) => makeHouse(rec.games[x.game], { world: world(rec), party: x.party, inv: x.inv });
/** One of the 20 votes, as the tested rules were given it. */
export const recordedNight = (rec, i, o = {}) => { const x = rec.votes[i]; return openNight({ house: houseOf(rec, x), vote: x.vote, side: x.side, salt: x.salt, broker: { style: x.style, book: newBook({ standing: 60, word: 55 }) }, who: (id) => rec.who[id], rival: { name: 'Gerald Kerr' }, mate: { name: 'Wendell MacIsaac' }, ...o }); };
/** Thursday 13 December 1979 in the prepared game. */
export const decemberNight = (rec, o = {}) => { const x = rec.december; return openNight({ house: houseOf(rec, x), vote: x.vote, youId: x.youId, day: x.day, title: x.title, noun: 'the amendment', broker: { style: x.style, book: newBook({ standing: 60, word: 55 }) }, who: (id) => rec.who[id], rival: x.rival, mate: x.mate, reach: x.reach, offer: x.offer, ...o }); };
