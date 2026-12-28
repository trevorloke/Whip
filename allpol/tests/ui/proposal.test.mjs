// The staff's week (#office, plan-take): accepting it books what it lists and nothing else. The invitations on the
// same page are the player's own to answer, and stay unanswered.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_game.mjs';

test('accepting the staff proposal changes only what it listed', { timeout: 60000 }, async () => {
  const t = await game({ width: 1280 });
  const { page, go } = t;
  const book = () => page.evaluate(() => { const h = globalThis.__ALLPOL__.game.view('desk').hours; return { fixed: h.fixed.map((f) => ({ id: f.id, accepted: !!f.accepted, declined: !!f.declined })), planned: Math.round(h.plan.reduce((n, a) => n + a.hours, 0) * 10) / 10 }; });
  try {
    await go('#office', '[data-action="plan-take"]');
    const before = await book();
    assert.ok(before.fixed.some((f) => !f.accepted), 'there is an invitation this week'); assert.equal(before.planned, 0);
    const listed = await page.evaluate(async () => (await import(new URL('ui/forum/plan.js', location.href))).suggestionHours());
    assert.ok(listed > 0);
    await page.click('[data-action="plan-take"]');
    await page.waitForFunction(() => globalThis.__ALLPOL__.game.view('desk').hours.plan.length > 0);
    const after = await book();
    assert.deepEqual(after.fixed, before.fixed, 'every invitation is as it was, unanswered');
    assert.equal(after.planned, listed, 'the hours booked are the hours the proposal said');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});
