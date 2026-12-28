// Makes count-house.json and count.json (batch S2). Run by hand, never by a test:
//   node tests/fixtures/game/count-record.mjs [the lead designer's working folder]
// count-house.json: 20 recorded votes from real games of this engine, the House that sat for each, the moves that a
// careful computer player made, evening by evening, and the result that the TESTED rules gave (the .mjs files of that
// folder, not the page's modules). tests/ui/count.test.mjs plays the same moves on the page and must get the same result.
// The 21st is the vote of 13 December 1979 in the prepared game, with the names the direction's papers use.
// count.json: the shape `count` (direction, Appendix 3) and the shape `bells`, filled from that last vote.
import fs from 'node:fs';
import * as Hs from '../../../ui/december/rules/house.js';
import { openNight } from '../../../ui/december/rules/night.js';

const LEAD = process.argv[2] || '/home/user/realism-work/direction/lead-work';
const here = (p) => new URL(p, import.meta.url), J = (p) => JSON.parse(fs.readFileSync(p));
const R = await import(`${LEAD}/rules.mjs`), P = await import(`${LEAD}/players.mjs`), B = await import(`${LEAD}/bench.mjs`), HM = await import(`${LEAD}/house.mjs`);
R.setT({ invHold: -8, realHold: 6, stayAway: true, stays: 2, brokerHours: { big: 3, small: 3 }, colleague: 2, projGov: true });
HM.keepReal(); HM.INV.n = 56;
const world = HM.world, data = (f) => J(here(`../../../data/${f}`)), keep = Hs.keepReal(data('npcs-core.json'), data('npcs-mps.json'));

