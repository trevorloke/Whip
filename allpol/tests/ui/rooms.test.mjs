// The standing rooms of the forum are written from the game as it stands (owner feedback 7 Dec, gap B10): bills,
// committees, the Senate, the party rooms, the ministries, by-elections, the lobbies, the world desk, PMO, cabinet
// and the department name the people who hold the offices now, in every position, before and after a change of
// government. No browser: the thread builders are pure functions of the game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { callElection } from '../../engine/continuity.js';
import { S, touch } from '../../ui/core.js';
import { BOARDS, threadsOf, buildThreads } from '../../ui/forum/boards.js';

const ROOMS = ['bills', 'committees', 'senate', 'regional_caucus', 'caucus_committees', 'hq', 'party_forum', 'ministries', 'byelections', 'lobbies', 'foreign', 'pmo', 'cabinet', 'department'];
const text = (ts) => ts.flatMap((t) => [t.title, ...(t.posts || t.allPosts || []).map((p) => (Array.isArray(p.body) ? p.body.join(' ') : String(p.body || '')))]).join('\n');
let world;
async function start(extra = {}, seed = 5) {
  world ||= await loadWorld();
  const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), ...extra }, { seed, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  S.game = g; S.world = world; touch();
  return g;
}
// built directly: no lock (a backbencher cannot read the cabinet room) and no safety net (an error must fail the test)
const all = () => Object.fromEntries(ROOMS.filter((id) => BOARDS[id]).map((id) => [id, buildThreads(id)]));

test('every standing room builds from the game, reads cleanly and names the people in office', async () => {
  const g = await start();
  for (let wk = 0; wk < 3; wk++) { await g.endWeek(); g.nextWeek(); }
  touch();
  const rooms = all();
  for (const [id, ts] of Object.entries(rooms)) {
    assert.ok(ts.length >= 1, `${id}: has threads`);
    const t = text(ts);
    assert.doesNotMatch(t, /undefined|NaN|\[object|null\b|\{[a-z]+\}/, `${id}: clean text`);
    assert.ok(ts.every((x) => (x.posts || x.allPosts || []).length >= 1 && x.title && x.title.length > 8), `${id}: every thread has a title and posts`);
  }
  assert.match(text(rooms.ministries), /Progressive Conservative government/);
  assert.match(text(rooms.pmo), /Joe Clark/);
  assert.match(text(rooms.byelections), /282 seats are filled|by-election/);
  // posts are not one-liners any more: the rooms average more than one post a thread and real sentences
  const posts = Object.values(rooms).flat().flatMap((t) => t.posts || t.allPosts || []);
  assert.ok(posts.length >= Object.values(rooms).flat().length * 1.5, 'more than a line per thread');
});

test('after a change of government and a vacancy the rooms follow the game, not 1979', async () => {
  const g = await start({}, 9);
  const s = g.state;
  // the Liberals govern under a new leader; a seat falls vacant and a by-election is called
  const lib = Object.values(world.npcs).find((n) => n.party === 'LIB' && n.ridingId && n.id !== 'npc_pierre_trudeau');
  s.parties.LIB.leaderId = lib.id;
  s.government = { ...s.government, party: 'LIB', pm: lib.id, since: s.date };
  const rid = world.ridings.find((r) => r.prov === 'NS' && r.winner1979 === 'PC').id;
  const former = s.ridings[rid].mp;
  s.ridings[rid].mp = null;
  s.house.byElections[rid] = { ridingId: rid, vacantWeek: s.week, status: 'called', calledWeek: s.week, pollingWeek: s.week + 6, cause: 'resignation', formerMp: former, auto: true };
  touch();
  const rooms = all();
  const min = text(rooms.ministries), pmo = text(rooms.pmo), by = text(rooms.byelections), bills = text(rooms.bills);
  assert.match(min, /Liberal government/); assert.doesNotMatch(min, /Progressive Conservative government/);
  assert.ok(pmo.includes(lib.name), 'the PMO works for the Prime Minister of the game');
  assert.doesNotMatch(pmo + text(rooms.cabinet), /Joe Clark|Crosbie/, 'no minister of the old government in the new one\'s rooms');
  assert.ok(by.includes(world.ridingById[rid].name) && /On the ballot: .+\(PC\).+\(Lib\.\)|On the ballot: .+\(Lib\.\).+\(PC\)/.test(by), 'the by-election lists its candidates by name');
  assert.doesNotMatch(by, /Prince Albert|Diefenbaker/, 'no scripted by-election that this game has not had');
  assert.doesNotMatch(bills, /undefined/);
  // a campaign: headquarters and the grassroots talk about it
  callElection(s, world, { weeks: 6 });
  touch();
  assert.match(text(threadsOf('hq')), /weeks? to polling day/);
});

test('every position sees its rooms without an error', async () => {
  for (const position of ['senator', 'staffer', 'organiser', 'media', 'lobbyist', 'mayor']) {
    await start(position === 'media' ? { position, outlet: 'O-globe', ridingId: null, ridingDeferred: true } : { position, ridingId: null, ridingDeferred: true }, 3);
    for (const id of ROOMS.filter((x) => BOARDS[x])) { assert.doesNotThrow(() => buildThreads(id), `${position}: ${id}`); assert.doesNotThrow(() => threadsOf(id), `${position}: ${id} (as shown)`); }
  }
});
