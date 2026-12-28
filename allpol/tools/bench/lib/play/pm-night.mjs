// The Prime Minister's evenings, printed: a careful player with seven hours an evening on the recorded pension bill, called as it is.
import fs from 'node:fs'; import * as R from '../rules.mjs'; import { INV, keepReal, load, makeHouse, otherParty, world } from '../house.mjs';
import { play } from '../bench.mjs'; import { PLAYERS, reading, brokerEvening, colleagueEvening, deputyEvening } from '../players.mjs';
import { eraPerson } from '/home/user/whip/allpol/engine/names.js';
const [seed = '237', id = 'V-69-C-16-second', st = '0', style = 'raider', who0 = 'sheet5'] = process.argv.slice(2); const staked = st === '1';
keepReal(); INV.n = 56; R.setT({ invHold: -8, realHold: 6, stayAway: true, stays: 1, brokerHours: { big: 3, small: 3 }, colleague: 2, eveningHours: 7, projGov: process.env.PG !== "0" }); const T = R.T;
const L = load(+seed), v0 = L.votes.find((x) => x.id === id), S0 = JSON.parse(fs.readFileSync('play/state-41-w27.json')); const nm = {};
const label = (z, b) => z > b + 14 ? 'FIRM with you' : z > b ? 'leaning to you' : z >= -b ? 'in the corridor' : z > -b - 14 ? 'leaning against' : 'firm against';
const mk = () => { const v = { ...v0, confidence: staked }; const H = makeHouse(L, { party: v.gov }); const book = R.newBook(); book.standing = 70; book.word = 60; H.book = book; H.at(v); const C = R.openVote(H, v); return { H, v, C, book }; };
{ const { H } = mk(); for (const i of H.inv) { const m = H.members.find((x) => x.id === i); nm[i] = eraPerson(S0, world, 'pm' + i, { region: m.riding.region === 'North' ? 'Prairies' : m.riding.region, lang: m.riding.language === 'francophone' ? 'fr' : 'en', gender: null, age: null }).name; } }
const who = (x) => nm[x.id] ? `${nm[x.id]} (${x.m.party}, ${x.m.riding.name})` : `[real] ${world.npcs[x.id]?.name || x.id} (${x.m.party})`;
{ const { H, C, book } = mk(); const r = play(H, C, PLAYERS.nothing, { side: 1, book, broker: { style, book: R.newBook({ standing: 60, word: 55 }) }, hoursLeft: 21 }).res; console.log('WITHOUT THE PRIME MINISTER', r.y, r.n, 'away', r.a, r.carried ? 'carried' : 'lost'); }
const { H, v, C, book } = mk(); const broker = { style, book: R.newBook({ standing: 60, word: 55 }) }; H.side = 1; H.otherParty = otherParty(H, v, 1); H.brokerStyle = style; C.pairs = { 1: 0, [-1]: 0 };
console.log(v.motion, 'paper', C.paper.y, C.paper.n, C.paper.a, 'other side', H.otherParty); let used = 0; const P = PLAYERS[who0];
const snap = () => C.mem.map((x) => ({ n: x.pushes.length, away: x.away }));
const diff = (a, tag, round) => C.mem.forEach((x, i) => { for (const p of x.pushes.slice(a[i].n)) console.log(`  [evening ${round + 1}] ${tag}: ${who(x)} ${p.k} ${p.kind || ''} ${Math.round(p.n)} -> ${label(x.S, x.band)}`); if (a[i].away && !x.away) console.log(`  [evening ${round + 1}] ${tag}: fetched ${who(x)}`); });
for (let round = 0; round < T.rounds; round++) { deputyEvening(H, C, 1, H.party, round, book); deputyEvening(H, C, -1, H.otherParty, round, broker.book); const f0 = Math.round(100 * reading(H, C, 'you', 1, book, { round }).P);
  let a = snap(); brokerEvening(H, C, -1, broker.book, round, { hours: T.brokerHours.big }); diff(a, 'the other side', round); a = snap(); colleagueEvening(H, C, 1, round); diff(a, 'your whip', round);
  a = snap(); const f1 = Math.round(100 * reading(H, C, 'you', 1, book, { round }).P); const h = P.evening(H, C, 1, book, round, Math.min(T.eveningHours, 21 - used), {}); used += h; diff(a, 'YOU', round); R.gossip(H, C, round);
  console.log(`  evening ${round + 1}: card before ${f0}, after the other side ${f1}, after you ${Math.round(100 * reading(H, C, 'you', 1, book, { round }).P)}; you used ${h} hours`); }
const res = R.bells(H, C); console.log('THE BELLS', res.y, res.n, 'away', res.a, res.carried ? 'CARRIED' : 'LOST', '| hours', used); R.owe(H, C, res, book, 'you', 1);
for (const x of C.mem) if (x.pushes.some((p) => p.by !== 'depx' && p.by !== 'deputy')) console.log('   ', who(x), '| wants', JSON.stringify(H.person(x.m).wants), '| pushed by', [...new Set(x.pushes.map((p) => p.by))].join(','), '| voted', res.how?.[x.id] ?? '?', x.away ? 'away' : '');
console.log('owed', JSON.stringify(book.promises.map((p) => ({ to: nm[p.to] || p.to, kind: p.kind, status: p.status, due: p.due }))));
