// Batch 8: a game of its own for each position. The staffer's and the organiser's own work every turn, for a named
// principal whose regard moves; the running files (a union's contract to a strike vote and a settlement in the feed,
// employers that match the sector); a quick-built mayor's council that persists and fights a municipal election.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld, ARCH } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { blankLife } from '../../engine/life.js';
import { regard } from '../../engine/npc.js';
import { UNION_SECTORS } from '../../engine/posfiles.js';

/** A game in a position outside the House, built with the builder's answers (life) the way the Builder makes them. */
export async function built(position, life = {}, extra = {}, seed = 9) {
  const world = await getWorld();
  const base = applyArchetype(world, ARCH);
  const choices = { ...base, position, ridingId: null, ridingDeferred: true, name: 'Morley Hatfield', life: { ...blankLife(seed), styled: 'mr', born: 1938, homeProv: 'ON', hometown: 'Kingston', ...life }, record: [], ...extra };
  const g = await newGame(world, choices, { seed, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}

for (const [position, job] of [['staffer', 'leader'], ['organiser', 'province']]) {
  test(`${position}: own work open every turn, done for a named principal whose regard moves`, async () => {
    const g = await built(position, { job });
    const s = g.state;
    const pr0 = g.office().files.principal;
    assert.ok(pr0?.id && pr0.name, `${position}: a named principal`);
    if (position === 'staffer') assert.equal(pr0.id, s.parties[s.player.party].leaderId, 'the leader\'s office works for the leader');
    const start = regard(s, g.world, pr0.id);
    let moved = false;
    for (let turn = 0; turn < 8; turn++) {
      const work = g.office().work;
      const open = work.filter((w) => w.available !== false);
      assert.ok(open.length >= 2, `${position}, week ${s.week}: own work is open (${work.map((w) => `${w.id}:${w.why || 'ok'}`).join(', ')})`);
      for (const w of open) assert.ok(w.options?.length >= 2 && w.options.every((o) => o.label && o.preview), `${position}: ${w.id} offers choices with previews`);
      const w = open[turn % open.length];
      const r = g.doWork(w.id, { option: w.options[turn % w.options.length].id });
      assert.equal(r.ok, true, `${position}: ${w.id}: ${r.error}`);
      assert.ok(r.text.length > 80, 'the work is told');
      if (Math.abs(regard(s, g.world, pr0.id) - start) > 0.5) moved = true;
      await g.endWeek(); g.nextWeek();
    }
    assert.ok(moved, `${position}: the principal's regard moved`);
    const bar = g.view('career');
    void bar;
    assert.ok(s.player.patrons?.[position === 'staffer' ? 'principal' : 'director'] != null, 'the principal\'s bar is kept');
  });
}
