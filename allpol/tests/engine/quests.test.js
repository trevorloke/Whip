// Batch 7: side quests that can be done and never run dry. Over 40 turns in every position a quest is on offer on most
// turns, every step offered is open to the position, and no quest fails on a step the player could not take.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asPosition } from './_helpers.js';
import { POSITIONS } from '../../engine/creation.js';
import { stepOpen, APPEARANCES } from '../../engine/office.js';

for (const position of Object.keys(POSITIONS)) {
  test(`side quests over 40 turns: ${position}`, async () => {
    const g = await asPosition(position, 13);
    let offered = 0, turns = 0;
    const taken = new Set();
    for (let i = 0; i < 40 && !g.state.ending; i++) {
      const s = g.state, o = g.office();
      turns++;
      if (o.questOffers.length) offered++;
      for (const q of o.questOffers) for (const st of q.steps) assert.ok(stepOpen(s, g.world, st, q.weeks || 8), `${position} week ${s.week}: "${q.title}" offers a step the position cannot take (${st.activity})`);
      if (o.questOffers.length && o.quests.length < 2) { const q = o.questOffers[0]; const r = g.takeQuest(q.id); assert.equal(r.ok, true, `${position}: take ${q.id}: ${r.error}`); taken.add(q.id); }
      try { g.useSuggestion(); } catch { /* nothing suggested */ }
      // as a player would: the public appearance a quest asks for
      for (const q of g.office().quests) for (const st of q.steps) if (st.done < st.times && APPEARANCES[st.activity] && !APPEARANCES[st.activity].writes) g.holdAppearance(st.activity, { topic: 'the port' });
      const was = new Set(g.state.player.office.quests.filter((x) => x.status === 'failed').map((x) => x.id));
      await g.endWeek(); g.nextWeek();
      // a quest that fails as the week opens failed on steps the player could take that week
      for (const q of g.state.player.office.quests.filter((x) => x.status === 'failed' && !was.has(x.id))) for (const st of q.steps.filter((x) => x.done < x.times)) assert.ok(stepOpen(g.state, g.world, st, 0), `${position} week ${g.state.week}: "${q.title}" failed on ${st.activity}, a step the player could not take`);
    }
    const qs = g.state.player.office.quests;
    assert.ok(offered >= turns * 0.6, `${position}: a quest on offer on ${offered} of ${turns} turns`);
    assert.ok(taken.size >= 4, `${position}: quests keep coming (${[...taken]})`);
    assert.ok(qs.some((q) => q.status === 'done'), `${position}: the staff's weeks deliver a quest (${qs.map((q) => `${q.id}:${q.status}`)})`);
  });
}