const AXES = ['econ', 'fed', 'quebec', 'energy', 'social', 'continental'];
const out = { v: 1, note: 'Made by count-record.mjs. Recorded votes and what the tested rules made of them.', npcs: {}, ridings: {}, who: {}, games: [], votes: [] };
const slim = (c) => c && { name: c.name, party: c.party, gender: c.gender || 'm', ideology: c.ideology ? Object.fromEntries(AXES.map((a) => [a, c.ideology[a]])) : null, traits: c.traits || [], ambition: c.ambition ? { drive: c.ambition.drive } : null, stats: { profile: c.stats?.profile, integrity: c.stats?.integrity }, roles: (c.roles || []).filter((r) => /leader|minister$|whip|house_?leader/i.test(r.office) && r.office.length < 30).map((r) => ({ office: r.office })) };
function keepGame(L, epochs) {
  const at = {}, eps = [];
  for (const i of [...new Set(epochs)]) {
    at[i] = eps.length; eps.push(L.epochs[i]);
    for (const [id, rid] of L.epochs[i].members) { if (world.npcs[id]) out.npcs[id] ||= slim(world.npcs[id]); const r = world.ridingById[rid]; out.ridings[rid] ||= { id: rid, name: r.name, prov: r.prov, region: r.region, setting: r.setting, language: r.language }; }
  }
  const gen = {}; for (const e of eps) for (const [id] of e.members) if (L.gen[id] && !world.npcs[id]) gen[id] = slim(L.gen[id]);
  out.games.push({ seed: L.seed, playerId: L.playerId || null, epochs: eps, gen });
  return { game: out.games.length - 1, at };
}
/** Play one vote on the tested rules; every push of the player's is written down in the order it was made. */
function record(L, v, party, broker, salt = 0) {
  const H = HM.makeHouse(L, { party }); H.salt = salt; H.book = R.newBook(); if (!H.at(v)) return null;
  const C = R.openVote(H, v), side = HM.sideOf(v, party), you = C.mem.find((x) => x.you);
  if (!you || you.away || you.S * side <= you.band) return null;                       // the page seats the player with his side; the bench deals him a mind of his own
  const moves = [[], [], []]; let round = 0;
  for (const x of C.mem) { const push = x.pushes.push; x.pushes.push = function (p) { if (p.by === 'you') moves[round].push([x.id, p.k, p.kind || null]); return push.call(this, p); }; }
  const player = { ...P.PLAYERS.ahead, evening: (h, c, s, b, r, hours, ctx) => { round = r; return P.aheadEvening(h, c, s, b, r, hours, ctx, { sheet: 5 }); } };
  const r = B.contest(H, C, player, { side, book: H.book, broker: structuredClone(broker), hoursLeft: R.T.budget });
  const how = Object.fromEntries((C.sheet ? [...C.sheet] : []).map((id) => [id, r.res.how[id]]));
  return { side, moves, sheet: C.sheet ? [...C.sheet] : null, used: r.used, res: { y: r.res.y, n: r.res.n, a: r.res.a }, without: { y: r.wo.y, n: r.wo.n, a: r.wo.a }, how, owe: H.book.promises.map((p) => [p.to, p.kind, p.due]) };
}
// four votes a game, from at most two Houses of it: the results that the calls changed first, one question of confidence, both sides
for (const seed of [301, 302, 303, 304, 305, 307, 308]) {
  if (out.votes.length >= 20) break;
  const L = J(`${LEAD}/lib/s${seed}.json`), party = HM.partyFor(seed), all = [];
  L.votes.forEach((v, i) => {
    const H = HM.makeHouse(L, { party }); H.book = R.newBook(); if (!H.at(v) || !B.isOpen(H, v, R.openVote(H, v))) return;
    const style = ['steady', 'raider', 'paymaster'][i % 3], salt = i % 5, rec = record(L, v, party, { style, book: R.newBook({ standing: 60, word: 55 }) }, salt);
    if (rec && rec.moves[0].length && rec.moves.flat().length > 2) // (the bench draws up its five names when it first works; the page prints them on the first evening)
      all.push({ v, style, salt, rec, changed: (rec.res.y > rec.res.n) !== (rec.without.y > rec.without.n) });
  });
  const eps = new Set(), picked = [], take = (q, max) => { for (const x of q) { if (picked.length >= Math.min(max, 20 - out.votes.length)) return; if (picked.includes(x) || (eps.size >= 2 && !eps.has(x.v.ep))) continue; eps.add(x.v.ep); picked.push(x); } };
  take(all.filter((x) => x.v.confidence), 1); take(all.filter((x) => x.changed), 2); take(all.filter((x) => x.rec.side < 0 && !x.v.confidence), picked.length + 1); take(all.filter((x) => !x.v.confidence), 4); take(all, 4);
  if (!picked.length) continue;
  const g = keepGame(L, picked.map((x) => x.v.ep));
  for (const { v, style, salt, rec } of picked) { const { engine, ...vote } = v; void engine; out.votes.push({ game: g.game, party, style, salt, vote: { ...vote, ep: g.at[v.ep] }, ...rec }); }
}
// ---------------------------------------------------------------------------------------------- 13 December 1979, the prepared game
{
  const L = J(`${LEAD}/../critics/producer-work/game-44.json`), v = L.votes.find((x) => x.week === 28 && x.confidence);
  const g = keepGame(L, [v.ep]); const { engine, ...vote } = v; void engine;
  out.december = { game: g.game, party: 'PC', youId: L.playerId, style: 'steady', day: '1979-12-13', vote: { ...vote, ep: g.at[v.ep] }, title: 'The New Democratic amendment to the budget', rival: { name: 'Gerald Kerr' }, mate: { name: 'Wendell MacIsaac' },
    reach: { id: 'npc_cyril_symes', by: 'Dorothy Zinck', line: 'She sat beside Mrs. Armstrong on the Transport committee for two years.' },
    offer: { says: 'If it falls tomorrow there’s an election, and my own organizers stay out of Saint John. All you need is a cold.', line: 'It would be worth something to you at home, and he has kept his word before.' } };
  const nm = (id, name, age, gender = 'm', title) => { out.who[id] = { name, age, gender, ...(title ? { title } : {}) }; };
  nm('npc_adrien_lambert', 'Albert Paquette', 62); nm('npc_eudore_allard', 'Laurent Roy', 51); nm('npc_cyril_symes', 'Donna Armstrong', 44, 'f'); nm('npc_jesse_flis', 'Ross Henderson', 57); nm('npc_gilbert_parent', 'Rick Smith', 34);
  nm('npc_paul_mcrae', 'James Truax', 46); nm('npc_robert_bockstael', 'Cecil Olson', 60); nm('npc_ken_robinson', 'Kenneth Van Dusen', 51); nm('npc_terry_sargeant', 'Randy Fehr', 36); nm('npc_roland_de_corneille', 'Clifford Ferreira', 53); nm('pc_0', 'Nora Breen', 46, 'f', 'Miss');
}
// the other invented seats: names of the model's own making, so that no recorded real member stands as one who wavers
const FIRST = ['Alan', 'Bernard', 'Carl', 'Denis', 'Earl', 'Fergus', 'Gilles', 'Harold', 'Ian', 'Jules', 'Keith', 'Leonard', 'Marcel', 'Norman', 'Omer', 'Percy', 'Réal', 'Stuart', 'Trevor', 'Vernon', 'Walter', 'Yvon'], LAST = ['Aucoin', 'Birch', 'Caissie', 'Dorval', 'Ennis', 'Fillmore', 'Gagnier', 'Hollis', 'Ingram', 'Jodoin', 'Kerrigan', 'Lachine', 'Mossman', 'Nadon', 'Oakes', 'Pinder', 'Quesnel', 'Rowsell', 'Sorley', 'Tansley', 'Upshall', 'Vachon', 'Wickett', 'Yelle', 'Zinger', 'Askew', 'Bisson', 'Clouston', 'Drapeau', 'Eagles', 'Forsey', 'Goyette', 'Haliburton'];
let k = 0;
for (const x of [...out.votes, out.december]) { const L = out.games[x.game], H = Hs.makeHouse({ ...L }, { world: { npcs: out.npcs, ridingById: out.ridings }, party: x.party, keep }); H.book = R.newBook(); H.at(x.vote); for (const id of H.inv) if (!out.who[id] && !L.gen[id]) { out.who[id] = { name: `${FIRST[k % FIRST.length]} ${LAST[(k * 7) % LAST.length]}`, age: 34 + ((k * 11) % 31), gender: 'm' }; k++; } x.inv = [...H.inv].filter((id) => id !== x.youId); }
fs.writeFileSync(here('count-house.json'), `{${Object.entries(out).map(([key, val]) => (Array.isArray(val) ? `"${key}":[\n${val.map((y) => JSON.stringify(y)).join(',\n')}\n]` : `${JSON.stringify(key)}:${JSON.stringify(val)}`)).join(',\n')}}\n`);

