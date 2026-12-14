// Batch 7: variety in requests and outcomes. Over 30 turns a member's constituency office never repeats a request
// subject more than four times and never brings the same matter twice on one day; no card about a matter already in
// the office's queue is dealt beside it, and a card does not come back within its cooldown; and the outcome of a
// public appearance the press came to is told in at least eight different sentences, naming who came from where.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, asPosition } from '../engine/_helpers.js';
import { DECK } from '../../engine/rules/balance.js';

test('30 turns of constituency requests and cards: varied, no same-day duplicates, nothing dealt twice too soon', async () => {
  const g = await game({ seed: 31 });
  const subjects = new Map(), kinds = new Map(), seen = new Set(), dealt = new Map();
  const QUEUE = { card_immigration_case: 'immigration', card_pension_cheque: 'pension', card_uic_claim: 'ui', card_passport_rush: 'passport', card_veterans_pension: 'veterans', card_farm_credit: 'farm', card_post_office: 'post', card_student_loan: 'student', card_customs_seizure: 'customs', card_wharf_repair: 'wharf', card_band_council: 'band', card_flood_claim: 'flood' };
  for (let i = 0; i < 30 && !g.state.ending; i++) {
    const s = g.state, o = s.player.office;
    const today = o.requests.filter((q) => q.week === s.week);
    const k = today.map((q) => q.kind);
    assert.equal(new Set(k).size, k.length, `week ${s.week}: the same matter twice on one day (${k})`);
    for (const q of o.requests) if (!seen.has(q.id)) { seen.add(q.id); subjects.set(q.subject, (subjects.get(q.subject) || 0) + 1); kinds.set(q.kind, (kinds.get(q.kind) || 0) + 1); assert.ok(q.text && !/\{|\}/.test(q.text), q.text); }
    const open = new Set(o.requests.filter((q) => q.status === 'open').map((q) => q.kind));
    for (const h of s.hand.filter((x) => x.drawnWeek === s.week)) {
      assert.ok(!(QUEUE[h.cardId] && open.has(QUEUE[h.cardId])) || o.requests.some((q) => q.kind === QUEUE[h.cardId] && q.week === s.week), `week ${s.week}: ${h.cardId} dealt beside the same matter in the queue`);
      if (dealt.has(h.cardId)) assert.ok(s.week - dealt.get(h.cardId) >= DECK.cooldownWeeks, `${h.cardId} came back after ${s.week - dealt.get(h.cardId)} weeks`);
      dealt.set(h.cardId, s.week);
    }
    // play or pass some cards, as a player would
    for (const h of [...s.hand].slice(0, 1)) { const c = g.world.cardById[h.cardId]; const ch = c.choices.find((x) => !x.hours) || c.choices[0]; g.playCard?.(h.cardId, ch.id); }
    try { g.useSuggestion(); } catch { /* nothing suggested */ }
    await g.endWeek(); g.nextWeek();
  }
  assert.ok(seen.size >= 20, `requests over 30 turns: ${seen.size}`);
  for (const [sub, n] of subjects) assert.ok(n <= 4, `"${sub}" came ${n} times`);
  for (const [k, n] of kinds) assert.ok(n <= 4, `requests of the kind ${k}: ${n}`);
  assert.ok(kinds.size >= 12, `kinds of request: ${[...kinds.keys()]}`);
});

test('appearance outcomes are told from the topic, place, room and result, and name who came', async () => {
  const told = new Set(), named = [];
  for (const [position, seed] of [['mp', 41], ['mayor', 42], ['union', 43], ['mla', 44]]) {
    const g = position === 'mp' ? await game({ seed }) : await asPosition(position, seed);
    const topics = ['the port', 'interest rates', 'the arena', 'jobs at the plant', 'the Constitution', 'freight rates', 'the hospital'];
    for (let i = 0; i < 30 && !g.state.ending; i++) {
      for (const kind of ['press_conference', 'speech', 'public_event', 'interview']) {
        const r = g.holdAppearance(kind, { topic: topics[(i + kind.length) % topics.length] });
        if (!r?.ok) continue;
        assert.doesNotMatch(r.text, /undefined|null|\{|NaN/, r.text);
        if (r.pressCame) { told.add(r.told); named.push(r); assert.ok(r.outlet, `${kind}: the press came, but from where? ${r.told}`); assert.ok(r.told.includes(r.outlet), r.told); }
      }
      try { g.useSuggestion(); } catch { /* nothing suggested */ }
      await g.endWeek(); g.nextWeek();
    }
  }
  assert.ok(told.size >= 8, `distinct sentences for "press came": ${told.size}`);
  assert.ok(named.filter((r) => r.reporter).length >= 4, 'reporters are named');
});
