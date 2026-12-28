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
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('ui/styles/motion.css') > html.indexOf('ui/styles/desk.css'), 'motion.css is loaded last');
});

test('loops only in the stage: every endless animation in the styles belongs to #stage or .tube, or is stopped in motion.css', () => {
  const at = (p) => new URL(`../../${p}`, import.meta.url), plain = (p) => readFileSync(at(p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const html = readFileSync(at('index.html'), 'utf8');
  const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]).filter((h) => !/^https?:/.test(h));
  assert.ok(sheets.length >= 8);
  const still = /([^{}]+)\{ animation: none; \}/.exec(plain('ui/styles/motion.css').slice(plain('ui/styles/motion.css').indexOf('.ui-hero-rays')))[0];
  const loops = [];
  for (const f of sheets) for (const m of plain(f).matchAll(/([^{}]+)\{([^{}]*\binfinite\b[^{}]*)\}/g)) for (const sel of m[1].split(',').map((x) => x.trim())) loops.push([f, sel]);
  assert.ok(loops.length, 'the older sheets still name some');
  // motion.css is linked after the sheets that name them, so its list wins at equal weight
  for (const [f] of loops) assert.ok(/stage\.css$/.test(f) || sheets.indexOf(f) < sheets.indexOf('ui/styles/motion.css'), `${f} comes before motion.css`);
  const again = (sel) => { const m = plain('ui/styles/motion.css').split('}').find((r) => r.split('{')[0].split(',').map((x) => x.trim()).includes(sel) && /animation:/.test(r)); return !!m && !/infinite/.test(m); }; // given an end there
  for (const [f, sel] of loops) assert.ok(/^(#stage|\.st-|\.tube)/.test(sel) || again(sel) || still.split(/[,{]/).map((x) => x.trim()).includes(sel), `${f}: ${sel} loops outside the stage`);
  // the stage's own long movement is the push-in, once, twenty seconds, three per cent
  const stage = plain('ui/styles/stage.css');
  assert.match(stage, /@keyframes st-push \{ from \{ transform: scale\(1\); \} to \{ transform: scale\(1\.03\); \} \}/);
  assert.match(stage, /animation: st-push 20s [^;]* 1 both/);
  assert.match(stage, /html\.is-reduced \.st-plate\.is-push \.st-img \{ animation: none; \}/);
  assert.match(stage, /html\.is-reduced \.st-weather, html\.is-reduced \.st-grain, html\.is-reduced \.st-grade \{ display: none; \}/);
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
