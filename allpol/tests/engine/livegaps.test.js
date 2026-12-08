// The 7 Dec gaps in the live scenes: a party leader without a seat directs Question Period from the gallery through a
// named stand-in and has a real way to a seat (A2); the lines of Question Period and the debates are built from the
// week's facts out of many patterns, with a no-repeat memory, and the game master writes them when it is online (A3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { createMockGM } from '../../engine/gm.js';
import { validate } from '../../engine/validate.js';
import { buildPayload } from '../../engine/gmreq.js';
import { isSitting } from '../../engine/time.js';
import { callElection } from '../../engine/continuity.js';
import { qpSlots, qpPlan } from '../../engine/live.js';
import { liveRecord } from '../../engine/liverecord.js';
import { fresh } from '../../engine/lines.js';
import { makeRng } from '../../engine/rng.js';

async function as(extra, seed = 8, settings = {}) {
  const world = await getWorld();
  const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), ...extra }, { seed, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1, ...settings }, mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}
async function toSitting(g) { while (!isSitting(g.world, g.week) || g.state.flags.campaign) { await g.holdWeek(); g.nextWeek(); } return g; }
const seatlessLeader = async (party, seed = 8) => {
  const g = await as({ party, position: 'organiser', ridingDeferred: true, ridingId: null }, seed);
  g.state.parties[party].leaderId = g.state.player.id;
  if (party === 'PC') g.state.government.pm = g.state.player.id;
  return toSitting(g);
};

