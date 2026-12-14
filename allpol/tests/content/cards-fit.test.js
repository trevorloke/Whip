// Batch 7: cards and phone openers for each position. Every card dealt to each position over 20 turns names that
// position and passes its kind's own checks; nothing written for a member (the member's view, West Block coffee, the
// Whip's attendance sheet) reaches anyone else; and each position is dealt cards of its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asPosition, getWorld } from '../engine/_helpers.js';
import { POSITIONS } from '../../engine/creation.js';
import { fitsPosition } from '../../engine/deck.js';

const MEMBER_ONLY = /member's view|West Block cafeteria|attendance sheet|House duty|your riding office|the party's research office/i;

test('every card names the positions it is written for, and each non-MP position has 6 to 10 of its own', async () => {
  const world = await getWorld();
  for (const c of world.cards) assert.ok(Array.isArray(c.positions) && c.positions.length, `${c.id} has no positions`);
  for (const pos of Object.keys(POSITIONS).filter((x) => x !== 'mp')) {
    const own = world.cards.filter((c) => c.kind === 'position' && c.positions.includes(pos));
    assert.ok(own.length >= 6 && own.length <= 10, `${pos}: ${own.length} cards of its own`);
  }
});

for (const position of Object.keys(POSITIONS)) {
  test(`cards and openers over 20 turns fit a ${position}`, async () => {
    const g = await asPosition(position, 17);
    const dealt = new Set(), slips = new Map();
    for (let i = 0; i < 20 && !g.state.ending; i++) {
      const s = g.state;
      for (const h of s.hand) {
        const c = g.world.cardById[h.cardId];
        dealt.add(h.cardId);
        assert.ok(c.positions.includes(position), `${position} week ${s.week}: dealt ${c.id}, written for ${c.positions}`);
        assert.ok(fitsPosition(s, c), `${position} week ${s.week}: ${c.id} does not fit`);
        if (position !== 'mp') assert.doesNotMatch(`${c.title} ${c.text}`, MEMBER_ONLY, `${position}: ${c.id}`);
      }
      for (const x of s.inbox.slips.filter((y) => y.kind === 'opener')) slips.set(x.id, x);
      try { g.useSuggestion(); } catch { /* nothing suggested */ }
      await g.endWeek(); g.nextWeek();
    }
    const all = [...slips.values()];
    if (position !== 'mp') for (const x of all) assert.doesNotMatch(`${x.subject} ${x.text}`, MEMBER_ONLY, `${position}: the slip "${x.subject}"`);
    if (!['mp', 'senator'].includes(position)) assert.ok(!all.some((x) => x.openerKind === 'whip'), `${position}: the Whip's office rang`);
    if (position !== 'mp') {
      assert.ok([...dealt].some((id) => g.world.cardById[id].kind === 'position'), `${position}: no card of its own in 20 turns (${[...dealt]})`);
      assert.ok(all.some((x) => x.openerKind === 'position'), `${position}: nobody from its own work rang (${all.map((x) => x.subject)})`);
    }
  });
}
