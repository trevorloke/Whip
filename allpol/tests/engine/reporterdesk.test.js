// Batch 8: the reporter's desk. The cover menu is the week's real happenings, each naming its subject (Question
// Period's hottest exchange, the ministers' and the Opposition's press conferences, a leader on the road, a called
// by-election, a leadership race, the institutions' news, the notebook's leads); what was said goes in the notebook
// with who said it; and nothing a Member of Parliament does is offered to a reporter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld, ARCH } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { availableActivities } from '../../engine/activities.js';
import { weekPressers } from '../../engine/gallery.js';
import { ACTIVITIES } from '../../engine/rules/activities.js';

test('a reporter\'s cover menu names this week\'s real events, the notebook takes the quotes, and no MP work is offered', async () => {
  const world = await getWorld();
  const g = await newGame(world, { ...applyArchetype(world, ARCH), position: 'media', outlet: 'O-globe', ridingId: null, ridingDeferred: true }, { seed: 5, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  let sawQp = false, sawBy = false, quotes = 0;
  for (let i = 0; i < 24; i++) {
    const s = g.state;
    const ev = g.office().press.events;
    // the week's pressers are on the menu by name
    for (const x of weekPressers(s, g.world)) assert.ok(ev.some((e) => e.label.includes(x.title)), `week ${g.week}: ${x.title}`);
    for (const e of ev) assert.ok(e.subject && e.label.length > 12, `week ${g.week}: ${e.id} names its subject (${e.label})`);
    const qp = ev.find((e) => e.id === 'qp');
    if (qp) { sawQp = true; assert.match(qp.label, /: .+ on .+/, 'Question Period names who asked about what'); }
    for (const be of Object.values(s.house?.byElections || {}).filter((b) => b.status === 'called')) { assert.ok(ev.some((e) => e.label === `The by-election in ${g.world.ridingById[be.ridingId].name}`)); sawBy = true; }
    for (const r of (s.races || []).filter((x) => x.status === 'open')) assert.ok(ev.some((e) => e.id === `race_${r.id}`), 'an open leadership race');
    // no MP-only activity is offered as available, and its reason is the job, not the calendar
    for (const a of availableActivities(s, g.world)) {
      const A = ACTIVITIES[a.id];
      const mpOnly = (A.positions && !A.positions.includes('media')) || (!A.positions && A.group === 'ottawa') || ['casework', 'clinic', 'press_release', 'scrum'].includes(a.id);
      if (mpOnly) { assert.equal(a.available, false, `${a.id} offered to a reporter`); assert.ok(['not your job', 'not offered'].includes(a.why), `${a.id}: ${a.why}`); }
    }
    // cover the first event not yet covered: what was said goes in the notebook
    const e = ev.find((x) => !x.done && x.hours <= 4);
    if (e) {
      const before = g.notebook().length;
      const r = g.coverEvent(e.id);
      assert.equal(r.ok, true, r.error);
      if (r.quote) { quotes++; assert.ok(g.notebook().length > before && g.notebook().some((q) => q.id === r.quote.id && q.text)); }
    }
    await g.endWeek(); g.nextWeek();
  }
  assert.ok(sawQp, 'Question Period from the Gallery was on the menu');
  assert.ok(quotes >= 3, `the notebook took quotes from the events (${quotes})`);
  void sawBy;
});
