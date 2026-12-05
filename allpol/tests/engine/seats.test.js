import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { projectAll, replay1980 } from '../../engine/seats.js';

test('zero swing returns the 1979 winners', async () => {
  const w = await getWorld();
  const targets = Object.fromEntries(Object.entries(w.regionVote1979).map(([k, v]) => [k, v]));
  const r = projectAll(null, w, targets, { noise: false });
  const miss = w.ridings.filter((x) => r.byRiding[x.id].winner !== x.winner1979);
  assert.equal(miss.length, 0, miss.map((x) => x.id).join(','));
});
test('the 1980 replay lands within ±5 seats per party (noise off, then averaged over 50 seeds)', async () => {
  const w = await getWorld();
  const exp = { LIB: 147, PC: 103, NDP: 32 };
  const off = replay1980(w, { noise: false });
  for (const [k, v] of Object.entries(exp)) assert.ok(Math.abs((off.seats[k] || 0) - v) <= 5, `noise off ${k} ${off.seats[k]}`);
  assert.equal(off.seats.SC || 0, 0);
  const avg = {};
  for (let i = 1; i <= 50; i++) { const r = replay1980(w, { noise: true, seed: i }); for (const k of Object.keys(exp)) avg[k] = (avg[k] || 0) + (r.seats[k] || 0) / 50; }
  for (const [k, v] of Object.entries(exp)) assert.ok(Math.abs(avg[k] - v) <= 5, `avg ${k} ${avg[k]}`);
});
