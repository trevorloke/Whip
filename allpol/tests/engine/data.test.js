import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { ridingIds, personKind, PARTIES } from '../../engine/ids.js';

test('282 ridings with the 1979 province counts', async () => {
  const w = await getWorld();
  assert.equal(w.ridings.length, 282);
  const by = {};
  for (const r of w.ridings) by[r.prov] = (by[r.prov] || 0) + 1;
  assert.deepEqual(by, { NL: 7, PE: 4, NS: 11, NB: 10, QC: 75, ON: 95, MB: 14, SK: 14, AB: 21, BC: 28, YT: 1, NT: 2 });
});
test('1979 winners: PC 136, LIB 114, NDP 26, SC 6', async () => {
  const w = await getWorld();
  const by = {};
  for (const r of w.ridings) by[r.winner1979] = (by[r.winner1979] || 0) + 1;
  assert.deepEqual({ PC: by.PC, LIB: by.LIB, NDP: by.NDP, SC: by.SC }, { PC: 136, LIB: 114, NDP: 26, SC: 6 });
});
test('base shares sum to 1 per riding', async () => {
  const w = await getWorld();
  for (const r of w.ridings) {
    const s = Object.values(r.baseShares).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(s - 1) < 0.002, `${r.id} sums to ${s}`);
  }
});
test('ids: 282 unique riding ids; winners have unique real ids; party ids known', async () => {
  const w = await getWorld();
  const recs = w.ridings.map((r) => ({ provinceCode: r.prov, name: r.name, id: r.id }));
  const ids = ridingIds(recs);
  assert.equal(new Set(ids.values()).size, 282);
  for (const r of recs) assert.equal(ids.get(r), r.id, `${r.name} keeps its id`);
  const mps = w.ridings.map((r) => r.mpNpcId).filter(Boolean);
  assert.equal(new Set(mps).size, mps.length);
  for (const id of mps) assert.equal(personKind(id), 'real');
  for (const r of w.ridings) assert.ok(PARTIES.includes(r.winner1979));
});
