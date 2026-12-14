// Cold private messages can get answers (owner feedback 7 Dec): a message an office took is rolled at the turn's
// end; a well-aimed one is likelier to bring a call-back slip next turn, moves regard a little and goes on file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { coldRelevance } from '../../engine/coldmail.js';
import { issueLive } from '../../engine/issues.js';

async function round(seed) {
  const g = await game({ seed });
  const s = g.state, w = g.world;
  const live = w.issues.filter((i) => issueLive(s, i));
  const others = Object.values(w.npcs).filter((n) => n.ridingId && n.party && n.party !== s.player.party && n.id !== s.player.id).sort((a, b) => a.id.localeCompare(b.id)).slice(0, 20);
  const good = new Set();
  for (const [i, n] of others.entries()) {
    (s.flags.reachTried ||= {})[n.id] = s.week;   // their office has said no: what is left is a message
    s.player.hours.talkHours = 0;
    const r = g.openThread({ npcId: n.id, channel: 'letter', topic: 'A note' });
    assert.ok(r.unsolicited, `${n.id}: a message, not a conversation (${JSON.stringify(r)})`);
    const iss = live[i % live.length];
    const text = i % 2 === 0
      ? `I admire your work on ${iss.title}. I would like to offer my support and work with you on ${iss.title} before the House rises; could we talk this week?`
      : 'Call me.';
    if (i % 2 === 0) good.add(n.id);
    const out = await g.sendMessage(r.threadId, text);
    assert.ok(out.queued, JSON.stringify(out));
  }
  return { g, good, others };
}

test('twenty cold notes: some are answered, more of the well-aimed ones; a good note goes on file', async () => {
  let goodBacks = 0, poorBacks = 0, held = 0;
  for (const seed of [3, 4]) {
    const { g, good, others } = await round(seed);
    assert.equal(g.state.pending.coldMessages.length, 20, 'all twenty queued');
    const s0 = g.state;
    const rel = coldRelevance(s0, g.world, others[0].id, s0.threads[Object.keys(s0.threads).find((k) => s0.threads[k].npcId === others[0].id)].exchanges[0].text);
    assert.ok(rel.score >= 0.2, `a well-aimed note scores (${JSON.stringify(rel)})`);
    await g.endWeek();
    const s = g.state;
    const backs = (s.openersNext || []).filter((o) => o.kind === 'callback');
    for (const o of backs) { if (good.has(o.from)) goodBacks++; else poorBacks++; }
    held += Object.values(s.threads).filter((t) => t.coldAnswer?.held).length;
    assert.equal(s.pending.coldMessages.length, 0, 'the queue is settled');
    const filed = others.filter((n) => good.has(n.id)).some((n) => (s.npcs[n.id]?.rel?.memory || []).some((m) => (m.tags || []).includes('cold')));
    assert.ok(filed, 'a well-aimed note is on the person\'s file');
    // next turn the call-back is a slip on the desk
    g.nextWeek();
    const slips = g.state.inbox.slips.filter((x) => x.openerKind === 'callback');
    assert.equal(slips.length, backs.length);
    for (const sl of slips) assert.match(sl.subject, /office called back/);
  }
  assert.ok(goodBacks + poorBacks > 0, 'some notes are answered');
  assert.ok(goodBacks > poorBacks, `more answers for the relevant notes (${goodBacks} vs ${poorBacks})`);
});
