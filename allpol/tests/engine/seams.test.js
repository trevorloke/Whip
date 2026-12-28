// The seams of a turn (GAME-DIRECTION.md Appendix 3): one question separates the old rules and the new; every part of the
// state is made where it is missing; the new rules are called at seven places and at the end of the fortnight; and
// nothing at all is different in a game that plays by the old ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { game, asPosition, fortnights, getWorld, ARCH } from './_helpers.js';
import { newGame, importSave, loadGame, applyArchetype } from '../../engine/api.js';
import { checkInvariants } from '../../engine/state.js';
import { loadWorld, loadGameData, GAME_FILES } from '../../engine/data.js';
import { memoryStore, loadSlot } from '../../engine/save.js';
import { newWeek, place, ensureAll, begin, endOfFortnight } from '../../engine/steps.js';
import { fastForward, RECESS_STOPS } from '../../engine/forward.js';
import { act, actsOn, because, KEEP } from '../../engine/acts.js';
import * as word from '../../engine/word.js';
import { weekActs, weekDeeds } from '../../engine/deeds.js';
import { applyDelta, setBar } from '../../engine/effects.js';
import { repeatFactor } from '../../engine/activities.js';
import { careerRounds } from '../../engine/careers.js';
import { memberOf } from '../../engine/backbench.js';
import { WORD } from '../../engine/rules/asks.js';
import { level } from '../../engine/rules/level.js';
import { rulesFor, POSITIONS } from '../../engine/positions/index.js';
import { datesLine } from '../../engine/views.js';
import { BAGGAGE } from '../../engine/rules/creation.js';
import { blankLife } from '../../engine/life.js';
import { turnId } from '../../engine/morning.js';

const world = await getWorld();
const TWO = { settings: { turnWeeks: 2 } };
const copy = (x) => JSON.parse(JSON.stringify(x));
/** The parts that this batch added, and nothing else. */
const ADDED = ['count', 'desk', 'contests', 'acts'];
const without = (s) => { const o = copy(s); for (const k of ADDED) delete o[k]; delete o.settings.level; return o; };

// ------------------------------------------------------------------------------------------------ old rules
test('a game starts by the old rules unless it is told otherwise, and then nothing new runs in it', async () => {
  const g = await game({ seed: 3, ...TWO });
  const s = g.state;
  assert.equal(newWeek(s), false);
  assert.equal(s.player.claims, undefined);
  const parts = copy(Object.fromEntries(ADDED.map((k) => [k, s[k]])));
  const before = copy(s);
  for (let n = 1; n <= 7; n++) assert.equal(place(n, s, world, {}), null, `place ${n}`);
  endOfFortnight(s, world);
  assert.deepEqual(copy(s), before, 'the seams change nothing');
  for (let i = 0; i < 4; i++) { g.useSuggestion(); await g.endWeek(); g.nextWeek(); }
  assert.deepEqual(copy(Object.fromEntries(ADDED.map((k) => [k, g.state[k]]))), parts, 'and the new parts stand as they were made');
  assert.ok(!JSON.stringify(g.state.ledger).includes('"rule"'), 'no line of the ledger speaks of a rule');
  assert.ok(Object.values(g.state.ledger).flat().some((x) => x.reasons.some((r) => /Away in Ottawa|Memories fade|House duty done|At national caucus|No executive meeting/.test(r.reason || r.label || ''))) || JSON.stringify(g.state.ledger).match(/Away in Ottawa|Memories fade|House duty done|At national caucus|No executive meeting/), 'the old drifts still run');
});

