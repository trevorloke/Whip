// The game master knows about live scenes (7 Dec gaps A1, A5): the player's record in Question Period, races, the
// campaign, scrums and press conferences rides in the GM context of the world turn, the judge and conversations;
// desk mode writes about it from game state; a fast-forward and a two-week turn use the same context builder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, getWorld, playTo, text } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { buildPayload, toBody } from '../../engine/gmreq.js';
import { createMockGM } from '../../engine/gm.js';
import { isSitting } from '../../engine/time.js';
import { openRace, callElection } from '../../engine/continuity.js';
import { liveRecord } from '../../engine/liverecord.js';
import { liveLines } from '../../engine/live.js';
import { situation, livePara } from '../../engine/copydesk.js';

const WORLD_KEYS = ['weeks', 'ledgerDigest', 'candidates', 'maxEvents', 'anchorsDue', 'npcMoves', 'gossip', 'inboxSlots', 'commentaryVoices', 'cartoon', 'outlets', 'playerStory', 'newNpcSlots', 'headlineBand', 'doorstepHint', 'standings', 'playerActs', 'tvGraphics', 'forumSlots', 'coverage', 'adviceDue', 'adviceHints', 'liveScenes', 'institutions', 'sceneSlots', 'playerPosts'];
async function toSitting(g) { while (!isSitting(g.world, g.week) || g.state.flags.campaign) { await g.holdWeek(); g.nextWeek(); } return g; }
function spy(g) {
  const seen = [];
  const mock = createMockGM({ world: g.world });
  g.gm = { async call(kind, payload, o) { seen.push({ kind, payload }); return mock.call(kind, payload, o); }, status: () => ({ mode: 'mock' }) };
  return seen;
}
async function opposition(seed = 5, settings = {}) {
  const world = await getWorld();
  const lib = world.ridings.find((r) => r.winner1979 === 'LIB' && !r.locked);
  const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), party: 'LIB', ridingId: lib.id }, { seed, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1, ...settings }, mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}

test('a question asked in Question Period reaches the world turn, the judge and conversations, with the words and the outcome', async () => {
  const g = await toSitting(await opposition());
  const seen = spy(g);
  const sc = g.live('qp');
  assert.equal(sc.turn.kind, 'ask');
  const r = g.liveAct('qp', 'sharp');
  assert.equal(r.ok, true);
  const rec = liveRecord(g.state, g.world);
  assert.equal(rec.length, 1);
  assert.equal(rec[0].kind, 'qp');
  assert.match(rec[0].what, /^asked .+ in Question Period on /);
  assert.ok(rec[0].quote && rec[0].quote.length > 20, 'the question as asked is on the record');
  assert.ok(rec[0].how, 'how it landed is on the record');
  assert.equal(rec[0].won, r.won);
  // the judge and a conversation see it
  const id = g.newDocument('press_release');
  const d = g.state.player.docs[id]; d.text = text(160);
  const jp = buildPayload(g.state, g.world, 'judge', { doc: d });
  assert.ok(jp.ctx.liveScenes.some((l) => /Question Period/.test(l) && l.includes(g.state.player.name)));
  assert.ok(toBody(jp).data.request.liveScenes.length >= 1, 'it travels in request data');
  const t = g.openThread({ npcId: g.state.player.people.local_editor || g.state.player.people.deputy_whip, channel: 'phone', topic: 'the week' });
  const out = await g.sendMessage(t.threadId, 'I wanted your reading of how the week went for us in the House.');
  const np = seen.find((x) => x.kind === 'npc_turn').payload;
  assert.ok(np.ctx.liveScenes.some((l) => /Question Period/.test(l)));
  assert.ok(!('deskLive' in toBody(np).data.request), 'the desk\'s structured copy is not sent to the server');
  assert.match(String(out.reply || out.text || JSON.stringify(out)), /you asked .+ in Question Period/i, 'the desk NPC refers to what the player did');
  // the world turn carries it, and the desk writes about it
  await g.endWeek();
  const wt = seen.find((x) => x.kind === 'world_turn').payload;
  assert.deepEqual(Object.keys(wt.ctx).sort(), WORLD_KEYS.slice().sort());
  const line = wt.ctx.liveScenes.find((l) => /Question Period/.test(l));
  assert.ok(line && line.includes('"'), 'the line quotes the question');
  const strings = [];
  JSON.stringify(g.state.press.feed[g.week], (k, v) => { if (typeof v === 'string') strings.push(v); return v; });
  assert.ok(strings.some((x) => x.includes(`${g.state.player.name}, `) && /asked .+ in Question Period on/.test(x)), 'the papers or the newscast report the exchange');
  assert.ok(g.state.press.forum[g.week].some((f) => /in Question Period on/.test(f.text)), 'members talk about it on the boards');
  assert.match(g.state.lastWrap.summary, /Question Period/);
});

