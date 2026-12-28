// The first look at a page is as quick as the second: at 390 px, straight from the oath, at the pace of somebody who
// taps without waiting. Work is counted in the page's own processor time (thread ticks), not on the clock, so a busy
// machine does not decide it: the plan's budgets, 350 ms for the index and 250 ms for another screen on a phone a
// quarter as fast, are 88 and 63 ms here. And nothing on the page jumps on the way (layout shift 0.05 for the walk).
// Run: node --test tests/ui/first.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_game.mjs';

test('first visits to the index and to My Office are inside the budget, and nothing shifts', { timeout: 90000 }, async (run) => {
  const t = await game({ width: 390, touch: true, reduced: false });
  const { page, context } = t;
  try {
    await page.waitForTimeout(3000); // the Clerk's welcome is read
    await page.evaluate(() => { globalThis.__shift = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) __shift.push([location.hash, e.value, e.sources.map((s) => s.node?.className || s.node?.nodeName).join(', ')]); }).observe({ type: 'layout-shift' }); });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
    const spent = async () => { const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])); return 1000 * (m.ScriptDuration + m.LayoutDuration + m.RecalcStyleDuration); };
    const visit = async (hash) => {
      const t0 = await spent();
      await page.evaluate(async (h) => { const old = document.querySelector('#ui-root > *'); location.hash = h; while (document.querySelector('#ui-root > *') === old) await new Promise((r) => setTimeout(r, 1)); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); }, hash);
      const ms = (await spent()) - t0;
      await page.waitForTimeout(700);
      return ms;
    };
    const index = await visit('#index'), office = await visit('#office');
    run.diagnostic(`first visits: index ${index.toFixed(0)} ms of work, office ${office.toFixed(0)} ms`);
    for (const h of ['#index', '#office', '#news', '#house', '#pm', '#index', '#office']) await visit(h);
    const shift = await page.evaluate(() => globalThis.__shift);
    assert.ok(shift.reduce((n, x) => n + x[1], 0) < 0.05, `layout shift: ${JSON.stringify(shift)}`);
    assert.ok(index <= 88, `the index took ${index.toFixed(0)} ms of work`);
    assert.ok(office <= 63, `My Office took ${office.toFixed(0)} ms of work`);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});