test('a save from before the seams opens, keeps its player, its history and its friends, and plays on by the old rules', async () => {
  const bytes = readFileSync(new URL('../fixtures/saves/before-g1a.allpol', import.meta.url));
  const raw = await loadSlot({ get: async () => new Uint8Array(bytes) }, 'auto');
  for (const k of ADDED) assert.ok(!(k in raw), `the save has no ${k}`);
  const g = await importSave(world, new Uint8Array(bytes), { store: memoryStore(), gmMode: 'mock', mockOptions: { desk: true } });
  g.noAutosave = true;
  for (const k of ADDED) assert.ok(g.state[k], `${k} is made`);
  assert.equal(g.state.settings.level, 'normal');
  assert.equal(newWeek(g.state), false);
  assert.deepEqual(copy(g.state.player), raw.player, 'the player as he was');
  assert.deepEqual(copy(g.state.npcs), raw.npcs, 'everybody he knows');
  assert.deepEqual(copy(g.state.log), raw.log);
  const friend = Object.keys(g.state.npcs).find((k) => g.state.npcs[k].rel?.trust === 81);
  assert.ok(friend, 'the friend is there');
  assert.equal(g.state.player.promises.find((x) => x.id === 'pr_old').status, 'open');
  g.useSuggestion(); await g.endWeek(); g.nextWeek();
  assert.equal(g.state.player.promises.find((x) => x.id === 'pr_old').status, 'broken', 'a promise made before is judged as it always was');
  g.useSuggestion(); await g.endWeek();
  assert.deepEqual(g.invariants(), []);
  assert.equal(newWeek(g.state), false);
});

test('opening a game adds what is missing and touches nothing else, however often it is done', async () => {
  for (const rules of ['old', 'new']) {
    const g = await game({ seed: 5, rules, ...TWO });
    g.useSuggestion(); await g.endWeek(); g.nextWeek();
    const s = copy(g.state);
    for (const k of ADDED) delete s[k];
    delete s.settings.level;
    if (s.player.claims) s.player.claims = {};
    ensureAll(s, world);
    const once = copy(s);
    ensureAll(s, world);
    assert.deepEqual(copy(s), once, `${rules}: the second time changes nothing`);
    assert.deepEqual(without(s).npcs, without(g.state).npcs);
    assert.equal(!!s.player.claims, rules === 'new', 'opening a game never turns the new rules on');
  }
});

