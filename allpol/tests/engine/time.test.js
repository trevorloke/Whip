import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekStart, weekOf, weeksInHouseAt, isSitting } from '../../engine/time.js';
import { getWorld } from './_helpers.js';

test('calendar anchors', () => {
  assert.equal(weekStart(1), '1979-06-04');
  assert.equal(weekOf('1979-10-09'), 19);
  assert.equal(weekOf('1979-12-11'), 28);
  assert.equal(weekOf('1979-12-13'), 28);
  assert.equal(weeksInHouseAt(8), 8);
});
test('sitting weeks are 19–28 in 1979', async () => {
  const w = await getWorld();
  for (let n = 1; n <= 29; n++) assert.equal(isSitting(w, n), n >= 19 && n <= 28, `week ${n}`);
});
