// Idle and fast-forward discipline (owner batch 4): a member who is away or idle is not suspended by the calendar.
// A spell below the whip's danger line is one offence on the file, not one a week; a warning the member has not
// answered is answered by the staff under the standing instructions (an apology, a civil explanation, or held for the
// member); and the warning says what it means ("Your standing with the whip is below the danger line").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { mem, statusOf } from '../../engine/membership.js';
import { noteOffence, tickDiscipline, LINES } from '../../engine/discipline.js';
import { setInstructions } from '../../engine/aides.js';

const rebel = async (mode) => {
  const g = await game({ seed: 7 });
  setInstructions(g.state, { classes: { party: mode } });
  let out = null;
  while (g.week < 53) {
    // a member who goes their own way every third week, and is never at the desk to answer the whip
    if (g.week >= 8 && g.week % 3 === 0) noteOffence(g.state, g.world, 'vote_against', { text: 'voted against the whip on a government bill' });
    await g.holdWeek(); g.nextWeek();
    if (!out && statusOf(g.state) !== 'member') out = { week: g.week, status: statusOf(g.state) };
  }
  return { g, out, m: mem(g.state) };
};

test('held for 52 weeks with the aides answering the whip, a member is not suspended; with every warning held for them, the member is', async () => {
  const a = await rebel('brief');
  assert.equal(a.out, null, `not suspended (${JSON.stringify(a.out)})`);
  assert.equal(statusOf(a.g.state), 'member');
  const answered = a.m.warnings.filter((w) => w.byAide);
  assert.ok(answered.length >= 1, 'the aides answered the whip\'s warnings');
  for (const w of answered) assert.equal(w.answered, 'apologise', 'on "answer briefly", an apology and an undertaking');
  assert.ok(a.g.state.log.some((l) => l.type === 'aide_answered_whip'), 'and the office logs it');
  const b = await rebel('hold');
  assert.ok(b.out && b.out.status !== 'member', 'held for the member, the warnings go unanswered and the file goes to a hearing');
  assert.ok(!b.m.warnings.some((w) => w.byAide), 'nobody answered for the member');
});

test('a spell below the danger line is one offence, and the warning says "Your standing with the whip is below the danger line"', async () => {
  const g = await game({ seed: 3 });
  const s = g.state, w = g.world, p = s.player, m = mem(s);
  p.meters.whip = LINES.whipDanger - 15;
  const w0 = s.week;
  for (let i = 0; i < 10; i++) { s.week = w0 + i; tickDiscipline(s, w); }
  assert.equal(m.offences.filter((o) => o.kind === 'low_standing').length, 1, 'once for the spell, not every week');
  p.meters.whip = 10; s.week++; tickDiscipline(s, w);
  p.meters.whip = LINES.whipDanger - 5; s.week++; tickDiscipline(s, w);
  assert.equal(m.offences.filter((o) => o.kind === 'low_standing').length, 2, 'a new spell is a new entry');
  // the warning, when the file reaches it, reads as English
  m.heat = LINES.private - 1; m.stage = 0; p.meters.whip = 10; s.week++; tickDiscipline(s, w);
  p.meters.whip = LINES.whipDanger - 5; s.week++; tickDiscipline(s, w);
  const warn = m.warnings.find((x) => x.level === 'private');
  assert.ok(warn, 'a private warning');
  assert.match(warn.text, /[Yy]our standing with the whip is below the danger line/);
  assert.doesNotMatch(warn.text, /\b[Yy]ou standing\b/);
});

test('away on a fast-forward, the desk answers a warning at once and tells the member', async () => {
  const g = await game({ seed: 3 });
  const s = g.state, m = mem(s);
  m.heat = LINES.private + 2; m.stage = 0;
  noteOffence(s, g.world, 'vote_against', { text: 'voted against the whip on a government bill' });
  tickDiscipline(s, g.world);
  const warn = m.warnings.find((x) => x.level === 'private');
  assert.ok(warn && !warn.answered);
  ((s.player.office ||= {}).away ||= {}).open = true;
  s.week++; tickDiscipline(s, g.world);
  assert.equal(warn.answered, 'apologise');
  assert.ok(warn.byAide);
  const note = s.inbox.slips.find((x) => x.subject === 'Answered the whip for you');
  assert.ok(note && /standing instructions/.test(note.text), 'a note on the desk');
});