// ---------------------------------------------------------------------------------------------- the shapes
const { decemberNight } = await import('./count-open.mjs');
const night = decemberNight(out, { salt: 1 }); const shapes = { v: 1, note: 'Made by count-record.mjs from the vote of 13 December 1979 in the prepared game. count is what Game.count(id) gives; bells is what Game.bells(id) gives when the evenings are over.' };
shapes.count = night.view();
const ids = night.view().people.map((p) => p.id);
night.move(ids[0], { k: 'sound' }); night.move(ids[2], { k: 'reach' }); night.move(ids[2], { k: 'sound' }); night.move(ids[0], { k: 'promise', kind: 'visit' }); night.night();
shapes.second = night.view(); night.night(); night.night(); shapes.call = night.view(); if (night.view().phase === 'call') night.lastCall('no'); shapes.before = night.view(); shapes.bells = night.bells();
fs.writeFileSync(here('count.json'), `${JSON.stringify(shapes, null, 1)}\n`);
console.log('votes', out.votes.length, 'confidence', out.votes.filter((x) => x.vote.confidence).length, 'changed', out.votes.filter((x) => (x.res.y > x.res.n) !== (x.without.y > x.without.n)).length, 'sides', out.votes.filter((x) => x.side > 0).length, 'moves', out.votes.map((x) => x.moves.map((m) => m.length).join('/')).join(' '));
for (const f of ['count-house.json', 'count.json']) console.log(f, Math.round(fs.statSync(here(f)).size / 1024), 'KB');
