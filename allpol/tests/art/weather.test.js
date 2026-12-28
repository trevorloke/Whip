// Rain and snow (ui/kit/weather.js): never more than 120 of them, always inside the shot, and falling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOST, field, step, createWeather } from '../../ui/kit/weather.js';

const dice = (n = 7) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };

test('a sky holds at most 120 flakes or drops, and a phone fewer', () => {
  assert.equal(MOST, 120);
  for (const kind of ['snow', 'rain']) {
    assert.equal(field(kind, 1920, 1080, dice()).length, MOST);
    const small = field(kind, 390, 219, dice()).length;
    assert.ok(small > 10 && small < 40, `${kind}: ${small}`);
  }
});

test('a minute of either: everything stays over the shot, and what leaves at the bottom comes in at the top', () => {
  for (const kind of ['snow', 'rain']) {
    const rnd = dice(), sky = { kind, w: 390, h: 219, bits: field(kind, 390, 219, rnd) };
    let back = 0;
    for (let i = 0; i < 1800; i++) {
      const was = sky.bits.map((b) => b.y);
      step(sky, 1 / 30, rnd);
      sky.bits.forEach((b, k) => { if (b.y < was[k]) back++; assert.ok(b.y > -61 && b.y < 219 + 50 && b.x > -80 && b.x < 390 + 61, `${kind} ${JSON.stringify(b)}`); });
    }
    assert.ok(back > sky.bits.length, `${kind}: ${back} came round`);
  }
});

test('a browser that cannot hand a canvas to a worker draws on the page itself, and stops when told', async () => {
  let cleared = 0, drawn = 0;
  const ctx = { clearRect: () => { cleared++; }, beginPath() {}, arc() {}, fill: () => { drawn++; }, moveTo() {}, lineTo() {}, stroke() {} };
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  const say = createWeather(canvas);
  say({ kind: 'snow', w: 390, h: 219, rest: true });
  assert.deepEqual([canvas.width, canvas.height], [390, 219]);
  const one = drawn; assert.ok(one > 10, 'one picture');
  await new Promise((r) => setTimeout(r, 90)); assert.equal(drawn, one, 'at rest it stands');
  say({ kind: 'snow', w: 390, h: 219, rest: false });
  await new Promise((r) => setTimeout(r, 120)); assert.ok(drawn > one, 'and falls');
  say({ kind: null }); const last = drawn; assert.ok(cleared > 1);
  await new Promise((r) => setTimeout(r, 90)); assert.equal(drawn, last, 'and stops');
});
