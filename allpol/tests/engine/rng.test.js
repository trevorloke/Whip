import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rngFrom } from '../../engine/rng.js';

test('same seed and keys give the same sequence', () => {
  const a = rngFrom(42, 'x', 'y'), b = rngFrom(42, 'x', 'y');
  for (let i = 0; i < 50; i++) assert.equal(a.next(), b.next());
});
test('different key order gives an independent stream', () => {
  const a = rngFrom(42, 'x', 'y'), b = rngFrom(42, 'y', 'x');
  const sa = Array.from({ length: 10 }, () => a.next()), sb = Array.from({ length: 10 }, () => b.next());
  assert.notDeepEqual(sa, sb);
});
test('helpers stay in range', () => {
  const r = rngFrom(1, 'h');
  for (let i = 0; i < 500; i++) {
    const v = r.int(3, 7); assert.ok(v >= 3 && v <= 7 && Number.isInteger(v));
    const x = r.range(-2, 2); assert.ok(x >= -2 && x <= 2);
  }
});
