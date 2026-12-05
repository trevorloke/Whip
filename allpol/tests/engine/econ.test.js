// The econ-sim.mjs port: the hands-off run matches the prototype to 0.05 points per series (ARCH §3 econ.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runHandsOff, annual } from '../../engine/econ.js';
import { run, annual as protoAnnual } from '../../design/calibration/econ-sim.mjs';
import { game, holdTo } from './_helpers.js';

test('hands-off quarterly path matches the prototype', () => {
  const a = runHandsOff(), b = run();
  assert.equal(a.length, b.length);
  let max = 0;
  for (let q = 0; q < a.length; q++) for (const k of Object.keys(b[q])) if (typeof b[q][k] === 'number' && typeof a[q][k] === 'number') max = Math.max(max, Math.abs(a[q][k] - b[q][k]));
  assert.ok(max <= 0.05, `max diff ${max}`);
  const A = annual(a), B = protoAnnual(b);
  for (const yr of Object.keys(B)) for (const k of Object.keys(B[yr])) if (typeof B[yr][k] === 'number') assert.ok(Math.abs(A[yr][k] - B[yr][k]) <= 0.05, `${yr} ${k}`);
});
test('weekly indicators exist and stay plausible through 1979', async () => {
  const g = await holdTo(await game(), 20);
  const e = g.state.economy.weekly;
  assert.ok(e.cpi > 5 && e.cpi < 15, `cpi ${e.cpi}`);
  assert.ok(e.unemployment > 5 && e.unemployment < 10);
  assert.ok(e.prime > 8 && e.prime < 20);
});
