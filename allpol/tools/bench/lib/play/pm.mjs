// A Prime Minister's fortnight: one recorded bill, called as it is or with the government staked on it, worked with seven evening hours.
import fs from 'node:fs'; import * as R from '../rules.mjs'; import { INV, keepReal, load, makeHouse, otherParty, world } from '../house.mjs';
import { play, newBroker } from '../bench.mjs'; import { PLAYERS, reading, brokerEvening, colleagueEvening, deputyEvening } from '../players.mjs';
import { eraPerson } from '/home/user/whip/allpol/engine/names.js';
const [seed = '237', id = 'V-69-C-16-second'] = process.argv.slice(2);
keepReal(); INV.n = 56; R.setT({ invHold: -8, realHold: 6, stayAway: true, stays: 1, brokerHours: { big: 3, small: 3 }, colleague: 2, eveningHours: 7, projGov: process.env.PG !== "0" }); const T = R.T;
const L = load(+seed), v0 = L.votes.find((x) => x.id === id);
const S0 = JSON.parse(fs.readFileSync('play/state-41-w27.json')); const nm = {};
const mk = (staked, salt = 0) => { const v = { ...v0, confidence: staked }; const H = makeHouse(L, { party: v.gov }); H.salt = salt; H.book = R.newBook(); H.book.standing = 70; H.book.word = 60; H.at(v); return { H, v, C: R.openVote(H, v) }; };
{ const { H } = mk(false); for (const i of H.inv) { const m = H.members.find((x) => x.id === i); nm[i] = eraPerson(S0, world, 'pm' + i, { region: m.riding.region === 'North' ? 'Prairies' : m.riding.region, lang: m.riding.language === 'francophone' ? 'fr' : 'en', gender: null, age: null }).name; } }
const who = (x) => nm[x.id] || world.npcs[x.id]?.name || x.id;
const label = (z, b) => z > b + 14 ? 'firm with you' : z > b ? 'leaning to you' : z >= -b ? 'in the corridor' : z > -b - 14 ? 'leaning against' : 'firm against';
for (const staked of [false, true]) {
  const row = {}; for (const p of ['nothing', 'cheapest', 'sheet5']) { let w = 0, m = 0; const N = 120; for (let s = 1; s <= N; s++) { const { H, C } = mk(staked, s); const r = play(H, C, PLAYERS[p], { side: 1, book: H.book, broker: { style: 'raider', book: R.newBook({ standing: 60, word: 55 }) }, hoursLeft: 21 }).res; w += r.carried; m += r.m; } row[p] = `${Math.round(100 * w / N)} in 100 (by ${(m / N).toFixed(1)})`; }
  const { H, v, C } = mk(staked); H.side = 1; H.otherParty = otherParty(H, v, 1); H.brokerStyle = 'raider';
  console.log('\n====', staked ? 'STAKED' : 'AS IT IS', v.motion, '| paper', C.paper.y, C.paper.n, 'away', C.paper.a, '| chance of carrying, by player', JSON.stringify(row));
  const V = reading(H, C, 'you', 1, H.book, { round: 0 }); console.log('forecast on the card', Math.round(100 * V.P));
  for (const q of V.rows.filter((q) => !q.x.fixed && !q.x.you && H.inv.has(q.x.id) && Math.abs(q.S) < q.x.band + 16).sort((a, b) => Math.abs(a.S) - Math.abs(b.S)).slice(0, 12)) { const P = H.person(q.x.m); console.log('  ', q.x.id, who(q.x), q.x.m.party, q.x.m.riding.name, q.x.m.riding.prov, '|', q.x.away ? 'away' : label(q.S, q.x.band), '| wants', JSON.stringify(P.wants || P.want || Object.keys(P))); }
}