test('a party leader without a seat directs Question Period from the gallery; a named stand-in delivers it and the leader gets the credit', async () => {
  const g = await seatlessLeader('LIB');
  let sc = g.live('qp');
  assert.equal(sc.role, 'leader_gallery');
  assert.equal(sc.floor, false);
  assert.match(sc.roleLabel, /without a seat/);
  assert.equal(sc.turn.kind, 'direct');
  assert.ok(sc.turn.options.length >= 2 && sc.turn.options.every((o) => o.text && o.text.startsWith('Mr. Speaker')), 'each line of attack is a real question');
  const mine = sc.exchanges.find((x) => x.mine === 'direct');
  assert.ok(mine && mine.asker.id !== g.state.player.id, 'the stand-in asks');
  assert.ok(mine.asker.name && /House Leader/.test(mine.askerTitle));
  assert.equal(Object.values(g.state.ridings).some((r) => r.mp === mine.asker.id), true, 'the stand-in is a sitting member');
  assert.equal(mine.q, null, 'the question is the leader\'s to choose');
  assert.match(sc.turn.prompt, new RegExp(mine.asker.name));
  assert.ok(sc.seat && sc.seat.href === '#seat', 'the scene points to the way into the House');
  const before = JSON.stringify(g.state.player.meters);
  const r = g.liveAct('qp', 'sharp');
  assert.equal(r.ok, true);
  assert.notEqual(JSON.stringify(g.state.player.meters), before, 'the result is the leader\'s');
  assert.match(r.text, new RegExp(mine.asker.name.split(' ').slice(-1)[0]));
  sc = g.live('qp');
  const done = sc.exchanges.find((x) => x.mine === 'direct');
  assert.ok(done.q.startsWith('Mr. Speaker') && done.a.startsWith('Mr. Speaker'));
  const rec = liveRecord(g.state, g.world).slice(-1)[0];
  assert.match(rec.what, /^directed the party's attack .+ from the gallery/);
  assert.match(rec.what, new RegExp(mine.asker.name));
  assert.equal(g.liveAct('qp', 'people').ok, false, 'once a week');
  // the same for a Prime Minister with no seat: the deputy answers to the plan
  const p = await seatlessLeader('PC');
  const ps = p.live('qp');
  assert.equal(ps.role, 'pm_gallery');
  assert.equal(ps.turn.kind, 'defend');
  const ex = ps.exchanges.find((x) => x.mine === 'defend');
  assert.equal(ex.ministerTitle, 'Deputy Prime Minister');
  assert.notEqual(ex.minister.id, p.state.player.id);
  assert.equal(p.liveAct('qp', 'straight').ok, true);
  assert.ok(p.live('qp').exchanges.find((x) => x.mine === 'defend').a.startsWith('Mr. Speaker'));
  // an NPC leader without a seat is also stood in for, and the scene says so
  const n = await toSitting(await game({ seed: 3 }));
  const fic = Object.keys(n.state.generated)[0] || 'gen_none';
  n.state.parties.LIB.leaderId = fic;
  const plan = qpPlan(n.state, n.world);
  assert.equal(plan.ex[0].standFor, fic);
  assert.notEqual(plan.ex[0].askerId, fic);
});

test('the way to a seat: a colleague steps aside at a cost, the by-election is real, and winning it puts the leader on the floor', async () => {
  const g = await seatlessLeader('LIB');
  assert.ok(g.live().some((x) => x.id === 'seat'), 'it is on the "on now" list');
  let sc = g.live('seat');
  assert.equal(sc.kind, 'ask');
  assert.ok(sc.options.length >= 3);
  for (const o of sc.options) { assert.ok(o.name && o.memberName && typeof o.margin === 'number' && ['willing', 'reluctant', 'no'].includes(o.willing)); assert.equal(g.state.ridings[o.ridingId].mp, o.memberId); }
  assert.ok(sc.options[0].margin >= sc.options[1].margin, 'safest first');
  const pick = sc.options.find((o) => o.willing !== 'no');
  const seatsBefore = g.state.parties.LIB.seats;
  const caucus = g.state.player.meters.caucus;
  const r = g.liveAct('seat', 'ask', pick.ridingId);
  assert.equal(r.ok, true); assert.ok(!r.refused);
  assert.ok(g.state.player.meters.caucus < caucus, 'it costs standing in caucus');
  assert.equal(g.state.npcs[pick.memberId].rel.owedByPlayer >= 2, true, 'a favour is owed');
  assert.equal(g.state.ridings[pick.ridingId].mp, null);
  assert.equal(g.state.parties.LIB.seats, seatsBefore - 1, 'the party is a seat down until the vote');
  const be = g.state.house.byElections[pick.ridingId];
  assert.equal(be.status, 'called'); assert.equal(be.playerCandidate, true); assert.equal(be.pollingWeek, g.week + 5);
  assert.equal(g.state.player.position, 'candidate');
  assert.equal(g.liveAct('seat', 'ask', sc.options[1].ridingId).ok, false, 'one by-election at a time');
  sc = g.live('seat');
  assert.equal(sc.kind, 'campaign');
  assert.equal(sc.actsLeft, 2);
  assert.ok(sc.estimate.some((e) => e.mine));
  assert.equal(g.live('qp').role, 'leader_gallery', 'still in the gallery until the vote');
  const mineBefore = sc.estimate.find((e) => e.mine).share;
  assert.equal(g.liveAct('seat', 'canvass').ok, true);
  assert.equal(g.liveAct('seat', 'machine').ok, true);
  assert.equal(g.liveAct('seat', 'rally').ok, false, 'two pushes a week');
  assert.ok(be.push > 0);
  assert.ok(g.live('seat').estimate.find((e) => e.mine).share >= mineBefore);
  while (g.state.house.byElections[pick.ridingId].status === 'called') { g.liveAct('seat', 'local'); g.liveAct('seat', 'canvass'); await g.endWeek(); g.nextWeek(); }
  assert.equal(g.state.player.position, 'mp', 'a safe seat, a real campaign: elected');
  assert.equal(g.state.ridings[pick.ridingId].mp, g.state.player.id);
  assert.equal(g.live('seat').kind, 'won');
  assert.ok(liveRecord(g.state, g.world, { weeks: 3 }).some((e) => /^won the .+ by-election/.test(e.what)));
  await toSitting(g);
  assert.equal(g.live('qp').role, 'opp_leader', 'the leader rises in the House');
  // the by-election can be lost: the leader stays in the gallery and may try again
  const l = await seatlessLeader('LIB', 9);
  const o = l.live('seat').options.find((x) => x.willing !== 'no');
  l.liveAct('seat', 'ask', o.ridingId);
  l.state.house.byElections[o.ridingId].push = -300; // a campaign that went as badly as one can (and then some: these are the party's safest seats)
  while (l.state.house.byElections[o.ridingId].status === 'called') { await l.endWeek(); l.nextWeek(); }
  assert.equal(l.state.player.position, 'candidate');
  assert.notEqual(l.state.ridings[o.ridingId].mp, l.state.player.id);
  const again = l.live('seat');
  assert.equal(again.kind, 'ask'); assert.ok(again.lost && again.lost.riding);
  assert.ok(liveRecord(l.state, l.world, { weeks: 3 }).some((e) => /^lost the .+ by-election/.test(e.what)));
});

test('Question Period is written from the week (figures, people, ridings, the player\'s record) and does not repeat over a long game', async () => {
  const world = await getWorld();
  const lib = world.ridings.find((r) => r.winner1979 === 'LIB' && !r.locked);
  const g = await toSitting(await as({ party: 'LIB', ridingId: lib.id }, 5));
  const first = g.live('qp');
  assert.deepEqual(g.live('qp').exchanges.map((x) => [x.q, x.a]), first.exchanges.map((x) => [x.q, x.a]), 'the script holds for the week');
  assert.ok(g.state.live.said && Object.keys(g.state.live.said).length > 5, 'the no-repeat memory is in the save');
  const lines = [];
  let weeks = 0, figure = false, riding = false, record = false;
  const e = g.state.economy.weekly;
  for (let n = 0; n < 70 && weeks < 24; n++) {
    if (isSitting(g.world, g.week) && !g.state.flags.campaign) {
      weeks++;
      const sc = g.live('qp');
      g.liveAct('qp', sc.turn.options[weeks % sc.turn.options.length].id);
      for (const x of g.live('qp').exchanges) {
        for (const t of [x.q, x.a]) { assert.ok(t && t.length > 30, 'every exchange has words'); lines.push(t); if (/\d+(\.\d+)? per cent/.test(t)) figure = true; if (/My colleague|told this House all about/.test(t)) record = true; }
        if (x.asker?.id !== g.state.player.id && /Member for/.test(x.askerTitle) && x.q.includes(x.askerTitle.replace('Member for ', ''))) riding = true;
      }
    }
    await g.endWeek(); if (g.state.ending) break; g.nextWeek();
  }
  assert.ok(weeks >= 12, `${weeks} sitting weeks played`);
  assert.ok(figure, 'the week\'s figures are in the questions');
  assert.ok(riding, 'members bring their own ridings into it');
  assert.ok(record, 'the player\'s record in the House comes back in other members\' mouths');
  const uniq = new Set(lines).size;
  assert.ok(uniq / lines.length >= 0.95, `${uniq} of ${lines.length} lines are unique`);
  assert.ok(String(e.unemployment).length > 0);
  // every part of it is capped (the no-repeat rings, one week's script, the last eighty entries of the record); how full
  // the record is depends on the course of the game (a member in opposition all year asks longer questions)
  assert.ok(JSON.stringify(g.state.live).length < 50000, 'the memory stays small');
  // the picker works a pool nearly through before anything comes round again
  const st = { live: {} }, rng = makeRng(7), pool = Array.from({ length: 10 }, (_, i) => i);
  const seen = Array.from({ length: 8 }, () => fresh(st, rng, 'k', pool));
  assert.equal(new Set(seen).size, 8);
});

test('online, the game master writes next week\'s Question Period and the debate; the scenes speak its lines', async () => {
  const world = await getWorld();
  const lib = world.ridings.find((r) => r.winner1979 === 'LIB' && !r.locked);
  const g = await toSitting(await as({ party: 'LIB', ridingId: lib.id }, 5));
  while (!isSitting(g.world, g.week + 1)) { await g.endWeek(); g.nextWeek(); await toSitting(g); }
  const mock = createMockGM({ world: g.world });
  let sent = null;
  g.gm = { async call(kind, payload, o) {
    const res = await mock.call(kind, payload, o);
    if (kind !== 'world_turn') return res;
    sent = payload.ctx.sceneSlots;
    const raw = { ...res.result, scene_lines: [...sent.map((x) => ({ slot_id: x.slot_id, text: `GM-Q ${x.slot_id}: Mr. Speaker, to ${x.to}, on ${x.topic}.`, reply: `GM-A ${x.slot_id}: Mr. Speaker, the answer on ${x.topic}.` })), { slot_id: 'qp-999-0', text: 'never sent', reply: 'x' }] };
    const v = validate('world_turn', raw, payload);
    assert.equal(v.ok, true, v.errors.join('; '));
    assert.equal(v.value.scene_lines.length, sent.length, 'a line for a slot that was never sent is dropped');
    return { ...res, result: v.value, source: 'remote', desk: false };
  }, status: () => ({ mode: 'remote' }) };
  const slots = qpSlots(g.state, g.world, g.week + 1);
  assert.ok(slots.length >= 5 && slots.every((x) => x.kind === 'qp' && x.speaker && x.to && x.topic && x.note));
  await g.endWeek(); g.nextWeek();
  assert.ok(sent && sent.length >= 5, 'the world turn carried the slots');
  assert.ok(sent.every((x) => !('speaker_id' in x)), 'ids stay at home');
  const sc = g.live('qp');
  const theirs = sc.exchanges.filter((x) => !x.mine);
  const written = theirs.filter((x) => /^GM-Q qp-/.test(x.q) && /^GM-A qp-/.test(x.a));
  assert.ok(written.length >= theirs.length - 2, `${written.length} of ${theirs.length} exchanges are the game master's`);
  assert.ok(sc.exchanges.filter((x) => x.mine === 'ask').every((x) => x.q === null), 'the player\'s own question is still theirs');
  // a Question Period slot with no answer is not usable
  const p = buildPayload(g.state, g.world, 'world_turn', { ctx: { weeks: [1], outlets: [], sceneSlots: [{ slot_id: 'qp-2-0', kind: 'qp' }, { slot_id: 'deb-2-0-PC', kind: 'debate' }] } });
  const v = validate('world_turn', { events: [], headlines: [], npc_moves: [], inbox: [], gossip: [], anchor_narration: [], world_desk: '', commentary: [], doorstep: '', week_summary: '', canon_updates: [], new_npcs: [], broadcasts: [], forum_posts: [], gm_advice: null, scene_lines: [{ slot_id: 'qp-2-0', text: 'A question.', reply: null }, { slot_id: 'deb-2-0-PC', text: 'A line.', reply: 'ignored' }] }, p);
  assert.deepEqual(v.value.scene_lines, [{ slot_id: 'deb-2-0-PC', text: 'A line.', reply: null }]);
});

test('the leaders\' debate is written from the campaign: its own topics, every leader, the player\'s plan, and the game master\'s lines when sent', async () => {
  const g = await game({ seed: 6 });
  g.state.parties.PC.leaderId = g.state.player.id; g.state.government.pm = g.state.player.id;
  callElection(g.state, g.world, { weeks: 5 });
  g.liveAct('campaign', 'plan', 'kitchen');
  let slots = null;
  const mock = createMockGM({ world: g.world });
  g.gm = { async call(kind, payload, o) { const res = await mock.call(kind, payload, o); if (kind === 'world_turn' && payload.ctx.sceneSlots.some((x) => x.kind === 'debate')) { slots = payload.ctx.sceneSlots.filter((x) => x.kind === 'debate'); res.result.scene_lines = [{ slot_id: slots[0].slot_id, text: 'GM-DEBATE the line of the night.', reply: null }]; } return res; }, status: () => ({ mode: 'remote' }) };
  for (let i = 0; i < 3; i++) { await g.holdWeek(); g.nextWeek(); }
  const sc = g.live('campaign');
  assert.equal(sc.debate.state, 'done');
  assert.equal(sc.debate.rounds.length, 3);
  assert.equal(sc.debate.rounds[2].topic, 'Who should govern');
  const all = sc.debate.rounds.flatMap((r) => r.lines.map((l) => l.text));
  assert.equal(new Set(all).size, all.length, 'no line is said twice in the night');
  for (const r of sc.debate.rounds) for (const l of r.lines) assert.ok(l.text.includes(l.name) || l.gm, 'each line is about a named leader');
  const mine = sc.debate.rounds.flatMap((r) => r.lines).filter((l) => l.player);
  assert.equal(mine.length, 3);
  assert.ok(slots && slots.length >= 9, 'the world turn offered the debate to the game master');
  assert.ok(slots.some((x) => /whose plan for the night was: talk past the others/.test(x.note)), 'with the player\'s plan');
  assert.ok(all.includes('GM-DEBATE the line of the night.'), 'and the scene speaks what it wrote');
  assert.deepEqual(g.live('campaign').debate.rounds.map((r) => r.lines.map((l) => l.text)), sc.debate.rounds.map((r) => r.lines.map((l) => l.text)), 'the night reads the same every time');
});
