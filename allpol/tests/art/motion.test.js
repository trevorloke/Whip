// Motion rules (style bible 9) in Node: once() per event, the four sunburst moments, the 8-item cascade cap, and the
// CSS tokens mirroring the JS durations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { once, resetOnce, MOTION, BURST_MOMENTS, motionReduced } from '../../ui/kit/motion.js';
import { cascade, setMotion, EASE, THUMP } from '../../art/anim.js';

test('once(key) is true the first time and false after; reset forgets', () => {
  resetOnce();
  assert.equal(once('night:1'), true);
  assert.equal(once('night:1'), false);
  assert.equal(once('night:2'), true);
  assert.equal(once(''), false);
  resetOnce();
  assert.equal(once('night:1'), true);
});

test('the sunburst is kept for four moments; durations follow the style bible', () => {
  assert.deepEqual([...BURST_MOMENTS].sort(), ['declared', 'fallen', 'leader', 'sworn']);
  assert.equal(MOTION.burst, 1200);
  assert.equal(MOTION.page, 160);
  assert.equal(MOTION.sheet, 160);
  assert.equal(MOTION.stamp, 140);
  assert.equal(MOTION.bar, 600);
  assert.equal(MOTION.flap, 60);
  assert.equal(MOTION.staggerMax, 8);
  assert.equal(EASE, MOTION.ease);
  assert.equal(THUMP, MOTION.thump);
  assert.equal(typeof motionReduced(), 'boolean');
});

test('motion.css carries the same tokens, keeps the burst out of the way and stops the loops', () => {
  const css = readFileSync(new URL('../../ui/styles/motion.css', import.meta.url), 'utf8');
  for (const [name, ms] of [['--m-page', 160], ['--m-sheet', 160], ['--m-stamp', 140], ['--m-bar', 600], ['--m-flap', 60], ['--m-burst', 1200]]) assert.match(css, new RegExp(`${name}: ${ms}ms`));
  assert.match(css, /\.ui-burst, \.ui-burst \* \{ pointer-events: none !important/);
  assert.match(css, /\.ui-hero-rays, \.ui-title-rays \{ animation: none; \}/);
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('ui/styles/motion.css') > html.indexOf('ui/styles/desk.css'), 'motion.css is loaded last');
});

test('cascade staggers at most eight items, then the rest arrive together', async () => {
  setMotion('full');
  const started = [];
  const t0 = Date.now();
  const els = Array.from({ length: 12 }, (_, i) => ({ style: {}, animate() { started.push({ i, t: Date.now() - t0 }); return { finished: Promise.resolve() }; } }));
  await cascade(els);
  setMotion('system');
  assert.equal(started.length, 12);
  const last8 = started[7].t;
  for (let i = 8; i < 12; i++) assert.ok(started[i].t - last8 < 30, `item ${i + 1} arrives with the eighth`);
  assert.ok(Date.now() - t0 < 8 * 60 + 200, 'the whole cascade takes about eight steps');
});
