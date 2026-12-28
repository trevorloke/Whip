// A two-week turn is written in two parts: the desk's words, whole, and then the game master's, for which the player may
// wait a minute. A page that is closed or reloaded in the middle comes back to the desk as it stood, with the plan, or to
// the finished turn. A save never holds a turn of which only the first week is done.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, newGame, loadGame, applyArchetype } from '../../engine/api.js';
import { memoryStore, loadSlot } from '../../engine/save.js';

const world = await loadWorld();
/** A game at its first desk whose game master does not answer the end of a turn until answer() is called; kept: every save. */
async function waitingGame() {
  const store = memoryStore(), kept = [], put = store.put.bind(store);
  store.put = async (slot, bytes, info) => { kept.push(bytes); return put(slot, bytes, info); };
  const g = await newGame(world, applyArchetype(world, 'pc_peterborough_teacher'), { seed: 8, gmMode: 'desk', store });
  let answer, asked;
  const reached = new Promise((r) => { asked = r; });
  const held = new Promise((r) => { answer = r; });
  const call = g.gm.call.bind(g.gm);
  g.gm.call = async (kind, ...rest) => { if (kind === 'world_turn') { asked(); await held; } return call(kind, ...rest); };
  g.autosaveMs = 5;
  return { g, store, kept, reached, answer };
}
const later = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** Wait for the save itself, not for a time: on a busy machine a save of 5 ms takes far longer. */
const saved = async (store) => { for (let i = 0; i < 500 && !(await store.get('auto')); i++) await later(10); };
const reopened = (store) => loadGame(world, 'auto', { store, gmMode: 'desk' });
const inside = async (bytes) => { const s = await loadSlot({ get: async () => bytes }, 'auto'); return { week: s.week, phase: s.phase, plan: s.player.hours.plan, weeks: s.lastWrap?.turnWeeks || null }; };

test('a page closed while a turn is written comes back to the desk as it stood or to the finished turn, never to half of one', async () => {
  const { g, store, kept, reached, answer } = await waitingGame();
  const week = g.state.week;
  const plan = g.view('desk').hours.suggested.slice(0, 2).map((a) => ({ activityId: a.activityId, hours: a.hours }));
  assert.ok(g.setPlan(plan).ok && plan.length, 'a plan');   // its save is still waiting when the turn ends
  assert.ok(g.pairsNext(), 'the turn covers two weeks');
  kept.length = 0;
  const end = g.endWeek({ onProgress: () => { g.flushAutosave(true); } });   // the page is hidden again and again
  await reached;
  await later(30);                                // longer than any waiting save
  await g.flushAutosave();
  await g.flushAutosave(true);
  const saves = await Promise.all(kept.map(inside));
  const done = saves.findIndex((s) => s.phase === 'wrap');
  assert.ok(done > 0, `the desk is saved first and the finished turn before the game master is asked (${saves.map((s) => `${s.week} ${s.phase}`).join(', ')})`);
  for (const s of saves.slice(0, done)) assert.deepEqual([s.week, s.phase, s.plan], [week, 'open', plan], 'the desk as it stood, with the plan');
  for (const s of saves.slice(done)) assert.deepEqual([s.week, s.phase, s.weeks], [week + 1, 'wrap', [week, week + 1]], 'both weeks, with their review');
  const back = await reopened(store);
  assert.equal(back.state.lastWrap.source, 'desk', 'in the desk\'s words');
  back.nextWeek();
  assert.deepEqual([back.state.week, back.state.phase], [week + 2, 'open'], 'and the game goes on from there');
  // and the page that stayed open is saved when the game master has answered
  answer();
  await end;
  const whole = await reopened(store);
  assert.equal(whole.state.phase, 'wrap');
  assert.deepEqual(whole.state.lastWrap.turnWeeks, [week, week + 1]);
});

test('a turn that breaks off leaves saving on: the next change at the desk is kept', async () => {
  const { g, store } = await waitingGame();
  await assert.rejects(g.endWeek({ onProgress: () => { throw new Error('broken on purpose'); } }), /broken on purpose/);
  assert.equal(g.midTurn, false);
  g.changed();
  await saved(store);
  const back = await reopened(store);
  assert.equal(back.state.week, g.state.week);
});

test('a game master who breaks down leaves the finished turn', async () => {
  const { g, store } = await waitingGame();
  g.gm.call = async (kind) => { throw new Error(`broken on purpose: ${kind}`); };
  const week = g.state.week;
  await g.endWeek();
  assert.equal(g.midTurn, false);
  const back = await reopened(store);
  assert.deepEqual([back.state.phase, back.state.lastWrap.turnWeeks, back.state.lastWrap.source], ['wrap', [week, week + 1], 'desk']);
});