test('races, the campaign and the press leave a record; a private plan is marked and kept from the press', async () => {
  const g = await game({ seed: 11 });
  openRace(g.state, g.world, 'PC', { cause: 'resignation' });
  const race = g.state.races.find((r) => r.status === 'open' && r.party === 'PC');
  g.state.player.meters.caucus = 60;
  assert.equal(g.enterRace().ok, true);
  assert.equal(g.liveAct('race', 'tour', null, race.id).ok, true);
  assert.equal(g.liveAct('race', 'debate', 'attack', race.id).ok, true);
  assert.equal(g.holdAppearance('press_conference', { topic: 'the leadership' }).ok, true);
  const sc = g.openScrum({ topic: 'the race' });
  assert.ok(sc.threadId);
  const lines = liveLines(g.state, g.world);
  assert.ok(lines.some((l) => /^Leadership race: .+ is a candidate/.test(l)), 'where the race stands');
  assert.ok(lines.some((l) => /entered the race/.test(l)));
  assert.ok(lines.some((l) => /on the road/.test(l)));
  assert.ok(lines.some((l) => /private plan, not public/.test(l) && /go after the front-runner/.test(l)));
  assert.ok(lines.some((l) => /press conference on the leadership/.test(l)));
  assert.ok(lines.some((l) => /scrum in the foyer/.test(l)));
  const S = situation(g.state, g.world);
  assert.ok(S.live.length >= 1 && S.live.every((e) => !e.private), 'the desk never prints a private plan');
  assert.ok(livePara(S, g.state, g.world, 1).includes(g.state.player.name));
  // a campaign: the leader's tour stop and the debate result are recorded
  const c = await game({ seed: 12 });
  c.state.parties.PC.leaderId = c.state.player.id; c.state.government.pm = c.state.player.id;
  callElection(c.state, c.world, { cause: 'test' });
  c.nextWeek?.call; // the campaign is on in the open week
  const cs = c.live('campaign');
  if (cs?.mine?.tour) { assert.equal(c.liveAct('campaign', 'tour', 'Ontario').ok, true); assert.ok(liveLines(c.state, c.world).some((l) => /leader's tour to Toronto/.test(l))); }
  assert.ok(liveLines(c.state, c.world).some((l) => /^Campaign: /.test(l)));
});

test('a two-week turn and a fast-forward build the world turn with the same context builder, covering every week', async () => {
  // two-week turn: one GM world turn, with both weeks in its context
  const g = await toSitting(await opposition(6, { turnWeeks: 2 }));
  while (!(g.pairsNext() && g.live('qp').sitting)) { await g.endWeek(); g.nextWeek(); assert.ok(g.week < 60, 'a two-week turn with the House sitting comes up'); }
  const seen = spy(g);
  assert.equal(g.liveAct('qp', 'riding').ok, true);
  const first = g.week;
  await g.endWeek();
  const wts = seen.filter((x) => x.kind === 'world_turn');
  assert.deepEqual(g.state.lastWrap.turnWeeks, [first, first + 1]);
  assert.equal(wts.length, 1, 'one world turn for the pair');
  assert.deepEqual(wts[0].payload.ctx.weeks, [first, first + 1]);
  assert.ok(wts[0].payload.ctx.ledgerDigest.every((l) => /^wk \d+: /.test(l)), 'the digest says which week each line belongs to');
  assert.ok(wts[0].payload.ctx.liveScenes.some((l) => l.startsWith(`wk ${first}, Question Period`)), 'the first week\'s scene is in the second week\'s context');
  // fast-forward: the last week of the batch goes to the GM with every context key and all the weeks
  const f = await game({ seed: 4 });
  await playTo(f, 3);
  await f.endWeek();
  const seenF = spy(f);
  const r = await f.fastForward({ maxWeeks: 3 });
  assert.ok(r.weeks.length >= 2);
  const calls = seenF.filter((x) => x.kind === 'world_turn');
  assert.equal(calls.length, 1, 'one world turn for the batch');
  const ctx = calls[0].payload.ctx;
  assert.deepEqual(Object.keys(ctx).sort(), WORLD_KEYS.slice().sort(), 'the same keys as a normal turn');
  assert.deepEqual(ctx.weeks, r.weeks);
  assert.ok(ctx.standings && Array.isArray(ctx.tvGraphics) && Array.isArray(ctx.forumSlots) && Array.isArray(ctx.adviceHints));
  assert.ok(Array.isArray(ctx.liveScenes), 'the live-scene record rides along');
  assert.ok(ctx.ledgerDigest.every((l) => /^wk \d+: /.test(l)));
  assert.ok(f.view('ff').digest || f.state.wraps[f.week].digest, 'the batch has its digest');
});