test('the seven places are called once each, in their order, and from nowhere but the turn and the continuity', () => {
  const read = (f) => readFileSync(new URL(`../../engine/${f}`, import.meta.url), 'utf8').replace(/^\s*(?:\/\/|\*).*$/gm, '');
  const called = (f) => [...read(f).matchAll(/\bplace\((\d)/g)].map((m) => +m[1]);
  assert.deepEqual(called('turn.js'), [1, 2, 5, 3, 4]);
  assert.deepEqual(called('continuity.js'), [6, 7]);
  const others = readdirSync(new URL('../../engine/', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js') && !['turn.js', 'continuity.js', 'steps.js'].includes(f));
  assert.deepEqual(others.filter((f) => /\bplace\(\d/.test(read(f))), []);
});

// ------------------------------------------------------------------------------------------------ the new rules
test('the new rules begin with the game: the same person, the same week, and a record of the claims', async () => {
  const a = await game({ seed: 11, ...TWO }), b = await game({ seed: 11, rules: 'new', ...TWO });
  assert.equal(newWeek(b.state), true);
  assert.equal(b.state.player.name, a.state.player.name);
  assert.deepEqual(copy(b.state.house), copy(a.state.house), 'the same House');
  assert.deepEqual(b.invariants(), []);
  const s = copy(a.state); begin(s, world);
  assert.equal(newWeek(s), true, 'a test, or the first desk, can turn them on');
});

test('the same seed and the same choices give the same game, by either rules, and the state is plain JSON', async () => {
  for (const rules of ['old', 'new']) {
    const run = async () => { const g = await game({ seed: 21, rules, ...TWO }); for (let i = 0; i < 4; i++) { g.useSuggestion(); await (rules === 'new' ? fortnights(g, 1) : g.endWeek().then(() => g.nextWeek())); } return g.state; };
    const a = await run(), b = await run();
    assert.deepEqual(copy(a), copy(b), rules);
    for (const k of ADDED) assert.deepEqual(copy(a[k]), a[k], `${rules}: nothing of ${k} is lost by saving it`);
  }
});

test('every position plays six fortnights by the new rules, and the state holds', async () => {
  for (const pos of POSITIONS) {
    const g = await asPosition(pos, 9, { rules: 'new', ...TWO });
    await fortnights(g, 6);
    assert.equal(g.week, 13, pos);
    assert.deepEqual(g.invariants(), [], pos);
  }
});

test('the old hours, drifts and hidden rounds stand still; what happens to the player still counts', async () => {
  const g = await game({ seed: 4, rules: 'new', ...TWO }), s = g.state, p = s.player;
  const bar = p.meters.local;
  assert.equal(applyDelta(s, { path: 'local', amount: 5, reason: 'Casework', source: 'hours', kind: 'hours' }), 0, 'hours pay nothing by themselves');
  assert.equal(applyDelta(s, { path: 'local', amount: -1, reason: 'Away in Ottawa', kind: 'drift' }), 0, 'and nothing drifts');
  assert.equal(p.meters.local, bar);
  assert.notEqual(applyDelta(s, { path: 'local', amount: -3, reason: 'The plant in town is closing', kind: 'event' }), 0, 'an event is an event');
  s.week = 5; p.repeatWindow.casework = [2, 3, 4];
  assert.equal(repeatFactor(s, 'casework'), 1, 'no hidden penalty for doing the same thing');
  assert.equal(place(3, s, world, {}).assign, false, 'nobody is put on a committee unasked');
  p.claims.assign = true;
  assert.equal(place(3, s, world, {}).assign, true);
  assert.equal(p.claims.assign, false, 'and it is done once');
  assert.deepEqual(place(4, s, world, {}), [], 'none of the old rounds');
  assert.equal(typeof careerRounds, 'function', 'which every other game still has');
  assert.throws(() => place(8, s, world, {}), /no place 8/);
});

test('a bar that is set, not moved, says why in the ledger of a new game, and nothing in an old one', async () => {
  for (const rules of ['old', 'new']) {
    const g = await game({ seed: 4, rules, ...TWO }), s = g.state;
    const n = copy(s.ledger[s.week] || []).length;
    setBar(s, 'association', 30, 'A new riding');
    assert.equal(s.player.association.health, 30);
    const line = (s.ledger[s.week] || []).flatMap((x) => x.reasons).find((r) => r.rule === 'setback');
    if (rules === 'new') assert.ok(line, 'the ledger names it'); else assert.equal((s.ledger[s.week] || []).length, n);
  }
});

test('whoever takes up the story after the player plays by the rules of that game, on a desk of his own', async () => {
  const heir = { name: 'Colette Arsenault', position: 'organiser', party: 'LIB', ridingDeferred: true, life: { ...blankLife(9), styled: 'mrs', born: 1940, homeProv: 'NB' } };
  for (const rules of ['old', 'new']) {
    const g = await game({ seed: 12, rules, ...TWO });
    const who = Object.keys(g.state.generated)[0];
    if (rules === 'new') { await fortnights(g, 1); act(g.state, who, { k: 'yes' }); g.state.count.word = 20; } else { g.useSuggestion(); await g.endWeek(); g.nextWeek(); }
    await g.succeed(heir);
    assert.equal(g.state.player.name, heir.name);
    assert.equal(newWeek(g.state), rules === 'new', rules);
    assert.deepEqual([g.state.acts, g.state.count.word], [{}, 50], 'what was done, and what a word was worth, was the other one\'s');
    assert.deepEqual(g.invariants(), []);
    if (rules === 'new') { assert.equal(g.state.desk.opened, g.week); await fortnights(g, 2); assert.deepEqual(g.invariants(), []); }
  }
});

// ------------------------------------------------------------------------------------------------ the fortnight
test('a fortnight is two weeks, whatever falls inside it: one end, one morning, one review of both weeks', async () => {
  const g = await game({ seed: 7, rules: 'new', ...TWO });
  for (let i = 0; i < 5; i++) {
    const w = g.week;
    g.useSuggestion();
    let page = await g.endFortnight();
    while (page.pause) page = await g.endFortnight();
    assert.equal(g.state.phase, 'wrap');
    assert.equal(g.week, w + 1);
    assert.deepEqual(g.state.lastWrap.turnWeeks, [w, w + 1]);
    for (const k of ['when', 'story', 'first', 'did', 'loss', 'back', 'bet', 'news', 'more']) assert.ok(k in page, `the morning has ${k}`);
    assert.equal(g.state.desk.half, null);
    assert.equal(g.state.desk.opened, w + 2, 'the next desk is dealt at the end of this one');
    g.nextWeek();
    assert.equal(g.week, w + 2);
  }
});

test('something from the past that surfaces in the first week no longer cuts the turn, and is in the paper at the end of it', async () => {
  const g = await game({ seed: 7, rules: 'new', ...TWO }), s = g.state, week = g.week;
  const id = Object.keys(BAGGAGE).find((k) => BAGGAGE[k].exposure != null);
  s.player.liabilities = [{ id, severity: 'major', exposure: 100, storyletsSeen: [30, 60], surfaced: false }]; s.player.protectedUntil = 0;
  g.useSuggestion();
  let page = await g.endFortnight(); while (page.pause) page = await g.endFortnight();
  assert.ok(g.state.log.some((l) => l.week === week && l.type === 'baggage_surfaced'), 'it surfaced in the first week');
  assert.equal(g.week, week + 1);
  assert.match(JSON.stringify(g.state.press.feed[g.week].pages), /about the past|PAST CATCHES UP/);
});

/** A fortnight whose second week holds a day the player has a part in: a vote of confidence on the paper. */
async function stopsInside() {
  const g = await game({ seed: 7, rules: 'new', ...TWO }), week = g.week;
  g.state.house.pendingVotes.push({ id: 'v_test', week: week + 1, day: 3, motion: 'That this House has no confidence in the government', confidence: true });
  g.useSuggestion();
  return { g, week, plan: g.state.player.hours.plan.map((a) => a.activityId) };
}
test('a fortnight stops in its middle for a day that is the player\'s own, keeps the diary, and goes on when it is over', async () => {
  const { g, week, plan } = await stopsInside();
  const stop = await g.endFortnight();
  assert.equal(stop.kind, 'day'); assert.ok(stop.pause); assert.match(stop.line, /confidence/); assert.equal(stop.week, week + 1);
  assert.deepEqual([g.week, g.state.phase], [week + 1, 'open'], 'the first week is written, the second is open');
  assert.deepEqual(g.paused(), stop, 'whoever opens the game here can ask what it waits for');
  assert.equal(g.desk().when.line, '4 to 17 June 1979', 'it is still the same fortnight');
  assert.ok(g.state.player.hours.plan.length && g.state.player.hours.plan.every((a) => plan.includes(a.activityId)), 'the diary stays as it was pencilled');
  assert.ok(!g.canFastForward?.());
  const page = await g.endFortnight();
  assert.ok(!page.pause, 'the day is shown once');
  assert.deepEqual(g.state.lastWrap.turnWeeks, [week, week + 1], 'one fortnight, one review');
  assert.equal(g.paused(), null);
  g.nextWeek();
  assert.equal(g.week, week + 2);
});

test('a fortnight that stands still in its middle is saved, and goes on from there when it is opened again', async () => {
  const { g, week } = await stopsInside();
  g.noAutosave = false;
  const stop = await g.endFortnight();
  const back = await loadGame(world, 'auto', { store: g.store, gmMode: 'mock', mockOptions: { desk: true } });
  assert.deepEqual([back.week, back.state.phase], [week + 1, 'open']);
  assert.deepEqual(back.paused(), stop);
  back.noAutosave = g.noAutosave = true;
  assert.ok(!(await back.endFortnight()).pause);
  await g.endFortnight();
  assert.deepEqual(copy(back.state.lastWrap.turnWeeks), [week, week + 1]);
  assert.deepEqual(copy(back.state.player), copy(g.state.player), 'the same game as the one that was never closed');
});

test('nothing is saved while a fortnight is being written', async () => {
  const g = await game({ seed: 7, rules: 'new', ...TWO }), kept = [];
  g.noAutosave = false;
  const put = g.store.put.bind(g.store);
  g.store.put = async (slot, bytes, info) => { kept.push(await loadSlot({ get: async () => bytes }, 'auto')); return put(slot, bytes, info); };
  g.useSuggestion();
  await g.endFortnight({ onProgress: () => { g.flushAutosave(true); } });
  for (const s of kept) assert.ok(s.phase === 'wrap' ? s.lastWrap.turnWeeks?.length === 2 : s.week === 1, `never half of one (${s.week} ${s.phase})`);
  assert.equal(kept.at(-1).phase, 'wrap');
});

test('a game with the old rules has the same buttons: the fortnight ends as its week always did', async () => {
  const g = await game({ seed: 7, ...TWO });
  g.useSuggestion();
  const page = await g.endFortnight();
  assert.ok(page.when.line);
  assert.equal(g.state.phase, 'wrap');
  assert.equal(newWeek(g.state), false);
});

// ------------------------------------------------------------------------------------------------ what the screens ask
test('every question of the desk and the count has an answer, and one that no batch has built yet says so and moves nothing', async () => {
  for (const rules of ['old', 'new']) {
    const g = await game({ seed: 7, rules, ...TWO });
    const before = copy(g.state);
    for (const r of [g.answer('ask:x', 'yes'), g.takeFolder('karen'), g.countMove('vote:x', 'npc_x', { k: 'reason', kind: 'riding' }), g.countNight('vote:x'), g.declare('vote:x', 'side'), g.lastCall('no'), g.settleWord('wd_x', 'keep')]) {
      assert.equal(r.ok, false); assert.match(r.error, /^[A-Z].+\.$/, 'in words a player can read');
    }
    assert.equal(g.count('vote:x'), null); assert.equal(g.bells('vote:x'), null);
    assert.deepEqual(g.rooms(), []); assert.equal(g.room('lobby'), null);
    assert.deepEqual(copy(g.state), before);
  }
});

test('the desk is the shape that its screen was built for', async () => {
  const g = await game({ seed: 7, rules: 'new', ...TWO });
  const d = g.desk();
  const want = JSON.parse(readFileSync(new URL('../fixtures/game/sheet.json', import.meta.url), 'utf8'));
  for (const k of Object.keys(want)) assert.ok(k in d, k);
  for (const k of Object.keys(want.diary)) assert.ok(k in d.diary, `diary.${k}`);
  assert.equal(d.when.line, '4 to 17 June 1979');
  assert.equal(d.when.from, '4 June 1979');
  assert.equal(d.you.name, g.state.player.name);
  assert.equal(d.diary.open, 2 * g.state.player.hours.budget);
  assert.deepEqual([d.six, d.folders, d.plates, d.owed], [[], [], [], []]);
  assert.equal(datesLine(31), '31 December 1979 to 13 January 1980');
  assert.equal(datesLine(4), '25 June to 8 July 1979');
  assert.ok(!('six' in g.view('desk')), 'and the old desk is the old desk');
  const m = JSON.parse(readFileSync(new URL('../fixtures/game/morning.json', import.meta.url), 'utf8'));
  g.useSuggestion(); const page = await g.endFortnight();
  for (const k of Object.keys(m)) assert.ok(k in page, `morning.${k}`);
  assert.equal(page.when.line, 'Monday 18 June 1979');
  g.nextWeek();
  assert.equal(g.morning().when.line, page.when.line, 'the page of a turn keeps its date when it is read again from the next desk');
});

test('the end of a fortnight that is pressed twice ends one fortnight, and the game master is asked once', async () => {
  const start = async () => { const g = await game({ seed: 7, rules: 'new', ...TWO }); g.noAutosave = false; g.useSuggestion(); return g; };
  const one = await start(); await one.endFortnight();
  for (const later of [0, 1, 2, 3, 6, 12]) {
    const g = await start(), call = g.gm.call.bind(g.gm); let asked = 0;
    g.gm.call = (...a) => { asked++; return call(...a); };
    const first = g.endFortnight(); for (let i = 0; i < later; i++) await Promise.resolve();
    assert.deepEqual(await g.endFortnight(), await first, `the second press, ${later} steps later, is answered by the same morning`);
    assert.equal(asked, 1);
    assert.deepEqual(copy(g.state), copy(one.state));
    await assert.rejects(g.endFortnight(), /wrap/, 'and once it is over there is nothing left to end');
  }
});

test('a Question Period in the second week belongs to the fortnight, whatever else falls in it', async () => {
  const g = await game({ seed: 7, rules: 'new', ...TWO }), s = g.state;
  // a deadline cut the old turn to one week, and next week's question waited for a turn of its own; this one runs on
  s.arcs.a_test = { id: 'a_test', status: 'open', title: 'The dry dock', deadlineWeek: s.week + 1, stages: [], quality: [] };
  assert.equal(g.runsOn(), true);
  assert.equal(g.pairsNext(), false, 'as the old turn has it');
  const { g: h } = await stopsInside();
  await h.endFortnight();
  assert.ok(h.paused()); assert.equal(h.runsOn(), false, 'in the middle, only the week that is left');
});

test('better words are laid down only while their own turn is on the page', async () => {
  const g = await game({ seed: 7, rules: 'new', ...TWO });
  g.useSuggestion(); await g.endFortnight();
  const id = turnId(g.state);
  assert.equal(g.words('t99', { story: 'Late.' }), false);
  assert.equal(g.words(id, { story: '' }), false, 'nothing is not better');
  assert.equal(g.words(id, { story: 'It rained on the Hill.' }), true);
  assert.equal(g.state.lastWrap.words.story, 'It rained on the Hill.');
  g.nextWeek(); g.useSuggestion(); await g.endFortnight();
  assert.equal(g.words(id, { story: 'Too late.' }), false);
});

// ------------------------------------------------------------------------------------------------ what was done to whom
test('what the player did to somebody is kept with its week, the last twelve, and says why', async () => {
  const old = await game({ seed: 7 });
  const who = Object.keys(old.state.generated)[0];
  assert.equal(act(old.state, who, { k: 'yes', n: 'the dry dock' }), null, 'no other game keeps the list');
  const g = await game({ seed: 7, rules: 'new' }), s = g.state;
  assert.equal(because(s, who), null, 'nobody says because when there is nothing');
  act(s, who, { k: 'yes', n: 'the dry dock.', ref: 'ask:1' });
  assert.equal(act(s, who, { k: 'yes', n: 'the dry dock', ref: 'ask:1' }), null, 'one act is one act');
  s.week += 3;
  act(s, who, { k: 'no', n: 'his picture in the hall', ref: 'ask:2' });
  assert.match(because(s, who).line, /^you told \w+ no about his picture in the hall$/);
  assert.match(because(s, who, { ref: 'ask:1' }).line, /^you said yes to \w+ about the dry dock, in the week of 4 June$/);
  assert.equal(because(s, who, 'kept'), null);
  assert.equal(act(s, who, { k: 'admired' }), null, 'a kind that nobody has a sentence for');
  assert.equal(act(s, s.player.id, { k: 'yes' }), null);
  for (let i = 0; i < 20; i++) act(s, who, { k: 'talk', ref: `t${i}` });
  assert.equal(actsOn(s, who).length, KEEP);
});

test('a deed that answers something the player did carries it, and its reason comes from the list', async () => {
  const g = await game({ seed: 7, rules: 'new' }), s = g.state;
  const to = Object.keys(s.generated)[0];
  s.player.promises.push({ id: 'pr_1', to, text: 'Raise the harbour in caucus', made: s.week, due: s.week, status: 'broken', closedWeek: s.week });
  const week = { promises: [{ kind: 'broken', id: 'pr_1' }], lapsed: [] };
  weekActs(s, week);
  assert.deepEqual(actsOn(s, to).map((x) => [x.k, x.ref]), [['broken', 'pr_1']]);
  const d = weekDeeds(s, world, { ...week, moves: [], heard: [], pages: [] }).find((x) => x.id === to);
  assert.equal(d.act.k, 'broken');
  assert.equal(d.act.ref, 'pr_1');
  assert.ok(!('ref' in d));
  const t = g.openThread({ npcId: to, channel: 'phone', topic: 'the harbour' });
  await g.sendMessage(t.threadId, 'I am sorry about the harbour. I should have raised it.');
  assert.deepEqual(actsOn(s, to).map((x) => x.k), ['broken', 'talk'], 'and a talk is something the player did');
});

// ------------------------------------------------------------------------------------------------ the book of words
test('a word given takes no hours today, falls due on a real day two fortnights on, and is judged by its own book', async () => {
  const g = await game({ seed: 7, rules: 'new' }), s = g.state, to = Object.keys(s.generated)[0];
  const rel = s.npcs[to].rel, trust = rel.trust, free = g.view('desk').hours.free;
  const x = word.give(s, world, { to, text: 'a day at the dry dock', claim: 'riding', hours: 12 });
  assert.equal(x.due - s.week >= WORD.weeks && x.due - s.week <= WORD.weeks + 1, true);
  assert.ok(word.dayExists(s, world, x.due, x.day));
  assert.equal(g.view('desk').hours.free, free);
  assert.equal(rel.trust, trust + WORD.given);
  assert.match(g.desk().owed[0], /a day at the dry dock, on /);
  assert.equal(g.settleWord(x.id, 'sing').ok, false);
  // it is not one of the old kind: conversations.js leaves it alone, and nothing is taken for it without an answer
  s.week = x.due;
  assert.deepEqual(word.due(s, world).map((y) => y.id), [x.id]);
  assert.equal(g.settleWord(x.id, 'later').ok, true);
  word.openTurn(s, world);
  assert.equal(x.status, 'open'); assert.ok(x.due > s.week + 3); assert.equal(rel.trust, trust + WORD.moved.trust);
  assert.equal(g.settleWord(x.id, 'later').ok, false, 'once');
  s.week = x.due;
  g.settleWord(x.id, 'keep');
  word.openTurn(s, world);
  assert.equal(x.status, 'open', 'the day comes first');
  word.closeTurn(s, world);
  assert.equal(x.status, 'kept');
  assert.equal(rel.trust, Math.min(100, trust + WORD.moved.trust + WORD.kept.trust));
  assert.equal(s.count.word, 50 + WORD.kept.word);
  assert.deepEqual(actsOn(s, to).map((y) => y.k), ['word', 'moved', 'kept']);
});

test('a word that nobody answers is broken, costs everybody who shares his claim, and shuts his door', async () => {
  const g = await game({ seed: 7, rules: 'new' }), s = g.state, [to, mate, other] = Object.keys(s.generated);
  for (const [id, claim] of [[to, 'riding'], [mate, 'riding'], [other, 'press']]) s.desk.twelve.push({ id, claim });
  const t = (id) => s.npcs[id]?.rel.trust ?? 50;
  const was = [to, mate, other].map(t);
  const x = word.give(s, world, { to, text: 'a day at the dry dock', claim: 'riding' });
  s.week = x.due;
  word.closeTurn(s, world);
  assert.equal(x.status, 'broken');
  assert.deepEqual([to, mate, other].map((id, i) => t(id) - was[i]), [WORD.broken.trust, WORD.broken.claim, 0]);
  assert.equal(s.count.word, 50 + WORD.broken.word);
  assert.equal(s.count.shut[to], s.week + WORD.broken.shut);
  assert.equal(word.settle(s, world, x.id, 'kept'), null, 'what is closed is closed');
});

test('a word given to somebody who dies before its day lapses, and costs nothing', async () => {
  const g = await game({ seed: 7, rules: 'new' }), s = g.state, [to, other] = Object.keys(s.generated);
  s.desk.twelve = [{ id: to, claim: 'riding' }, { id: other, claim: 'riding' }];
  const x = word.give(s, world, { to, text: 'a day at the dry dock', claim: 'riding', hours: 12 }), trust = s.npcs[other].rel.trust;
  s.npcs[to].status = 'dead'; s.generated[to].status = 'dead';
  word.openTurn(s, world);
  assert.equal(x.status, 'lapsed', 'nobody is owed a day that he will not see');
  s.week = x.due; word.closeTurn(s, world);
  assert.deepEqual([x.status, s.count.word, s.count.shut, s.npcs[other].rel.trust], ['lapsed', 50, {}, trust]);
  assert.deepEqual(g.desk().owed, []);
});

test('a word that needs the House falls due on a day the House sits; about half the time the day is already taken', async () => {
  const g = await game({ seed: 7, rules: 'new' }), s = g.state, to = Object.keys(s.generated)[0];
  s.desk.marked = [{ week: s.week + 4, day: 2 }];
  let clash = 0;
  for (let i = 0; i < 200; i++) {
    const d = word.dayFor(s, world, { key: `k${i}`, to });
    if (d.week === s.week + 4 && d.day === 2) clash++;
    const h = word.dayFor(s, world, { key: `k${i}`, to, house: true });
    assert.ok(word.dayExists(s, world, h.week, h.day, true), `week ${h.week}, day ${h.day}`);
  }
  assert.ok(clash > 75 && clash < 125, `${clash} of 200`);
});

// ------------------------------------------------------------------------------------------------ running on
test('running on takes its limit, its stops and its keeper as arguments; the old button still means what it meant', async () => {
  const g = await game({ seed: 7, rules: 'new', ...TWO });
  g.useSuggestion(); await g.endFortnight();
  const from = g.week;
  const r = await fastForward(copy(g.state), world, { weeks: 4, gm: g.gm, stops: [] });
  assert.deepEqual(r.weeks, [from + 1, from + 2, from + 3, from + 4]);
  assert.equal(r.stopReason, null);
  assert.deepEqual(checkInvariants(r.state, world), []);
  const held = await fastForward(copy(g.state), world, { weeks: 4, gm: g.gm, stops: [(s, w, k) => (k === from + 3 ? { kind: 'test', text: 'Somebody is at the door.' } : null)], keeper: null });
  assert.deepEqual(held.weeks, [from + 1, from + 2]);
  assert.equal(held.stopReason.text, 'Somebody is at the door.');
  assert.equal(RECESS_STOPS.length, 4);
  const f = await g.forward({ to: from + 2, keeper: 'office' });
  assert.ok(f.weeks.length <= 2);
});

// ------------------------------------------------------------------------------------------------ data, level, positions
test('the files of the new rules come with a game that needs them; one that is absent is empty', async () => {
  const w = await loadWorld();
  assert.equal(w.game.loaded, false);
  assert.deepEqual(w.game.matters, []);
  await newGame(w, applyArchetype(w, ARCH), { seed: 1, gmMode: 'mock', store: memoryStore() });
  assert.equal(w.game.loaded, false, 'a game by the old rules asks for none of them');
  await newGame(w, applyArchetype(w, ARCH), { seed: 1, gmMode: 'mock', store: memoryStore(), rules: 'new' });
  assert.equal(w.game.loaded, true);
  assert.ok(Array.isArray(w.game.markedDays) && Array.isArray(w.game.keepSeats));
  const x = await loadWorld();
  const none = await loadGameData(x, { raw: Object.fromEntries(Object.values(GAME_FILES).map((f) => [f, null])) });
  assert.deepEqual([none.matters, none.keepSeats, none.markedDays, none.voices, none.opening], [[], [], [], {}, {}]);
  assert.equal(none.missing.length, Object.keys(GAME_FILES).length);
  const y = await loadWorld();
  const some = await loadGameData(y, { raw: { 'matters/index.json': { files: ['a.json', 'gone.json'], things: 'things.json' }, 'matters/a.json': [{ id: 'm1' }], 'matters/gone.json': null, 'matters/things.json': { things: { wharf: {} } } } });
  assert.deepEqual(some.matters, [{ id: 'm1' }]);
  assert.deepEqual(some.things, { wharf: {} });
  assert.ok(some.missing.includes('matters/gone.json'));
});

test('a game is normal until somebody says otherwise', async () => {
  const g = await game({ seed: 7 });
  assert.equal(level(g.state), 'normal');
  g.state.settings.level = 'hard'; assert.equal(level(g.state), 'hard');
  g.state.settings.level = 'brutal'; assert.equal(level(g.state), 'normal');
  assert.equal(level({}), 'normal');
});

test('the eleven positions answer in one shape, and the riding\'s member is asked for in one place', async () => {
  const shape = Object.keys(rulesFor('mp')).sort();
  for (const p of POSITIONS) assert.deepEqual(Object.keys(rulesFor(p)).sort(), shape, p);
  assert.equal(rulesFor('mp').chairs.reduce((n, x) => n + x.n, 0), 12);
  assert.equal(rulesFor('mp').five.length, 5);
  assert.equal(Object.keys(rulesFor('mp').words).length, 7);
  const g = await game({ seed: 7 });
  const mine = memberOf(g.state, world, g.state.player.ridingId);
  assert.equal(mine.id, g.state.player.id);
  const other = world.ridings.find((r) => r.id !== g.state.player.ridingId && r.mpNpcId);
  assert.ok(memberOf(g.state, world, other.id).name);
  assert.equal(memberOf(g.state, world, 'nowhere'), null);
});
