// The persona harness runs end to end through the Game API (a smoke version of `npm run sim:ci`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { runOne, summarize } from '../../sim/run.js';

test('persona sims run and report the gates', async () => {
  const world = await getWorld();
  const opts = { runs: 2, to: 29, seed: 3, cont: false };
  const by = {};
  for (const p of ['grinder', 'loyalist', 'idle']) { by[p] = []; for (let i = 0; i < opts.runs; i++) by[p].push(await runOne(world, p, i, opts)); }
  const rep = summarize(by, opts);
  for (const p of Object.keys(by)) {
    assert.equal(rep.personas[p].feedFailures, 0, `${p} feed`);
    assert.equal(rep.personas[p].invariantFailures, 0, `${p} invariants`);
  }
  assert.equal(rep.personas.idle.pctPromoted, 0);
  assert.ok(rep.personas.grinder.medianOfMedianNet > 0);
});
